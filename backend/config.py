"""Configuration constants for the WhisperLayer backend."""

MAX_IMAGE_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB
MAX_SECRET_FILE_BYTES = 5 * 1024 * 1024    # 5 MB
MAX_IMAGE_PIXELS = 40_000_000              # 40 MP decompression bomb guard

# Lossless carrier formats that safely preserve LSB pixel data
LOSSLESS_CARRIER_FORMATS = {"PNG", "BMP", "TIFF"}

# All accepted image upload formats (lossy/animated formats convert to PNG when hiding)
SUPPORTED_UPLOAD_FORMATS = {"PNG", "BMP", "TIFF", "JPEG", "WEBP", "GIF"}

# Formats that require automatic lossless conversion before LSB embedding
CONVERT_TO_PNG_FORMATS = {"JPEG", "WEBP", "GIF"}

DEFAULT_OUTPUT_FORMAT = "PNG"

# Allowed secret attachment extensions
ALLOWED_SECRET_FILE_EXTENSIONS = {".txt", ".pdf"}

# Minimum password length recommended/enforced
MIN_PASSWORD_LENGTH = 4
