"""End-to-end Flask API tests for WhisperLayer."""

from __future__ import annotations

import base64
import io

import pytest

from app import create_app
from conftest import image_to_bytes, make_gradient_image


@pytest.fixture
def client():
    app = create_app()
    app.config["TESTING"] = True
    with app.test_client() as test_client:
        yield test_client


def test_health_endpoint(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["ok"] is True
    assert data["service"] == "WhisperLayer"


def test_jpeg_upload_auto_converts_and_roundtrips_via_api(client):
    jpg_bytes = image_to_bytes(make_gradient_image(220, 160, "RGB"), "JPEG", quality=92)

    # 1. Inspect JPEG
    inspect_resp = client.post(
        "/api/inspect",
        data={"image": (io.BytesIO(jpg_bytes), "photo.jpg")},
        content_type="multipart/form-data",
    )
    assert inspect_resp.status_code == 200
    inspected = inspect_resp.get_json()
    assert inspected["metadata"]["format"] == "JPEG"
    assert inspected["will_convert"] is True
    assert inspected["conversion_warning"] is not None

    # 2. Hide secret + TXT attachment inside uploaded JPEG -> outputs PNG
    hide_resp = client.post(
        "/api/hide",
        data={
            "image": (io.BytesIO(jpg_bytes), "photo.jpg"),
            "password": "ApiTestPassword!2026",
            "message": "Hidden via WhisperLayer REST API",
            "secret_file": (io.BytesIO(b"secret attachment contents"), "memo.txt"),
            "output_format": "PNG",
        },
        content_type="multipart/form-data",
    )
    assert hide_resp.status_code == 200
    hidden = hide_resp.get_json()
    assert hidden["ok"] is True
    assert hidden["converted"] is True
    assert hidden["encoded_metadata"]["format"] == "PNG"
    assert hidden["encoded_filename"].endswith(".png")

    encoded_png_bytes = base64.b64decode(hidden["encoded_image_base64"])

    # 3. Reveal with wrong password -> clean error
    bad_reveal = client.post(
        "/api/reveal",
        data={
            "image": (io.BytesIO(encoded_png_bytes), hidden["encoded_filename"]),
            "password": "WrongPassword!",
        },
        content_type="multipart/form-data",
    )
    assert bad_reveal.status_code == 400
    assert bad_reveal.get_json()["code"] == "WRONG_PASSWORD_OR_TAMPERED"

    # 4. Reveal with correct password -> exact recovery
    good_reveal = client.post(
        "/api/reveal",
        data={
            "image": (io.BytesIO(encoded_png_bytes), hidden["encoded_filename"]),
            "password": "ApiTestPassword!2026",
        },
        content_type="multipart/form-data",
    )
    assert good_reveal.status_code == 200
    revealed = good_reveal.get_json()
    assert revealed["verified"] is True
    assert revealed["message"] == "Hidden via WhisperLayer REST API"
    assert revealed["file"]["filename"] == "memo.txt"
    assert base64.b64decode(revealed["file"]["content_base64"]) == b"secret attachment contents"


def test_reveal_lossy_jpeg_returns_lossy_warning(client):
    jpg_bytes = image_to_bytes(make_gradient_image(140, 120, "RGB"), "JPEG")
    resp = client.post(
        "/api/reveal",
        data={
            "image": (io.BytesIO(jpg_bytes), "recompressed.jpg"),
            "password": "SomePassword",
        },
        content_type="multipart/form-data",
    )
    assert resp.status_code == 400
    body = resp.get_json()
    assert body["code"] == "NO_SECRET_FOUND"
    assert "lossy_warning" in body


def test_xray_and_integrity_endpoints(client):
    png_bytes = image_to_bytes(make_gradient_image(140, 100, "RGB"), "PNG")

    xray_resp = client.post(
        "/api/xray",
        data={"image": (io.BytesIO(png_bytes), "sample.png"), "bit_plane": "0"},
        content_type="multipart/form-data",
    )
    assert xray_resp.status_code == 200
    assert "combined_lsb" in xray_resp.get_json()["layers"]

    hash_resp = client.post(
        "/api/integrity/hash",
        data={"image": (io.BytesIO(png_bytes), "sample.png")},
        content_type="multipart/form-data",
    )
    assert hash_resp.status_code == 200
    digest = hash_resp.get_json()["metadata"]["sha256"]

    verify_resp = client.post(
        "/api/integrity/hash",
        data={"image": (io.BytesIO(png_bytes), "sample.png"), "expected_hash": digest},
        content_type="multipart/form-data",
    )
    assert verify_resp.status_code == 200
    assert verify_resp.get_json()["verification"]["status"] == "MATCH"

    cmp_resp = client.post(
        "/api/integrity/compare",
        data={
            "original_image": (io.BytesIO(png_bytes), "a.png"),
            "comparison_image": (io.BytesIO(png_bytes), "b.png"),
        },
        content_type="multipart/form-data",
    )
    assert cmp_resp.status_code == 200
    assert cmp_resp.get_json()["status"] == "MATCH"


def test_api_rejects_corrupted_image_and_bad_attachment_and_overflow(client):
    # 1. Text renamed as .png must be rejected by binary signature check
    fake_resp = client.post(
        "/api/inspect",
        data={"image": (io.BytesIO(b"not a real png"), "fake.png")},
        content_type="multipart/form-data",
    )
    assert fake_resp.status_code == 400
    assert fake_resp.get_json()["code"] == "INVALID_IMAGE"

    # 2. Unsupported attachment extension (.exe) rejected cleanly
    png_bytes = image_to_bytes(make_gradient_image(120, 120, "RGB"), "PNG")
    bad_att = client.post(
        "/api/hide",
        data={
            "image": (io.BytesIO(png_bytes), "cover.png"),
            "password": "ValidPassword123",
            "secret_file": (io.BytesIO(b"MZ..."), "payload.exe"),
        },
        content_type="multipart/form-data",
    )
    assert bad_att.status_code == 400
    assert bad_att.get_json()["code"] == "UNSUPPORTED_SECRET_FILE"

    # 3. Capacity overflow rejected cleanly
    tiny_png = image_to_bytes(make_gradient_image(16, 16, "RGB"), "PNG")  # 96 bytes raw capacity
    incompressible = bytes((i * 73 + 19) % 256 for i in range(400))
    overflow = client.post(
        "/api/hide",
        data={
            "image": (io.BytesIO(tiny_png), "tiny.png"),
            "password": "ValidPassword123",
            "secret_file": (io.BytesIO(incompressible), "large.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert overflow.status_code == 400
    assert overflow.get_json()["code"] == "INSUFFICIENT_CAPACITY"


@pytest.mark.parametrize("out_fmt", ["BMP", "TIFF"])
def test_api_bmp_and_tiff_carrier_roundtrip(client, out_fmt):
    png_bytes = image_to_bytes(make_gradient_image(160, 120, "RGB"), "PNG")
    hide_resp = client.post(
        "/api/hide",
        data={
            "image": (io.BytesIO(png_bytes), "source.png"),
            "password": "CarrierPass!2026",
            "message": f"Lossless {out_fmt} test",
            "output_format": out_fmt,
        },
        content_type="multipart/form-data",
    )
    assert hide_resp.status_code == 200
    hidden = hide_resp.get_json()
    assert hidden["encoded_metadata"]["format"] == out_fmt

    encoded_raw = base64.b64decode(hidden["encoded_image_base64"])
    reveal_resp = client.post(
        "/api/reveal",
        data={
            "image": (io.BytesIO(encoded_raw), hidden["encoded_filename"]),
            "password": "CarrierPass!2026",
        },
        content_type="multipart/form-data",
    )
    assert reveal_resp.status_code == 200
    assert reveal_resp.get_json()["message"] == f"Lossless {out_fmt} test"

