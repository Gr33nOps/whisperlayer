"""Bit-plane visualization, channel decomposition, and image comparison for Image X-Ray & Integrity."""

from __future__ import annotations

import math

import numpy as np
from PIL import Image

from security.hashing import compare_hashes
from steganography.decoder import inspect_carrier_header

from .processing import LoadedImage, image_to_data_url, load_and_validate_image

VALID_LAYERS = {
    "original",
    "red_channel",
    "green_channel",
    "blue_channel",
    "red_lsb",
    "green_lsb",
    "blue_lsb",
    "combined_lsb",
}


def _to_rgb_array(image: Image.Image) -> np.ndarray:
    """Return an (H, W, 3) uint8 RGB NumPy array."""
    if image.mode == "RGBA":
        return np.array(image, dtype=np.uint8)[:, :, :3]
    return np.array(image.convert("RGB"), dtype=np.uint8)


def _shannon_entropy_bytes(data: np.ndarray) -> float:
    """Compute Shannon entropy (0..8 bits/byte) of a 1D uint8 byte array."""
    if data.size == 0:
        return 0.0
    counts = np.bincount(data, minlength=256)
    probs = counts[counts > 0] / float(data.size)
    return float(-np.sum(probs * np.log2(probs)))


def generate_bitplane_layer(
    image: Image.Image,
    layer: str,
    bit_plane: int = 0,
) -> Image.Image:
    """Render one of the 8 X-Ray visual layers at the specified bit plane (0=LSB .. 7=MSB)."""
    if layer not in VALID_LAYERS:
        raise ValueError(f"Unsupported layer '{layer}'.")

    bit = max(0, min(7, int(bit_plane)))
    rgb = _to_rgb_array(image)
    zeros = np.zeros_like(rgb[:, :, 0], dtype=np.uint8)

    if layer == "original":
        return image.convert("RGBA") if image.mode == "RGBA" else image.convert("RGB")

    if layer == "red_channel":
        out = np.stack([rgb[:, :, 0], zeros, zeros], axis=-1)
        return Image.fromarray(out)

    if layer == "green_channel":
        out = np.stack([zeros, rgb[:, :, 1], zeros], axis=-1)
        return Image.fromarray(out)

    if layer == "blue_channel":
        out = np.stack([zeros, zeros, rgb[:, :, 2]], axis=-1)
        return Image.fromarray(out)

    if layer == "red_lsb":
        plane = ((rgb[:, :, 0] >> bit) & np.uint8(1)) * np.uint8(255)
        out = np.stack([plane, (plane // 6).astype(np.uint8), (plane // 5).astype(np.uint8)], axis=-1)
        return Image.fromarray(out)

    if layer == "green_lsb":
        plane = ((rgb[:, :, 1] >> bit) & np.uint8(1)) * np.uint8(255)
        out = np.stack([(plane // 7).astype(np.uint8), plane, (plane // 4).astype(np.uint8)], axis=-1)
        return Image.fromarray(out)

    if layer == "blue_lsb":
        plane = ((rgb[:, :, 2] >> bit) & np.uint8(1)) * np.uint8(255)
        out = np.stack([(plane // 5).astype(np.uint8), (plane // 3).astype(np.uint8), plane], axis=-1)
        return Image.fromarray(out)

    # combined_lsb: 3-channel RGB bit-plane composite (StegOnline style)
    r_plane = ((rgb[:, :, 0] >> bit) & np.uint8(1)) * np.uint8(255)
    g_plane = ((rgb[:, :, 1] >> bit) & np.uint8(1)) * np.uint8(255)
    b_plane = ((rgb[:, :, 2] >> bit) & np.uint8(1)) * np.uint8(255)
    out = np.stack([r_plane, g_plane, b_plane], axis=-1)
    return Image.fromarray(out)


def analyze_image_xray(
    loaded: LoadedImage,
    bit_plane: int = 0,
    max_preview_dim: int = 1000,
    include_all_layers: bool = True,
) -> dict:
    """Compute X-Ray visualization layers plus statistical LSB telemetry."""
    bit = max(0, min(7, int(bit_plane)))
    img = loaded.image

    # Compute exact statistical metrics on full-resolution pixels
    rgb = _to_rgb_array(img)
    r_lsb = (rgb[:, :, 0] >> bit) & np.uint8(1)
    g_lsb = (rgb[:, :, 1] >> bit) & np.uint8(1)
    b_lsb = (rgb[:, :, 2] >> bit) & np.uint8(1)

    r_ones = round(float(np.mean(r_lsb)) * 100.0, 2)
    g_ones = round(float(np.mean(g_lsb)) * 100.0, 2)
    b_ones = round(float(np.mean(b_lsb)) * 100.0, 2)

    # Pack the selected bit plane across the full image to gauge its randomness
    flat_bits = (rgb.reshape(-1) >> bit) & np.uint8(1)
    usable_bits = (flat_bits.size // 8) * 8
    packed_lsb = np.packbits(flat_bits[:usable_bits])
    overall_entropy = round(_shannon_entropy_bytes(packed_lsb), 3)
    head_slice = packed_lsb[: min(4096, packed_lsb.size)]
    head_entropy = round(_shannon_entropy_bytes(head_slice), 3)

    # Check if a WhisperLayer header is present in bit plane 0
    header_info = inspect_carrier_header(img)

    # Generate layers (downscale cleanly for huge images while preserving exact bit-plane pattern via NEAREST)
    render_img = img
    if max(img.size) > max_preview_dim:
        scale = max_preview_dim / float(max(img.size))
        new_size = (max(1, int(round(img.width * scale))), max(1, int(round(img.height * scale))))
        render_img = img.resize(new_size, Image.Resampling.NEAREST)

    layer_names = (
        (
            "original",
            "red_channel",
            "green_channel",
            "blue_channel",
            "red_lsb",
            "green_lsb",
            "blue_lsb",
            "combined_lsb",
        )
        if include_all_layers
        else ("original",)
    )

    layers = {}
    for layer_name in layer_names:
        layer_img = generate_bitplane_layer(render_img, layer_name, bit_plane=bit)
        layers[layer_name] = image_to_data_url(layer_img)

    return {
        "bit_plane": bit,
        "metadata": loaded.to_metadata_dict(),
        "preview_dimensions": {"width": render_img.width, "height": render_img.height},
        "layers": layers,
        "statistics": {
            "red_ones_percent": r_ones,
            "green_ones_percent": g_ones,
            "blue_ones_percent": b_ones,
            "lsb_byte_entropy": overall_entropy,
            "header_region_entropy": head_entropy,
            "whisperlayer_signature": header_info,
        },
    }


def compare_images(raw_a: bytes, raw_b: bytes) -> dict:
    """Compare two image files by SHA-256 digest and pixel-level differences."""
    img_a = load_and_validate_image(raw_a)
    img_b = load_and_validate_image(raw_b)

    exact_match = compare_hashes(img_a.sha256, img_b.sha256)

    pixel_diff = None
    if img_a.width == img_b.width and img_a.height == img_b.height:
        arr_a = _to_rgb_array(img_a.image).astype(np.int16)
        arr_b = _to_rgb_array(img_b.image).astype(np.int16)
        delta = np.abs(arr_a - arr_b)
        max_delta = int(delta.max()) if delta.size else 0
        # 127 -> 128 is a delta of 1 but flips all 8 bits, so compare bits rather than values
        only_lsb = bool(np.all((arr_a ^ arr_b) <= 1))
        changed_channels = int(np.count_nonzero(delta))
        changed_pixels = int(np.count_nonzero(np.any(delta > 0, axis=-1)))
        total_pixels = img_a.width * img_a.height
        diff_pct = round((changed_pixels / total_pixels) * 100.0, 4) if total_pixels else 0.0
        mean_abs_delta = round(float(np.mean(delta)), 5) if delta.size else 0.0

        # PSNR calculation for educational quality metric
        mse = float(np.mean(delta.astype(np.float64) ** 2))
        psnr = round(10.0 * math.log10((255.0**2) / mse), 2) if mse > 0 else None

        pixel_diff = {
            "same_dimensions": True,
            "changed_pixels": changed_pixels,
            "total_pixels": total_pixels,
            "changed_pixels_percent": diff_pct,
            "changed_channels": changed_channels,
            "max_channel_delta": max_delta,
            "mean_abs_delta": mean_abs_delta,
            "psnr_db": psnr,
            "lsb_only_modification": (not exact_match) and changed_pixels > 0 and only_lsb,
        }
    else:
        pixel_diff = {
            "same_dimensions": False,
        }

    if exact_match:
        explanation = (
            "Both files produce the exact same SHA-256 cryptographic digest. "
            "They are bit-for-bit identical — not a single byte has been altered."
        )
    elif pixel_diff and pixel_diff.get("lsb_only_modification"):
        explanation = (
            "The SHA-256 hashes do NOT match, meaning the file was modified. "
            "Interestingly, pixel differences are at most ±1 per RGB channel (PSNR "
            f"{pixel_diff['psnr_db']} dB) — a classic signature of LSB steganography "
            "that is invisible to the human eye yet instantly caught by SHA-256."
        )
    elif pixel_diff and pixel_diff.get("same_dimensions") and pixel_diff.get("changed_pixels") == 0:
        explanation = (
            "The SHA-256 hashes differ, even though all visible RGB pixels match. "
            "This happens when metadata, transparency, or lossless compression settings change."
        )
    else:
        explanation = (
            "The SHA-256 hashes do NOT match. The two files differ in content, compression, "
            "or dimensions, indicating modification or re-encoding."
        )

    return {
        "status": "MATCH" if exact_match else "MODIFIED",
        "exact_match": exact_match,
        "explanation": explanation,
        "original": img_a.to_metadata_dict(),
        "comparison": img_b.to_metadata_dict(),
        "pixel_comparison": pixel_diff,
    }
