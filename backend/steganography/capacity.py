"""Embedding capacity calculations for 1-bit RGB LSB steganography."""

from __future__ import annotations

from .format import GCM_TAG_SIZE, HEADER_SIZE, INNER_HEADER_STRUCT

# Reserve outer container header + AES-GCM auth tag + inner envelope header + compression byte
OVERHEAD_BYTES = HEADER_SIZE + GCM_TAG_SIZE + INNER_HEADER_STRUCT.size + 1


class CapacityError(Exception):
    """Raised when the carrier image does not have enough pixels for the payload."""


def calculate_capacity_bytes(width: int, height: int) -> int:
    """Return total raw LSB byte capacity using 1 bit per R, G, and B channel."""
    if width <= 0 or height <= 0:
        return 0
    total_bits = width * height * 3
    return total_bits // 8


def calculate_usable_payload_bytes(width: int, height: int) -> int:
    """Return approximate maximum plaintext payload bytes before compression."""
    return max(0, calculate_capacity_bytes(width, height) - OVERHEAD_BYTES)


def validate_capacity(width: int, height: int, packet_bytes: int) -> None:
    """Ensure the image can store packet_bytes using 1-bit RGB LSB embedding."""
    max_bytes = calculate_capacity_bytes(width, height)
    if packet_bytes > max_bytes:
        raise CapacityError(
            f"Secret payload ({packet_bytes:,} bytes encrypted) exceeds this image's "
            f"embedding capacity ({max_bytes:,} bytes for {width}x{height} pixels). "
            f"Please choose a larger image or a smaller message/file."
        )
