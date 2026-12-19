"""Vectorized LSB steganography decoder with authenticated AES-256-GCM decryption."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from PIL import Image

from security.encryption import DecryptionError, decrypt_bytes

from .capacity import calculate_capacity_bytes
from .format import (
    FLAG_HAS_FILE,
    FLAG_HAS_MESSAGE,
    HEADER_SIZE,
    FormatError,
    unpack_header,
    unpack_inner_payload,
)


class DecodingError(Exception):
    """Raised when extracting or decrypting a hidden payload fails."""

    def __init__(self, message: str, code: str = "DECODE_ERROR") -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class DecodedSecret:
    message: str | None
    filename: str | None
    mime_type: str | None
    file_bytes: bytes | None
    has_message: bool
    has_file: bool
    packet_bytes: int
    version: int


def _extract_rgb_flat(image: Image.Image) -> np.ndarray:
    """Return a 1D uint8 array of interleaved RGB channel values."""
    if image.mode == "RGBA":
        arr = np.array(image, dtype=np.uint8)
        return arr[:, :, :3].reshape(-1)
    rgb = image.convert("RGB")
    return np.array(rgb, dtype=np.uint8).reshape(-1)


def _read_lsb_bytes(flat_rgb: np.ndarray, byte_count: int, byte_offset: int = 0) -> bytes:
    """Extract byte_count bytes from LSBs starting at byte_offset."""
    bit_start = byte_offset * 8
    bit_end = (byte_offset + byte_count) * 8
    if bit_end > flat_rgb.size:
        raise DecodingError(
            "Image does not contain enough pixel data for the expected hidden payload.",
            code="TRUNCATED_PAYLOAD",
        )
    bits = flat_rgb[bit_start:bit_end] & np.uint8(1)
    return np.packbits(bits).tobytes()


def inspect_carrier_header(image: Image.Image) -> dict:
    """Inspect whether an image begins with a valid WhisperLayer header without decrypting."""
    width, height = image.size
    capacity = calculate_capacity_bytes(width, height)
    if capacity < HEADER_SIZE:
        return {"detected": False}

    flat_rgb = _extract_rgb_flat(image)
    header_bytes = _read_lsb_bytes(flat_rgb, HEADER_SIZE)
    try:
        header = unpack_header(header_bytes)
    except FormatError:
        return {"detected": False}

    total_packet = HEADER_SIZE + header.ciphertext_len
    if total_packet > capacity:
        return {"detected": False, "corrupted_header": True}

    return {
        "detected": True,
        "version": header.version,
        "has_message": bool(header.flags & FLAG_HAS_MESSAGE),
        "has_file": bool(header.flags & FLAG_HAS_FILE),
        "encrypted_payload_bytes": header.ciphertext_len,
        "total_container_bytes": total_packet,
    }


def decode_secret(image: Image.Image, password: str) -> DecodedSecret:
    """Extract, authenticate, and decrypt a WhisperLayer secret from an image."""
    if not password:
        raise DecodingError("Please enter the password used to hide this secret.", code="MISSING_PASSWORD")

    width, height = image.size
    capacity = calculate_capacity_bytes(width, height)
    if capacity < HEADER_SIZE:
        raise DecodingError(
            "This image is too small to hold a WhisperLayer secret.",
            code="NO_SECRET_FOUND",
        )

    flat_rgb = _extract_rgb_flat(image)
    header_bytes = _read_lsb_bytes(flat_rgb, HEADER_SIZE)

    try:
        header = unpack_header(header_bytes)
    except FormatError as exc:
        raise DecodingError(
            "No WhisperLayer hidden data was found in this image. "
            "If this image originally contained a secret, it may have been compressed, "
            "resized, or converted to a lossy format (like JPEG), which destroys hidden LSB data.",
            code="NO_SECRET_FOUND",
        ) from exc

    total_packet = HEADER_SIZE + header.ciphertext_len
    if total_packet > capacity:
        raise DecodingError(
            "A WhisperLayer signature was detected, but the embedded payload appears truncated "
            "or corrupted (the image may have been cropped or re-encoded).",
            code="CORRUPTED_PAYLOAD",
        )

    ciphertext = _read_lsb_bytes(flat_rgb, header.ciphertext_len, byte_offset=HEADER_SIZE)

    try:
        plaintext = decrypt_bytes(
            ciphertext=ciphertext,
            password=password,
            salt=header.salt,
            nonce=header.nonce,
            aad=header.aad,
        )
    except DecryptionError as exc:
        raise DecodingError(
            "Incorrect password or modified image data. AES-256-GCM authentication failed — "
            "double-check your password and make sure the image has not been altered.",
            code="WRONG_PASSWORD_OR_TAMPERED",
        ) from exc

    try:
        inner = unpack_inner_payload(plaintext)
    except FormatError as exc:
        raise DecodingError(
            "The hidden payload structure is corrupted and cannot be recovered.",
            code="CORRUPTED_PAYLOAD",
        ) from exc

    return DecodedSecret(
        message=inner.message,
        filename=inner.filename,
        mime_type=inner.mime_type,
        file_bytes=inner.file_bytes,
        has_message=bool(header.flags & FLAG_HAS_MESSAGE),
        has_file=bool(header.flags & FLAG_HAS_FILE),
        packet_bytes=total_packet,
        version=header.version,
    )
