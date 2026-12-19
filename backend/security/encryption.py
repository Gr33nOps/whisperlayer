"""Authenticated encryption (AES-256-GCM) and key derivation (Scrypt) for WhisperLayer."""

from __future__ import annotations

import os
from dataclasses import dataclass

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

SALT_LENGTH = 16
NONCE_LENGTH = 12
KEY_LENGTH = 32  # 256-bit AES key

# Scrypt parameters: N=16384, r=8, p=1 (~16 MiB RAM, safe within OpenSSL's 32 MiB default maxmem)
SCRYPT_N = 2**14
SCRYPT_R = 8
SCRYPT_P = 1


class EncryptionError(Exception):
    """Raised when encryption fails due to invalid inputs."""


class DecryptionError(Exception):
    """Raised when authentication fails (wrong password or tampered ciphertext)."""


@dataclass(frozen=True)
class EncryptedBlob:
    salt: bytes
    nonce: bytes
    ciphertext: bytes


def derive_key(password: str, salt: bytes) -> bytes:
    """Derive a 256-bit symmetric key from a password and random salt using Scrypt."""
    if not isinstance(password, str) or not password:
        raise EncryptionError("Password must be a non-empty string.")
    if not isinstance(salt, (bytes, bytearray)) or len(salt) != SALT_LENGTH:
        raise EncryptionError(f"Salt must be exactly {SALT_LENGTH} bytes.")

    kdf = Scrypt(
        salt=bytes(salt),
        length=KEY_LENGTH,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
    )
    return kdf.derive(password.encode("utf-8"))


def encrypt_bytes(
    plaintext: bytes,
    password: str,
    aad: bytes = b"",
    *,
    salt: bytes | None = None,
    nonce: bytes | None = None,
) -> EncryptedBlob:
    """Encrypt raw bytes using AES-256-GCM with a Scrypt-derived key."""
    if not isinstance(plaintext, (bytes, bytearray)):
        raise EncryptionError("Plaintext must be bytes.")
    if not password:
        raise EncryptionError("A password is required to encrypt the secret.")

    actual_salt = os.urandom(SALT_LENGTH) if salt is None else bytes(salt)
    actual_nonce = os.urandom(NONCE_LENGTH) if nonce is None else bytes(nonce)

    if len(actual_salt) != SALT_LENGTH:
        raise EncryptionError(f"Salt must be {SALT_LENGTH} bytes.")
    if len(actual_nonce) != NONCE_LENGTH:
        raise EncryptionError(f"Nonce must be {NONCE_LENGTH} bytes.")

    key = derive_key(password, actual_salt)
    aesgcm = AESGCM(key)
    ciphertext = aesgcm.encrypt(actual_nonce, bytes(plaintext), aad or None)
    return EncryptedBlob(salt=actual_salt, nonce=actual_nonce, ciphertext=ciphertext)


def decrypt_bytes(
    ciphertext: bytes,
    password: str,
    salt: bytes,
    nonce: bytes,
    aad: bytes = b"",
) -> bytes:
    """Decrypt and authenticate AES-256-GCM ciphertext using a Scrypt-derived key."""
    if not password:
        raise DecryptionError("Password is required to decrypt the secret.")
    if len(salt) != SALT_LENGTH or len(nonce) != NONCE_LENGTH:
        raise DecryptionError("Invalid cryptographic header parameters.")

    try:
        key = derive_key(password, salt)
        aesgcm = AESGCM(key)
        return aesgcm.decrypt(nonce, ciphertext, aad or None)
    except InvalidTag as exc:
        raise DecryptionError(
            "Authentication failed. The password is incorrect or the image data was modified."
        ) from exc
    except Exception as exc:
        raise DecryptionError(
            "Could not decrypt hidden payload. The image may be corrupted."
        ) from exc
