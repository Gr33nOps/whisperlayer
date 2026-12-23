import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import CopyButton from '../components/CopyButton';
import DropZone from '../components/DropZone';
import { Problem } from '../components/Message';
import PageHeader from '../components/PageHeader';
import { compareIntegrityImages, hashImage } from '../services/api';

function Verdict({ match, yes, no, children }) {
  return (
    <div role="status" className={`px-4 py-6 sm:px-7 ${match ? 'bg-fixed text-paper-white' : 'bg-signal text-ink'}`}>
      <p className="font-display text-5xl font-extrabold leading-none sm:text-6xl">{match ? yes : no}</p>
      <p className="mt-2.5 max-w-[68ch]">{children}</p>
    </div>
  );
}

/** Groups of eight are easier to check by eye; groups that differ from the other hash are marked. */
function Fingerprint({ label, text, against }) {
  const groups = text.match(/.{1,8}/g);
  const other = against?.match(/.{1,8}/g);
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-sans text-base font-semibold leading-normal">{label}</h3>
        <CopyButton text={text} />
      </div>
      <code aria-label={text} className="data grid max-w-[44rem] grid-cols-[repeat(4,auto)] justify-start gap-x-3 gap-y-1 sm:gap-x-5 lg:grid-cols-[repeat(4,auto)]">
        {groups.map((group, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={other && other[i] !== group ? 'bg-signal px-0.5 text-ink' : 'px-0.5'}
          >
            {group}
          </span>
        ))}
      </code>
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
    if (!origFile || !compFile) return setError('Choose both pictures to compare.');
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
    if (!singleFile) return setError('Choose a picture first.');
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

  const pixels = compareResult?.pixel_comparison;

  return (
    <section className="wrap pb-20">
      <PageHeader
        title="Integrity"
        action={
          <div className="switch" role="group" aria-label="Kind of check">
            {[
              ['compare', 'Compare two'],
              ['single', 'Check one'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                disabled={busy}
                onClick={() => {
                  setMode(id);
                  setError('');
                }}
              >
                {label}
              </button>
            ))}
          </div>
        }
      >
        A SHA-256 fingerprint changes completely when even one bit of a file does.
      </PageHeader>

      {mode === 'compare' ? (
        <div className="sheet">
          <div className="grid gap-x-5 gap-y-6 p-3 sm:grid-cols-2 sm:p-5">
            <div className="min-w-0">
              <h2 className="mb-3 text-3xl">Original</h2>
              <DropZone
                compact
                title="Choose the original"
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
              <h2 className="mb-3 text-3xl">Copy</h2>
              <DropZone
                compact
                title="Choose the copy"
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

          <div className="flex flex-wrap items-center gap-x-8 gap-y-3 px-3 pb-5 sm:px-5">
            <button type="button" disabled={busy} onClick={verifyPair} className="btn btn-ink w-full sm:w-auto sm:min-w-[14rem]">
              {busy && <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />}
              {busy ? 'Comparing' : 'Compare pictures'}
            </button>
            {sharedArtifact?.originalFile && sharedArtifact?.encodedFile && (
              <button type="button" disabled={busy} onClick={handleLoadPair} className="link min-h-11">
                Use the pair you just sealed
              </button>
            )}
            {error && (
              <div className="w-full">
                <Problem>{error}</Problem>
              </div>
            )}
          </div>

          {compareResult && (
            <div className="develop">
              <Verdict match={compareResult.exact_match} yes="Identical" no="Not the same file">
                {compareResult.explanation}
              </Verdict>
              <div className="grid gap-x-12 gap-y-6 p-4 sm:p-7 lg:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0 space-y-4">
                  <Fingerprint label="Original" text={compareResult.original.sha256} />
                  <Fingerprint
                    label="Copy"
                    text={compareResult.comparison.sha256}
                    against={compareResult.original.sha256}
                  />
                </div>
                {pixels?.same_dimensions && (
                  <dl className="grid grid-cols-[auto_auto] content-start gap-x-8 gap-y-1.5 lg:min-w-[19rem]">
                    <dt className="text-ink-soft">Pixels changed</dt>
                    <dd className="text-right font-semibold tabular-nums">
                      {pixels.changed_pixels.toLocaleString()} of {pixels.total_pixels.toLocaleString()}
                    </dd>
                    <dt className="text-ink-soft">Largest change</dt>
                    <dd className="text-right font-semibold tabular-nums">
                      {pixels.max_channel_delta} of 255
                    </dd>
                    <dt className="text-ink-soft">Likeness (PSNR)</dt>
                    <dd className="text-right font-semibold tabular-nums">
                      {pixels.psnr_db ? `${pixels.psnr_db} dB` : 'Perfect'}
                    </dd>
                    <dt className="text-ink-soft">Only lowest bits differ</dt>
                    <dd className="text-right font-semibold">
                      {pixels.lsb_only_modification ? 'Yes' : 'No'}
                    </dd>
                  </dl>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="sheet">
          <form
            onSubmit={verifySingle}
            className="grid gap-x-5 gap-y-6 p-3 sm:p-5 lg:grid-cols-2"
          >
            <DropZone
              compact
              title="Choose a picture"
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
            <div className="flex flex-col gap-5">
              <div>
                <label htmlFor="expected-hash" className="field-label">
                  Fingerprint you were given (optional)
                </label>
                <textarea
                  id="expected-hash"
                  rows={2}
                  spellCheck={false}
                  value={expectedHash}
                  onChange={(e) => {
                    setExpectedHash(e.target.value.replace(/\s+/g, ''));
                    setSingleResult(null);
                    setError('');
                  }}
                  className="field data resize-none break-all"
                />
              </div>
              <Problem>{error}</Problem>
              <button type="submit" disabled={busy} className="btn btn-ink mt-auto w-full">
                {busy && <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />}
                {busy ? 'Reading' : 'Get fingerprint'}
              </button>
            </div>
          </form>

          {singleResult && (
            <div className="develop">
              {singleResult.verification && (
                <Verdict match={singleResult.verification.exact_match} yes="It matches" no="It does not match">
                  {singleResult.verification.explanation}
                </Verdict>
              )}
              <div className="p-4 sm:p-7">
                <Fingerprint
                  label="SHA-256"
                  text={singleResult.metadata.sha256}
                  against={singleResult.verification?.expected_hash}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
