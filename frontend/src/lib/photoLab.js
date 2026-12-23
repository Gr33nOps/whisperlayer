/**
 * Pixel work for the home page. Everything drawn there is computed from the real sample
 * photograph: phrases are genuinely written into bit 0, and layers are genuinely read back.
 */

const DISPLAY_FONT = '"Sofia Sans Extra Condensed Variable"';
const ON = [247, 176, 46]; // signal
const OFF = [38, 7, 5]; // room-deep

let samplePromise = null;

export function loadSample() {
  samplePromise ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      samplePromise = null;
      reject(new Error('Sample photograph unavailable.'));
    };
    img.src = '/sample-dusk.jpg';
  });
  return samplePromise;
}

export function photoPixels(img, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

/** Silver print: luminance, a paper contrast curve, and repeatable film grain. */
export function toSilverPrint(image) {
  const { data } = image;
  let seed = 7;
  for (let i = 0; i < data.length; i += 4) {
    const luma = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255;
    const curve = luma * luma * (3 - 2 * luma);
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const grain = ((seed >>> 16) & 255) / 255 - 0.5;
    const tone = 14 + (luma * 0.35 + curve * 0.65) * 226 + grain * 30;
    data[i] = tone;
    data[i + 1] = tone;
    data[i + 2] = tone;
  }
  return image;
}

function splitPhrase(phrase) {
  const text = phrase.trim();
  if (text.length <= 12 || !text.includes(' ')) return [text];
  let cut = -1;
  for (let i = text.indexOf(' '); i >= 0; i = text.indexOf(' ', i + 1)) {
    if (cut < 0 || Math.abs(i - text.length / 2) < Math.abs(cut - text.length / 2)) cut = i;
  }
  return [text.slice(0, cut), text.slice(cut + 1)];
}

/** Write the phrase as letterforms into bit 0 of every channel. No pixel moves by more than 1. */
export async function writePhrase(image, phrase) {
  const { width, height } = image;
  const out = new ImageData(new Uint8ClampedArray(image.data), width, height);
  const lines = splitPhrase(phrase);
  if (!lines[0]) return out;
  await document.fonts?.load(`800 100px ${DISPLAY_FONT}`).catch(() => {});

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.font = `800 100px ${DISPLAY_FONT}, sans-serif`;
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width), 1);
  const size = Math.min((width * 0.86 * 100) / widest, (height * 0.78) / lines.length);
  ctx.font = `800 ${size}px ${DISPLAY_FONT}, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.1;
  const place = (draw) =>
    lines.forEach((line, i) =>
      draw(line, width / 2, height / 2 + (i - (lines.length - 1) / 2) * size * 0.86)
    );
  // Blue clears a margin around the letters, red sets the letters themselves
  ctx.strokeStyle = '#00f';
  ctx.fillStyle = '#f00';
  place((...args) => ctx.strokeText(...args));
  place((...args) => ctx.fillText(...args));

  const mask = ctx.getImageData(0, 0, width, height).data;
  for (let i = 0; i < mask.length; i += 4) {
    if (mask[i + 3] < 128) continue;
    const bit = mask[i] > 127 ? 1 : 0;
    for (let c = 0; c < 3; c += 1) out.data[i + c] = (out.data[i + c] & 0xfe) | bit;
  }
  return out;
}

/** Bit 0 as light: a pixel is lit when most of its three channel bits are set. */
export function bitLayer(image) {
  const out = new ImageData(image.width, image.height);
  for (let i = 0; i < out.data.length; i += 4) {
    const lit = (image.data[i] & 1) + (image.data[i + 1] & 1) + (image.data[i + 2] & 1) > 1;
    out.data.set(lit ? ON : OFF, i);
    out.data[i + 3] = 255;
  }
  return out;
}

/** The photograph as three separated color channels, side by side. */
export function channelLayer(image) {
  const out = new ImageData(image.width, image.height);
  for (let i = 0; i < out.data.length; i += 4) {
    const x = (i / 4) % image.width;
    const c = Math.min(2, Math.floor((x * 3) / image.width));
    out.data[i + c] = image.data[i + c];
    out.data[i + 3] = 255;
  }
  return out;
}

/** Dimmed original with every pixel that differs between two images lit up. */
export function changeLayer(before, after) {
  const out = new ImageData(before.width, before.height);
  for (let i = 0; i < out.data.length; i += 4) {
    const changed = [0, 1, 2].some((c) => before.data[i + c] !== after.data[i + c]);
    const dim = (before.data[i] + before.data[i + 1] + before.data[i + 2]) / 9;
    out.data.set(changed ? ON : [dim, dim, dim], i);
    out.data[i + 3] = 255;
  }
  return out;
}

/** Fill the first pixels with random bits, which is exactly how an encrypted payload lands. */
export function writeSealedBytes(image, byteCount) {
  const out = new ImageData(new Uint8ClampedArray(image.data), image.width, image.height);
  const bytes = crypto.getRandomValues(new Uint8Array(byteCount));
  for (let bit = 0; bit < byteCount * 8; bit += 1) {
    const i = Math.floor(bit / 3) * 4 + (bit % 3);
    out.data[i] = (out.data[i] & 0xfe) | ((bytes[bit >> 3] >> (7 - (bit & 7))) & 1);
  }
  return out;
}
