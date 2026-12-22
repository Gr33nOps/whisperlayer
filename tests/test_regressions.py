"""Regression tests for real-world inputs that previously crashed or lost data."""

from __future__ import annotations

import base64
import io
import zlib

import numpy as np
import pytest
from PIL import Image

from app import create_app
from conftest import image_to_bytes, make_gradient_image
from image_tools import compare_images, load_and_validate_image
from steganography import format as wlyr


@pytest.fixture
def client():
    return create_app().test_client()


def _post(client, url, raw, **fields):
    data = {"image": (io.BytesIO(raw), "carrier.img"), **fields}
    return client.post(url, data=data, content_type="multipart/form-data")


def _gray16() -> Image.Image:
    return Image.fromarray(np.linspace(0, 65535, 160 * 120).reshape(120, 160).astype(np.uint16))


@pytest.mark.parametrize(
    ("image", "fmt"),
    [
        (make_gradient_image(160, 120).convert("CMYK"), "JPEG"),
        (make_gradient_image(160, 120).convert("CMYK"), "TIFF"),
        (make_gradient_image(160, 120).convert("F"), "TIFF"),
        (make_gradient_image(160, 120).convert("1"), "PNG"),
        (make_gradient_image(160, 120, "RGBA").convert("LA"), "PNG"),
        (make_gradient_image(160, 120).convert("P"), "PNG"),
        (_gray16(), "PNG"),
        (make_gradient_image(160, 120), "MPO"),
    ],
    ids=["cmyk-jpeg", "cmyk-tiff", "float-tiff", "1bit", "gray-alpha", "palette", "gray16", "mpo"],
)
def test_unusual_modes_work_on_every_endpoint(client, image, fmt):
    kwargs = {"save_all": True, "append_images": [image]} if fmt == "MPO" else {}
    raw = image_to_bytes(image, fmt, **kwargs)
    assert _post(client, "/api/inspect", raw).status_code == 200
    assert _post(client, "/api/xray", raw).status_code == 200
    hidden = _post(client, "/api/hide", raw, password="test1234", message="hi")
    assert hidden.status_code == 200
    stego = base64.b64decode(hidden.get_json()["encoded_image_base64"])
    revealed = _post(client, "/api/reveal", stego, password="test1234").get_json()
    assert revealed["message"] == "hi"


def test_gray16_is_scaled_instead_of_clipped_to_white():
    loaded = load_and_validate_image(image_to_bytes(_gray16(), "PNG"))
    pixels = np.array(loaded.image)
    assert pixels.min() == 0 and pixels.max() == 255
    assert 120 < pixels.mean() < 135


def test_jpeg_exif_rotation_is_applied():
    exif = Image.Exif()
    exif[0x0112] = 6  # Rotate 90 degrees
    raw = image_to_bytes(make_gradient_image(160, 120), "JPEG", exif=exif)
    loaded = load_and_validate_image(raw)
    assert (loaded.width, loaded.height) == (120, 160)


@pytest.mark.parametrize("bad_hash", ["é" * 64, "xyz", "a" * 63])
def test_malformed_expected_hash_is_rejected(client, bad_hash):
    raw = image_to_bytes(make_gradient_image(40, 40))
    resp = _post(client, "/api/integrity/hash", raw, expected_hash=bad_hash)
    assert resp.status_code == 400
    assert resp.get_json()["code"] == "INVALID_HASH"


def test_long_message_and_browser_newlines(client):
    raw = image_to_bytes(Image.new("RGB", (400, 400)))
    message = "line one\nline two\n" * 40_000  # Over Flask's default 500 KB form limit
    hidden = _post(
        client, "/api/hide", raw, password="test1234", message=message.replace("\n", "\r\n")
    )
    assert hidden.status_code == 200
    stego = base64.b64decode(hidden.get_json()["encoded_image_base64"])
    assert _post(client, "/api/reveal", stego, password="test1234").get_json()["message"] == message


def test_lsb_only_flag_checks_bits_not_values():
    base = np.full((20, 20, 3), 127, dtype=np.uint8)
    lsb, carry = base.copy(), base.copy()
    lsb[0, 0, 0] = 126
    carry[0, 0, 0] = 128  # Delta of 1, but all eight bits flip
    raw = image_to_bytes(Image.fromarray(base))

    def flag(arr):
        result = compare_images(raw, image_to_bytes(Image.fromarray(arr)))
        return result["pixel_comparison"]["lsb_only_modification"]

    assert flag(lsb) is True
    assert flag(carry) is False


def test_long_multibyte_filename_survives():
    packed, _ = wlyr.pack_inner_payload(filename="a" + "é" * 600, file_bytes=b"data")
    assert wlyr.unpack_inner_payload(packed).file_bytes == b"data"


def test_decompression_bomb_is_rejected(monkeypatch):
    monkeypatch.setattr(wlyr, "MAX_INNER_BYTES", 1024)
    with pytest.raises(wlyr.FormatError):
        wlyr.unpack_inner_payload(b"\x01" + zlib.compress(b"\0" * 100_000))
