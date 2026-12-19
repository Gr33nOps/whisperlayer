"""Tests for WhisperLayer LSB steganography encoding and decoding."""

from __future__ import annotations

import io

import numpy as np
import pytest
from PIL import Image

from conftest import image_to_bytes, make_gradient_image
from image_tools import save_lossless_image
from steganography import (
    CapacityError,
    DecodingError,
    calculate_capacity_bytes,
    decode_secret,
    encode_secret,
)


def test_text_message_roundtrip_and_unicode(sample_rgb_image):
    secret_msg = (
        "WhisperLayer confidential test 🔐 — café naïve résumé — "
        "مرحبا بالعالم — こんにちは世界 — line 1\nline 2\t!@#$%^&*()"
    )
    password = "UltraSecretPassword!2026"

    res = encode_secret(sample_rgb_image, password, message=secret_msg)
    assert res.image.size == sample_rgb_image.size
    assert res.pixels_modified < res.total_pixels

    # Verify unmodified pixels beyond payload remain bit-for-bit identical
    orig_flat = np.array(sample_rgb_image, dtype=np.uint8).reshape(-1)
    enc_flat = np.array(res.image, dtype=np.uint8).reshape(-1)
    used_bits = res.packet_bytes * 8
    assert np.array_equal(orig_flat[used_bits:], enc_flat[used_bits:])

    decoded = decode_secret(res.image, password)
    assert decoded.has_message is True
    assert decoded.has_file is False
    assert decoded.message == secret_msg
    assert decoded.file_bytes is None


def test_file_roundtrip_pdf_and_txt(sample_rgb_image):
    # Minimal valid-looking binary PDF bytes + random binary tail
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n" + bytes(range(256)) * 12
    password = "FileVaultPassword#42"

    res = encode_secret(
        sample_rgb_image,
        password,
        filename="classified_report.pdf",
        mime_type="application/pdf",
        file_bytes=pdf_bytes,
    )
    decoded = decode_secret(res.image, password)

    assert decoded.has_file is True
    assert decoded.has_message is False
    assert decoded.filename == "classified_report.pdf"
    assert decoded.mime_type == "application/pdf"
    assert decoded.file_bytes == pdf_bytes


def test_combined_message_and_file_roundtrip(sample_rgb_image):
    msg = "Attached are the private notes."
    txt_bytes = "Line A\nLine B\nConfidential token: 9981-XY\n".encode("utf-8")

    res = encode_secret(
        sample_rgb_image,
        "ComboPass!99",
        message=msg,
        filename="notes.txt",
        mime_type="text/plain",
        file_bytes=txt_bytes,
    )
    decoded = decode_secret(res.image, "ComboPass!99")

    assert decoded.has_message is True
    assert decoded.has_file is True
    assert decoded.message == msg
    assert decoded.filename == "notes.txt"
    assert decoded.file_bytes == txt_bytes


def test_wrong_password_returns_safe_decoding_error(sample_rgb_image):
    res = encode_secret(sample_rgb_image, "TruePassword!", message="Hidden secret")
    with pytest.raises(DecodingError) as exc_info:
        decode_secret(res.image, "FalsePassword!")
    assert exc_info.value.code == "WRONG_PASSWORD_OR_TAMPERED"


def test_unencoded_image_returns_no_secret_found(sample_rgb_image):
    with pytest.raises(DecodingError) as exc_info:
        decode_secret(sample_rgb_image, "AnyPassword")
    assert exc_info.value.code == "NO_SECRET_FOUND"


def test_corrupted_payload_fails_cleanly(sample_rgb_image):
    res = encode_secret(sample_rgb_image, "ValidPass123", message="Integrity check message")
    arr = np.array(res.image, dtype=np.uint8, copy=True)
    # Flip LSBs in the ciphertext region (after 40-byte header = 320 bits ~ pixel 107+)
    arr[0, 120, 0] ^= 0x01
    tampered_img = Image.fromarray(arr)

    with pytest.raises(DecodingError) as exc_info:
        decode_secret(tampered_img, "ValidPass123")
    assert exc_info.value.code == "WRONG_PASSWORD_OR_TAMPERED"


def test_insufficient_capacity_raises_error():
    tiny_img = make_gradient_image(20, 20, mode="RGB")  # 20*20*3//8 = 150 bytes capacity
    huge_payload = bytes((i * 37) % 256 for i in range(500))  # incompressible-ish payload > 150 bytes
    with pytest.raises(CapacityError):
        encode_secret(
            tiny_img,
            "Pass1234",
            filename="big.pdf",
            mime_type="application/pdf",
            file_bytes=huge_payload,
        )


def test_rgba_transparency_preserved(sample_rgba_image):
    res = encode_secret(sample_rgba_image, "AlphaPass!", message="Transparent carrier test")
    assert res.preserved_alpha is True
    assert res.image.mode == "RGBA"

    orig_alpha = np.array(sample_rgba_image)[:, :, 3]
    enc_alpha = np.array(res.image)[:, :, 3]
    assert np.array_equal(orig_alpha, enc_alpha)

    # Save to lossless PNG and re-open to verify real file round-trip
    png_bytes, _, _ = save_lossless_image(res.image, "PNG")
    reopened = Image.open(io.BytesIO(png_bytes))
    decoded = decode_secret(reopened, "AlphaPass!")
    assert decoded.message == "Transparent carrier test"


@pytest.mark.parametrize("carrier_format", ["PNG", "BMP", "TIFF"])
def test_lossless_carrier_formats_roundtrip(sample_rgb_image, carrier_format):
    res = encode_secret(sample_rgb_image, "FormatPass!", message=f"Carrier test: {carrier_format}")
    raw_bytes, _, _ = save_lossless_image(res.image, carrier_format)
    reopened = Image.open(io.BytesIO(raw_bytes))
    reopened.load()

    decoded = decode_secret(reopened, "FormatPass!")
    assert decoded.message == f"Carrier test: {carrier_format}"


def test_large_payload_within_capacity():
    large_img = make_gradient_image(600, 600, mode="RGB")
    cap = calculate_capacity_bytes(600, 600)
    assert cap == (600 * 600 * 3) // 8

    # 64 KB binary payload (incompressible pseudo-random bytes)
    rng = np.random.default_rng(42)
    large_bytes = rng.integers(0, 256, size=65_536, dtype=np.uint8).tobytes()

    res = encode_secret(
        large_img,
        "LargePayloadPass!2026",
        filename="large_doc.pdf",
        mime_type="application/pdf",
        file_bytes=large_bytes,
    )
    decoded = decode_secret(res.image, "LargePayloadPass!2026")
    assert decoded.file_bytes == large_bytes
