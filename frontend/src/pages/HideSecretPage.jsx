import React, { useMemo, useRef, useState } from 'react';
import { Download, Loader2, Paperclip, X } from 'lucide-react';
import CopyButton from '../components/CopyButton';
import DropZone from '../components/DropZone';
import { Notice, Problem } from '../components/Message';
import PageHeader from '../components/PageHeader';
import PasswordField from '../components/PasswordField';
import SplitStage from '../components/SplitStage';
import {
  base64ToFile,
  downloadBase64File,
  downloadBlob,
  evaluatePasswordStrength,
  formatBytes,
  hideSecret,
  inspectImage,
} from '../services/api';

export default function HideSecretPage({ engineMode, sharedArtifact, onShareEncodedArtifact }) {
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

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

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

    if (!imageFile || !metadata) return setError('Choose a picture first.');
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
      window.scrollTo(0, 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const loadSamplePicture = async () => {
    try {
      const res = await fetch('/sample-dusk.jpg');
      if (!res.ok) throw new Error('Sample unavailable');
      const blob = await res.blob();
      handleImageSelect(new File([blob], 'sample-dusk.jpg', { type: 'image/jpeg' }));
    } catch {
      setError('The sample picture did not load. Choose one of your own instead.');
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

  if (result) {
    const facts = [
      ['Size', `${result.encoded_metadata.width} × ${result.encoded_metadata.height}`],
      ['File before', formatBytes(result.original_metadata.file_size)],
      ['File after', formatBytes(result.encoded_metadata.file_size)],
      ['Hidden inside', formatBytes(result.embedding_stats.encrypted_packet_bytes)],
      ['Room used', `${result.embedding_stats.utilization_percent}%`],
    ];
    return (
      <section className="wrap pb-20">
        <PageHeader
          title="Secret sealed"
          action={
            <button type="button" onClick={handleReset} className="link min-h-11">
              Hide another
            </button>
          }
        >
          Download the picture and send it as a file, never as a compressed photo.
        </PageHeader>

        <div className="sheet grid lg:grid-cols-[minmax(0,8fr)_minmax(19rem,4fr)]">
          <div className="p-3 sm:p-5">
            <SplitStage
              className="develop w-full"
              style={{
                aspectRatio: `${result.encoded_metadata.width} / ${result.encoded_metadata.height}`,
                maxHeight: '72vh',
              }}
              leftLabel="Before"
              rightLabel="With the secret"
              ariaLabel="Compare the picture before and after"
              left={
                <img src={result.original_preview_url} alt="Before" className="size-full object-contain" />
              }
              right={
                <img
                  src={result.encoded_preview_url}
                  alt="With the secret"
                  className="size-full object-contain"
                />
              }
            />
          </div>

          <div className="flex flex-col gap-6 px-3 pb-6 sm:px-5 lg:py-5 lg:pl-3 lg:pr-7">
            <div className="grid gap-3">
              <button
                type="button"
                className="btn btn-ink w-full"
                onClick={() =>
                  downloadBase64File(
                    result.encoded_image_base64,
                    result.encoded_filename,
                    result.encoded_mime_type
                  )
                }
              >
                <Download aria-hidden="true" className="h-5 w-5" />
                Download picture
              </button>
              <p className="data break-all text-ink-soft">{result.encoded_filename}</p>
            </div>

            {result.conversion_warning && (
              <p className="text-base text-ink-soft">{result.conversion_warning}</p>
            )}

            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
              {facts.map(([label, value]) => (
                <React.Fragment key={label}>
                  <dt className="text-ink-soft">{label}</dt>
                  <dd className="text-right font-semibold tabular-nums">{value}</dd>
                </React.Fragment>
              ))}
            </dl>

            <div>
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-sans text-base font-semibold leading-normal">SHA-256 fingerprint</h2>
                <CopyButton text={result.encoded_metadata.sha256} />
              </div>
              <code className="data block select-all break-all">{result.encoded_metadata.sha256}</code>
            </div>

            <div className="mt-auto flex flex-wrap gap-x-6">
              <a href="#xray" className="link inline-flex min-h-11 items-center">
                Look at it in X-Ray
              </a>
              <a href="#integrity" className="link inline-flex min-h-11 items-center">
                Compare the copies
              </a>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const formats = engineMode === 'python' ? ['PNG', 'BMP', 'TIFF'] : ['PNG', 'BMP'];
  const strengthColor =
    strength.score >= 3 ? 'bg-fixed' : strength.score === 2 ? 'bg-[#a86a00]' : 'bg-stop';

  return (
    <section className="wrap pb-20">
      <PageHeader
        title="Hide a secret"
        action={
          sharedArtifact?.encodedFile && (
            <button
              type="button"
              onClick={() =>
                downloadBlob(sharedArtifact.encodedFile, sharedArtifact.encodedFile.name)
              }
              className="link min-h-11"
            >
              Download your last sealed picture
            </button>
          )
        }
      >
        Pick a picture, write what goes inside it, and choose the password that opens it.
      </PageHeader>

      <form onSubmit={handleSubmit} className="sheet grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="space-y-5 p-3 sm:p-5">
          <DropZone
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
            <button type="button" onClick={loadSamplePicture} className="link min-h-11">
              Use the sample picture of London
            </button>
          )}

          <Notice>{conversionWarning}</Notice>

          {metadata && (
            <div className="grid gap-x-8 gap-y-5 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="font-semibold">Room in this picture</span>
                  <span className={`tabular-nums ${overCapacity ? 'font-bold text-stop' : 'text-ink-soft'}`}>
                    {formatBytes(estimatedBytes)} of {formatBytes(metadata.usable_payload_bytes)}
                  </span>
                </div>
                <div className="h-3 bg-paper-edge">
                  <div
                    className={`h-full ${overCapacity ? 'bg-stop' : 'bg-ink'}`}
                    style={{ width: `${Math.max(estimatedBytes > 0 ? 1 : 0, capacityPct)}%` }}
                  />
                </div>
                {overCapacity && (
                  <p className="mt-2 text-stop">
                    This may not fit. Compression could still save it, or choose a larger picture.
                  </p>
                )}
              </div>
              <div>
                <span id="format-label" className="field-label">
                  Save as
                </span>
                <div className="switch" role="group" aria-labelledby="format-label">
                  {formats.map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      aria-pressed={outputFormat === fmt}
                      onClick={() => setOutputFormat(fmt)}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-6 px-3 pb-6 pt-2 sm:px-5 lg:py-5 lg:pl-3 lg:pr-7">
          <div>
            <div className="flex items-baseline justify-between gap-4">
              <label htmlFor="secret-message" className="field-label">
                Message
              </label>
              {message.length > 0 && (
                <span className="tabular-nums text-ink-soft">
                  {message.length.toLocaleString()} characters
                </span>
              )}
            </div>
            <textarea
              id="secret-message"
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="field min-h-[10rem] resize-y"
            />

            <input
              ref={secretFileInputRef}
              type="file"
              accept=".txt,.pdf,text/plain,application/pdf"
              className="hidden"
              onChange={handleSecretFileChange}
            />
            <div className="mt-2">
              {secretFile ? (
                <div className="flex items-center gap-3 border-2 border-ink/50 bg-paper-white py-1 pl-3.5 pr-1">
                  <Paperclip aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{secretFile.name}</span>
                  <span className="shrink-0 text-ink-soft">{formatBytes(secretFile.size)}</span>
                  <button
                    type="button"
                    onClick={() => setSecretFile(null)}
                    aria-label={`Remove ${secretFile.name}`}
                    className="grid size-10 shrink-0 place-items-center hover:text-stop"
                  >
                    <X aria-hidden="true" className="h-5 w-5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => secretFileInputRef.current?.click()}
                  className="link inline-flex min-h-11 items-center gap-2"
                >
                  <Paperclip aria-hidden="true" className="h-4 w-4" />
                  Attach a TXT or PDF, up to 5 MB
                </button>
              )}
            </div>
          </div>

          <div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <PasswordField
                id="new-password"
                label="Password"
                autoComplete="new-password"
                value={password}
                onChange={setPassword}
              />
              <PasswordField
                id="confirm-password"
                label="Password again"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={setConfirmPassword}
              />
            </div>
            <div className="mt-3 flex min-h-6 items-center gap-3 text-ink-soft">
              {password ? (
                <>
                  <span aria-hidden="true" className="flex w-32 gap-1">
                    {[1, 2, 3, 4].map((i) => (
                      <span
                        key={i}
                        className={`h-2 flex-1 ${i <= strength.score ? strengthColor : 'bg-paper-edge'}`}
                      />
                    ))}
                  </span>
                  {strength.label}
                </>
              ) : (
                'It is never stored. If you lose it, the secret is lost too.'
              )}
            </div>
          </div>

          <Problem>{error}</Problem>

          <button type="submit" disabled={submitting || inspecting} className="btn btn-ink mt-auto w-full">
            {submitting && <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />}
            {submitting ? 'Sealing' : 'Hide my secret'}
          </button>
        </div>
      </form>
    </section>
  );
}
