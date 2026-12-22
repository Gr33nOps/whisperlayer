"""Binary container and inner payload serialization for WhisperLayer."""

from __future__ import annotations

import struct
import zlib
from dataclasses import dataclass

MAGIC = b"WLYR"
FORMAT_VERSION = 1
KDF_SCRYPT = 1

FLAG_HAS_MESSAGE = 0x01
FLAG_HAS_FILE = 0x02

# Outer header:
#   magic (4s) | version (B) | kdf_id (B) | flags (B) | reserved (B) |
#   salt (16s) | nonce (12s) | ciphertext_len (I)
HEADER_STRUCT = struct.Struct(">4sBBBB16s12sI")
HEADER_SIZE = HEADER_STRUCT.size  # 40 bytes
AAD_PREFIX_SIZE = 36              # Everything in header before ciphertext_len
GCM_TAG_SIZE = 16

# Inner envelope (encrypted inside AES-256-GCM ciphertext):
#   1-byte compression flag (0 = raw, 1 = zlib)
#   followed by:
#     inner_struct: flags (B) | msg_len (I) | filename_len (H) | mime_len (H) | file_len (I)
#     + msg_bytes + filename_bytes + mime_bytes + file_bytes
INNER_HEADER_STRUCT = struct.Struct(">BIHHI")
COMPRESSION_NONE = 0
COMPRESSION_ZLIB = 1
MAX_INNER_BYTES = 64 * 1024 * 1024  # Decompression bomb guard, well above any allowed upload


class FormatError(Exception):
    """Raised when a WhisperLayer container or inner envelope is malformed."""


@dataclass(frozen=True)
class ContainerHeader:
    version: int
    kdf_id: int
    flags: int
    salt: bytes
    nonce: bytes
    ciphertext_len: int
    aad: bytes


@dataclass(frozen=True)
class InnerPayload:
    message: str | None
    filename: str | None
    mime_type: str | None
    file_bytes: bytes | None


def build_aad(version: int, kdf_id: int, flags: int, salt: bytes, nonce: bytes) -> bytes:
    """Build the 36-byte authenticated associated data prefix bound into AES-256-GCM."""
    return struct.pack(">4sBBBB16s12s", MAGIC, version, kdf_id, flags, 0, salt, nonce)


def pack_container(
    *,
    flags: int,
    salt: bytes,
    nonce: bytes,
    ciphertext: bytes,
    version: int = FORMAT_VERSION,
    kdf_id: int = KDF_SCRYPT,
) -> bytes:
    """Serialize outer header + ciphertext into the final byte stream for LSB embedding."""
    header = HEADER_STRUCT.pack(
        MAGIC,
        version,
        kdf_id,
        flags,
        0,
        salt,
        nonce,
        len(ciphertext),
    )
    return header + ciphertext


def unpack_header(header_bytes: bytes) -> ContainerHeader:
    """Parse and validate a 40-byte WhisperLayer container header."""
    if len(header_bytes) < HEADER_SIZE:
        raise FormatError("Image data is too small to contain a WhisperLayer header.")

    magic, version, kdf_id, flags, reserved, salt, nonce, ciphertext_len = (
        HEADER_STRUCT.unpack(header_bytes[:HEADER_SIZE])
    )
    if magic != MAGIC:
        raise FormatError("No WhisperLayer secret detected in this image.")
    if version != FORMAT_VERSION:
        raise FormatError(
            f"Unsupported WhisperLayer format version ({version}). Please update the application."
        )
    if kdf_id != KDF_SCRYPT:
        raise FormatError("Unsupported key derivation algorithm in image header.")
    if reserved != 0:
        raise FormatError("Corrupted WhisperLayer header detected.")
    if ciphertext_len < GCM_TAG_SIZE:
        raise FormatError("Corrupted WhisperLayer payload length detected.")

    return ContainerHeader(
        version=version,
        kdf_id=kdf_id,
        flags=flags,
        salt=salt,
        nonce=nonce,
        ciphertext_len=ciphertext_len,
        aad=header_bytes[:AAD_PREFIX_SIZE],
    )


def _truncate_utf8(text: str, limit: int) -> bytes:
    """Encode to at most limit bytes without splitting a multi-byte character."""
    return text.encode("utf-8")[:limit].decode("utf-8", errors="ignore").encode("utf-8")


def pack_inner_payload(
    message: str | None = None,
    filename: str | None = None,
    mime_type: str | None = None,
    file_bytes: bytes | None = None,
) -> tuple[bytes, int]:
    """Serialize plaintext message and/or file into a compact binary envelope."""
    flags = 0
    msg_bytes = b""
    name_bytes = b""
    mime_bytes = b""
    raw_file = b""

    if message:
        flags |= FLAG_HAS_MESSAGE
        msg_bytes = message.encode("utf-8")

    if file_bytes is not None and len(file_bytes) > 0:
        flags |= FLAG_HAS_FILE
        safe_name = (filename or "secret.bin").replace("\\", "/").split("/")[-1]
        name_bytes = _truncate_utf8(safe_name, 1024)
        mime_bytes = _truncate_utf8(mime_type or "application/octet-stream", 256)
        raw_file = bytes(file_bytes)

    if flags == 0:
        raise FormatError("Provide a secret message, a secret file, or both.")

    body = (
        INNER_HEADER_STRUCT.pack(
            flags,
            len(msg_bytes),
            len(name_bytes),
            len(mime_bytes),
            len(raw_file),
        )
        + msg_bytes
        + name_bytes
        + mime_bytes
        + raw_file
    )

    compressed = zlib.compress(body, level=6)
    if len(compressed) < len(body):
        return bytes([COMPRESSION_ZLIB]) + compressed, flags
    return bytes([COMPRESSION_NONE]) + body, flags


def unpack_inner_payload(data: bytes) -> InnerPayload:
    """Deserialize decrypted plaintext bytes back into message and/or file."""
    if not data:
        raise FormatError("Decrypted payload is empty.")

    compression_flag = data[0]
    body = data[1:]

    if compression_flag == COMPRESSION_ZLIB:
        try:
            inflater = zlib.decompressobj()
            body = inflater.decompress(body, MAX_INNER_BYTES)
        except zlib.error as exc:
            raise FormatError("Decrypted payload decompression failed.") from exc
        if not inflater.eof:
            raise FormatError("Decrypted payload is truncated or too large.")
    elif compression_flag != COMPRESSION_NONE:
        raise FormatError("Unknown compression flag in decrypted payload.")

    if len(body) < INNER_HEADER_STRUCT.size:
        raise FormatError("Malformed inner secret envelope.")

    flags, msg_len, name_len, mime_len, file_len = INNER_HEADER_STRUCT.unpack(
        body[: INNER_HEADER_STRUCT.size]
    )
    offset = INNER_HEADER_STRUCT.size
    expected_total = offset + msg_len + name_len + mime_len + file_len
    if len(body) != expected_total:
        raise FormatError("Inner secret payload length mismatch.")

    msg_slice = body[offset : offset + msg_len]
    offset += msg_len
    name_slice = body[offset : offset + name_len]
    offset += name_len
    mime_slice = body[offset : offset + mime_len]
    offset += mime_len
    file_slice = body[offset : offset + file_len]

    try:
        message = msg_slice.decode("utf-8") if (flags & FLAG_HAS_MESSAGE) else None
    except UnicodeDecodeError as exc:
        raise FormatError("Hidden message is not valid UTF-8.") from exc
    # A damaged label must never block recovery of the file itself
    filename = name_slice.decode("utf-8", errors="replace") if (flags & FLAG_HAS_FILE) else None
    mime_type = mime_slice.decode("utf-8", errors="replace") if (flags & FLAG_HAS_FILE) else None
    file_bytes = file_slice if (flags & FLAG_HAS_FILE) else None

    return InnerPayload(
        message=message,
        filename=filename,
        mime_type=mime_type,
        file_bytes=file_bytes,
    )
