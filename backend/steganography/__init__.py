"""WhisperLayer LSB Steganography package."""

from .capacity import (
    CapacityError,
    calculate_capacity_bytes,
    calculate_usable_payload_bytes,
    validate_capacity,
)
from .decoder import DecodedSecret, DecodingError, decode_secret, inspect_carrier_header
from .encoder import EncodeResult, EncodingError, encode_secret
from .format import (
    FLAG_HAS_FILE,
    FLAG_HAS_MESSAGE,
    FORMAT_VERSION,
    HEADER_SIZE,
    KDF_SCRYPT,
    MAGIC,
)

__all__ = [
    "CapacityError",
    "DecodedSecret",
    "DecodingError",
    "EncodeResult",
    "EncodingError",
    "FLAG_HAS_FILE",
    "FLAG_HAS_MESSAGE",
    "FORMAT_VERSION",
    "HEADER_SIZE",
    "KDF_SCRYPT",
    "MAGIC",
    "calculate_capacity_bytes",
    "calculate_usable_payload_bytes",
    "decode_secret",
    "encode_secret",
    "inspect_carrier_header",
    "validate_capacity",
]
