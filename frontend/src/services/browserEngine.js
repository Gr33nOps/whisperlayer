/**
 * Pure in-browser WhisperLayer WLYR v1 cryptographic & LSB steganography engine.
 * 100% binary-compatible with the Python Flask backend (AES-256-GCM + Scrypt N=16384,r=8,p=1 + zlib + RGB LSB).
 * Activates automatically when hosted statically (e.g., Cloudflare Pages / Workers) so secrets never leave the browser.
 */

import { scryptAsync } from '@noble/hashes/scrypt.js';
import { zlibSync, unzlibSync } from 'fflate';

const MAGIC = new Uint8Array([0x57, 0x4c, 0x59, 0x52]); // "WLYR"
const FORMAT_VERSION = 1;
const KDF_SCRYPT = 1;
const FLAG_HAS_MESSAGE = 0x01;
const FLAG_HAS_FILE = 0x02;
const HEADER_SIZE = 40;
const AAD_SIZE = 36;
const GCM_TAG_SIZE = 16;
const INNER_HEADER_SIZE = 13; // B + I + H + H + I
const OVERHEAD_BYTES = HEADER_SIZE + GCM_TAG_SIZE + INNER_HEADER_SIZE + 1;

const LOSSLESS_FORMATS = new Set(['PNG', 'BMP', 'TIFF']);
const CONVERT_FORMATS = new Set(['JPEG', 'WEBP', 'GIF']);
const ALLOWED_SECRET_EXTS = new Set(['.txt', '.pdf']);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function makeError(message, code = 'ERROR', lossyWarning = null) {
  const err = new Error(message);
  err.code = code;
  err.lossyWarning = lossyWarning;
  return err;
}

export function detectImageFormat(bytes) {
  if (!bytes || bytes.length < 12) return null;
  // PNG
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'PNG';
  }
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'JPEG';
  }
  // GIF
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'GIF';
  }
  // BMP
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'BMP';
  }
  // WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'WEBP';
  }
  // TIFF (II*0 or MM0*)
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
  ) {
    return 'TIFF';
  }
  return null;
}

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// ---------- Exact CRC32 & Lossless PNG / BMP Encoders ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(typeStr, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i += 1) out[4 + i] = typeStr.charCodeAt(i);
  out.set(data, 8);
  const checksum = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, checksum, false);
  return out;
}

/**
 * Pure lossless PNG encoder directly from raw RGBA pixels (no canvas alpha premultiplication).
 */
function encodeLosslessPng(rgba, width, height, hasAlpha) {
  const channels = hasAlpha ? 4 : 3;
  const stride = width * channels;
  const raw = new Uint8Array((stride + 1) * height);

  for (let y = 0; y < height; y += 1) {
    const rowOut = y * (stride + 1);
    raw[rowOut] = 0; // Filter type 0 (None)
    for (let x = 0; x < width; x += 1) {
      const src = (y * width + x) * 4;
      const dst = rowOut + 1 + x * channels;
      raw[dst] = rgba[src];
      raw[dst + 1] = rgba[src + 1];
      raw[dst + 2] = rgba[src + 2];
      if (hasAlpha) raw[dst + 3] = rgba[src + 3];
    }
  }

  const compressed = zlibSync(raw, { level: 6 });

  const ihdr = new Uint8Array(13);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, width, false);
  iv.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = hasAlpha ? 6 : 2; // RGBA or RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const cIhdr = makePngChunk('IHDR', ihdr);
  const cIdat = makePngChunk('IDAT', compressed);
  const cIend = makePngChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(sig.length + cIhdr.length + cIdat.length + cIend.length);
  let off = 0;
  out.set(sig, off);
  off += sig.length;
  out.set(cIhdr, off);
  off += cIhdr.length;
  out.set(cIdat, off);
  off += cIdat.length;
  out.set(cIend, off);
  return out;
}

/**
 * Pure lossless 24-bit RGB BMP encoder.
 */
function encodeLosslessBmp(rgba, width, height) {
  const rowBytes = width * 3;
  const pad = (4 - (rowBytes % 4)) % 4;
  const pixelBytes = (rowBytes + pad) * height;
  const fileSize = 54 + pixelBytes;
  const out = new Uint8Array(fileSize);
  const v = new DataView(out.buffer);

  out[0] = 0x42;
  out[1] = 0x4d;
  v.setUint32(2, fileSize, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, width, true);
  v.setInt32(22, height, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, pixelBytes, true);

  let dst = 54;
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = 0; x < width; x += 1) {
      const src = (y * width + x) * 4;
      out[dst++] = rgba[src + 2]; // B
      out[dst++] = rgba[src + 1]; // G
      out[dst++] = rgba[src]; // R
    }
    dst += pad;
  }
  return out;
}

// ---------- Image Decoding via Browser Canvas ----------

async function decodeImageFile(file) {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  if (!rawBytes.length) {
    throw makeError('No image data was uploaded.', 'EMPTY_FILE');
  }
  const detected = detectImageFormat(rawBytes);
  if (!detected) {
    throw makeError(
      'The uploaded file is not a valid or readable image. WhisperLayer validates true image content rather than filename extensions.',
      'INVALID_IMAGE'
    );
  }
  if (detected === 'TIFF') {
    throw makeError(
      'TIFF decoding in browser-only mode is limited by your browser. Convert to PNG/BMP or run the local Python backend for full TIFF support.',
      'UNSUPPORTED_BROWSER_TIFF'
    );
  }

  const blob = new Blob([rawBytes], { type: `image/${detected.toLowerCase()}` });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (!width || !height) {
      throw makeError('Image has invalid dimensions.', 'INVALID_DIMENSIONS');
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw makeError('Canvas is unavailable in this browser.', 'CANVAS_ERROR');
    ctx.drawImage(img, 0, 0);
    const imageData = ctx.getImageData(0, 0, width, height);
    const rgba = imageData.data;

    let hasAlpha = false;
    for (let i = 3; i < rgba.length; i += 4) {
      if (rgba[i] < 255) {
        hasAlpha = true;
        break;
      }
    }

    const capacityBytes = Math.floor((width * height * 3) / 8);
    const usablePayloadBytes = Math.max(0, capacityBytes - OVERHEAD_BYTES);
    const sha256 = await sha256Hex(rawBytes);

    return {
      rawBytes,
      rgba,
      width,
      height,
      detectedFormat: detected,
      hasAlpha,
      isLosslessCarrier: LOSSLESS_FORMATS.has(detected),
      requiresConversion: CONVERT_FORMATS.has(detected),
      capacityBytes,
      usablePayloadBytes,
      sha256,
      previewUrl: makePreviewDataUrl(canvas, 720),
      fullPreviewUrl: makePreviewDataUrl(canvas, 1000),
      metadata: {
        format: detected,
        width,
        height,
        mode: hasAlpha ? 'RGBA' : 'RGB',
        file_size: rawBytes.length,
        has_alpha: hasAlpha,
        is_animated: false,
        is_lossless_carrier: LOSSLESS_FORMATS.has(detected),
        requires_conversion: CONVERT_FORMATS.has(detected),
        capacity_bytes: capacityBytes,
        usable_payload_bytes: usablePayloadBytes,
        sha256,
      },
    };
  } catch (err) {
    if (err.code) throw err;
    throw makeError(
      'Could not decode image pixel data. The image file may be corrupted.',
      'CORRUPTED_IMAGE'
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

function makePreviewDataUrl(sourceCanvas, maxDim) {
  const { width, height } = sourceCanvas;
  if (Math.max(width, height) <= maxDim) {
    return sourceCanvas.toDataURL('image/png');
  }
  const scale = maxDim / Math.max(width, height);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width * scale));
  c.height = Math.max(1, Math.round(height * scale));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sourceCanvas, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

function determineOutput(detectedFormat, requestedFormat, hasAlpha) {
  const req = (requestedFormat || '').trim().toUpperCase();
  let target = 'PNG';
  if (req === 'BMP') target = 'BMP';
  else if (req === 'PNG') target = 'PNG';
  else if (detectedFormat === 'BMP' && !req) target = 'BMP';

  const warnings = [];
  let converted = detectedFormat !== target;

  if (req === 'TIFF') {
    converted = true;
    warnings.push('Browser mode exports lossless PNG instead of TIFF for full browser compatibility.');
  }
  if (CONVERT_FORMATS.has(detectedFormat)) {
    converted = true;
    warnings.push(
      `Uploaded ${detectedFormat} was automatically converted to lossless ${target} so lossy compression cannot destroy embedded LSB bits.`
    );
  }
  if (target === 'BMP' && hasAlpha) {
    warnings.push('BMP flattens transparency onto RGB. Choose PNG to preserve alpha.');
  }

  return {
    targetFormat: target,
    converted,
    conversionWarning: warnings.length ? warnings.join(' ') : null,
  };
}

// ---------- WLYR v1 Binary Serialization & Cryptography ----------

function buildAad(version, kdfId, flags, salt, nonce) {
  const aad = new Uint8Array(AAD_SIZE);
  aad.set(MAGIC, 0);
  aad[4] = version;
  aad[5] = kdfId;
  aad[6] = flags;
  aad[7] = 0;
  aad.set(salt, 8);
  aad.set(nonce, 24);
  return aad;
}

function packInnerPayload(message, filename, mimeType, fileBytes) {
  let flags = 0;
  const msgBytes = message ? textEncoder.encode(message) : new Uint8Array(0);
  if (message) flags |= FLAG_HAS_MESSAGE;

  let nameBytes = new Uint8Array(0);
  let mimeBytes = new Uint8Array(0);
  let rawFile = new Uint8Array(0);
  if (fileBytes && fileBytes.length > 0) {
    flags |= FLAG_HAS_FILE;
    const safeName = (filename || 'secret.bin').replace(/\\/g, '/').split('/').pop();
    nameBytes = textEncoder.encode(safeName).subarray(0, 1024);
    mimeBytes = textEncoder.encode(mimeType || 'application/octet-stream').subarray(0, 256);
    rawFile = fileBytes;
  }
  if (flags === 0) throw makeError('Enter a secret message or attach a file.', 'EMPTY_SECRET');

  const body = new Uint8Array(
    INNER_HEADER_SIZE + msgBytes.length + nameBytes.length + mimeBytes.length + rawFile.length
  );
  const v = new DataView(body.buffer);
  v.setUint8(0, flags);
  v.setUint32(1, msgBytes.length, false);
  v.setUint16(5, nameBytes.length, false);
  v.setUint16(7, mimeBytes.length, false);
  v.setUint32(9, rawFile.length, false);

  let off = INNER_HEADER_SIZE;
  body.set(msgBytes, off);
  off += msgBytes.length;
  body.set(nameBytes, off);
  off += nameBytes.length;
  body.set(mimeBytes, off);
  off += mimeBytes.length;
  body.set(rawFile, off);

  const compressed = zlibSync(body, { level: 6 });
  if (compressed.length < body.length) {
    const out = new Uint8Array(1 + compressed.length);
    out[0] = 1;
    out.set(compressed, 1);
    return { innerBytes: out, flags };
  }
  const out = new Uint8Array(1 + body.length);
  out[0] = 0;
  out.set(body, 1);
  return { innerBytes: out, flags };
}

function unpackInnerPayload(data) {
  if (!data || !data.length) throw makeError('Decrypted payload is empty.', 'CORRUPTED_PAYLOAD');
  const compFlag = data[0];
  let body = data.subarray(1);
  if (compFlag === 1) {
    try {
      body = unzlibSync(body);
    } catch {
      throw makeError('Decrypted payload decompression failed.', 'CORRUPTED_PAYLOAD');
    }
  } else if (compFlag !== 0) {
    throw makeError('Unknown compression flag in decrypted payload.', 'CORRUPTED_PAYLOAD');
  }

  if (body.length < INNER_HEADER_SIZE) {
    throw makeError('Malformed inner secret envelope.', 'CORRUPTED_PAYLOAD');
  }
  const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
  const flags = v.getUint8(0);
  const msgLen = v.getUint32(1, false);
  const nameLen = v.getUint16(5, false);
  const mimeLen = v.getUint16(7, false);
  const fileLen = v.getUint32(9, false);

  if (body.length !== INNER_HEADER_SIZE + msgLen + nameLen + mimeLen + fileLen) {
    throw makeError('Inner secret payload length mismatch.', 'CORRUPTED_PAYLOAD');
  }

  let off = INNER_HEADER_SIZE;
  const msgSlice = body.subarray(off, off + msgLen);
  off += msgLen;
  const nameSlice = body.subarray(off, off + nameLen);
  off += nameLen;
  const mimeSlice = body.subarray(off, off + mimeLen);
  off += mimeLen;
  const fileSlice = body.subarray(off, off + fileLen);

  return {
    hasMessage: Boolean(flags & FLAG_HAS_MESSAGE),
    hasFile: Boolean(flags & FLAG_HAS_FILE),
    message: flags & FLAG_HAS_MESSAGE ? textDecoder.decode(msgSlice) : null,
    filename: flags & FLAG_HAS_FILE ? textDecoder.decode(nameSlice) : null,
    mimeType: flags & FLAG_HAS_FILE ? textDecoder.decode(mimeSlice) : null,
    fileBytes: flags & FLAG_HAS_FILE ? new Uint8Array(fileSlice) : null,
  };
}

async function deriveAesKey(password, salt) {
  const rawKey = await scryptAsync(textEncoder.encode(password), salt, {
    N: 16384,
    r: 8,
    p: 1,
    dkLen: 32,
  });
  return crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

function readLsbBytes(rgba, byteCount, byteOffset = 0) {
  const out = new Uint8Array(byteCount);
  const bitStart = byteOffset * 8;
  const totalChannels = (rgba.length / 4) * 3;
  if (bitStart + byteCount * 8 > totalChannels) {
    throw makeError('Truncated hidden payload.', 'TRUNCATED_PAYLOAD');
  }

  for (let b = 0; b < byteCount; b += 1) {
    let val = 0;
    for (let k = 0; k < 8; k += 1) {
      const bitIdx = bitStart + b * 8 + k;
      const pixelIdx = Math.floor(bitIdx / 3);
      const ch = bitIdx % 3;
      const bit = rgba[pixelIdx * 4 + ch] & 1;
      val = (val << 1) | bit;
    }
    out[b] = val;
  }
  return out;
}

function parseHeader(headerBytes) {
  if (headerBytes.length < HEADER_SIZE) return null;
  for (let i = 0; i < 4; i += 1) {
    if (headerBytes[i] !== MAGIC[i]) return null;
  }
  const version = headerBytes[4];
  const kdfId = headerBytes[5];
  const flags = headerBytes[6];
  const reserved = headerBytes[7];
  if (version !== FORMAT_VERSION || kdfId !== KDF_SCRYPT || reserved !== 0) return null;
  const salt = headerBytes.slice(8, 24);
  const nonce = headerBytes.slice(24, 36);
  const v = new DataView(headerBytes.buffer, headerBytes.byteOffset, headerBytes.byteLength);
  const ciphertextLen = v.getUint32(36, false);
  if (ciphertextLen < GCM_TAG_SIZE) return null;
  return {
    version,
    kdfId,
    flags,
    salt,
    nonce,
    ciphertextLen,
    aad: headerBytes.slice(0, AAD_SIZE),
  };
}

function shannonEntropy(bytes) {
  if (!bytes.length) return 0;
  const counts = new Uint32Array(256);
  for (let i = 0; i < bytes.length; i += 1) counts[bytes[i]] += 1;
  let h = 0;
  for (let i = 0; i < 256; i += 1) {
    if (counts[i] > 0) {
      const p = counts[i] / bytes.length;
      h -= p * Math.log2(p);
    }
  }
  return Number(h.toFixed(3));
}

function sanitizeStem(name) {
  const stem = (name || 'image').replace(/\.[^.]+$/, '');
  const clean = stem.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return (clean || 'image').slice(0, 48);
}

// ---------- Exported Operations Matching Backend REST Contract ----------

export async function browserInspectImage(file) {
  const loaded = await decodeImageFile(file);
  const { targetFormat, converted, conversionWarning } = determineOutput(
    loaded.detectedFormat,
    null,
    loaded.hasAlpha
  );
  return {
    ok: true,
    metadata: loaded.metadata,
    recommended_output_format: targetFormat,
    will_convert: converted,
    conversion_warning: conversionWarning,
    preview_url: loaded.previewUrl,
  };
}

export async function browserHideSecret({ image, password, message, secretFile, outputFormat = 'PNG' }) {
  if (!password || password.length < 4) {
    throw makeError('Password must be at least 4 characters long.', 'WEAK_PASSWORD');
  }

  let fileBytes = null;
  let secretName = null;
  let secretMime = null;

  if (secretFile) {
    const ext = (secretFile.name.match(/\.[^.]+$/)?.[0] || '').toLowerCase();
    if (!ALLOWED_SECRET_EXTS.has(ext)) {
      throw makeError(`Unsupported attachment type '${ext}'. Supported: .txt, .pdf.`, 'UNSUPPORTED_SECRET_FILE');
    }
    fileBytes = new Uint8Array(await secretFile.arrayBuffer());
    if (!fileBytes.length) throw makeError('Attached secret file is empty.', 'EMPTY_SECRET_FILE');
    if (fileBytes.length > 5 * 1024 * 1024) {
      throw makeError('Attached secret file exceeds 5 MB.', 'SECRET_FILE_TOO_LARGE');
    }
    secretName = secretFile.name;
    secretMime = secretFile.type || (ext === '.pdf' ? 'application/pdf' : 'text/plain');
  }

  const msgVal = message && message.length > 0 ? message : null;
  if (!msgVal && !fileBytes) {
    throw makeError('Enter a secret message, attach a TXT/PDF file, or both.', 'EMPTY_SECRET');
  }

  const loaded = await decodeImageFile(image);
  const { targetFormat, converted, conversionWarning } = determineOutput(
    loaded.detectedFormat,
    outputFormat,
    loaded.hasAlpha
  );

  const { innerBytes, flags } = packInnerPayload(msgVal, secretName, secretMime, fileBytes);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const aad = buildAad(FORMAT_VERSION, KDF_SCRYPT, flags, salt, nonce);

  const key = await deriveAesKey(password, salt);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: aad },
    key,
    innerBytes
  );
  const ciphertext = new Uint8Array(cipherBuf);

  const packet = new Uint8Array(HEADER_SIZE + ciphertext.length);
  packet.set(aad, 0);
  new DataView(packet.buffer).setUint32(36, ciphertext.length, false);
  packet.set(ciphertext, HEADER_SIZE);

  if (packet.length > loaded.capacityBytes) {
    throw makeError(
      `Secret payload (${packet.length.toLocaleString()} B encrypted) exceeds this image's capacity (${loaded.capacityBytes.toLocaleString()} B). Choose a larger image.`,
      'INSUFFICIENT_CAPACITY'
    );
  }

  // Embed into RGB LSBs only (alpha untouched, remaining pixels untouched)
  const outRgba = new Uint8ClampedArray(loaded.rgba);
  const totalBits = packet.length * 8;
  for (let bitIdx = 0; bitIdx < totalBits; bitIdx += 1) {
    const byteVal = packet[bitIdx >> 3];
    const bit = (byteVal >> (7 - (bitIdx & 7))) & 1;
    const pixelIdx = Math.floor(bitIdx / 3);
    const ch = bitIdx % 3;
    outRgba[pixelIdx * 4 + ch] = (outRgba[pixelIdx * 4 + ch] & 0xfe) | bit;
  }

  const encodedBytes =
    targetFormat === 'BMP'
      ? encodeLosslessBmp(outRgba, loaded.width, loaded.height)
      : encodeLosslessPng(outRgba, loaded.width, loaded.height, loaded.hasAlpha);

  const encodedMime = targetFormat === 'BMP' ? 'image/bmp' : 'image/png';
  const encodedExt = targetFormat === 'BMP' ? 'bmp' : 'png';
  const encodedHash = await sha256Hex(encodedBytes);
  const outFilename = `whisperlayer_${sanitizeStem(image.name)}.${encodedExt}`;

  // Build crisp preview URL
  const prevCanvas = document.createElement('canvas');
  prevCanvas.width = loaded.width;
  prevCanvas.height = loaded.height;
  prevCanvas.getContext('2d').putImageData(new ImageData(outRgba, loaded.width, loaded.height), 0, 0);
  const encodedPreviewUrl = makePreviewDataUrl(prevCanvas, 720);

  const plaintextLen = (msgVal ? textEncoder.encode(msgVal).length : 0) + (fileBytes ? fileBytes.length : 0);

  return {
    ok: true,
    encoded_filename: outFilename,
    encoded_mime_type: encodedMime,
    encoded_image_base64: bytesToBase64(encodedBytes),
    encoded_preview_url: encodedPreviewUrl,
    original_preview_url: loaded.previewUrl,
    converted,
    conversion_warning: conversionWarning,
    original_metadata: loaded.metadata,
    encoded_metadata: {
      format: targetFormat,
      width: loaded.width,
      height: loaded.height,
      mode: targetFormat === 'BMP' ? 'RGB' : loaded.metadata.mode,
      file_size: encodedBytes.length,
      sha256: encodedHash,
    },
    embedding_stats: {
      plaintext_bytes: plaintextLen,
      encrypted_packet_bytes: packet.length,
      capacity_bytes: loaded.capacityBytes,
      pixels_modified: Math.ceil(totalBits / 3),
      total_pixels: loaded.width * loaded.height,
      utilization_percent: Number(((packet.length / loaded.capacityBytes) * 100).toFixed(2)),
      preserved_alpha: targetFormat !== 'BMP' && loaded.hasAlpha,
      cipher: 'AES-256-GCM',
      kdf: 'Scrypt (N=16384, r=8, p=1)',
    },
  };
}

export async function browserRevealSecret({ image, password }) {
  if (!password) throw makeError('Enter the decryption password.', 'MISSING_PASSWORD');
  const loaded = await decodeImageFile(image);

  const lossyWarn = !loaded.isLosslessCarrier
    ? `This image is in ${loaded.detectedFormat} format. Lossy compression alters pixel LSBs and destroys hidden WhisperLayer data.`
    : null;

  if (loaded.capacityBytes < HEADER_SIZE) {
    throw makeError('This image is too small to hold a WhisperLayer secret.', 'NO_SECRET_FOUND', lossyWarn);
  }

  const headerBytes = readLsbBytes(loaded.rgba, HEADER_SIZE, 0);
  const header = parseHeader(headerBytes);
  if (!header) {
    throw makeError(
      'No WhisperLayer hidden data was found in this image. If it originally contained a secret, lossy recompression or resizing may have destroyed the LSB bits.',
      'NO_SECRET_FOUND',
      lossyWarn
    );
  }

  if (HEADER_SIZE + header.ciphertextLen > loaded.capacityBytes) {
    throw makeError(
      'A WhisperLayer signature was detected, but the payload appears truncated or corrupted.',
      'CORRUPTED_PAYLOAD',
      lossyWarn
    );
  }

  const ciphertext = readLsbBytes(loaded.rgba, header.ciphertextLen, HEADER_SIZE);
  let plaintext;
  try {
    const key = await deriveAesKey(password, header.salt);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: header.nonce, additionalData: header.aad },
      key,
      ciphertext
    );
    plaintext = new Uint8Array(plainBuf);
  } catch {
    throw makeError(
      'Incorrect password or modified image data. AES-256-GCM authentication failed — double-check your password and use the unedited carrier image.',
      'WRONG_PASSWORD_OR_TAMPERED',
      lossyWarn
    );
  }

  const inner = unpackInnerPayload(plaintext);
  let filePayload = null;
  if (inner.hasFile && inner.fileBytes) {
    let textPreview = null;
    if ((inner.filename || '').toLowerCase().endsWith('.txt')) {
      try {
        textPreview = new TextDecoder('utf-8', { fatal: true }).decode(inner.fileBytes).slice(0, 4000);
      } catch {
        textPreview = null;
      }
    }
    filePayload = {
      filename: inner.filename || 'recovered_file.bin',
      mime_type: inner.mimeType || 'application/octet-stream',
      size: inner.fileBytes.length,
      content_base64: bytesToBase64(inner.fileBytes),
      text_preview: textPreview,
    };
  }

  return {
    ok: true,
    verified: true,
    cipher: 'AES-256-GCM',
    kdf: 'Scrypt',
    format_version: header.version,
    container_bytes: HEADER_SIZE + header.ciphertextLen,
    has_message: inner.hasMessage,
    message: inner.message,
    has_file: inner.hasFile,
    file: filePayload,
    carrier_metadata: loaded.metadata,
    preview_url: loaded.previewUrl,
  };
}

export async function browserAnalyzeXRay({ image, bitPlane = 0 }) {
  const loaded = await decodeImageFile(image);
  const bit = Math.max(0, Math.min(7, Number(bitPlane) || 0));
  const mask = 1 << bit;
  const rgba = loaded.rgba;
  const pxCount = loaded.width * loaded.height;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i] & mask) r1 += 1;
    if (rgba[i + 1] & mask) g1 += 1;
    if (rgba[i + 2] & mask) b1 += 1;
  }

  const sampleBytes = Math.min(8192, loaded.capacityBytes);
  const lsbPacked = readLsbBytes(rgba, sampleBytes, 0);
  const entropy = shannonEntropy(lsbPacked);

  let signature = { detected: false };
  if (loaded.capacityBytes >= HEADER_SIZE) {
    const hBytes = readLsbBytes(rgba, HEADER_SIZE, 0);
    const parsed = parseHeader(hBytes);
    if (parsed && HEADER_SIZE + parsed.ciphertextLen <= loaded.capacityBytes) {
      signature = {
        detected: true,
        version: parsed.version,
        has_message: Boolean(parsed.flags & FLAG_HAS_MESSAGE),
        has_file: Boolean(parsed.flags & FLAG_HAS_FILE),
        encrypted_payload_bytes: parsed.ciphertextLen,
        total_container_bytes: HEADER_SIZE + parsed.ciphertextLen,
      };
    }
  }

  return {
    ok: true,
    bit_plane: bit,
    metadata: loaded.metadata,
    layers: { original: loaded.fullPreviewUrl },
    statistics: {
      red_ones_percent: Number(((r1 / pxCount) * 100).toFixed(2)),
      green_ones_percent: Number(((g1 / pxCount) * 100).toFixed(2)),
      blue_ones_percent: Number(((b1 / pxCount) * 100).toFixed(2)),
      lsb_byte_entropy: entropy,
      header_region_entropy: shannonEntropy(lsbPacked.subarray(0, Math.min(4096, lsbPacked.length))),
      whisperlayer_signature: signature,
    },
  };
}

export async function browserHashImage({ image, expectedHash = '' }) {
  const loaded = await decodeImageFile(image);
  let verification = null;
  const exp = expectedHash.trim().toLowerCase();
  if (exp) {
    const exact = exp === loaded.sha256;
    verification = {
      expected_hash: exp,
      actual_hash: loaded.sha256,
      status: exact ? 'MATCH' : 'MODIFIED',
      exact_match: exact,
      explanation: exact
        ? 'The uploaded image matches the expected SHA-256 fingerprint exactly.'
        : 'The SHA-256 fingerprint does not match. Even a single altered pixel or LSB changes the digest completely.',
    };
  }
  return {
    ok: true,
    metadata: loaded.metadata,
    preview_url: loaded.previewUrl,
    verification,
  };
}

export async function browserCompareImages({ originalImage, comparisonImage }) {
  const a = await decodeImageFile(originalImage);
  const b = await decodeImageFile(comparisonImage);
  const exactMatch = a.sha256 === b.sha256;

  let pixelComparison = { same_dimensions: false };
  if (a.width === b.width && a.height === b.height) {
    const totalPixels = a.width * a.height;
    let changedPixels = 0;
    let maxDelta = 0;
    let sqSum = 0;
    for (let i = 0; i < a.rgba.length; i += 4) {
      let diff = false;
      for (let c = 0; c < 3; c += 1) {
        const d = Math.abs(a.rgba[i + c] - b.rgba[i + c]);
        if (d > 0) diff = true;
        if (d > maxDelta) maxDelta = d;
        sqSum += d * d;
      }
      if (diff) changedPixels += 1;
    }
    const mse = sqSum / (totalPixels * 3);
    const psnr = mse > 0 ? Number((10 * Math.log10((255 * 255) / mse)).toFixed(2)) : null;

    pixelComparison = {
      same_dimensions: true,
      changed_pixels: changedPixels,
      total_pixels: totalPixels,
      changed_pixels_percent: Number(((changedPixels / totalPixels) * 100).toFixed(4)),
      max_channel_delta: maxDelta,
      psnr_db: psnr,
      lsb_only_modification: !exactMatch && changedPixels > 0 && maxDelta === 1,
    };
  }

  let explanation;
  if (exactMatch) {
    explanation = 'Both files produce the exact same SHA-256 digest and are bit-for-bit identical.';
  } else if (pixelComparison.lsb_only_modification) {
    explanation = `SHA-256 hashes differ, yet pixel values shift by at most ±1 per RGB channel (PSNR ${pixelComparison.psnr_db} dB) — the exact signature of LSB steganography.`;
  } else if (pixelComparison.same_dimensions && pixelComparison.changed_pixels === 0) {
    explanation = 'SHA-256 hashes differ even though RGB pixels match (container metadata or compression changed).';
  } else {
    explanation = 'SHA-256 hashes do not match. The two files differ in content, compression, or dimensions.';
  }

  return {
    ok: true,
    status: exactMatch ? 'MATCH' : 'MODIFIED',
    exact_match: exactMatch,
    explanation,
    original: a.metadata,
    comparison: b.metadata,
    pixel_comparison: pixelComparison,
    original_preview_url: a.previewUrl,
    comparison_preview_url: b.previewUrl,
  };
}
