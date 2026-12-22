"""WhisperLayer Flask API Server."""

from __future__ import annotations

import base64
import os
import re
from pathlib import Path

from flask import Flask, jsonify, request
from flask_cors import CORS

from config import (
    ALLOWED_SECRET_FILE_EXTENSIONS,
    MAX_IMAGE_UPLOAD_BYTES,
    MAX_SECRET_FILE_BYTES,
    MIN_PASSWORD_LENGTH,
)
from image_tools import (
    ImageValidationError,
    analyze_image_xray,
    compare_images,
    determine_output_format,
    image_to_data_url,
    load_and_validate_image,
    save_lossless_image,
)
from security import compare_hashes, is_sha256_hex, sha256_bytes
from steganography import (
    CapacityError,
    DecodingError,
    EncodingError,
    decode_secret,
    encode_secret,
)
from steganography.format import FormatError


def _sanitize_stem(filename: str | None) -> str:
    stem = Path(filename or "image").stem
    cleaned = re.sub(r"[^A-Za-z0-9_-]+", "_", stem).strip("_")
    return (cleaned or "image")[:48]


def _error_response(message: str, code: str = "ERROR", status: int = 400, extra: dict | None = None):
    payload = {"ok": False, "error": message, "code": code}
    if extra:
        payload.update(extra)
    return jsonify(payload), status


def create_app() -> Flask:
    app = Flask(__name__)
    # Allow carrier image + optional attachment + form overhead
    app.config["MAX_CONTENT_LENGTH"] = MAX_IMAGE_UPLOAD_BYTES + MAX_SECRET_FILE_BYTES + (2 * 1024 * 1024)
    # Flask caps form fields at 500 KB by default, which would reject long secret messages
    app.config["MAX_FORM_MEMORY_SIZE"] = app.config["MAX_CONTENT_LENGTH"]
    CORS(app, resources={r"/api/*": {"origins": "*"}})

    @app.errorhandler(413)
    def handle_too_large(_err):
        max_mb = MAX_IMAGE_UPLOAD_BYTES // (1024 * 1024)
        return _error_response(
            f"Uploaded files exceed the maximum allowed limit ({max_mb} MB for images).",
            code="PAYLOAD_TOO_LARGE",
            status=413,
        )

    @app.errorhandler(500)
    def handle_internal_error(_err):
        return _error_response(
            "An unexpected server error occurred while processing your request.",
            code="INTERNAL_ERROR",
            status=500,
        )

    @app.get("/api/health")
    def health():
        return jsonify(
            {
                "ok": True,
                "service": "WhisperLayer",
                "tagline": "Hide secrets. Reveal nothing.",
                "version": "1.0.0",
            }
        )

    @app.post("/api/inspect")
    def inspect_image():
        file = request.files.get("image")
        if not file:
            return _error_response("Please upload an image file.", code="MISSING_IMAGE")

        raw = file.read()
        try:
            loaded = load_and_validate_image(raw)
        except ImageValidationError as exc:
            return _error_response(str(exc), code=exc.code)

        target_fmt, converted, warning = determine_output_format(
            loaded.detected_format,
            requested_format=None,
            has_alpha=loaded.has_alpha,
            is_animated=loaded.is_animated,
        )

        return jsonify(
            {
                "ok": True,
                "metadata": loaded.to_metadata_dict(),
                "recommended_output_format": target_fmt,
                "will_convert": converted,
                "conversion_warning": warning,
                "preview_url": image_to_data_url(loaded.image, max_dimension=1000),
            }
        )

    @app.post("/api/hide")
    def hide_secret():
        image_file = request.files.get("image")
        if not image_file:
            return _error_response("Please upload a carrier image first.", code="MISSING_IMAGE")

        password = request.form.get("password", "")
        if len(password) < MIN_PASSWORD_LENGTH:
            return _error_response(
                f"Password must be at least {MIN_PASSWORD_LENGTH} characters long.",
                code="WEAK_PASSWORD",
            )

        # Browsers rewrite newlines to CRLF inside multipart fields; restore what was typed
        message = request.form.get("message", "").replace("\r\n", "\n") or None

        secret_file = request.files.get("secret_file")
        secret_filename = None
        secret_mime = None
        secret_bytes = None

        if secret_file and secret_file.filename:
            ext = Path(secret_file.filename).suffix.lower()
            if ext not in ALLOWED_SECRET_FILE_EXTENSIONS:
                allowed = ", ".join(sorted(ALLOWED_SECRET_FILE_EXTENSIONS))
                return _error_response(
                    f"Unsupported attachment type '{ext or 'none'}'. Currently supported secret files: {allowed}.",
                    code="UNSUPPORTED_SECRET_FILE",
                )
            secret_bytes = secret_file.read()
            if len(secret_bytes) == 0:
                return _error_response("The attached secret file is empty.", code="EMPTY_SECRET_FILE")
            if len(secret_bytes) > MAX_SECRET_FILE_BYTES:
                max_mb = MAX_SECRET_FILE_BYTES // (1024 * 1024)
                return _error_response(
                    f"Attached secret file exceeds the maximum limit of {max_mb} MB.",
                    code="SECRET_FILE_TOO_LARGE",
                )
            secret_filename = Path(secret_file.filename).name
            secret_mime = secret_file.mimetype or (
                "application/pdf" if ext == ".pdf" else "text/plain"
            )

        if not message and not secret_bytes:
            return _error_response(
                "Enter a secret message, attach a TXT/PDF file, or provide both.",
                code="EMPTY_SECRET",
            )

        raw_image = image_file.read()
        try:
            loaded = load_and_validate_image(raw_image)
        except ImageValidationError as exc:
            return _error_response(str(exc), code=exc.code)

        requested_output = request.form.get("output_format") or "PNG"
        target_format, converted, conversion_warning = determine_output_format(
            loaded.detected_format,
            requested_format=requested_output,
            has_alpha=loaded.has_alpha,
            is_animated=loaded.is_animated,
        )

        try:
            result = encode_secret(
                loaded.image,
                password,
                message=message,
                filename=secret_filename,
                mime_type=secret_mime,
                file_bytes=secret_bytes,
            )
        except CapacityError as exc:
            return _error_response(
                str(exc),
                code="INSUFFICIENT_CAPACITY",
                extra={"capacity_bytes": loaded.capacity_bytes},
            )
        except (EncodingError, FormatError) as exc:
            return _error_response(str(exc), code="ENCODING_ERROR")

        encoded_bytes, encoded_mime, encoded_ext = save_lossless_image(
            result.image, target_format
        )
        encoded_hash = sha256_bytes(encoded_bytes)
        out_filename = f"whisperlayer_{_sanitize_stem(image_file.filename)}.{encoded_ext}"

        return jsonify(
            {
                "ok": True,
                "encoded_filename": out_filename,
                "encoded_mime_type": encoded_mime,
                "encoded_image_base64": base64.b64encode(encoded_bytes).decode("ascii"),
                "encoded_preview_url": image_to_data_url(result.image, max_dimension=720),
                "original_preview_url": image_to_data_url(loaded.image, max_dimension=720),
                "converted": converted,
                "conversion_warning": conversion_warning,
                "original_metadata": loaded.to_metadata_dict(),
                "encoded_metadata": {
                    "format": target_format,
                    "width": result.image.width,
                    "height": result.image.height,
                    "mode": result.image.mode,
                    "file_size": len(encoded_bytes),
                    "sha256": encoded_hash,
                },
                "embedding_stats": {
                    "plaintext_bytes": result.plaintext_bytes,
                    "encrypted_packet_bytes": result.packet_bytes,
                    "capacity_bytes": result.capacity_bytes,
                    "pixels_modified": result.pixels_modified,
                    "total_pixels": result.total_pixels,
                    "utilization_percent": result.utilization_percent,
                    "preserved_alpha": result.preserved_alpha,
                    "cipher": "AES-256-GCM",
                    "kdf": "Scrypt (N=16384, r=8, p=1)",
                },
            }
        )

    @app.post("/api/reveal")
    def reveal_secret():
        image_file = request.files.get("image")
        if not image_file:
            return _error_response("Please upload an encoded image.", code="MISSING_IMAGE")

        password = request.form.get("password", "")
        if not password:
            return _error_response("Please enter the decryption password.", code="MISSING_PASSWORD")

        raw_image = image_file.read()
        try:
            loaded = load_and_validate_image(raw_image)
        except ImageValidationError as exc:
            return _error_response(str(exc), code=exc.code)

        try:
            decoded = decode_secret(loaded.image, password)
        except DecodingError as exc:
            extra = {}
            if not loaded.is_lossless_carrier:
                extra["lossy_warning"] = (
                    f"This image is in {loaded.detected_format} format. Lossy compression or "
                    "palette re-encoding (such as JPEG, lossy WEBP, or GIF) alters pixel LSBs "
                    "and permanently destroys hidden WhisperLayer data. Always transfer the "
                    "original PNG, BMP, or lossless TIFF file without re-compression."
                )
            return _error_response(str(exc), code=exc.code, status=400, extra=extra)

        file_payload = None
        if decoded.has_file and decoded.file_bytes is not None:
            text_preview = None
            if (decoded.filename or "").lower().endswith(".txt"):
                try:
                    text_preview = decoded.file_bytes.decode("utf-8")[:4000]
                except UnicodeDecodeError:
                    text_preview = None

            file_payload = {
                "filename": decoded.filename or "recovered_file.bin",
                "mime_type": decoded.mime_type or "application/octet-stream",
                "size": len(decoded.file_bytes),
                "content_base64": base64.b64encode(decoded.file_bytes).decode("ascii"),
                "text_preview": text_preview,
            }

        return jsonify(
            {
                "ok": True,
                "verified": True,
                "cipher": "AES-256-GCM",
                "kdf": "Scrypt",
                "format_version": decoded.version,
                "container_bytes": decoded.packet_bytes,
                "has_message": decoded.has_message,
                "message": decoded.message,
                "has_file": decoded.has_file,
                "file": file_payload,
                "carrier_metadata": loaded.to_metadata_dict(),
                "preview_url": image_to_data_url(loaded.image, max_dimension=900),
            }
        )

    @app.post("/api/xray")
    def xray_image():
        image_file = request.files.get("image")
        if not image_file:
            return _error_response("Please upload an image to inspect.", code="MISSING_IMAGE")

        bit_plane_raw = request.form.get("bit_plane", "0")
        try:
            bit_plane = int(bit_plane_raw)
            if not (0 <= bit_plane <= 7):
                raise ValueError()
        except ValueError:
            return _error_response("Bit plane must be an integer between 0 and 7.", code="INVALID_BIT_PLANE")

        raw_image = image_file.read()
        try:
            loaded = load_and_validate_image(raw_image)
        except ImageValidationError as exc:
            return _error_response(str(exc), code=exc.code)

        include_all = (request.form.get("mode") or "full").strip().lower() != "minimal"
        analysis = analyze_image_xray(
            loaded,
            bit_plane=bit_plane,
            include_all_layers=include_all,
        )
        return jsonify({"ok": True, **analysis})

    @app.post("/api/integrity/hash")
    def integrity_hash():
        image_file = request.files.get("image")
        if not image_file:
            return _error_response("Please upload an image to hash.", code="MISSING_IMAGE")

        expected_hash = (request.form.get("expected_hash") or "").strip()
        if expected_hash and not is_sha256_hex(expected_hash):
            return _error_response(
                "The expected hash must be a 64-character hexadecimal SHA-256 digest.",
                code="INVALID_HASH",
            )

        raw_image = image_file.read()
        try:
            loaded = load_and_validate_image(raw_image)
        except ImageValidationError as exc:
            return _error_response(str(exc), code=exc.code)

        verification = None
        if expected_hash:
            is_match = compare_hashes(loaded.sha256, expected_hash)
            verification = {
                "expected_hash": expected_hash.lower(),
                "actual_hash": loaded.sha256,
                "status": "MATCH" if is_match else "MODIFIED",
                "exact_match": is_match,
                "explanation": (
                    "The uploaded image matches the expected SHA-256 fingerprint exactly. "
                    "The file is authentic and unmodified."
                    if is_match
                    else "The SHA-256 fingerprint does NOT match the expected hash. "
                    "Even a single changed pixel, hidden bit, or re-saved header changes the digest completely."
                ),
            }

        return jsonify(
            {
                "ok": True,
                "metadata": loaded.to_metadata_dict(),
                "preview_url": image_to_data_url(loaded.image, max_dimension=800),
                "verification": verification,
            }
        )

    @app.post("/api/integrity/compare")
    def integrity_compare():
        orig_file = request.files.get("original_image")
        comp_file = request.files.get("comparison_image")
        if not orig_file or not comp_file:
            return _error_response(
                "Please upload both the original image and the comparison image.",
                code="MISSING_IMAGES",
            )

        raw_a = orig_file.read()
        raw_b = comp_file.read()
        try:
            result = compare_images(raw_a, raw_b)
            loaded_a = load_and_validate_image(raw_a)
            loaded_b = load_and_validate_image(raw_b)
        except ImageValidationError as exc:
            return _error_response(str(exc), code=exc.code)

        return jsonify(
            {
                "ok": True,
                **result,
                "original_preview_url": image_to_data_url(loaded_a.image, max_dimension=700),
                "comparison_preview_url": image_to_data_url(loaded_b.image, max_dimension=700),
            }
        )

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    host = os.environ.get("HOST", "127.0.0.1")
    app.run(host=host, port=port, debug=os.environ.get("FLASK_DEBUG", "0") == "1")
