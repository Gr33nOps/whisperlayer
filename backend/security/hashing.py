"""SHA-256 hashing and constant-time integrity comparison."""

from __future__ import annotations

import hashlib
import hmac


def sha256_bytes(data: bytes) -> str:
    """Return the lowercase hexadecimal SHA-256 digest for raw bytes."""
    return hashlib.sha256(data).hexdigest()


def compare_hashes(hash_a: str, hash_b: str) -> bool:
    """Safely compare two hex digest strings in constant time."""
    norm_a = hash_a.strip().lower()
    norm_b = hash_b.strip().lower()
    if not norm_a or not norm_b:
        return False
    return hmac.compare_digest(norm_a, norm_b)
