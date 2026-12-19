"""Pytest configuration and image fixture helpers for WhisperLayer tests."""

from __future__ import annotations

import io
import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def make_gradient_image(width: int = 240, height: int = 180, mode: str = "RGB") -> Image.Image:
    """Create a deterministic synthetic image with smooth gradients and texture."""
    y, x = np.mgrid[0:height, 0:width]
    r = ((x * 255) // max(1, width - 1)).astype(np.uint8)
    g = ((y * 255) // max(1, height - 1)).astype(np.uint8)
    b = (((x + y) * 127) // max(1, width + height - 2)).astype(np.uint8)

    if mode == "RGBA":
        a = np.where((x < width // 3) & (y < height // 3), 0, 255).astype(np.uint8)
        arr = np.stack([r, g, b, a], axis=-1)
        return Image.fromarray(arr)

    arr = np.stack([r, g, b], axis=-1)
    return Image.fromarray(arr)


def image_to_bytes(image: Image.Image, fmt: str = "PNG", **save_kwargs) -> bytes:
    buf = io.BytesIO()
    img = image
    if fmt.upper() == "JPEG" and img.mode == "RGBA":
        img = img.convert("RGB")
    img.save(buf, format=fmt, **save_kwargs)
    return buf.getvalue()


@pytest.fixture
def sample_rgb_image() -> Image.Image:
    return make_gradient_image(240, 180, mode="RGB")


@pytest.fixture
def sample_rgba_image() -> Image.Image:
    return make_gradient_image(200, 160, mode="RGBA")
