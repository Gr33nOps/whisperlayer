import React, { useState } from 'react';

export default function StegoCompareSlider({
  leftImage,
  rightImage,
  leftLabel = 'Original',
  rightLabel = 'Stego PNG',
  pixelated = false,
  className = '',
}) {
  const [split, setSplit] = useState(50);

  return (
    <div
      className={`relative isolate select-none touch-none overflow-hidden rounded-lg border border-white/[0.12] bg-[#0c0d10] ${
        className || 'aspect-[16/9]'
      }`}
    >
      <img
        src={leftImage}
        alt={leftLabel}
        draggable={false}
        className={`absolute inset-0 size-full object-contain ${pixelated ? 'pixelated' : ''}`}
      />

      <div
        className="absolute inset-0 bg-[#0c0d10]"
        style={{ clipPath: `inset(0 0 0 ${split}%)` }}
      >
        <img
          src={rightImage}
          alt={rightLabel}
          draggable={false}
          className={`size-full object-contain ${pixelated ? 'pixelated' : ''}`}
        />
      </div>

      {/* Tactile amber shutter blade */}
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
          {leftLabel}
        </span>
        <span
          className={`rounded border border-[#e8a838]/35 bg-[#090a0c]/90 px-2.5 py-0.5 text-[#e8a838] transition-opacity duration-150 ${
            split > 82 ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {rightLabel}
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        value={split}
        onChange={(e) => setSplit(Number(e.target.value))}
        aria-label={`Compare ${leftLabel} and ${rightLabel}`}
        className="peer absolute inset-0 size-full cursor-ew-resize opacity-0"
      />
      <div className="pointer-events-none absolute inset-0 rounded-lg peer-focus-visible:ring-2 peer-focus-visible:ring-[#e8a838]" />
    </div>
  );
}
