import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, Check, Copy, Download, AlertTriangle, Loader2 } from 'lucide-react';
import DropZone from '../components/DropZone';
import { useTiffSupport } from '../engineContext';
import {
  downloadBase64File,
  formatBytes,
  inspectImage,
  revealSecret,
} from '../services/api';

export default function RevealSecretPage({ sharedArtifact }) {
  const tiff = useTiffSupport();
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [metadata, setMetadata] = useState(null);
  const [inspecting, setInspecting] = useState(false);

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState('');
  const [lossyWarning, setLossyWarning] = useState('');
  const [recovered, setRecovered] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleImageSelect = async (file) => {
    setError('');
    setLossyWarning('');
    setRecovered(null);
    setImageFile(file);
    setMetadata(null);
    setInspecting(true);

    const localUrl = URL.createObjectURL(file);
    setPreviewUrl(localUrl);

    try {
      const data = await inspectImage(file);
      setMetadata(data.metadata);
      if (data.preview_url) {
        URL.revokeObjectURL(localUrl);
        setPreviewUrl(data.preview_url);
      }
      if (!data.metadata.is_lossless_carrier) {
        setLossyWarning(
          `${data.metadata.format} uses lossy or palette encoding that alters LSB bits. Use the original ${tiff ? 'PNG, BMP, or TIFF' : 'PNG or BMP'} file.`
        );
      }
    } catch (err) {
      URL.revokeObjectURL(localUrl);
      setError(err.message);
      setImageFile(null);
      setPreviewUrl(null);
    } finally {
      setInspecting(false);
    }
  };

  const handleReveal = async (e) => {
    e.preventDefault();
    setError('');
    setRecovered(null);

    if (!imageFile) return setError('Choose a WhisperLayer image.');
    if (!password) return setError('Enter the decryption password.');

    setBusy(true);
    try {
      const data = await revealSecret({ image: imageFile, password });
      setRecovered(data);
      setPassword('');
    } catch (err) {
      setError(err.message);
      if (err.lossyWarning) setLossyWarning(err.lossyWarning);
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!recovered?.message) return;
    try {
      await navigator.clipboard.writeText(recovered.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <section className="mx-auto w-full max-w-[1220px] px-4 pt-7 pb-16 sm:px-6 sm:pt-10 lg:px-8 lg:pt-14">
      <div className="border-b border-white/[0.09] pb-5 mb-6 sm:pb-6 sm:mb-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.035em] text-paper sm:text-4xl">
            Reveal a secret
          </h1>
          <p className="mt-1.5 text-sm text-ash">
            Authenticate the carrier image and recover the hidden payload.
          </p>
        </div>

        {sharedArtifact?.encodedFile && imageFile !== sharedArtifact.encodedFile && (
          <button
            type="button"
            disabled={busy || inspecting}
            onClick={() => handleImageSelect(sharedArtifact.encodedFile)}
            className="min-h-10 text-sm text-[#e8a838] hover:underline"
          >
            Use last encoded image
          </button>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-12 md:gap-7 lg:gap-8 items-start">
        {/* LEFT: Upload & Password Form */}
        <form onSubmit={handleReveal} className="md:col-span-5 wl-surface p-4 sm:p-6 space-y-4">
          <DropZone
            title="Choose a WhisperLayer image"
            losslessOnly
            selectedFile={imageFile}
            previewUrl={previewUrl}
            metadata={metadata}
            loading={inspecting}
            scanning={busy}
            onFileSelect={handleImageSelect}
            onClear={() => {
              setImageFile(null);
              setPreviewUrl(null);
              setMetadata(null);
              setRecovered(null);
              setError('');
              setLossyWarning('');
            }}
          />

          {lossyWarning && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#e8a838]/35 bg-[#e8a838]/[0.08] px-3.5 py-2.5 text-xs text-[#f3c163] leading-relaxed">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#e8a838]" />
              <span>{lossyWarning}</span>
            </div>
          )}

          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="off"
              aria-label="Decryption password"
              placeholder="Decryption password"
              className="wl-input pr-12"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex size-9 items-center justify-center rounded text-ash hover:text-paper transition-colors"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {error && (
            <p role="alert" className="text-sm text-[#e05a52]">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy || inspecting} className="wl-btn-primary w-full">
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Authenticating…
              </>
            ) : (
              'Reveal secret'
            )}
          </button>
        </form>

        {/* RIGHT: Recovered Output Stage */}
        <div className="md:col-span-7">
          <AnimatePresence mode="wait">
            {recovered ? (
              <motion.div
                key="recovered"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.19, 1, 0.22, 1] }}
                className="wl-surface p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
                  <span
                    role="status"
                    className="inline-flex items-center gap-2 text-sm font-medium text-[#4ac98b]"
                  >
                    <Check className="h-4 w-4" />
                    Verified {recovered.cipher}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-ash">
                    WLYR v{recovered.format_version} · {formatBytes(recovered.container_bytes)}
                  </span>
                </div>

                {recovered.has_message && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-ash">Recovered message</span>
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center gap-1.5 text-xs text-[#e8a838] hover:underline"
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div className="rounded-lg border border-white/[0.08] bg-[#0c0d10] p-4 text-[15px] whitespace-pre-wrap break-words text-paper leading-relaxed">
                      {recovered.message}
                    </div>
                  </div>
                )}

                {recovered.has_file && recovered.file && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      className="wl-btn-secondary w-full justify-between"
                      onClick={() =>
                        downloadBase64File(
                          recovered.file.content_base64,
                          recovered.file.filename,
                          recovered.file.mime_type
                        )
                      }
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Download className="h-4 w-4 shrink-0 text-[#e8a838]" />
                        <span className="truncate">{recovered.file.filename}</span>
                      </span>
                      <span className="font-mono text-xs text-ash shrink-0">
                        {formatBytes(recovered.file.size)}
                      </span>
                    </button>

                    {recovered.file.text_preview && (
                      <pre className="rounded-lg border border-white/[0.08] bg-[#0c0d10] p-4 font-mono text-xs text-ash whitespace-pre-wrap break-words max-h-52 overflow-y-auto">
                        {recovered.file.text_preview}
                      </pre>
                    )}
                  </div>
                )}

                <div className="border-t border-white/[0.08] pt-3.5 text-xs">
                  <span className="text-quiet">Carrier SHA-256 · </span>
                  <code className="font-mono text-ash break-all">
                    {recovered.carrier_metadata.sha256}
                  </code>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="hidden md:flex min-h-[260px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#111317]/40 p-8 text-center text-sm text-quiet"
              >
                Recovered text and attached files will appear here after AES-256-GCM authentication.
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
