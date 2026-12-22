import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Upload, Loader2, X, Image as ImageIcon } from 'lucide-react';
import { useTiffSupport } from '../engineContext';
import { formatBytes } from '../services/api';

export default function DropZone({
  onFileSelect,
  selectedFile,
  previewUrl,
  metadata,
  onClear,
  title = 'Choose an image',
  losslessOnly = false,
  compact = false,
  loading = false,
  scanning = false,
}) {
  const inputRef = useRef(null);
  const tiff = useTiffSupport();
  const accept = `image/png,image/bmp,image/jpeg,image/webp,image/gif,.png,.bmp,.jpg,.jpeg,.webp,.gif${
    tiff ? ',image/tiff,.tif,.tiff' : ''
  }`;
  const subtitle = losslessOnly
    ? `Lossless ${tiff ? 'PNG, BMP, or TIFF' : 'PNG or BMP'}`
    : `PNG, BMP, ${tiff ? 'TIFF, ' : ''}JPG, WebP, or GIF`;
  const locked = loading || scanning;
  const [dragging, setDragging] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [previewUrl, selectedFile]);

  const pick = (files) => {
    if (files && files[0]) onFileSelect(files[0]);
  };

  return (
    <div className="relative min-w-0 w-full">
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

      <motion.button
        type="button"
        disabled={locked}
        whileTap={{ scale: 0.992 }}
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
        aria-label={selectedFile ? `Replace ${title}` : title}
        className={`relative flex w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border py-5 text-center transition-colors ${
          selectedFile ? 'px-10' : 'px-4'
        } ${
          dragging
            ? 'border-[#e8a838] bg-[#e8a838]/[0.07]'
            : selectedFile
              ? 'border-white/[0.14] bg-[#0c0d10] hover:border-[#e8a838]/60'
              : 'border-dashed border-white/[0.18] bg-[#0c0d10]/80 hover:border-[#e8a838]/70 hover:bg-[#111317]'
        } ${compact ? 'min-h-[112px]' : 'min-h-[168px]'}`}
      >
        {/* Optical scanning light sweep while encrypting/authenticating */}
        {scanning && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-transparent via-[#e8a838]/20 to-transparent animate-scan-sweep"
          />
        )}

        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin text-[#e8a838]" />
        ) : previewUrl && selectedFile && !imgFailed ? (
          <img
            src={previewUrl}
            alt={selectedFile.name}
            onError={() => setImgFailed(true)}
            className={`${compact ? 'h-14 w-24' : 'h-24 w-40'} rounded border border-white/15 bg-[#090a0c] object-cover`}
          />
        ) : selectedFile ? (
          <ImageIcon className="h-5 w-5 text-[#e8a838]" />
        ) : (
          <Upload className="h-5 w-5 text-ash" />
        )}

        <span className="max-w-full truncate text-sm font-medium text-paper">
          {loading ? 'Reading image…' : selectedFile?.name || title}
        </span>

        <span className="max-w-full font-mono text-xs tabular-nums text-ash leading-snug break-words">
          {metadata
            ? `${metadata.format} · ${metadata.width} × ${metadata.height} · ${formatBytes(metadata.file_size)}`
            : selectedFile
              ? `${formatBytes(selectedFile.size)} · Click to replace`
              : subtitle}
        </span>
      </motion.button>

      {selectedFile && onClear && !locked && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClear();
          }}
          aria-label="Remove image"
          className="absolute top-2.5 right-2.5 grid size-7 place-items-center rounded border border-white/[0.12] bg-[#090a0c]/90 text-ash hover:border-[#e05a52]/60 hover:text-[#e05a52] transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
