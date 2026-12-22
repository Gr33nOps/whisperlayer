import React, { useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Eye,
  EyeOff,
  Paperclip,
  X,
  Download,
  Copy,
  Check,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import DropZone from '../components/DropZone';
import StegoCompareSlider from '../components/StegoCompareSlider';
import {
  base64ToFile,
  downloadBase64File,
  evaluatePasswordStrength,
  formatBytes,
  hideSecret,
  inspectImage,
} from '../services/api';

export default function HideSecretPage({ onNavigate, engineMode, onShareEncodedArtifact }) {
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [metadata, setMetadata] = useState(null);
  const [conversionWarning, setConversionWarning] = useState(null);
  const [outputFormat, setOutputFormat] = useState('PNG');
  const [inspecting, setInspecting] = useState(false);

  const [message, setMessage] = useState('');
  const [secretFile, setSecretFile] = useState(null);
  const secretFileInputRef = useRef(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const strength = evaluatePasswordStrength(password);

  const handleImageSelect = async (file) => {
    setError('');
    setResult(null);
    setImageFile(file);
    setMetadata(null);
    setConversionWarning(null);
    setInspecting(true);

    const localUrl = URL.createObjectURL(file);
    setPreviewUrl(localUrl);

    try {
      const data = await inspectImage(file);
      setMetadata(data.metadata);
      setConversionWarning(data.conversion_warning);
      if (data.preview_url) {
        URL.revokeObjectURL(localUrl);
        setPreviewUrl(data.preview_url);
      }
      setOutputFormat(data.metadata.is_lossless_carrier ? data.metadata.format : 'PNG');
    } catch (err) {
      URL.revokeObjectURL(localUrl);
      setError(err.message);
      setImageFile(null);
      setPreviewUrl(null);
    } finally {
      setInspecting(false);
    }
  };

  const handleSecretFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(txt|pdf)$/i.test(file.name)) {
      setError('Attach a TXT or PDF file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Attachment exceeds the 5 MB limit.');
      return;
    }
    setError('');
    setSecretFile(file);
  };

  const estimatedBytes = useMemo(() => {
    const msgLen = message ? new TextEncoder().encode(message).length : 0;
    return msgLen + (secretFile ? secretFile.size : 0);
  }, [message, secretFile]);

  const capacityPct = metadata?.usable_payload_bytes
    ? Math.min(100, (estimatedBytes / metadata.usable_payload_bytes) * 100)
    : 0;
  const overCapacity = Boolean(metadata) && estimatedBytes > (metadata?.usable_payload_bytes || 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!imageFile || !metadata) return setError('Choose a cover image.');
    if (!message && !secretFile) return setError('Enter a message or attach a TXT or PDF file.');
    if (password.length < 4) return setError('Use at least 4 characters for your password.');
    if (password !== confirmPassword) return setError('Passwords do not match.');

    setSubmitting(true);
    try {
      const data = await hideSecret({
        image: imageFile,
        password,
        message,
        secretFile,
        outputFormat,
      });
      setResult(data);

      if (onShareEncodedArtifact) {
        const encodedFile = base64ToFile(
          data.encoded_image_base64,
          data.encoded_filename,
          data.encoded_mime_type
        );
        onShareEncodedArtifact({
          originalFile: imageFile,
          encodedFile,
          encodedPreviewUrl: data.encoded_preview_url,
          originalPreviewUrl: data.original_preview_url,
          encodedSha256: data.encoded_metadata.sha256,
        });
      }
      setPassword('');
      setConfirmPassword('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyHash = async () => {
    if (!result?.encoded_metadata?.sha256) return;
    try {
      await navigator.clipboard.writeText(result.encoded_metadata.sha256);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleReset = () => {
    setImageFile(null);
    setPreviewUrl(null);
    setMetadata(null);
    setConversionWarning(null);
    setOutputFormat('PNG');
    setMessage('');
    setSecretFile(null);
    setPassword('');
    setConfirmPassword('');
    setError('');
    setResult(null);
  };

  return (
    <section className="mx-auto w-full max-w-[1220px] px-4 pt-7 pb-16 sm:px-6 sm:pt-10 lg:px-8 lg:pt-14">
      <AnimatePresence mode="wait">
        {result ? (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: [0.19, 1, 0.22, 1] }}
            className="space-y-6"
          >
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.09] pb-6">
              <div>
                <h1 className="font-display text-3xl font-bold tracking-[-0.035em] text-paper sm:text-4xl">
                  Secret sealed.
                </h1>
                <p className="mt-1.5 text-sm text-ash">
                  Keep <span className="font-mono text-paper">{result.encoded_filename}</span>{' '}
                  uncompressed so its hidden pixels survive transfer.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 w-full sm:w-auto sm:flex sm:flex-wrap">
                <button
                  type="button"
                  className="wl-btn-primary col-span-2 sm:col-span-1"
                  onClick={() =>
                    downloadBase64File(
                      result.encoded_image_base64,
                      result.encoded_filename,
                      result.encoded_mime_type
                    )
                  }
                >
                  <Download className="h-4 w-4" />
                  Download image
                </button>
                <button
                  type="button"
                  className="wl-btn-secondary"
                  onClick={() => onNavigate('xray')}
                >
                  Open in X-Ray
                </button>
                <button
                  type="button"
                  className="wl-btn-secondary"
                  onClick={() => onNavigate('integrity')}
                >
                  Check integrity
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="col-span-2 sm:col-span-1 min-h-10 px-2 text-sm text-ash hover:text-paper transition-colors"
                >
                  Hide another
                </button>
              </div>
            </div>

            {result.conversion_warning && (
              <div className="flex items-start gap-2.5 rounded-lg border border-[#e8a838]/35 bg-[#e8a838]/[0.08] px-4 py-3 text-sm text-[#f3c163]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#e8a838]" />
                <span>{result.conversion_warning}</span>
              </div>
            )}

            <div className="grid gap-6 md:grid-cols-12 md:gap-7 lg:gap-8 items-start">
              <div className="md:col-span-7 lg:col-span-8">
                <StegoCompareSlider
                  leftImage={result.original_preview_url}
                  rightImage={result.encoded_preview_url}
                  leftLabel="Original"
                  rightLabel={`Stego ${result.encoded_metadata.format}`}
                />
              </div>

              <div className="md:col-span-5 lg:col-span-4 divide-y divide-white/[0.09] border-t border-b border-white/[0.09]">
                {[
                  ['Dimensions', `${result.encoded_metadata.width} × ${result.encoded_metadata.height}`],
                  ['Original size', formatBytes(result.original_metadata.file_size)],
                  ['Encoded size', formatBytes(result.encoded_metadata.file_size)],
                  ['Encrypted payload', formatBytes(result.embedding_stats.encrypted_packet_bytes)],
                  ['Capacity used', `${result.embedding_stats.utilization_percent}%`],
                ].map(([label, val]) => (
                  <div key={label} className="flex items-baseline justify-between py-3 text-sm">
                    <span className="text-ash">{label}</span>
                    <span className="font-mono tabular-nums text-paper">{val}</span>
                  </div>
                ))}

                <div className="py-3.5">
                  <div className="flex items-center justify-between text-xs text-ash mb-1.5">
                    <span>SHA-256 fingerprint</span>
                    <button
                      type="button"
                      onClick={handleCopyHash}
                      className="inline-flex items-center gap-1 text-[#e8a838] hover:underline"
                    >
                      {copiedHash ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedHash ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <code className="block break-all font-mono text-xs text-paper select-all">
                    {result.encoded_metadata.sha256}
                  </code>
                </div>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="form"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: [0.19, 1, 0.22, 1] }}
          >
            <div className="border-b border-white/[0.09] pb-6 mb-8">
              <h1 className="font-display text-3xl font-bold tracking-[-0.035em] text-paper sm:text-4xl">
                Hide a secret
              </h1>
              <p className="mt-1.5 text-sm text-ash">
                Upload a carrier image, enter your message or file, and lock it with a password.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="grid gap-6 md:grid-cols-12 md:gap-7 lg:gap-8 items-start"
            >
              {/* LEFT BENCH: Cover image, capacity meter, carrier format */}
              <div className="md:col-span-5 wl-surface p-4 sm:p-6 space-y-4">
                <div>
                  <span className="block text-sm font-medium text-paper mb-2">Cover image</span>
                  <DropZone
                    title="Choose a cover image"
                    selectedFile={imageFile}
                    previewUrl={previewUrl}
                    metadata={metadata}
                    loading={inspecting}
                    scanning={submitting}
                    onFileSelect={handleImageSelect}
                    onClear={() => {
                      setImageFile(null);
                      setPreviewUrl(null);
                      setMetadata(null);
                      setConversionWarning(null);
                      setError('');
                    }}
                  />
                  {!imageFile && !inspecting && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await fetch('/sample-dusk.jpg');
                          if (!res.ok) throw new Error('Sample unavailable');
                          const blob = await res.blob();
                          handleImageSelect(new File([blob], 'sample-dusk.jpg', { type: 'image/jpeg' }));
                        } catch {
                          setError('Could not load sample photo.');
                        }
                      }}
                      className="mt-2 text-xs text-ash hover:text-[#e8a838] transition-colors"
                    >
                      Try with sample photo (London dusk)
                    </button>
                  )}
                </div>

                {conversionWarning && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-[#e8a838]/35 bg-[#e8a838]/[0.08] px-3.5 py-2.5 text-xs text-[#f3c163] leading-relaxed">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#e8a838]" />
                    <span>{conversionWarning}</span>
                  </div>
                )}

                {metadata && (
                  <div className="divide-y divide-white/[0.08] border-t border-b border-white/[0.08]">
                    <div className="py-3.5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ash">Capacity</span>
                        <span
                          className={`font-mono tabular-nums ${
                            overCapacity ? 'text-[#e05a52]' : 'text-paper'
                          }`}
                        >
                          {formatBytes(estimatedBytes)} / {formatBytes(metadata.usable_payload_bytes)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className={`h-full transition-all duration-300 ${
                            overCapacity ? 'bg-[#e05a52]' : 'bg-[#e8a838]'
                          }`}
                          style={{
                            width: `${Math.max(estimatedBytes > 0 ? 2 : 0, capacityPct)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between py-3.5">
                      <span className="text-xs text-ash">Output carrier</span>
                      <div className="inline-flex gap-1.5">
                        {(engineMode === 'python' ? ['PNG', 'BMP', 'TIFF'] : ['PNG', 'BMP']).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            aria-pressed={outputFormat === fmt}
                            onClick={() => setOutputFormat(fmt)}
                            className={`min-h-9 rounded px-3 font-mono text-xs transition-colors ${
                              outputFormat === fmt
                                ? 'bg-[#f2f0eb] text-[#090a0c] font-semibold'
                                : 'border border-white/[0.12] text-ash hover:text-paper'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT BENCH: Secret payload, password, submit */}
              <div className="md:col-span-7 wl-surface p-4 sm:p-6 space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label htmlFor="secret-message" className="text-sm font-medium text-paper">
                      Secret message
                    </label>
                    {message.length > 0 && (
                      <span className="font-mono text-xs tabular-nums text-ash">
                        {message.length.toLocaleString()} chars
                      </span>
                    )}
                  </div>
                  <textarea
                    id="secret-message"
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Write what only the recipient should read…"
                    className="wl-input min-h-[124px] resize-y"
                  />

                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    <input
                      ref={secretFileInputRef}
                      type="file"
                      accept=".txt,.pdf,text/plain,application/pdf"
                      className="hidden"
                      onChange={handleSecretFileChange}
                    />
                    <button
                      type="button"
                      onClick={() => secretFileInputRef.current?.click()}
                      className="wl-btn-secondary !min-h-9 !px-3 !text-xs"
                    >
                      <Paperclip className="h-3.5 w-3.5 text-[#e8a838]" />
                      Attach TXT or PDF
                    </button>

                    {secretFile && (
                      <button
                        type="button"
                        onClick={() => setSecretFile(null)}
                        className="inline-flex min-h-9 items-center gap-2 rounded border border-[#e8a838]/40 bg-[#e8a838]/10 px-3 text-xs text-paper hover:border-[#e05a52]/60"
                        aria-label={`Remove ${secretFile.name}`}
                      >
                        <span className="max-w-48 truncate">{secretFile.name}</span>
                        <span className="font-mono text-ash">{formatBytes(secretFile.size)}</span>
                        <X className="h-3.5 w-3.5 text-ash" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="border-t border-white/[0.08] pt-5">
                  <span className="block text-sm font-medium text-paper mb-2">Encryption password</span>
                  <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                    <div className="relative">
                      <input
                        aria-label="Password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        className="wl-input pr-12"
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

                    <div className="relative">
                      <input
                        aria-label="Confirm password"
                        type={showConfirm ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm password"
                        className="wl-input pr-12"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((v) => !v)}
                        aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex size-9 items-center justify-center rounded text-ash hover:text-paper transition-colors"
                      >
                        {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <div aria-hidden="true" className="flex w-28 gap-1">
                      {[1, 2, 3, 4].map((i) => (
                        <span
                          key={i}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            i <= strength.score
                              ? strength.score >= 3
                                ? 'bg-[#4ac98b]'
                                : strength.score === 2
                                  ? 'bg-[#e8a838]'
                                  : 'bg-[#e05a52]'
                              : 'bg-white/10'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs text-ash">
                      {password ? strength.label : 'Never stored · AES-256-GCM'}
                    </span>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-sm text-[#e05a52]">
                    {error}
                  </p>
                )}

                <div className="flex items-center justify-end pt-1">
                  <button
                    type="submit"
                    disabled={submitting || inspecting}
                    className="wl-btn-primary w-full sm:w-auto sm:min-w-[190px]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sealing secret…
                      </>
                    ) : (
                      'Hide my secret'
                    )}
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
