"""Tests for image validation, format conversion, bit-planes, and SHA-256 comparison."""

from __future__ import annotations

import pytest

from conftest import image_to_bytes, make_gradient_image
from image_tools import (
    ImageValidationError,
    analyze_image_xray,
    compare_images,
    determine_output_format,
    load_and_validate_image,
    save_lossless_image,
)
from steganography import encode_secret


def test_rejects_non_image_file_even_if_renamed():
    fake_png = b"This is plain text pretending to be a PNG file."
    with pytest.raises(ImageValidationError) as exc_info:
        load_and_validate_image(fake_png)
    assert exc_info.value.code == "INVALID_IMAGE"


@pytest.mark.parametrize("fmt", ["PNG", "BMP", "TIFF", "JPEG", "WEBP", "GIF"])
def test_detects_all_supported_formats(fmt):
    img = make_gradient_image(100, 80, mode="RGB")
    raw = image_to_bytes(img, fmt=fmt)
    loaded = load_and_validate_image(raw)
    assert loaded.detected_format == fmt
    assert loaded.width == 100
    assert loaded.height == 80


@pytest.mark.parametrize("lossy_fmt", ["JPEG", "WEBP", "GIF"])
def test_lossy_formats_auto_convert_to_png_with_warning(lossy_fmt):
    target, converted, warning = determine_output_format(lossy_fmt, requested_format=None)
    assert target == "PNG"
    assert converted is True
    assert warning is not None
    assert "PNG" in warning


def test_bitplane_xray_analysis_layers_and_signature():
    img = make_gradient_image(160, 120, mode="RGB")
    res = encode_secret(img, "XRayPass!", message="Inspecting LSB planes in X-Ray")
    stego_bytes, _, _ = save_lossless_image(res.image, "PNG")

    loaded = load_and_validate_image(stego_bytes)
    xray = analyze_image_xray(loaded, bit_plane=0)

    expected_layers = {
        "original",
        "red_channel",
        "green_channel",
        "blue_channel",
        "red_lsb",
        "green_lsb",
        "blue_lsb",
        "combined_lsb",
    }
    assert set(xray["layers"].keys()) == expected_layers
    for url in xray["layers"].values():
        assert url.startswith("data:image/png;base64,")

    sig = xray["statistics"]["whisperlayer_signature"]
    assert sig["detected"] is True
    assert sig["version"] == 1
    assert sig["has_message"] is True


def test_integrity_compare_match_and_lsb_modified():
    img = make_gradient_image(160, 120, mode="RGB")
    orig_bytes = image_to_bytes(img, "PNG")

    # Identical comparison
    same_result = compare_images(orig_bytes, orig_bytes)
    assert same_result["status"] == "MATCH"
    assert same_result["exact_match"] is True
    assert same_result["pixel_comparison"]["changed_pixels"] == 0

    # LSB-encoded comparison
    encoded = encode_secret(img, "HashCheck!", message="Hidden secret alters SHA-256")
    stego_bytes, _, _ = save_lossless_image(encoded.image, "PNG")
    diff_result = compare_images(orig_bytes, stego_bytes)
    assert diff_result["status"] == "MODIFIED"
    assert diff_result["exact_match"] is False
    assert diff_result["pixel_comparison"]["max_channel_delta"] == 1
    assert diff_result["pixel_comparison"]["lsb_only_modification"] is True
