import React, { useState } from 'react';

/** Two aligned layers divided by a draggable edge. */
export default function SplitStage({
  left,
  right,
  leftLabel,
  rightLabel,
  ariaLabel,
  className = '',
  style,
  onPointerMove,
}) {
  const [split, setSplit] = useState(50);
  const tag = 'absolute top-0 px-3 py-1.5 text-sm font-semibold transition-opacity duration-150';

  return (
    <div
      className={`relative isolate touch-pan-y select-none overflow-hidden bg-film ${className}`}
      style={style}
      onPointerMove={onPointerMove}
    >
      <div className="absolute inset-0">{left}</div>
      <div className="absolute inset-0 bg-film" style={{ clipPath: `inset(0 0 0 ${split}%)` }}>
        {right}
      </div>

      <div aria-hidden="true" className="pointer-events-none">
        <span className={`${tag} left-0 bg-paper text-ink ${split < 20 ? 'opacity-0' : ''}`}>
          {leftLabel}
        </span>
        <span className={`${tag} right-0 bg-signal text-ink ${split > 80 ? 'opacity-0' : ''}`}>
          {rightLabel}
        </span>
        <span
          className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-signal"
          style={{ left: `${split}%` }}
        />
        <span
          className="absolute bottom-0 h-11 w-7 -translate-x-1/2 bg-signal"
          style={{ left: `clamp(14px, ${split}%, calc(100% - 14px))` }}
        >
          <span className="absolute inset-y-3 left-[9px] w-[2px] bg-ink" />
          <span className="absolute inset-y-3 right-[9px] w-[2px] bg-ink" />
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        value={split}
        onChange={(e) => setSplit(Number(e.target.value))}
        aria-label={ariaLabel}
        className="peer absolute inset-0 m-0 size-full cursor-ew-resize touch-pan-y opacity-0"
      />
      <div className="pointer-events-none absolute inset-0 peer-focus-visible:shadow-[inset_0_0_0_4px_#f7b02e]" />
    </div>
  );
}
