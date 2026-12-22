import {
  browserAnalyzeXRay,
  browserCompareImages,
  browserHashImage,
  browserHideSecret,
  browserInspectImage,
  browserLoadPixels,
  browserRevealSecret,
} from './browserEngine';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

// 'python' when local/remote Flask API answers /api/health, 'browser' when hosted statically (e.g. Cloudflare Pages)
let activeEngine = 'unknown';

function connectionLostError() {
  activeEngine = 'unknown'; // Detect again on the next attempt
  return new Error('Lost connection to the WhisperLayer backend. Please try again.');
}

async function handleResponse(res) {
  if (res.status === 413) {
    throw new Error('File exceeds the server upload limit.');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // A proxy in front of a stopped backend answers with a non-JSON 5xx page
    if (res.status >= 500) throw connectionLostError();
    throw new Error(`Server returned an unexpected response (HTTP ${res.status}).`);
  }

  if (!res.ok || data?.ok === false) {
    const err = new Error(data?.error || `Request failed (HTTP ${res.status}).`);
    err.code = data?.code || 'REQUEST_FAILED';
    err.lossyWarning = data?.lossy_warning || null;
    err.details = data;
    throw err;
  }
  return data;
}

export async function detectEngine() {
  try {
    const res = await fetch(`${API_BASE}/api/health`, {
      signal: AbortSignal.timeout(2200),
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.ok && json?.service === 'WhisperLayer') {
        activeEngine = 'python';
        return { mode: 'python', online: true };
      }
    }
  } catch {
    // No backend server reachable — switch seamlessly to in-browser WLYR v1 WebCrypto + Scrypt engine
  }
  activeEngine = 'browser';
  return { mode: 'browser', online: true };
}

async function postForm(path, form) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, { method: 'POST', body: form });
  } catch {
    throw connectionLostError();
  }
  return handleResponse(res);
}

async function ensureEngine() {
  if (activeEngine === 'unknown') {
    await detectEngine();
  }
  return activeEngine;
}

export async function inspectImage(file) {
  if ((await ensureEngine()) === 'browser') {
    return browserInspectImage(file);
  }
  const form = new FormData();
  form.append('image', file);
  return postForm('/api/inspect', form);
}

export async function hideSecret({ image, password, message, secretFile, outputFormat = 'PNG' }) {
  if ((await ensureEngine()) === 'browser') {
    return browserHideSecret({ image, password, message, secretFile, outputFormat });
  }
  const form = new FormData();
  form.append('image', image);
  form.append('password', password);
  if (message) form.append('message', message);
  if (secretFile) form.append('secret_file', secretFile);
  if (outputFormat) form.append('output_format', outputFormat);

  return postForm('/api/hide', form);
}

export async function revealSecret({ image, password }) {
  if ((await ensureEngine()) === 'browser') {
    return browserRevealSecret({ image, password });
  }
  const form = new FormData();
  form.append('image', image);
  form.append('password', password);

  return postForm('/api/reveal', form);
}

export async function analyzeXRay({ image, bitPlane = 0, mode = 'minimal' }) {
  if ((await ensureEngine()) === 'browser') {
    return browserAnalyzeXRay({ image, bitPlane });
  }
  const form = new FormData();
  form.append('image', image);
  form.append('bit_plane', String(bitPlane));
  form.append('mode', mode);

  return postForm('/api/xray', form);
}

function loadPixelsFromUrl(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        reject(new Error('Canvas is unavailable in this browser.'));
        return;
      }
      ctx.drawImage(img, 0, 0);
      resolve(ctx.getImageData(0, 0, canvas.width, canvas.height));
    };
    img.onerror = () => reject(new Error('Could not decode preview pixels.'));
    img.src = src;
  });
}

/** Exact full-resolution pixels; formats the browser cannot decode (TIFF) use the server preview. */
export async function loadPixels(file, fallbackUrl = null) {
  try {
    return await browserLoadPixels(file);
  } catch (err) {
    if (!fallbackUrl) throw err;
    return loadPixelsFromUrl(fallbackUrl);
  }
}

export async function hashImage({ image, expectedHash = '' }) {
  if ((await ensureEngine()) === 'browser') {
    return browserHashImage({ image, expectedHash });
  }
  const form = new FormData();
  form.append('image', image);
  if (expectedHash.trim()) {
    form.append('expected_hash', expectedHash.trim());
  }

  return postForm('/api/integrity/hash', form);
}

export async function compareIntegrityImages({ originalImage, comparisonImage }) {
  if ((await ensureEngine()) === 'browser') {
    return browserCompareImages({ originalImage, comparisonImage });
  }
  const form = new FormData();
  form.append('original_image', originalImage);
  form.append('comparison_image', comparisonImage);

  return postForm('/api/integrity/compare', form);
}

export function formatBytes(bytes) {
  if (bytes == null || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function base64ToBlob(base64, mimeType = 'application/octet-stream') {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function base64ToFile(base64, filename, mimeType = 'image/png') {
  const blob = base64ToBlob(base64, mimeType);
  return new File([blob], filename, { type: mimeType });
}

export function downloadBase64File(base64, filename, mimeType = 'application/octet-stream') {
  const blob = base64ToBlob(base64, mimeType);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function evaluatePasswordStrength(password) {
  if (!password) {
    return { score: 0, label: 'Enter a password', color: 'bg-slate-700', textColor: 'text-slate-400', checks: {} };
  }
  const checks = {
    length8: password.length >= 8,
    length12: password.length >= 12,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };

  let points = 0;
  if (password.length >= 6) points += 1;
  if (checks.length8) points += 1;
  if (checks.length12) points += 1;
  if (checks.upper && checks.lower) points += 1;
  if (checks.digit) points += 1;
  if (checks.symbol) points += 1;

  if (points <= 2) {
    return { score: 1, label: 'Weak', color: 'bg-rose-500', textColor: 'text-rose-400', checks };
  }
  if (points <= 3) {
    return { score: 2, label: 'Fair', color: 'bg-amber-400', textColor: 'text-amber-300', checks };
  }
  if (points <= 4) {
    return { score: 3, label: 'Strong', color: 'bg-blue-400', textColor: 'text-blue-300', checks };
  }
  return { score: 4, label: 'Very Strong', color: 'bg-emerald-400', textColor: 'text-emerald-300', checks };
}
