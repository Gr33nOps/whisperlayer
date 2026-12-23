import React, { useCallback, useEffect, useRef, useState } from 'react';
import { bitLayer, loadSample, photoPixels, toSilverPrint, writePhrase } from '../lib/photoLab';

const W = 1200;
const H = 800;
const REST = { x: 23, y: 50 };

/**
 * The home page demonstration: a phrase is written into bit 0 of a real photograph. The print
 * looks untouched, and a lens moved across it shows the layer where the words are.
 */
export default function PrintUnderLens() {
  const [phrase, setPhrase] = useState('Meet at dusk');
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const [status, setStatus] = useState('loading');

  const stageRef = useRef(null);
  const printRef = useRef(null);
  const layerRef = useRef(null);
  const baseRef = useRef(null);
  const introRef = useRef(0);

  const placeLens = useCallback((x, y) => {
    stageRef.current?.style.setProperty('--x', `${x}%`);
    stageRef.current?.style.setProperty('--y', `${y}%`);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const render = async () => {
      baseRef.current ??= toSilverPrint(photoPixels(await loadSample(), W, H));
      const written = await writePhrase(baseRef.current, phrase);
      if (cancelled) return;
      printRef.current?.getContext('2d').putImageData(written, 0, 0);
      layerRef.current?.getContext('2d').putImageData(bitLayer(written), 0, 0);
      setStatus('ready');
    };
    render().catch(() => !cancelled && setStatus('failed'));
    return () => {
      cancelled = true;
    };
  }, [phrase]);

  // One pass of the lens on arrival shows that it moves and what it does
  useEffect(() => {
    if (status !== 'ready') return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let start = 0;
    const step = (now) => {
      start ||= now;
      const t = Math.min(1, (now - start) / 1700);
      const eased = 1 - (1 - t) ** 3;
      placeLens(88 + (REST.x - 88) * eased, REST.y);
      introRef.current = t < 1 ? requestAnimationFrame(step) : 0;
    };
    introRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(introRef.current);
  }, [status, placeLens]);

  const followPointer = (e) => {
    cancelAnimationFrame(introRef.current);
    const box = stageRef.current.getBoundingClientRect();
    const clamp = (n) => Math.max(0, Math.min(100, n));
    placeLens(
      clamp(((e.clientX - box.left) / box.width) * 100),
      clamp(((e.clientY - box.top) / box.height) * 100)
    );
  };

  return (
    <figure className="sheet p-3 sm:p-5 lg:pr-0">
      <div
        ref={stageRef}
        onPointerMove={followPointer}
        onPointerDown={followPointer}
        className={`relative aspect-[3/2] touch-pan-y select-none overflow-hidden bg-film ${open ? '' : 'cursor-none'}`}
        style={{ '--x': `${REST.x}%`, '--y': `${REST.y}%` }}
      >
        <canvas
          ref={printRef}
          width={W}
          height={H}
          role="img"
          aria-label="Black and white photograph of London at dusk. It looks unchanged."
          className={`absolute inset-0 size-full ${status === 'ready' ? 'develop' : 'opacity-0'}`}
        />
        <canvas
          ref={layerRef}
          width={W}
          height={H}
          role="img"
          aria-label={`The hidden layer of the same photograph, which reads: ${phrase}`}
          className={`lens-layer absolute inset-0 size-full ${open ? 'is-open' : ''} ${
            opening ? 'is-moving' : ''
          } ${
            status === 'ready' ? '' : 'opacity-0'
          }`}
          onTransitionEnd={() => setOpening(false)}
        />
        {status === 'ready' && !open && !opening && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute aspect-square w-[29%] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-paper-white"
            style={{ left: 'var(--x)', top: 'var(--y)' }}
          />
        )}
        {status === 'failed' && (
          <p className="absolute inset-0 grid place-items-center px-6 text-center text-paper">
            The sample photograph did not load. The tools still work without it.
          </p>
        )}
      </div>

      <figcaption className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-end lg:pr-12">
        <div className="min-w-0 flex-1">
          <label htmlFor="hero-phrase" className="field-label">
            Write something into this photograph
          </label>
          <input
            id="hero-phrase"
            type="text"
            maxLength={36}
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            className="field"
          />
        </div>
        <button
          type="button"
          aria-pressed={open}
          onClick={() => {
            cancelAnimationFrame(introRef.current);
            setOpening(true);
            setOpen((v) => !v);
          }}
          className="btn btn-line sm:min-w-[13.5rem]"
        >
          {open ? 'Show the photograph' : 'Show the whole layer'}
        </button>
      </figcaption>
    </figure>
  );
}
