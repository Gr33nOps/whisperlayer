import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import DropZone from '../components/DropZone';
import { analyzeXRay, formatBytes } from '../services/api';

const VIEW_SPECS = [
  { id: 'Original', kind: 'solid', color: '#f2f0eb' },
  { id: 'Red', kind: 'solid', color: '#e05a52' },
  { id: 'Green', kind: 'solid', color: '#4ac98b' },
  { id: 'Blue', kind: 'solid', color: '#5b9cf6' },
  { id: 'R-LSB', kind: 'bits', color: '#e05a52' },
  { id: 'G-LSB', kind: 'bits', color: '#4ac98b' },
  { id: 'B-LSB', kind: 'bits', color: '#5b9cf6' },
  { id: 'Combined LSB', kind: 'bits', color: '#e8a838' },
];

function ViewSwatch({ kind, color }) {
  if (kind === 'bits') {
    return (
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" className="shrink-0">
        <rect x="0" y="0" width="4" height="4" fill={color} />
        <rect x="8" y="0" width="4" height="4" fill={color} fillOpacity="0.45" />
        <rect x="4" y="4" width="4" height="4" fill={color} />
        <rect x="0" y="8" width="4" height="4" fill={color} fillOpacity="0.45" />
        <rect x="8" y="8" width="4" height="4" fill={color} />
      </svg>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="size-2.5 shrink-0 rounded-[2px]"
      style={{ backgroundColor: color }}
    />
  );
}

const CHANNELS = ['Red', 'Green', 'Blue'];
const CHANNEL_COLORS = ['#e05a52', '#4ac98b', '#5b9cf6'];

function loadImageDataFromUrl(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return reject(new Error('Canvas unavailable.'));
      ctx.drawImage(img, 0, 0);
      resolve(ctx.getImageData(0, 0, c.width, c.height));
    };
    img.onerror = () => reject(new Error('Could not decode preview pixels.'));
    img.src = src;
  });
}

export default function ImageXRayPage({ sharedArtifact }) {
  const [imageFile, setImageFile] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [pixels, setPixels] = useState(null);
  const [origPixels, setOrigPixels] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [view, setView] = useState('Combined LSB');
  const [plane, setPlane] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [split, setSplit] = useState(50);
  const [position, setPosition] = useState(null);
  const [balances, setBalances] = useState([0, 0, 0]);

  const originalCanvasRef = useRef(null);
  const processedCanvasRef = useRef(null);

  const inspectFile = async (file, compareOriginalUrl = null) => {
    setError('');
    setLoading(true);
    setImageFile(file);
    setPosition(null);
    try {
      const data = await analyzeXRay({ image: file, bitPlane: 0 });
      setAnalysis(data);
      const px = await loadImageDataFromUrl(data.layers.original);
      setPixels(px);
      if (compareOriginalUrl) {
        try {
          const origPx = await loadImageDataFromUrl(compareOriginalUrl);
          setOrigPixels(
            origPx.width === px.width && origPx.height === px.height ? origPx : px
          );
        } catch {
          setOrigPixels(px);
        }
      } else {
        setOrigPixels(px);
      }
    } catch (err) {
      setError(err.message);
      setAnalysis(null);
      setPixels(null);
      setOrigPixels(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sharedArtifact?.encodedFile && !imageFile) {
      inspectFile(sharedArtifact.encodedFile, sharedArtifact.originalPreviewUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedArtifact]);

  const w = pixels?.width ?? 1;
  const h = pixels?.height ?? 1;
  const frameW = Math.min(1100, w);
  const frameH = Math.max(1, Math.round((frameW * h) / w));
  const mask = 1 << plane;

  const cursor = {
    x: Math.min(w - 1, position?.x ?? Math.floor(w / 2)),
    y: Math.min(h - 1, position?.y ?? Math.floor(h / 2)),
  };

  const pixel = pixels
    ? [
        pixels.data[(cursor.y * w + cursor.x) * 4],
        pixels.data[(cursor.y * w + cursor.x) * 4 + 1],
        pixels.data[(cursor.y * w + cursor.x) * 4 + 2],
      ]
    : [0, 0, 0];

  useEffect(() => {
    if (!pixels) return;
    const totals = [0, 0, 0];
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      for (let c = 0; c < 3; c += 1) {
        if (data[i + c] & mask) totals[c] += 1;
      }
    }
    const count = data.length / 4 || 1;
    setBalances(totals.map((n) => (n * 100) / count));
  }, [pixels, mask]);

  useEffect(() => {
    if (!pixels || !origPixels) return;

    function drawLayer(canvas, sourcePixels, mode) {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const scratch = document.createElement('canvas');
      scratch.width = w;
      scratch.height = h;
      const work = scratch.getContext('2d');
      if (!work) return;

      if (mode === 'Original') {
        work.putImageData(sourcePixels, 0, 0);
      } else {
        const out = new Uint8ClampedArray(sourcePixels.data);
        const rgbIdx = CHANNELS.indexOf(mode);
        const lsbIdx = ['R-LSB', 'G-LSB', 'B-LSB'].indexOf(mode);

        for (let i = 0; i < out.length; i += 4) {
          const single = lsbIdx >= 0 ? (out[i + lsbIdx] & mask ? 255 : 0) : 0;
          for (let c = 0; c < 3; c += 1) {
            if (rgbIdx >= 0) {
              out[i + c] = rgbIdx === c ? out[i + c] : 0;
            } else if (lsbIdx >= 0) {
              out[i + c] = single;
            } else {
              out[i + c] = out[i + c] & mask ? 255 : 0;
            }
          }
          out[i + 3] = 255;
        }
        work.putImageData(new ImageData(out, w, h), 0, 0);
      }

      ctx.imageSmoothingEnabled = mode === 'Original' && zoom === 1;
      ctx.clearRect(0, 0, frameW, frameH);
      ctx.drawImage(
        scratch,
        (w - w / zoom) / 2,
        (h - h / zoom) / 2,
        w / zoom,
        h / zoom,
        0,
        0,
        frameW,
        frameH
      );
    }

    drawLayer(originalCanvasRef.current, origPixels, 'Original');
    drawLayer(processedCanvasRef.current, pixels, view);
  }, [pixels, origPixels, view, mask, zoom, w, h, frameW, frameH]);

  const signature = analysis?.statistics?.whisperlayer_signature;

  return (
    <section className="mx-auto w-full max-w-[1220px] px-4 pt-7 pb-16 sm:px-6 sm:pt-10 lg:px-8 lg:pt-14">
      <div className="border-b border-white/[0.09] pb-5 mb-6 sm:pb-6 sm:mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.035em] text-paper sm:text-4xl">
            Image X-Ray
          </h1>
          <p className="mt-1.5 text-sm text-ash">
            Separate RGB channels and bit planes to inspect pixel-level changes.
          </p>
        </div>

        {sharedArtifact?.encodedFile && imageFile !== sharedArtifact.encodedFile && (
          <button
            type="button"
            onClick={() =>
              inspectFile(sharedArtifact.encodedFile, sharedArtifact.originalPreviewUrl)
            }
            className="min-h-10 text-sm text-[#e8a838] hover:underline"
          >
            Inspect last encoded image
          </button>
        )}
      </div>

      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_272px] lg:grid-cols-[minmax(0,1fr)_310px]">
        {/* LEFT: Optical Bit-Plane Viewport */}
        <div className="min-w-0 space-y-4">
          {/* Channel / Bit-plane buttons: single-row horizontal swipe strip on mobile, wrapped on sm+ */}
          <div
            className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
            role="group"
            aria-label="X-Ray view"
          >
            {VIEW_SPECS.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setView(item.id)}
                  className={`inline-flex min-h-10 sm:min-h-9 shrink-0 items-center gap-2 rounded-md border px-3 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'border-[#e8a838] bg-[#e8a838]/12 text-paper'
                      : 'border-white/[0.1] bg-[#111317] text-ash hover:border-white/25 hover:text-paper'
                  }`}
                >
                  <ViewSwatch kind={item.kind} color={item.color} />
                  {item.id}
                </button>
              );
            })}
          </div>

          {/* Bit plane depth + zoom strip */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 border-y border-white/[0.08] py-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs text-ash">
              <span className="shrink-0">Bit plane</span>
              <div className="grid grid-cols-8 gap-1 sm:flex">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlane(p)}
                    className={`grid h-9 sm:size-7 place-items-center rounded font-mono text-xs transition-colors ${
                      plane === p
                        ? 'bg-[#f2f0eb] text-[#090a0c] font-semibold'
                        : 'border border-white/10 text-ash hover:text-paper'
                    }`}
                    title={`Bit plane ${p}${p === 0 ? ' (LSB)' : p === 7 ? ' (MSB)' : ''}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center sm:gap-1" role="group" aria-label="Image zoom">
              {[1, 2, 4].map((z) => (
                <button
                  key={z}
                  type="button"
                  aria-pressed={zoom === z}
                  onClick={() => {
                    setZoom(z);
                    setPosition(null);
                  }}
                  className={`min-h-9 sm:min-h-8 rounded px-2.5 font-mono text-xs transition-colors ${
                    zoom === z
                      ? 'bg-[#f2f0eb] text-[#090a0c] font-semibold'
                      : 'border border-white/10 text-ash hover:text-paper'
                  }`}
                >
                  {z * 100}%
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Split-Curtain Canvas */}
          {pixels ? (
            <div className="rounded-lg border border-white/[0.1] bg-[#0a0b0e] p-2 sm:p-3">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="relative mx-auto w-full touch-none overflow-hidden rounded-md border border-white/[0.1] bg-[#0c0d10]"
                style={{
                  aspectRatio: w / h,
                  maxWidth: `${Math.min(820, Math.max(240, (520 * w) / h))}px`,
                }}
              onPointerMove={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                const nx = Math.floor(
                  (w - w / zoom) / 2 + ((e.clientX - box.left) / box.width) * (w / zoom)
                );
                const ny = Math.floor(
                  (h - h / zoom) / 2 + ((e.clientY - box.top) / box.height) * (h / zoom)
                );
                setPosition({
                  x: Math.max(0, Math.min(w - 1, nx)),
                  y: Math.max(0, Math.min(h - 1, ny)),
                });
              }}
            >
              <canvas
                ref={originalCanvasRef}
                width={frameW}
                height={frameH}
                className="absolute inset-0 size-full"
                aria-label="Original image"
              />
              <canvas
                ref={processedCanvasRef}
                width={frameW}
                height={frameH}
                className="absolute inset-0 size-full"
                style={{ clipPath: `inset(0 0 0 ${split}%)` }}
                aria-label={`${view} view`}
              />

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-px bg-[#e8a838]"
                style={{ left: `${split}%` }}
              >
              </div>

              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 grid size-9 sm:size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[#e8a838] bg-[#090a0c] font-mono text-[11px] text-[#e8a838]"
                style={{ left: `clamp(20px, ${split}%, calc(100% - 20px))` }}
              >
                ‹›
              </span>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3 top-3 flex justify-between text-[11px] font-medium"
              >
                <span
                  className={`rounded border border-white/15 bg-[#090a0c]/90 px-2.5 py-0.5 text-paper transition-opacity duration-150 ${
                    split < 18 ? 'opacity-0' : 'opacity-100'
                  }`}
                >
                  Original
                </span>
                <span
                  className={`rounded border border-[#e8a838]/35 bg-[#090a0c]/90 px-2.5 py-0.5 text-[#e8a838] transition-opacity duration-150 ${
                    split > 82 ? 'opacity-0' : 'opacity-100'
                  }`}
                >
                  {view === 'Original' && origPixels !== pixels ? 'Stego PNG' : `${view} · Bit ${plane}`}
                </span>
              </div>

              <input
                aria-label="X-Ray image comparison split"
                type="range"
                value={split}
                min={0}
                max={100}
                onChange={(e) => setSplit(Number(e.target.value))}
                className="peer absolute inset-0 size-full cursor-ew-resize opacity-0"
              />
              <div className="pointer-events-none absolute inset-0 rounded-md peer-focus-visible:ring-2 peer-focus-visible:ring-inset peer-focus-visible:ring-[#e8a838]" />
            </motion.div>
            </div>
          ) : (
            <div className="grid min-h-[280px] place-items-center rounded-lg border border-white/[0.08] bg-[#111317]/60 px-6 text-center text-sm text-ash">
              {loading ? (
                <span className="inline-flex items-center gap-2 text-[#e8a838]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Decoding bit planes…
                </span>
              ) : (
                <span>Drop an image below to inspect its channels and LSB bit planes.</span>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-[#e05a52]">
              {error}
            </p>
          )}

          <DropZone
            compact
            title={pixels ? 'Open another image' : 'Choose an image to inspect'}
            selectedFile={imageFile}
            previewUrl={analysis?.layers?.original}
            metadata={analysis?.metadata}
            loading={loading}
            onFileSelect={(file) => inspectFile(file, null)}
            onClear={() => {
              setImageFile(null);
              setAnalysis(null);
              setPixels(null);
              setOrigPixels(null);
              setPosition(null);
            }}
          />
        </div>

        {/* RIGHT: Precision Pixel Inspector & Backend Forensics */}
        <aside className="wl-surface divide-y divide-white/[0.08]">
          <div className="p-4 sm:p-5">
            <h2 className="font-display text-base font-semibold text-paper">Pixel inspector</h2>

            <div className="mt-4 flex items-center gap-3">
              <div
                aria-label="Pixel color swatch"
                className="size-11 shrink-0 rounded-md border border-white/20"
                style={{ backgroundColor: `rgb(${pixel.join(',')})` }}
              />
              <div className="min-w-0 font-mono">
                <div className="text-sm font-medium text-paper">
                  {pixels
                    ? `#${pixel.map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()}`
                    : '—'}
                </div>
                <div className="mt-0.5 text-xs tabular-nums text-ash">
                  {pixels ? `X ${cursor.x} · Y ${cursor.y}` : 'No image loaded'}
                </div>
              </div>
            </div>

            {pixels && (
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {['x', 'y'].map((axis) => (
                  <label key={axis} className="text-xs text-ash">
                    {axis.toUpperCase()}
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={(axis === 'x' ? w : h) - 1}
                      value={cursor[axis]}
                      onChange={(e) => {
                        const limit = (axis === 'x' ? w : h) - 1;
                        const val = Math.max(
                          0,
                          Math.min(limit, Math.trunc(Number(e.target.value)) || 0)
                        );
                        setPosition({ ...cursor, [axis]: val });
                      }}
                      className="wl-input mt-1 !min-h-10 sm:!min-h-9 !px-2.5 !py-1 font-mono text-[16px] sm:text-xs tabular-nums"
                    />
                  </label>
                ))}
              </div>
            )}

            <div className="mt-5 space-y-2.5">
              {CHANNELS.map((channel, c) => (
                <div key={channel} className="flex items-center justify-between gap-2 font-mono text-xs">
                  <span className="inline-flex items-center gap-1.5" style={{ color: CHANNEL_COLORS[c] }}>
                    <span>{channel[0]}</span>
                    <span className="inline-block w-7 text-right tabular-nums text-ash">
                      {pixels ? pixel[c] : '—'}
                    </span>
                  </span>
                  <span
                    className="flex gap-1"
                    aria-label={`${channel}: ${pixel[c].toString(2).padStart(8, '0')}`}
                  >
                    {pixel[c]
                      .toString(2)
                      .padStart(8, '0')
                      .split('')
                      .map((n, i) => (
                        <span
                          aria-hidden="true"
                          key={i}
                          className={`rounded px-[3px] py-[1px] ${
                            i === 7
                              ? 'bg-[#e8a838]/20 text-[#e8a838] font-semibold'
                              : i === 7 - plane
                                ? 'text-paper underline'
                                : 'text-quiet'
                          }`}
                        >
                          {pixels ? n : '–'}
                        </span>
                      ))}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <h3 className="text-xs font-medium text-ash mb-3">
              Bit balance · plane <span className="font-mono text-paper">{plane}</span>
            </h3>
            <div className="space-y-2.5">
              {CHANNELS.map((channel, c) => (
                <div key={channel} className="flex items-center gap-2.5">
                  <span className="w-3 font-mono text-xs" style={{ color: CHANNEL_COLORS[c] }}>
                    {channel[0]}
                  </span>
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${balances[c]}%`, backgroundColor: CHANNEL_COLORS[c] }}
                    />
                  </div>
                  <span className="w-12 text-right font-mono text-xs tabular-nums text-ash">
                    {pixels ? `${balances[c].toFixed(1)}%` : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {analysis && (
            <div className="p-4 sm:p-5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ash">Container signature</span>
                <span
                  className={`font-mono ${
                    signature?.detected ? 'text-[#e8a838] font-medium' : 'text-quiet'
                  }`}
                >
                  {signature?.detected
                    ? `WLYR v${signature.version} (${formatBytes(signature.total_container_bytes)})`
                    : 'None detected'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ash">LSB entropy</span>
                <span className="font-mono tabular-nums text-paper">
                  {analysis.statistics.lsb_byte_entropy} / 8.0
                </span>
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
