"""Image format detection, validation, and lossless conversion utilities."""

from __future__ import annotations

import base64
import io
from dataclasses import dataclass

from PIL import Image, UnidentifiedImageError

from config import (
    CONVERT_TO_PNG_FORMATS,
    DEFAULT_OUTPUT_FORMAT,
    LOSSLESS_CARRIER_FORMATS,
    MAX_IMAGE_PIXELS,
    MAX_IMAGE_UPLOAD_BYTES,
    SUPPORTED_UPLOAD_FORMATS,
)
from security.hashing import sha256_bytes
from steganography.capacity import calculate_capacity_bytes, calculate_usable_payload_bytes

Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS

FORMAT_MIME_MAP = {
    "PNG": "image/png",
    "BMP": "image/bmp",
    "TIFF": "image/tiff",
    "JPEG": "image/jpeg",
    "WEBP": "image/webp",
    "GIF": "image/gif",
}

FORMAT_EXT_MAP = {
    "PNG": "png",
    "BMP": "bmp",
    "TIFF": "tiff",
}


class ImageValidationError(Exception):
    """Raised when an uploaded image is invalid, corrupted, or unsupported."""

    def __init__(self, message: str, code: str = "INVALID_IMAGE") -> None:
        super().__init__(message)
        self.code = code


@dataclass
class LoadedImage:
    image: Image.Image
    detected_format: str
    width: int
    height: int
    mode: str
    file_size: int
    has_alpha: bool
    is_animated: bool
    is_lossless_carrier: bool
    requires_conversion: bool
    capacity_bytes: int
    usable_payload_bytes: int
    sha256: str

    def to_metadata_dict(self) -> dict:
        return {
            "format": self.detected_format,
            "width": self.width,
            "height": self.height,
            "mode": self.mode,
            "file_size": self.file_size,
            "has_alpha": self.has_alpha,
            "is_animated": self.is_animated,
            "is_lossless_carrier": self.is_lossless_carrier,
            "requires_conversion": self.requires_conversion,
            "capacity_bytes": self.capacity_bytes,
            "usable_payload_bytes": self.usable_payload_bytes,
            "sha256": self.sha256,
        }


def load_and_validate_image(raw_bytes: bytes) -> LoadedImage:
    """Inspect real file bytes (not filename extension) and validate the image."""
    if not raw_bytes:
        raise ImageValidationError("No image data was uploaded.", code="EMPTY_FILE")

    if len(raw_bytes) > MAX_IMAGE_UPLOAD_BYTES:
        max_mb = MAX_IMAGE_UPLOAD_BYTES // (1024 * 1024)
        raise ImageValidationError(
            f"Image exceeds the maximum allowed upload size of {max_mb} MB.",
            code="FILE_TOO_LARGE",
        )

    # First pass: verify actual binary image structure
    try:
        with Image.open(io.BytesIO(raw_bytes)) as probe:
            detected_format = (probe.format or "").upper()
            probe.verify()
    except Image.DecompressionBombError as exc:
        raise ImageValidationError(
            "Image resolution is too large and exceeds safety limits.",
            code="IMAGE_TOO_LARGE",
        ) from exc
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise ImageValidationError(
            "The uploaded file is not a valid or readable image. "
            "WhisperLayer validates true image content rather than filename extensions.",
            code="INVALID_IMAGE",
        ) from exc

    if detected_format not in SUPPORTED_UPLOAD_FORMATS:
        supported_list = ", ".join(sorted(SUPPORTED_UPLOAD_FORMATS))
        raise ImageValidationError(
            f"Unsupported image format '{detected_format or 'UNKNOWN'}'. "
            f"Supported formats are: {supported_list}.",
            code="UNSUPPORTED_FORMAT",
        )

    # Second pass: load pixel data cleanly
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        is_animated = bool(getattr(img, "is_animated", False) and getattr(img, "n_frames", 1) > 1)
        if is_animated:
            img.seek(0)
        img.load()
    except Exception as exc:
        raise ImageValidationError(
            "Could not decode image pixel data. The image file may be corrupted.",
            code="CORRUPTED_IMAGE",
        ) from exc

    width, height = img.size
    if width <= 0 or height <= 0:
        raise ImageValidationError("Image has invalid dimensions.", code="INVALID_DIMENSIONS")

    if width * height > MAX_IMAGE_PIXELS:
        raise ImageValidationError(
            "Image dimensions exceed the maximum allowed pixel count.",
            code="IMAGE_TOO_LARGE",
        )

    has_alpha = img.mode in ("RGBA", "LA", "PA") or (
        img.mode == "P" and "transparency" in img.info
    )
    is_lossless = detected_format in LOSSLESS_CARRIER_FORMATS
    requires_conversion = detected_format in CONVERT_TO_PNG_FORMATS

    return LoadedImage(
        image=img,
        detected_format=detected_format,
        width=width,
        height=height,
        mode=img.mode,
        file_size=len(raw_bytes),
        has_alpha=has_alpha,
        is_animated=is_animated,
        is_lossless_carrier=is_lossless,
        requires_conversion=requires_conversion,
        capacity_bytes=calculate_capacity_bytes(width, height),
        usable_payload_bytes=calculate_usable_payload_bytes(width, height),
        sha256=sha256_bytes(raw_bytes),
    )


def determine_output_format(
    detected_format: str,
    requested_format: str | None = None,
    has_alpha: bool = False,
    is_animated: bool = False,
) -> tuple[str, bool, str | None]:
    """Choose a safe lossless carrier format and produce a user-facing conversion notice."""
    req = (requested_format or "").strip().upper()
    if req in LOSSLESS_CARRIER_FORMATS:
        target = req
    elif req and req not in LOSSLESS_CARRIER_FORMATS:
        # Never allow lossy output formats
        target = DEFAULT_OUTPUT_FORMAT
    elif detected_format in LOSSLESS_CARRIER_FORMATS:
        target = detected_format
    else:
        target = DEFAULT_OUTPUT_FORMAT

    warnings: list[str] = []
    converted = detected_format != target

    if detected_format in CONVERT_TO_PNG_FORMATS:
        converted = True
        if detected_format == "JPEG":
            warnings.append(
                f"Uploaded JPEG was automatically converted to lossless {target}. "
                "JPEG uses lossy compression that would destroy embedded LSB bits."
            )
        elif detected_format == "WEBP":
            warnings.append(
                f"Uploaded WEBP was automatically converted to lossless {target} "
                "to guarantee lossless pixel preservation (transparency preserved)."
            )
        elif detected_format == "GIF":
            extra = " Only the first frame was used." if is_animated else ""
            warnings.append(
                f"Uploaded GIF was automatically converted to lossless {target} "
                f"because 256-color GIF palettes cannot reliably store RGB LSB payloads.{extra}"
            )
    elif converted:
        warnings.append(f"Carrier image was exported as lossless {target}.")

    if target == "BMP" and has_alpha:
        warnings.append(
            "BMP format does not consistently preserve transparency across viewers; "
            "transparent regions were flattened onto RGB. Choose PNG to keep transparency."
        )

    return target, converted, " ".join(warnings) if warnings else None


def save_lossless_image(image: Image.Image, target_format: str) -> tuple[bytes, str, str]:
    """Serialize an encoded Pillow image losslessly and return (bytes, mime_type, extension)."""
    fmt = target_format.upper()
    if fmt not in LOSSLESS_CARRIER_FORMATS:
        fmt = DEFAULT_OUTPUT_FORMAT

    buf = io.BytesIO()
    out_img = image

    if fmt == "PNG":
        out_img.save(buf, format="PNG", compress_level=6)
    elif fmt == "BMP":
        if out_img.mode == "RGBA":
            out_img = out_img.convert("RGB")
        out_img.save(buf, format="BMP")
    elif fmt == "TIFF":
        # Raw uncompressed or lossless deflate TIFF preserves exact pixel values
        out_img.save(buf, format="TIFF", compression="tiff_adobe_deflate")

    return buf.getvalue(), FORMAT_MIME_MAP[fmt], FORMAT_EXT_MAP[fmt]


def image_to_data_url(image: Image.Image, max_dimension: int | None = None) -> str:
    """Convert a Pillow image to a base64 PNG data URL."""
    img = image
    if max_dimension is not None and max(img.size) > max_dimension:
        img = img.copy()
        img.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)

    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=False)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"
