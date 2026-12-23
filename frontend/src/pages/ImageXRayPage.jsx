import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import DropZone from '../components/DropZone';
import { Problem } from '../components/Message';
import PageHeader from '../components/PageHeader';
import SplitStage from '../components/SplitStage';
import { analyzeXRay, formatBytes, loadPixels } from '../services/api';

const VIEW_GROUPS = [
  {
    name: 'One bit of',
    views: [
      { id: 'Combined LSB', short: 'All', label: 'All bits' },
      { id: 'R-LSB', short: 'Red', label: 'Red bits' },
      { id: 'G-LSB', short: 'Green', label: 'Green bits' },
      { id: 'B-LSB', short: 'Blue', label: 'Blue bits' },
    ],
  },
  {
    name: 'Full color of',
    views: [
      { id: 'Original', short: 'All', label: 'Picture' },
      { id: 'Red', short: 'Red', label: 'Red' },
      { id: 'Green', short: 'Green', label: 'Green' },
      { id: 'Blue', short: 'Blue', label: 'Blue' },
    ],
  },
];
const VIEWS = VIEW_GROUPS.flatMap((group) => group.views);

const CHANNELS = ['Red', 'Green', 'Blue'];
const CHANNEL_COLORS = ['#c22a1c', '#1c7d4d', '#2a5fc0'];

const MAX_FRAME = 1100;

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
  const [position, setPosition] = useState(null);
  const [balances, setBalances] = useState([0, 0, 0]);

  const originalCanvasRef = useRef(null);
  const processedCanvasRef = useRef(null);

  const inspectFile = async (file, originalFile = null) => {
    setError('');
    setLoading(true);
    setImageFile(file);
    setPosition(null);
    try {
      const data = await analyzeXRay({ image: file, bitPlane: 0 });
      const px = data.pixels ?? (await loadPixels(file, data.layers.original));
      setAnalysis(data);
      setPixels(px);
      if (originalFile) {
        try {
          const origPx = await loadPixels(originalFile);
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
      setImageFile(null);
      setAnalysis(null);
      setPixels(null);
      setOrigPixels(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sharedArtifact?.encodedFile && !imageFile) {
      inspectFile(sharedArtifact.encodedFile, sharedArtifact.originalFile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedArtifact]);

  const w = pixels?.width ?? 1;
  const h = pixels?.height ?? 1;
  const frameScale = Math.min(1, MAX_FRAME / Math.max(w, h));
  const frameW = Math.max(1, Math.round(w * frameScale));
  const frameH = Math.max(1, Math.round(h * frameScale));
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

    // Sample straight from source pixels so cost depends on the viewport, not the image size
    function drawLayer(canvas, sourcePixels, mode) {
      const ctx = canvas?.getContext('2d');
      if (!ctx) return;

      const src = sourcePixels.data;
      const frame = ctx.createImageData(frameW, frameH);
      const out = frame.data;
      const rgbIdx = CHANNELS.indexOf(mode);
      const lsbIdx = ['R-LSB', 'G-LSB', 'B-LSB'].indexOf(mode);
      const left = (w - w / zoom) / 2;
      const top = (h - h / zoom) / 2;

      for (let y = 0; y < frameH; y += 1) {
        const sy = Math.min(h - 1, Math.floor(top + ((y + 0.5) * h) / zoom / frameH));
        for (let x = 0; x < frameW; x += 1) {
          const sx = Math.min(w - 1, Math.floor(left + ((x + 0.5) * w) / zoom / frameW));
          const from = (sy * w + sx) * 4;
          const to = (y * frameW + x) * 4;
          for (let c = 0; c < 3; c += 1) {
            if (mode === 'Original') out[to + c] = src[from + c];
            else if (rgbIdx >= 0) out[to + c] = rgbIdx === c ? src[from + c] : 0;
            else out[to + c] = src[from + (lsbIdx >= 0 ? lsbIdx : c)] & mask ? 255 : 0;
          }
          out[to + 3] = mode === 'Original' ? src[from + 3] : 255;
        }
      }
      ctx.putImageData(frame, 0, 0);
    }

    drawLayer(originalCanvasRef.current, origPixels, 'Original');
    drawLayer(processedCanvasRef.current, pixels, view);
  }, [pixels, origPixels, view, mask, zoom, w, h, frameW, frameH]);

  const signature = analysis?.statistics?.whisperlayer_signature;

  const isBitView = view.endsWith('LSB');
  const viewLabel = VIEWS.find((v) => v.id === view).label;
  const layerLabel =
    view === 'Original'
      ? origPixels !== pixels
        ? 'With the secret'
        : 'Picture'
      : isBitView
        ? `${viewLabel}, plane ${plane}`
        : viewLabel;

  const inspectPointer = (e) => {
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
  };

  return (
    <section className="wrap pb-20">
      <PageHeader
        title="X-Ray"
        action={
          sharedArtifact?.encodedFile &&
          imageFile !== sharedArtifact.encodedFile && (
            <button
              type="button"
              disabled={loading}
              onClick={() => inspectFile(sharedArtifact.encodedFile, sharedArtifact.originalFile)}
              className="link min-h-11"
            >
              Open the picture you just sealed
            </button>
          )
        }
      >
        Every color is three numbers of eight bits. Lay them out separately and hidden data shows as
        a patch of even noise.
      </PageHeader>

      {!pixels ? (
        <div className="sheet space-y-4 p-3 sm:p-5">
          <DropZone
            title="Choose a picture to examine"
            loading={loading}
            onFileSelect={(file) => inspectFile(file, null)}
          />
          <Problem>{error}</Problem>
        </div>
      ) : (
        <div className="grid items-start lg:grid-cols-[minmax(0,1fr)_21rem]">
          {/* Light table */}
          <div className="min-w-0 bg-film">
            <div className="relative grid place-items-center p-3 sm:p-5">
              <SplitStage
                className="mx-auto w-full"
                style={{ aspectRatio: `${w} / ${h}`, maxWidth: `calc(68vh * ${w / h})` }}
                leftLabel={origPixels !== pixels ? 'Before' : 'Picture'}
                rightLabel={layerLabel}
                ariaLabel="Move the edge between the picture and its layer"
                onPointerMove={inspectPointer}
                left={
                  <canvas
                    ref={originalCanvasRef}
                    width={frameW}
                    height={frameH}
                    role="img"
                    aria-label="Picture"
                    className="size-full"
                    style={{ imageRendering: zoom > 1 ? 'pixelated' : 'auto' }}
                  />
                }
                right={
                  <canvas
                    ref={processedCanvasRef}
                    width={frameW}
                    height={frameH}
                    role="img"
                    aria-label={`${viewLabel} view`}
                    className="size-full"
                    style={{ imageRendering: zoom > 1 ? 'pixelated' : 'auto' }}
                  />
                }
              />
              {loading && (
                <span className="absolute inset-0 grid place-items-center bg-film/80">
                  <Loader2 aria-label="Reading the picture" className="h-7 w-7 animate-spin text-signal" />
                </span>
              )}
            </div>

            <div className="flex flex-col gap-5 px-3 pb-6 sm:px-5">
              <div className="flex flex-wrap justify-between gap-x-8 gap-y-4">
                {VIEW_GROUPS.map((group) => (
                  <div key={group.name}>
                    <span aria-hidden="true" className="mb-2 block text-base">
                      {group.name}
                    </span>
                    <div className="switch" role="group" aria-label={group.name}>
                      {group.views.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          aria-pressed={view === v.id}
                          onClick={() => setView(v.id)}
                        >
                          {v.short}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
                <div>
                  <div className="mb-2 flex justify-between gap-6 text-base">
                    <span>Bit plane 7, most visible</span>
                    <span>0, hidden</span>
                  </div>
                  <div className="switch w-full" role="group" aria-label="Bit plane">
                    {[7, 6, 5, 4, 3, 2, 1, 0].map((p) => (
                      <button
                        key={p}
                        type="button"
                        aria-label={`Bit plane ${p}`}
                        aria-pressed={isBitView && plane === p}
                        onClick={() => {
                          setPlane(p);
                          if (!isBitView) setView('Combined LSB');
                        }}
                        className="flex-1 !px-0 tabular-nums sm:!px-4"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span id="zoom-label" className="mb-2 block text-base">
                    Zoom
                  </span>
                  <div className="switch" role="group" aria-labelledby="zoom-label">
                    {[1, 2, 4].map((z) => (
                      <button
                        key={z}
                        type="button"
                        aria-pressed={zoom === z}
                        onClick={() => {
                          setZoom(z);
                          setPosition(null);
                        }}
                      >
                        {z}×
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Reading for the pixel under the pointer */}
          <aside className="sheet p-3 pt-5 sm:p-6 lg:min-h-full" aria-label="Readings">
            <div className="grid grid-cols-[4.5rem_1fr_1fr] items-end gap-3">
              <div
                role="img"
                aria-label={`Pixel color rgb ${pixel.join(', ')}`}
                className="h-full min-h-[4.5rem] border-2 border-ink"
                style={{ backgroundColor: `rgb(${pixel.join(',')})` }}
              />
              {['x', 'y'].map((axis) => (
                <label key={axis} className="font-semibold">
                  {axis === 'x' ? 'Across' : 'Down'}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={(axis === 'x' ? w : h) - 1}
                    value={cursor[axis]}
                    onChange={(e) => {
                      const limit = (axis === 'x' ? w : h) - 1;
                      const value = Math.trunc(Number(e.target.value)) || 0;
                      setPosition({ ...cursor, [axis]: Math.max(0, Math.min(limit, value)) });
                    }}
                    className="field mt-1 !px-2.5 tabular-nums"
                  />
                </label>
              ))}
            </div>

            <table className="data mt-5 w-full">
              <caption className="sr-only">Value and bits of each color at this pixel</caption>
              <tbody>
                {CHANNELS.map((channel, c) => (
                  <tr key={channel}>
                    <th scope="row" className="py-1 pr-2 text-left font-sans font-semibold">
                      {channel}
                    </th>
                    <td className="pr-3 text-right">{pixel[c]}</td>
                    <td className="text-right">
                      <span aria-label={pixel[c].toString(2).padStart(8, '0')}>
                        {[...pixel[c].toString(2).padStart(8, '0')].map((bit, i) => (
                          <span
                            key={i}
                            aria-hidden="true"
                            className={`inline-block w-[1.15em] text-center ${
                              i === 7 - plane ? 'bg-ink font-bold text-signal' : ''
                            }`}
                          >
                            {bit}
                          </span>
                        ))}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h2 className="mt-7 text-2xl">Bits set in plane {plane}</h2>
            <p className="mt-1 text-base text-ink-soft">Random data sits close to half.</p>
            <div className="mt-3 space-y-2">
              {CHANNELS.map((channel, c) => (
                <div key={channel} className="grid grid-cols-[3.25rem_1fr_3.5rem] items-center gap-3">
                  <span>{channel}</span>
                  <span className="relative h-3 bg-paper-edge">
                    <span
                      className="absolute inset-y-0 left-0"
                      style={{ width: `${balances[c]}%`, backgroundColor: CHANNEL_COLORS[c] }}
                    />
                    <span className="absolute -inset-y-1 left-1/2 w-[2px] bg-ink" />
                  </span>
                  <span className="text-right font-semibold tabular-nums">{balances[c].toFixed(1)}%</span>
                </div>
              ))}
            </div>

            <h2 className="mt-7 text-2xl">
              {signature?.detected ? 'WhisperLayer secret found' : 'No WhisperLayer secret'}
            </h2>
            <p className="mt-1 text-base text-ink-soft">
              {signature?.detected
                ? `${formatBytes(signature.total_container_bytes)} of sealed data starts at the first pixel.`
                : 'Bit plane 0 does not begin with the WhisperLayer marker.'}{' '}
              Entropy {analysis?.statistics.lsb_byte_entropy} of 8.
            </p>
          </aside>

          <div className="sheet flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t-2 border-ink px-3 py-3 sm:px-5 lg:col-span-2">
            <p className="min-w-0 break-words">
              <span className="font-semibold">{imageFile?.name}</span>
              {analysis?.metadata && (
                <span className="text-ink-soft">
                  {` ${analysis.metadata.format}, ${analysis.metadata.width} × ${analysis.metadata.height}, ${formatBytes(analysis.metadata.file_size)}`}
                </span>
              )}
            </p>
            <button
              type="button"
              disabled={loading}
              className="link min-h-11"
              onClick={() => {
                setImageFile(null);
                setAnalysis(null);
                setPixels(null);
                setOrigPixels(null);
                setPosition(null);
                setError('');
              }}
            >
              Examine another picture
            </button>
            {error && (
              <div className="w-full">
                <Problem>{error}</Problem>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
