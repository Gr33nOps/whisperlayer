"""SHA-256 hashing and constant-time integrity comparison."""

from __future__ import annotations

import hashlib
import hmac
import re

_SHA256_HEX = re.compile(r"[0-9a-f]{64}")


def sha256_bytes(data: bytes) -> str:
    """Return the lowercase hexadecimal SHA-256 digest for raw bytes."""
    return hashlib.sha256(data).hexdigest()


def is_sha256_hex(value: str) -> bool:
    """Return True when value is a well-formed SHA-256 hex digest."""
    return _SHA256_HEX.fullmatch(value.strip().lower()) is not None


def compare_hashes(hash_a: str, hash_b: str) -> bool:
    """Safely compare two hex digest strings in constant time."""
    norm_a = hash_a.strip().lower()
    norm_b = hash_b.strip().lower()
    if not norm_a or not norm_b:
        return False
    return hmac.compare_digest(norm_a.encode("utf-8"), norm_b.encode("utf-8"))
