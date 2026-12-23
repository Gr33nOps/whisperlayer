import React, { useEffect, useRef, useState } from 'react';
import { ImageUp, Loader2 } from 'lucide-react';
import { useTiffSupport } from '../engineContext';
import { formatBytes } from '../services/api';

/** A black mount. Empty it asks for a picture; loaded it shows the print. */
export default function DropZone({
  onFileSelect,
  selectedFile,
  previewUrl,
  metadata,
  onClear,
  losslessOnly = false,
  title = 'Choose a picture',
  compact = false,
  loading = false,
  scanning = false,
}) {
  const inputRef = useRef(null);
  const tiff = useTiffSupport();
  const [dragging, setDragging] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const accept = `image/png,image/bmp,image/jpeg,image/webp,image/gif,.png,.bmp,.jpg,.jpeg,.webp,.gif${
    tiff ? ',image/tiff,.tif,.tiff' : ''
  }`;
  const formats = losslessOnly
    ? `${tiff ? 'PNG, BMP or TIFF' : 'PNG or BMP'}, exactly as it was saved`
    : `PNG, BMP, ${tiff ? 'TIFF, ' : ''}JPG, WebP or GIF`;
  const locked = loading || scanning;

  useEffect(() => setImgFailed(false), [previewUrl, selectedFile]);

  const pick = (files) => {
    if (files?.[0]) onFileSelect(files[0]);
  };

  return (
    <div className="min-w-0">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = '';
        }}
      />

      <button
        type="button"
        disabled={locked}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!locked) pick(e.dataTransfer.files);
        }}
        aria-label={selectedFile ? `Replace picture: ${selectedFile.name}` : title}
        className={`group relative grid w-full place-items-center overflow-hidden bg-film text-paper ${
          compact ? 'h-44 sm:h-52' : 'h-64 sm:h-80 lg:h-[26rem]'
        }`}
      >
        {selectedFile && previewUrl && !imgFailed ? (
          <img
            key={previewUrl}
            src={previewUrl}
            alt=""
            onError={() => setImgFailed(true)}
            className="develop absolute inset-0 size-full object-contain p-3"
          />
        ) : (
          <span className="flex max-w-[24rem] flex-col items-center px-6 text-center">
            <ImageUp aria-hidden="true" className="mb-3 h-8 w-8 text-signal" strokeWidth={1.6} />
            <span
              className={`font-display font-extrabold leading-none group-hover:text-signal ${
                compact ? 'text-3xl' : 'text-4xl sm:text-5xl'
              }`}
            >
              {selectedFile ? 'Picture loaded, no preview' : title}
            </span>
            {!selectedFile && (
              <span className="mt-2.5 text-balance text-base text-blush">Drop it here or browse. {formats}.</span>
            )}
          </span>
        )}

        {dragging && (
          <span className="absolute inset-0 grid place-items-center bg-signal font-display text-5xl font-extrabold text-ink">
            Drop to load
          </span>
        )}
        {loading && (
          <span className="absolute inset-0 grid place-items-center bg-film/80">
            <span className="inline-flex items-center gap-2.5 font-semibold">
              <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-signal" />
              Reading the picture
            </span>
          </span>
        )}
        {scanning && (
          <span
            aria-hidden="true"
            className="expose absolute inset-y-0 left-0 w-1/3 bg-signal/40 mix-blend-screen"
          />
        )}
      </button>

      {selectedFile && (
        <div className="flex items-start justify-between gap-4 pt-2.5 text-base">
          <div className="min-w-0">
            <p className="truncate font-semibold" title={selectedFile.name}>
              {selectedFile.name}
            </p>
            <p className="text-ink-soft">
              {metadata
                ? `${metadata.format}, ${metadata.width} × ${metadata.height}, ${formatBytes(metadata.file_size)}`
                : formatBytes(selectedFile.size)}
            </p>
          </div>
          {onClear && !locked && (
            <button type="button" onClick={onClear} className="link min-h-11 shrink-0">
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}
