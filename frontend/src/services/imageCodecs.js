/**
 * DOM-free lossless PNG / BMP codecs.
 *
 * Carriers must never be read through a <canvas>: canvas storage is alpha-premultiplied, which
 * rewrites the RGB values (and therefore the hidden LSBs) of every non-opaque pixel.
 */

import { unzlibSync, zlibSync } from 'fflate';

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

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function makePngChunk(typeStr, data) {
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
export function encodeLosslessPng(rgba, width, height, hasAlpha, colorChunks = []) {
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

  const parts = [
    sig,
    cIhdr,
    ...colorChunks.map(({ type, data }) => makePngChunk(type, data)),
    cIdat,
    cIend,
  ];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let off = 0;
  for (const part of parts) {
    out.set(part, off);
    off += part.length;
  }
  return out;
}

/**
 * Pure lossless 24-bit RGB BMP encoder.
 */
export function encodeLosslessBmp(rgba, width, height) {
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

// ---------- Exact PNG / BMP Decoders ----------

const PNG_CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const PNG_DEPTHS = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
const COLOR_CHUNKS = new Set(['iCCP', 'sRGB', 'gAMA', 'cHRM']);
const ADAM7 = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
];

function unfilterRow(filter, row, prev, bpp) {
  const n = row.length;
  if (filter === 0) return;
  if (filter === 1) {
    for (let i = bpp; i < n; i += 1) row[i] += row[i - bpp];
  } else if (filter === 2) {
    if (prev) for (let i = 0; i < n; i += 1) row[i] += prev[i];
  } else if (filter === 3) {
    for (let i = 0; i < n; i += 1) {
      const left = i >= bpp ? row[i - bpp] : 0;
      row[i] += (left + (prev ? prev[i] : 0)) >> 1;
    }
  } else if (filter === 4) {
    for (let i = 0; i < n; i += 1) {
      const left = i >= bpp ? row[i - bpp] : 0;
      const up = prev ? prev[i] : 0;
      const upLeft = prev && i >= bpp ? prev[i - bpp] : 0;
      const p = left + up - upLeft;
      const pa = Math.abs(p - left);
      const pb = Math.abs(p - up);
      const pc = Math.abs(p - upLeft);
      row[i] += pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
    }
  } else {
    throw new Error('Invalid PNG filter.');
  }
}

/** Read only the dimensions, so oversized images can be rejected before they are inflated. */
export function readPngSize(bytes) {
  if (bytes.length < 24) throw new Error('Truncated PNG.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16, false), height: view.getUint32(20, false) };
}

/**
 * Decode any standard PNG into exact, non-premultiplied 8-bit RGBA.
 * 16-bit samples keep their high byte, matching the Python engine.
 */
export function decodePng(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let ihdr = null;
  let palette = null;
  let trns = null;
  let ended = false;
  const idat = [];
  const colorChunks = [];

  for (let pos = 8; pos + 12 <= bytes.length && !ended; ) {
    const length = view.getUint32(pos, false);
    const end = pos + 8 + length;
    if (end + 4 > bytes.length) throw new Error('Truncated PNG chunk.');
    const type = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8));
    const data = bytes.subarray(pos + 8, end);
    const critical = (bytes[pos + 4] & 0x20) === 0;
    if (critical && crc32(bytes.subarray(pos + 4, end)) !== view.getUint32(end, false)) {
      throw new Error('PNG checksum mismatch.');
    }
    if (type === 'IHDR') ihdr = data;
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') ended = true;
    else if (COLOR_CHUNKS.has(type)) colorChunks.push({ type, data: data.slice() });
    pos = end + 4;
  }
  if (!ihdr || ihdr.length !== 13 || !idat.length) throw new Error('Incomplete PNG.');

  const { width, height } = readPngSize(bytes);
  const depth = ihdr[8];
  const colorType = ihdr[9];
  const interlace = ihdr[12];
  if (!width || !height || !PNG_DEPTHS[colorType]?.includes(depth) || interlace > 1) {
    throw new Error('Unsupported PNG header.');
  }
  if (colorType === 3 && !palette) throw new Error('PNG palette is missing.');

  const channels = PNG_CHANNELS[colorType];
  const bitsPerPixel = channels * depth;
  const bpp = Math.max(1, bitsPerPixel >> 3);
  const passes = (interlace ? ADAM7 : [[0, 0, 1, 1]])
    .map(([x0, y0, dx, dy]) => ({
      x0,
      y0,
      dx,
      dy,
      w: Math.ceil((width - x0) / dx),
      h: Math.ceil((height - y0) / dy),
    }))
    .filter((pass) => pass.w > 0 && pass.h > 0);
  const rowBytes = (w) => Math.ceil((w * bitsPerPixel) / 8);
  const expected = passes.reduce((sum, pass) => sum + (rowBytes(pass.w) + 1) * pass.h, 0);

  const packed = new Uint8Array(idat.reduce((sum, part) => sum + part.length, 0));
  let packedOff = 0;
  for (const part of idat) {
    packed.set(part, packedOff);
    packedOff += part.length;
  }
  // A fixed-size output buffer also stops decompression bombs.
  const raw = unzlibSync(packed, { out: new Uint8Array(expected) });
  if (raw.length < expected) throw new Error('Truncated PNG pixel data.');

  const rgba = new Uint8ClampedArray(width * height * 4);
  const step = depth === 16 ? 2 : 1;
  const maxSample = (1 << Math.min(depth, 8)) - 1;
  const key =
    trns && (colorType === 0 || colorType === 2)
      ? Array.from({ length: channels }, (_, i) => (trns[i * 2] << 8) | trns[i * 2 + 1])
      : null;

  let off = 0;
  for (const { x0, y0, dx, dy, w, h } of passes) {
    const stride = rowBytes(w);
    let prev = null;
    for (let y = 0; y < h; y += 1) {
      const row = raw.subarray(off + 1, off + 1 + stride);
      unfilterRow(raw[off], row, prev, bpp);
      off += stride + 1;
      prev = row;

      for (let x = 0; x < w; x += 1) {
        const dst = ((y0 + y * dy) * width + x0 + x * dx) * 4;
        if (depth < 8) {
          const bit = x * depth;
          const sample = (row[bit >> 3] >> (8 - depth - (bit & 7))) & maxSample;
          if (colorType === 3) {
            rgba[dst] = palette[sample * 3];
            rgba[dst + 1] = palette[sample * 3 + 1];
            rgba[dst + 2] = palette[sample * 3 + 2];
            rgba[dst + 3] = trns?.[sample] ?? 255;
          } else {
            const gray = (sample * 255) / maxSample;
            rgba[dst] = gray;
            rgba[dst + 1] = gray;
            rgba[dst + 2] = gray;
            rgba[dst + 3] = key && key[0] === sample ? 0 : 255;
          }
          continue;
        }

        const src = x * channels * step;
        if (colorType === 3) {
          const index = row[src];
          rgba[dst] = palette[index * 3];
          rgba[dst + 1] = palette[index * 3 + 1];
          rgba[dst + 2] = palette[index * 3 + 2];
          rgba[dst + 3] = trns?.[index] ?? 255;
          continue;
        }
        const isColor = colorType === 2 || colorType === 6;
        rgba[dst] = row[src];
        rgba[dst + 1] = isColor ? row[src + step] : row[src];
        rgba[dst + 2] = isColor ? row[src + 2 * step] : row[src];
        if (colorType === 4) rgba[dst + 3] = row[src + step];
        else if (colorType === 6) rgba[dst + 3] = row[src + 3 * step];
        else {
          let transparent = key !== null;
          for (let c = 0; transparent && c < channels; c += 1) {
            const i = src + c * step;
            transparent = key[c] === (step === 2 ? (row[i] << 8) | row[i + 1] : row[i]);
          }
          rgba[dst + 3] = transparent ? 0 : 255;
        }
      }
    }
  }

  // Grayscale ICC profiles are invalid on the RGB output we re-encode.
  const isRgb = colorType !== 0 && colorType !== 4;
  return { width, height, rgba, colorChunks: isRgb ? colorChunks : [] };
}

/** Decode uncompressed 24-bit BMP exactly; returns null for other variants. */
export function decodeBmp24(bytes) {
  if (bytes.length < 54) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint32(14, true) < 40 || v.getUint16(28, true) !== 24 || v.getUint32(30, true) !== 0) {
    return null;
  }
  const dataOffset = v.getUint32(10, true);
  const width = v.getInt32(18, true);
  const signedHeight = v.getInt32(22, true);
  const height = Math.abs(signedHeight);
  if (width <= 0 || height === 0) return null;
  const stride = (width * 3 + 3) & ~3;
  if (dataOffset + stride * height > bytes.length) throw new Error('Truncated BMP pixel data.');

  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    let src = dataOffset + (signedHeight > 0 ? height - 1 - y : y) * stride;
    for (let x = 0, dst = y * width * 4; x < width; x += 1, dst += 4, src += 3) {
      rgba[dst] = bytes[src + 2];
      rgba[dst + 1] = bytes[src + 1];
      rgba[dst + 2] = bytes[src];
      rgba[dst + 3] = 255;
    }
  }
  return { width, height, rgba };
}
