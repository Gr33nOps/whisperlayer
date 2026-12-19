import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';

const STAGE_W = 144;
const STAGE_H = 96;

/**
 * Authored focal interactive artifact in the Home hero.
 * Type any short phrase, flip between Visible / Split / Bit-0 X-Ray,
 * and glide the optical loupe over real pixels to read their RGB LSBs.
 */
export default function OpticalHeroStage() {
  const [sampleText, setSampleText] = useState('meet at dusk');
  const [shutter, setShutter] = useState(46);
  const [hoverPos, setHoverPos] = useState({ x: 18, y: 12 });

  const visibleCanvasRef = useRef(null);
  const lsbCanvasRef = useRef(null);
  const pixelBufRef = useRef(null);

  const embeddedBits = useMemo(() => {
    const bytes = new TextEncoder().encode(sampleText || ' ');
    const bits = [0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0]; // "WL" marker
    for (let i = 0; i < bytes.length; i += 1) {
      const b = bytes[i] ^ ((i * 73 + 193) & 0xff);
      for (let shift = 7; shift >= 0; shift -= 1) {
        bits.push((b >> shift) & 1);
      }
    }
    return bits;
  }, [sampleText]);

  useEffect(() => {
    const visCanvas = visibleCanvasRef.current;
    const lsbCanvas = lsbCanvasRef.current;
    if (!visCanvas || !lsbCanvas) return;

    const visCtx = visCanvas.getContext('2d');
    const lsbCtx = lsbCanvas.getContext('2d');
    if (!visCtx || !lsbCtx) return;

    const visData = visCtx.createImageData(STAGE_W, STAGE_H);
    const lsbData = lsbCtx.createImageData(STAGE_W, STAGE_H);

    let bitIdx = 0;
    const totalPayloadBits = embeddedBits.length * 14;

    for (let y = 0; y < STAGE_H; y += 1) {
      for (let x = 0; x < STAGE_W; x += 1) {
        const idx = (y * STAGE_W + x) * 4;
        const nx = x / STAGE_W;
        const ny = y / STAGE_H;

        const dist = Math.hypot((nx - 0.68) * 1.35, (ny - 0.38) * 1.1);
        const halo = Math.max(0, 1 - dist * 1.15);
        const ridge = Math.sin(nx * 5.2 + ny * 2.1) * 14 + Math.cos(ny * 4.4 - nx * 2.4) * 10;

        let r = Math.max(12, Math.min(242, Math.round(22 + halo * 165 + ridge * 0.7)));
        let g = Math.max(12, Math.min(235, Math.round(24 + halo * 124 + ridge * 0.55)));
        let b = Math.max(16, Math.min(220, Math.round(30 + halo * 66 + (1 - ny) * 32)));

        if (bitIdx < totalPayloadBits) {
          r = (r & 0xfe) | embeddedBits[bitIdx % embeddedBits.length];
          bitIdx += 1;
        }
        if (bitIdx < totalPayloadBits) {
          g = (g & 0xfe) | embeddedBits[bitIdx % embeddedBits.length];
          bitIdx += 1;
        }
        if (bitIdx < totalPayloadBits) {
          b = (b & 0xfe) | embeddedBits[bitIdx % embeddedBits.length];
          bitIdx += 1;
        }

        visData.data[idx] = r;
        visData.data[idx + 1] = g;
        visData.data[idx + 2] = b;
        visData.data[idx + 3] = 255;

        const rb = r & 1;
        const gb = g & 1;
        const bb = b & 1;
        const inEmbeddedBand = (y * STAGE_W + x) * 3 < totalPayloadBits;

        if (inEmbeddedBand) {
          lsbData.data[idx] = rb ? 232 : 16;
          lsbData.data[idx + 1] = gb ? 168 : 18;
          lsbData.data[idx + 2] = bb ? 92 : 22;
        } else {
          const lum = rb * 85 + gb * 85 + bb * 85;
          lsbData.data[idx] = Math.round(lum * 0.72);
          lsbData.data[idx + 1] = Math.round(lum * 0.7);
          lsbData.data[idx + 2] = Math.round(lum * 0.66);
        }
        lsbData.data[idx + 3] = 255;
      }
    }

    visCtx.putImageData(visData, 0, 0);
    lsbCtx.putImageData(lsbData, 0, 0);
    pixelBufRef.current = visData.data;
  }, [embeddedBits]);

  const inspectedRgb = useMemo(() => {
    const buf = pixelBufRef.current;
    if (!buf) return [124, 96, 54];
    const i = (hoverPos.y * STAGE_W + hoverPos.x) * 4;
    return [buf[i] ?? 0, buf[i + 1] ?? 0, buf[i + 2] ?? 0];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoverPos, embeddedBits]);

  const toBin = (n) => n.toString(2).padStart(8, '0');

  return (
    <motion.div
      initial={{ opacity: 0, clipPath: 'inset(3% 0% 0% 0% round 12px)' }}
      animate={{ opacity: 1, clipPath: 'inset(0% 0% 0% 0% round 12px)' }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      className="wl-surface overflow-hidden"
    >
      {/* Top instrument rail with instant shutter presets (check halfway & reverse) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.09] px-4 py-2.5 text-xs">
        <span className="text-ash">Interactive sample · RGB Bit 0</span>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1" role="group" aria-label="Shutter position">
            {[
              ['Visible', 0],
              ['Split', 50],
              ['Bit 0', 100],
            ].map(([label, pos]) => {
              const active =
                (pos === 0 && shutter < 15) ||
                (pos === 100 && shutter > 85) ||
                (pos === 50 && shutter >= 15 && shutter <= 85);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setShutter(pos)}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] transition-colors ${
                    active ? 'bg-[#f2f0eb] text-[#090a0c] font-semibold' : 'text-ash hover:text-paper'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <span className="font-mono tabular-nums text-paper hidden sm:inline">
            ({hoverPos.x}, {hoverPos.y}) · {embeddedBits.length} bits
          </span>
        </div>
      </div>

      {/* Live dual-canvas shutter stage */}
      <div
        className="relative aspect-[3/2] w-full overflow-hidden bg-[#0c0d10] select-none cursor-crosshair"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = Math.max(
            0,
            Math.min(STAGE_W - 1, Math.floor(((e.clientX - rect.left) / rect.width) * STAGE_W))
          );
          const y = Math.max(
            0,
            Math.min(STAGE_H - 1, Math.floor(((e.clientY - rect.top) / rect.height) * STAGE_H))
          );
          setHoverPos({ x, y });
        }}
      >
        <canvas
          ref={visibleCanvasRef}
          width={STAGE_W}
          height={STAGE_H}
          className="absolute inset-0 size-full"
          aria-label="Visible carrier image"
        />

        <canvas
          ref={lsbCanvasRef}
          width={STAGE_W}
          height={STAGE_H}
          className="absolute inset-0 size-full pixelated"
          style={{
            clipPath: `inset(0 0 0 ${100 - shutter}%)`,
            transition: 'clip-path 120ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          aria-label="Bit-0 least significant bit plane"
        />

        {/* Optical Loupe Reticle */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-75"
          style={{
            left: `${((hoverPos.x + 0.5) / STAGE_W) * 100}%`,
            top: `${((hoverPos.y + 0.5) / STAGE_H) * 100}%`,
          }}
        >
          <div className="size-7 rounded-full border border-[#e8a838]/90 shadow-[0_0_0_1px_rgba(9,10,12,0.85)]" />
        </div>

        {/* Physical Shutter Blade */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-px bg-[#e8a838]"
          style={{
            left: `${100 - shutter}%`,
            transition: 'left 120ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <span className="absolute top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[#e8a838] bg-[#090a0c] font-mono text-[11px] text-[#e8a838]">
            ‹›
          </span>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-3 flex justify-between text-[11px] font-medium"
        >
          <span className="rounded bg-[#090a0c]/90 px-2 py-0.5 text-paper">Visible carrier</span>
          <span className="rounded bg-[#090a0c]/90 px-2 py-0.5 text-[#e8a838]">LSB Bit 0</span>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          value={shutter}
          onChange={(e) => setShutter(Number(e.target.value))}
          aria-label="Slide between visible carrier and least significant bit plane"
          className="absolute inset-0 size-full cursor-ew-resize opacity-0"
        />
      </div>

      {/* Live Controls & Real-Time Bit Readout */}
      <div className="divide-y divide-white/[0.08] border-t border-white/[0.09]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3">
          <label htmlFor="hero-sample-input" className="text-xs text-ash shrink-0">
            Test phrase
          </label>
          <input
            id="hero-sample-input"
            type="text"
            maxLength={48}
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
            placeholder="Type to shift the bit plane…"
            className="wl-input !min-h-9 !py-1.5 !text-sm font-mono"
          />
          <span className="font-mono text-xs tabular-nums text-ash sm:hidden">
            {embeddedBits.length} bits
          </span>
        </div>

        <div className="grid grid-cols-3 divide-x divide-white/[0.08] font-mono text-xs tabular-nums">
          {[
            ['R', inspectedRgb[0]],
            ['G', inspectedRgb[1]],
            ['B', inspectedRgb[2]],
          ].map(([ch, val]) => {
            const bin = toBin(val);
            return (
              <div key={ch} className="px-3 py-2.5 flex items-center justify-between gap-1">
                <span className="text-ash">{ch}</span>
                <span className="text-quiet hidden sm:inline">{bin.slice(0, 7)}</span>
                <span className="rounded bg-[#e8a838]/20 px-1.5 py-0.5 font-semibold text-[#e8a838]">
                  {bin.slice(7)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}
