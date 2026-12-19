"""Tests for AES-256-GCM encryption, Scrypt KDF, and SHA-256 hashing."""

from __future__ import annotations

import pytest

from security import (
    DecryptionError,
    EncryptionError,
    NONCE_LENGTH,
    SALT_LENGTH,
    compare_hashes,
    decrypt_bytes,
    encrypt_bytes,
    sha256_bytes,
)


def test_encrypt_decrypt_roundtrip():
    plaintext = b"Top secret WhisperLayer message with binary \x00\xff\x10"
    password = "Correct-Horse-Battery-Staple!"
    aad = b"WLYR-header-metadata"

    blob = encrypt_bytes(plaintext, password, aad=aad)
    assert len(blob.salt) == SALT_LENGTH
    assert len(blob.nonce) == NONCE_LENGTH
    assert blob.ciphertext != plaintext

    recovered = decrypt_bytes(blob.ciphertext, password, blob.salt, blob.nonce, aad=aad)
    assert recovered == plaintext


def test_unique_salt_and_nonce_per_encryption():
    plaintext = b"Same message twice"
    password = "SamePassword123!"

    blob1 = encrypt_bytes(plaintext, password)
    blob2 = encrypt_bytes(plaintext, password)

    assert blob1.salt != blob2.salt
    assert blob1.nonce != blob2.nonce
    assert blob1.ciphertext != blob2.ciphertext


def test_wrong_password_fails_authentication():
    blob = encrypt_bytes(b"Confidential payload", "RightPassword!99", aad=b"aad")
    with pytest.raises(DecryptionError):
        decrypt_bytes(blob.ciphertext, "WrongPassword!99", blob.salt, blob.nonce, aad=b"aad")


def test_tampered_ciphertext_fails_authentication():
    blob = encrypt_bytes(b"Untampered payload", "StrongPass!2026", aad=b"aad")
    tampered = bytearray(blob.ciphertext)
    tampered[0] ^= 0x01

    with pytest.raises(DecryptionError):
        decrypt_bytes(bytes(tampered), "StrongPass!2026", blob.salt, blob.nonce, aad=b"aad")


def test_tampered_aad_fails_authentication():
    blob = encrypt_bytes(b"Bound metadata payload", "StrongPass!2026", aad=b"aad-v1")
    with pytest.raises(DecryptionError):
        decrypt_bytes(blob.ciphertext, "StrongPass!2026", blob.salt, blob.nonce, aad=b"aad-v2")


def test_empty_password_rejected():
    with pytest.raises(EncryptionError):
        encrypt_bytes(b"abc", "")


def test_sha256_and_compare_hashes():
    digest = sha256_bytes(b"whisperlayer")
    assert len(digest) == 64
    assert compare_hashes(digest, digest.upper()) is True
    assert compare_hashes(digest, "0" * 64) is False
    assert compare_hashes("", "") is False
