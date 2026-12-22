"""Vectorized LSB steganography encoder with AES-256-GCM authenticated encryption."""

from __future__ import annotations

import os
from dataclasses import dataclass

import numpy as np
from PIL import Image

from security.encryption import NONCE_LENGTH, SALT_LENGTH, encrypt_bytes

from .capacity import calculate_capacity_bytes, validate_capacity
from .format import (
    FORMAT_VERSION,
    KDF_SCRYPT,
    build_aad,
    pack_container,
    pack_inner_payload,
)


class EncodingError(Exception):
    """Raised when LSB encoding fails."""


@dataclass(frozen=True)
class EncodeResult:
    image: Image.Image
    packet_bytes: int
    plaintext_bytes: int
    capacity_bytes: int
    pixels_modified: int
    total_pixels: int
    utilization_percent: float
    preserved_alpha: bool


def _prepare_carrier_image(image: Image.Image) -> tuple[Image.Image, bool]:
    """Normalize carrier image into RGB or RGBA (preserving transparency when present)."""
    has_alpha = image.mode in ("RGBA", "LA", "PA") or (
        image.mode == "P" and "transparency" in image.info
    )
    if has_alpha:
        return image.convert("RGBA"), True
    return image.convert("RGB"), False


def encode_secret(
    image: Image.Image,
    password: str,
    *,
    message: str | None = None,
    filename: str | None = None,
    mime_type: str | None = None,
    file_bytes: bytes | None = None,
) -> EncodeResult:
    """Encrypt a message and/or file and embed the container into RGB LSBs."""
    if not password:
        raise EncodingError("Password is required to protect your secret.")

    carrier, has_alpha = _prepare_carrier_image(image)
    width, height = carrier.size

    # 1. Serialize inner plaintext envelope (message and/or file)
    inner_bytes, flags = pack_inner_payload(
        message=message,
        filename=filename,
        mime_type=mime_type,
        file_bytes=file_bytes,
    )

    # 2. Generate fresh cryptographic salt & nonce and build authenticated header prefix (AAD)
    salt = os.urandom(SALT_LENGTH)
    nonce = os.urandom(NONCE_LENGTH)
    aad = build_aad(FORMAT_VERSION, KDF_SCRYPT, flags, salt, nonce)

    # 3. Encrypt inner payload with AES-256-GCM using Scrypt-derived key
    blob = encrypt_bytes(inner_bytes, password, aad=aad, salt=salt, nonce=nonce)

    # 4. Pack full WhisperLayer container (40-byte header + ciphertext/tag)
    packet = pack_container(
        flags=flags,
        salt=blob.salt,
        nonce=blob.nonce,
        ciphertext=blob.ciphertext,
    )

    # 5. Validate capacity strictly before touching pixels
    validate_capacity(width, height, len(packet))

    # 6. Embed bits into RGB channels only (alpha channel stays 100% untouched)
    arr = np.array(carrier, dtype=np.uint8, copy=True)
    rgb = arr[:, :, :3]
    flat_rgb = rgb.reshape(-1)

    packet_arr = np.frombuffer(packet, dtype=np.uint8)
    bits = np.unpackbits(packet_arr)
    num_bits = bits.size

    flat_rgb[:num_bits] = (flat_rgb[:num_bits] & np.uint8(0xFE)) | bits
    arr[:, :, :3] = flat_rgb.reshape(rgb.shape)

    encoded_img = Image.fromarray(arr)
    if carrier.info.get("icc_profile"):
        # Without its profile a wide-gamut photo would visibly shift color
        encoded_img.info["icc_profile"] = carrier.info["icc_profile"]

    capacity_bytes = calculate_capacity_bytes(width, height)
    pixels_modified = (num_bits + 2) // 3
    total_pixels = width * height
    utilization = round((len(packet) / capacity_bytes) * 100.0, 2) if capacity_bytes else 0.0

    raw_plaintext_len = len(message.encode("utf-8")) if message else 0
    if file_bytes:
        raw_plaintext_len += len(file_bytes)

    return EncodeResult(
        image=encoded_img,
        packet_bytes=len(packet),
        plaintext_bytes=raw_plaintext_len,
        capacity_bytes=capacity_bytes,
        pixels_modified=pixels_modified,
        total_pixels=total_pixels,
        utilization_percent=utilization,
        preserved_alpha=has_alpha,
    )
