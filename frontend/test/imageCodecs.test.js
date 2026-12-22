import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zlibSync } from 'fflate';
import {
  decodeBmp24,
  decodePng,
  encodeLosslessBmp,
  encodeLosslessPng,
  makePngChunk,
} from '../src/services/imageCodecs.js';

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function buildPng({ width, height, depth, colorType, interlace = 0, raw, chunks = [] }) {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr.set([depth, colorType, 0, 0, interlace], 8);
  return Uint8Array.from([
    ...SIGNATURE,
    ...makePngChunk('IHDR', ihdr),
    ...chunks.flatMap(([type, data]) => [...makePngChunk(type, Uint8Array.from(data))]),
    ...makePngChunk('IDAT', zlibSync(Uint8Array.from(raw))),
    ...makePngChunk('IEND', new Uint8Array(0)),
  ]);
}

function noise(width, height, alpha) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < rgba.length; i += 1) rgba[i] = (i * 73 + (i >> 3) * 31) & 255;
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = alpha(i >> 2);
  return rgba;
}

test('PNG round-trip keeps RGB bits of transparent and semi-transparent pixels', () => {
  const rgba = noise(37, 23, (p) => [0, 1, 128, 255][p % 4]);
  const decoded = decodePng(encodeLosslessPng(rgba, 37, 23, true));
  assert.deepEqual(decoded.rgba, rgba);
});

test('opaque PNG round-trip and color profile pass-through', () => {
  const rgba = noise(16, 9, () => 255);
  const gama = { type: 'gAMA', data: Uint8Array.from([0, 0, 0xb1, 0x8f]) };
  const decoded = decodePng(encodeLosslessPng(rgba, 16, 9, false, [gama]));
  assert.deepEqual(decoded.rgba, rgba);
  assert.deepEqual(decoded.colorChunks, [gama]);
});

test('BMP round-trip with row padding', () => {
  const rgba = noise(17, 5, () => 255);
  assert.deepEqual(decodeBmp24(encodeLosslessBmp(rgba, 17, 5)).rgba, rgba);
});

test('palette PNG with transparency and sub-byte depth', () => {
  const png = buildPng({
    width: 3,
    height: 1,
    depth: 2,
    colorType: 3,
    raw: [0, 0b00_01_10_00],
    chunks: [
      ['PLTE', [10, 20, 30, 40, 50, 60, 70, 80, 90]],
      ['tRNS', [255, 0]],
    ],
  });
  assert.deepEqual([...decodePng(png).rgba], [10, 20, 30, 255, 40, 50, 60, 0, 70, 80, 90, 255]);
});

test('all row filters reconstruct the same grayscale image', () => {
  // Rows: [10, 20, 30] encoded with filters None, Sub, Up, Average, Paeth
  const raw = [0, 10, 20, 30, 1, 10, 10, 10, 2, 0, 0, 0, 3, 5, 5, 5, 4, 0, 0, 0];
  const png = buildPng({ width: 3, height: 5, depth: 8, colorType: 0, raw });
  const { rgba } = decodePng(png);
  for (let p = 0; p < 15; p += 1) assert.equal(rgba[p * 4], [10, 20, 30][p % 3]);
});

test('Adam7 interlaced PNG', () => {
  // 2x2: pass 1 holds (0,0), pass 6 holds (1,0), pass 7 holds row 1
  const png = buildPng({
    width: 2,
    height: 2,
    depth: 8,
    colorType: 0,
    interlace: 1,
    raw: [0, 1, 0, 2, 0, 3, 4],
  });
  const { rgba } = decodePng(png);
  assert.deepEqual([rgba[0], rgba[4], rgba[8], rgba[12]], [1, 2, 3, 4]);
});

test('corrupted and truncated files are rejected', () => {
  const png = encodeLosslessPng(noise(20, 20, () => 255), 20, 20, false);
  const flipped = png.slice();
  flipped[60] ^= 1;
  assert.throws(() => decodePng(flipped));
  assert.throws(() => decodePng(png.slice(0, png.length - 40)));
  const short = buildPng({ width: 9, height: 9, depth: 8, colorType: 0, raw: [0, 1, 2] });
  assert.throws(() => decodePng(short));
});
