import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Copy, Check, Loader2, ShieldCheck, AlertTriangle } from 'lucide-react';
import DropZone from '../components/DropZone';
import { compareIntegrityImages, hashImage } from '../services/api';

function HashRow({ label, text }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 py-3.5">
      <div className="min-w-0">
        <div className="text-xs text-ash">{label}</div>
        <code title={text} className="mt-1 block truncate font-mono text-xs text-paper select-all">
          {text}
        </code>
      </div>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded px-2 text-xs text-[#e8a838] hover:underline"
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

export default function IntegrityPage({ sharedArtifact }) {
  const [mode, setMode] = useState('compare');

  const [origFile, setOrigFile] = useState(null);
  const [compFile, setCompFile] = useState(null);
  const [origPreview, setOrigPreview] = useState(null);
  const [compPreview, setCompPreview] = useState(null);
  const [compareResult, setCompareResult] = useState(null);

  const [singleFile, setSingleFile] = useState(null);
  const [singlePreview, setSinglePreview] = useState(null);
  const [expectedHash, setExpectedHash] = useState('');
  const [singleResult, setSingleResult] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleLoadPair = () => {
    if (!sharedArtifact?.originalFile || !sharedArtifact?.encodedFile) return;
    setMode('compare');
    setOrigFile(sharedArtifact.originalFile);
    setCompFile(sharedArtifact.encodedFile);
    setOrigPreview(sharedArtifact.originalPreviewUrl);
    setCompPreview(sharedArtifact.encodedPreviewUrl);
    setCompareResult(null);
    setError('');
  };

  const verifyPair = async () => {
    setError('');
    setCompareResult(null);
    if (!origFile || !compFile) return setError('Choose both images to compare.');
    setBusy(true);
    try {
      const data = await compareIntegrityImages({
        originalImage: origFile,
        comparisonImage: compFile,
      });
      setCompareResult(data);
      setOrigPreview(data.original_preview_url);
      setCompPreview(data.comparison_preview_url);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const verifySingle = async (e) => {
    e.preventDefault();
    setError('');
    setSingleResult(null);
    if (!singleFile) return setError('Choose an image to hash.');
    setBusy(true);
    try {
      const data = await hashImage({ image: singleFile, expectedHash });
      setSingleResult(data);
      setSinglePreview(data.preview_url);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-[1220px] px-4 pt-7 pb-16 sm:px-6 sm:pt-10 lg:px-8 lg:pt-14">
      <div className="border-b border-white/[0.09] pb-5 mb-6 sm:pb-6 sm:mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.035em] text-paper sm:text-4xl">
            Image integrity
          </h1>
          <p className="mt-1.5 text-sm text-ash">
            Compare SHA-256 digests and detect single-bit modifications.
          </p>
        </div>

        <div className="flex items-center gap-5 text-sm">
          {[
            ['compare', 'Compare two'],
            ['single', 'Single hash'],
          ].map(([id, label]) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                disabled={busy}
                onClick={() => {
                  setMode(id);
                  setError('');
                }}
                className={`relative pb-1.5 font-medium transition-colors ${
                  active ? 'text-paper' : 'text-ash hover:text-paper'
                }`}
              >
                {label}
                {active && (
                  <motion.span
                    layoutId="wlIntegrityTab"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#e8a838]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {mode === 'compare' ? (
        <div className="space-y-6 max-w-[960px]">
          <div className="wl-surface p-5 sm:p-6 space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="min-w-0">
                <span className="block text-sm font-medium text-paper mb-2">Original image</span>
                <DropZone
                  compact
                  title="Choose original image"
                  scanning={busy}
                  selectedFile={origFile}
                  previewUrl={origPreview}
                  metadata={compareResult?.original}
                  onFileSelect={(file) => {
                    setOrigFile(file);
                    setOrigPreview(URL.createObjectURL(file));
                    setCompareResult(null);
                    setError('');
                  }}
                  onClear={() => {
                    setOrigFile(null);
                    setOrigPreview(null);
                    setCompareResult(null);
                    setError('');
                  }}
                />
              </div>

              <div className="min-w-0">
                <span className="block text-sm font-medium text-paper mb-2">Comparison image</span>
                <DropZone
                  compact
                  title="Choose comparison image"
                  scanning={busy}
                  selectedFile={compFile}
                  previewUrl={compPreview}
                  metadata={compareResult?.comparison}
                  onFileSelect={(file) => {
                    setCompFile(file);
                    setCompPreview(URL.createObjectURL(file));
                    setCompareResult(null);
                    setError('');
                  }}
                  onClear={() => {
                    setCompFile(null);
                    setCompPreview(null);
                    setCompareResult(null);
                    setError('');
                  }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div>
                {sharedArtifact?.originalFile && sharedArtifact?.encodedFile && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleLoadPair}
                    className="text-sm text-[#e8a838] hover:underline"
                  >
                    Use last original and encoded images
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={verifyPair}
                className="wl-btn-primary w-full sm:w-auto sm:min-w-[180px]"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Comparing…
                  </>
                ) : (
                  'Verify integrity'
                )}
              </button>
            </div>

            {error && (
              <p role="alert" className="text-sm text-[#e05a52]">
                {error}
              </p>
            )}
          </div>

          <AnimatePresence>
            {compareResult && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="wl-surface p-5 sm:p-6 space-y-5"
              >
                <div
                  role="status"
                  className={`rounded-lg border p-4 ${
                    compareResult.exact_match
                      ? 'border-[#4ac98b]/35 bg-[#4ac98b]/[0.07]'
                      : 'border-[#e8a838]/40 bg-[#e8a838]/[0.07]'
                  }`}
                >
                  <div
                    className={`flex items-center gap-2 font-display text-2xl font-bold tracking-[-0.02em] ${
                      compareResult.exact_match ? 'text-[#4ac98b]' : 'text-[#e8a838]'
                    }`}
                  >
                    {compareResult.exact_match ? (
                      <ShieldCheck className="h-6 w-6" />
                    ) : (
                      <AlertTriangle className="h-6 w-6" />
                    )}
                    {compareResult.status}
                  </div>
                  <p className="mt-1.5 text-sm text-paper/90 leading-relaxed">
                    {compareResult.explanation}
                  </p>
                </div>

                <div className="divide-y divide-white/[0.08] border-t border-b border-white/[0.08]">
                  <HashRow label="Original SHA-256" text={compareResult.original.sha256} />
                  <HashRow label="Comparison SHA-256" text={compareResult.comparison.sha256} />
                </div>

                {compareResult.pixel_comparison?.same_dimensions && (
                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                    <div>
                      <dt className="text-xs text-quiet">Changed pixels</dt>
                      <dd className="mt-1 font-mono tabular-nums text-paper">
                        {compareResult.pixel_comparison.changed_pixels.toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-quiet">Max channel delta</dt>
                      <dd className="mt-1 font-mono tabular-nums text-paper">
                        ±{compareResult.pixel_comparison.max_channel_delta}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-quiet">PSNR</dt>
                      <dd className="mt-1 font-mono tabular-nums text-paper">
                        {compareResult.pixel_comparison.psnr_db
                          ? `${compareResult.pixel_comparison.psnr_db} dB`
                          : '∞ dB'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-quiet">LSB-only shift</dt>
                      <dd className="mt-1 font-mono text-[#e8a838]">
                        {compareResult.pixel_comparison.lsb_only_modification ? 'Yes (±1 bit)' : 'No'}
                      </dd>
                    </div>
                  </dl>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <div className="space-y-6 max-w-[680px]">
          <form onSubmit={verifySingle} className="wl-surface p-5 sm:p-6 space-y-4">
            <DropZone
              compact
              title="Choose an image to hash"
              scanning={busy}
              selectedFile={singleFile}
              previewUrl={singlePreview}
              metadata={singleResult?.metadata}
              onFileSelect={(file) => {
                setSingleFile(file);
                setSinglePreview(URL.createObjectURL(file));
                setSingleResult(null);
                setError('');
              }}
              onClear={() => {
                setSingleFile(null);
                setSinglePreview(null);
                setSingleResult(null);
                setError('');
              }}
            />

            <input
              type="text"
              value={expectedHash}
              onChange={(e) => {
                setExpectedHash(e.target.value);
                setSingleResult(null);
                setError('');
              }}
              aria-label="Expected SHA-256 hash (optional)"
              placeholder="Optional: expected SHA-256 hash to verify"
              className="wl-input font-mono text-xs"
            />

            {error && (
              <p role="alert" className="text-sm text-[#e05a52]">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} className="wl-btn-primary w-full sm:w-auto">
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Hashing…
                </>
              ) : (
                'Generate SHA-256'
              )}
            </button>
          </form>

          <AnimatePresence>
            {singleResult && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="wl-surface p-5 sm:p-6 space-y-4"
              >
                <div className="divide-y divide-white/[0.08]">
                  <HashRow label="SHA-256 digest" text={singleResult.metadata.sha256} />
                </div>

                {singleResult.verification && (
                  <div
                    role="status"
                    className={`rounded-lg border p-4 ${
                      singleResult.verification.exact_match
                        ? 'border-[#4ac98b]/35 bg-[#4ac98b]/[0.07]'
                        : 'border-[#e8a838]/40 bg-[#e8a838]/[0.07]'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-2 font-display text-lg font-bold ${
                        singleResult.verification.exact_match ? 'text-[#4ac98b]' : 'text-[#e8a838]'
                      }`}
                    >
                      {singleResult.verification.exact_match ? (
                        <ShieldCheck className="h-5 w-5" />
                      ) : (
                        <AlertTriangle className="h-5 w-5" />
                      )}
                      {singleResult.verification.status}
                    </div>
                    <p className="mt-1 text-xs text-paper/90 leading-relaxed">
                      {singleResult.verification.explanation}
                    </p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
