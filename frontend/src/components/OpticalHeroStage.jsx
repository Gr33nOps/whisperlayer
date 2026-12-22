import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';

const STAGE_W = 480;
const STAGE_H = 320;

/**
 * Interactive optical pixel stage on Home using a real dusk city photograph (/sample-dusk.jpg):
 * - Left side of shutter: the real carrier photograph (visually unchanged by LSB embedding).
 * - Right side of shutter: its actual Bit-0 (LSB) plane with embedded phrase bits highlighted
 *   in tungsten amber across the top rows against monochrome darkroom carrier bit grain.
 * - Dragging right moves the shutter blade right 1:1 with zero inversion or lag.
 */
export default function OpticalHeroStage() {
  const [sampleText, setSampleText] = useState('meet at dusk');
  const [split, setSplit] = useState(54);
  const [animateSplit, setAnimateSplit] = useState(false);
  const [hoverPos, setHoverPos] = useState({ x: 96, y: 24 });
  const [isHovering, setIsHovering] = useState(false);
  const [basePixels, setBasePixels] = useState(null);

  const visibleCanvasRef = useRef(null);
  const lsbCanvasRef = useRef(null);
  const [encodedPixels, setEncodedPixels] = useState(null);

  // Load the real dusk photograph once into an exact 480x320 RGBA pixel buffer
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const scratch = document.createElement('canvas');
      scratch.width = STAGE_W;
      scratch.height = STAGE_H;
      const ctx = scratch.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, STAGE_W, STAGE_H);
      setBasePixels(ctx.getImageData(0, 0, STAGE_W, STAGE_H).data);
    };
    img.src = '/sample-dusk.jpg';
    return () => {
      cancelled = true;
    };
  }, []);

  // Build whitened WLYR-like bit stream from user's live test phrase
  const embeddedBits = useMemo(() => {
    const bytes = new TextEncoder().encode(sampleText || ' ');
    const bits = [0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0]; // "WL"
    for (let i = 0; i < bytes.length; i += 1) {
      const b = bytes[i] ^ ((i * 73 + 193) & 0xff);
      for (let shift = 7; shift >= 0; shift -= 1) {
        bits.push((b >> shift) & 1);
      }
    }
    return bits;
  }, [sampleText]);

  // Write real embedded bits into the photograph's RGB Bit-0 plane and render both canvases
  useEffect(() => {
    if (!basePixels) return;
    const visCanvas = visibleCanvasRef.current;
    const lsbCanvas = lsbCanvasRef.current;
    if (!visCanvas || !lsbCanvas) return;

    const visCtx = visCanvas.getContext('2d');
    const lsbCtx = lsbCanvas.getContext('2d');
    if (!visCtx || !lsbCtx) return;

    const visData = visCtx.createImageData(STAGE_W, STAGE_H);
    const lsbData = lsbCtx.createImageData(STAGE_W, STAGE_H);

    // Scale visual payload band proportionally to phrase length so typing visibly expands the embedded rows
    const totalPayloadBits = Math.min(STAGE_W * STAGE_H * 3, embeddedBits.length * 190);
    let bitIdx = 0;

    for (let i = 0, p = 0; i < basePixels.length; i += 4, p += 1) {
      let r = basePixels[i];
      let g = basePixels[i + 1];
      let b = basePixels[i + 2];

      const inPayloadBand = p * 3 < totalPayloadBits;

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

      visData.data[i] = r;
      visData.data[i + 1] = g;
      visData.data[i + 2] = b;
      visData.data[i + 3] = 255;

      const bitSum = (r & 1) + (g & 1) + (b & 1); // 0..3
      if (inPayloadBand) {
        if (bitSum >= 2) {
          lsbData.data[i] = 232;
          lsbData.data[i + 1] = 168;
          lsbData.data[i + 2] = 56;
        } else if (bitSum === 1) {
          lsbData.data[i] = 104;
          lsbData.data[i + 1] = 76;
          lsbData.data[i + 2] = 30;
        } else {
          lsbData.data[i] = 14;
          lsbData.data[i + 1] = 15;
          lsbData.data[i + 2] = 18;
        }
      } else {
        const shade = bitSum === 0 ? 12 : bitSum === 1 ? 34 : bitSum === 2 ? 68 : 118;
        lsbData.data[i] = shade;
        lsbData.data[i + 1] = shade;
        lsbData.data[i + 2] = Math.round(shade * 0.96);
      }
      lsbData.data[i + 3] = 255;
    }

    visCtx.putImageData(visData, 0, 0);
    lsbCtx.putImageData(lsbData, 0, 0);
    setEncodedPixels(visData.data);
  }, [basePixels, embeddedBits]);

  const inspectedRgb = useMemo(() => {
    if (!encodedPixels) return [188, 174, 162];
    const i = (hoverPos.y * STAGE_W + hoverPos.x) * 4;
    return [encodedPixels[i], encodedPixels[i + 1], encodedPixels[i + 2]];
  }, [hoverPos, encodedPixels]);

  const toBin = (n) => n.toString(2).padStart(8, '0');

  const jumpPreset = (target) => {
    setAnimateSplit(true);
    setSplit(target);
  };

  return (
    <motion.div
      initial={{ opacity: 0, clipPath: 'inset(3% 0% 0% 0% round 12px)' }}
      animate={{ opacity: 1, clipPath: 'inset(0% 0% 0% 0% round 12px)' }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="wl-surface overflow-hidden"
    >
      {/* Top instrument rail */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.09] px-3.5 py-2.5 sm:px-4 text-xs">
        <span className="text-ash">Interactive sample · RGB Bit 0</span>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1" role="group" aria-label="Shutter position">
            {[
              ['Visible', 100],
              ['Split', 50],
              ['Bit 0', 0],
            ].map(([label, pos]) => {
              const active =
                (pos === 100 && split > 85) ||
                (pos === 0 && split < 15) ||
                (pos === 50 && split >= 15 && split <= 85);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => jumpPreset(pos)}
                  className={`min-h-8 sm:min-h-7 rounded px-2.5 sm:px-2 font-mono text-[11px] transition-colors ${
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
        className="relative aspect-[3/2] w-full overflow-hidden bg-[#0c0d10] select-none touch-none cursor-ew-resize"
        onPointerEnter={() => setIsHovering(true)}
        onPointerLeave={() => setIsHovering(false)}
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
          className="absolute inset-0 size-full object-cover"
          aria-label="Visible carrier photograph"
        />

        <canvas
          ref={lsbCanvasRef}
          width={STAGE_W}
          height={STAGE_H}
          className="absolute inset-0 size-full object-cover pixelated"
          style={{
            clipPath: `inset(0 0 0 ${split}%)`,
            transition: animateSplit ? 'clip-path 220ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
          }}
          aria-label="Bit-0 least significant bit plane"
        />

        {/* Optical Loupe Reticle — visible only while actively inspecting */}
        {isHovering && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${((hoverPos.x + 0.5) / STAGE_W) * 100}%`,
              top: `${((hoverPos.y + 0.5) / STAGE_H) * 100}%`,
            }}
          >
            <div className="size-6 rounded-full border border-[#e8a838]/90 shadow-[0_0_0_1px_rgba(9,10,12,0.85)]" />
          </div>
        )}

        {/* Physical Shutter Blade */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-px bg-[#e8a838]"
          style={{
            left: `${split}%`,
            transition: animateSplit ? 'left 220ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
          }}
        >
        </div>

        {/* Handle stays fully inside the stage at both extremes */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 grid size-9 sm:size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[#e8a838] bg-[#090a0c] font-mono text-[11px] text-[#e8a838]"
          style={{
            left: `clamp(20px, ${split}%, calc(100% - 20px))`,
            transition: animateSplit ? 'left 220ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
          }}
        >
          ‹›
        </span>

        {/* Clean corner labels */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-3 flex justify-between text-[11px] font-medium"
        >
          <span
            className={`rounded border border-white/15 bg-[#090a0c]/90 px-2.5 py-0.5 text-paper transition-opacity duration-150 ${
              split < 18 ? 'opacity-0' : 'opacity-100'
            }`}
          >
            Visible carrier
          </span>
          <span
            className={`rounded border border-[#e8a838]/35 bg-[#090a0c]/90 px-2.5 py-0.5 text-[#e8a838] transition-opacity duration-150 ${
              split > 82 ? 'opacity-0' : 'opacity-100'
            }`}
          >
            LSB Bit 0
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          value={split}
          onChange={(e) => {
            setAnimateSplit(false);
            setSplit(Number(e.target.value));
          }}
          aria-label="Slide between visible carrier photograph and least significant bit plane"
          className="peer absolute inset-0 size-full cursor-ew-resize opacity-0"
        />
        <div className="pointer-events-none absolute inset-0 peer-focus-visible:ring-2 peer-focus-visible:ring-inset peer-focus-visible:ring-[#e8a838]" />
      </div>

      {/* Live Controls & Real-Time Bit Readout */}
      <div className="divide-y divide-white/[0.08] border-t border-white/[0.09]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 px-3.5 py-3 sm:px-4">
          <div className="flex items-center justify-between sm:block">
            <label htmlFor="hero-sample-input" className="text-xs text-ash shrink-0">
              Test phrase
            </label>
            <span className="font-mono text-xs tabular-nums text-ash sm:hidden">
              {embeddedBits.length} bits
            </span>
          </div>
          <input
            id="hero-sample-input"
            type="text"
            maxLength={48}
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
            placeholder="Type to shift the bit plane…"
            className="wl-input !min-h-10 sm:!min-h-9 !py-1.5 !text-[16px] sm:!text-sm font-mono"
          />
        </div>

        <div className="grid grid-cols-3 divide-x divide-white/[0.08] font-mono text-xs tabular-nums">
          {[
            ['R', inspectedRgb[0]],
            ['G', inspectedRgb[1]],
            ['B', inspectedRgb[2]],
          ].map(([ch, val]) => {
            const bin = toBin(val);
            return (
              <div key={ch} className="px-2.5 sm:px-3 py-2.5 flex items-center justify-between gap-1">
                <span className="text-ash">
                  {ch} <span className="sm:hidden text-quiet">{val}</span>
                </span>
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
