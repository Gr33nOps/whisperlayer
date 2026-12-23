import React, { useState } from 'react';
import { Download, Loader2, ShieldCheck } from 'lucide-react';
import CopyButton from '../components/CopyButton';
import DropZone from '../components/DropZone';
import { Notice, Problem } from '../components/Message';
import PageHeader from '../components/PageHeader';
import PasswordField from '../components/PasswordField';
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
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState('');
  const [lossyWarning, setLossyWarning] = useState('');
  const [recovered, setRecovered] = useState(null);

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

    if (!imageFile) return setError('Choose the picture first.');
    if (!password) return setError('Enter the password.');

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

  return (
    <section className="wrap pb-20">
      <PageHeader
        title="Reveal a secret"
        action={
          sharedArtifact?.encodedFile &&
          imageFile !== sharedArtifact.encodedFile && (
            <button
              type="button"
              disabled={busy || inspecting}
              onClick={() => handleImageSelect(sharedArtifact.encodedFile)}
              className="link min-h-11"
            >
              Use the picture you just sealed
            </button>
          )
        }
      >
        Load the picture you were sent and enter its password. It has to be the original file.
      </PageHeader>

      <div className="sheet grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <form onSubmit={handleReveal} className="flex flex-col gap-5 p-3 sm:p-5">
          <DropZone
            compact
            losslessOnly
            title="Choose the picture"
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
          <Notice>{lossyWarning}</Notice>
          <PasswordField
            id="reveal-password"
            label="Password"
            autoComplete="off"
            value={password}
            onChange={setPassword}
          />
          <Problem>{error}</Problem>
          <button type="submit" disabled={busy || inspecting} className="btn btn-ink w-full">
            {busy && <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />}
            {busy ? 'Checking' : 'Reveal secret'}
          </button>
        </form>

        {/* The blank half of the sheet is where the secret develops */}
        <div className="flex min-h-[18rem] flex-col p-3 pt-2 sm:px-5 lg:py-5 lg:pl-3 lg:pr-7">
          {recovered ? (
            <div className="develop space-y-6">
              <p role="status" className="flex items-center gap-2.5 text-lg font-bold text-fixed">
                <ShieldCheck aria-hidden="true" className="h-6 w-6" />
                Genuine and unaltered
              </p>

              {recovered.has_message && (
                <div>
                  <p
                    className={`whitespace-pre-wrap break-words ${
                      recovered.message.length <= 80
                        ? 'font-display text-5xl font-extrabold leading-[0.95] sm:text-6xl'
                        : 'max-w-[62ch] text-xl leading-relaxed'
                    }`}
                    data-testid="recovered-message"
                  >
                    {recovered.message}
                  </p>
                  <CopyButton text={recovered.message} label="Copy message" />
                </div>
              )}

              {recovered.has_file && recovered.file && (
                <div className="space-y-3">
                  <button
                    type="button"
                    className="btn btn-line max-w-full"
                    onClick={() =>
                      downloadBase64File(
                        recovered.file.content_base64,
                        recovered.file.filename,
                        recovered.file.mime_type
                      )
                    }
                  >
                    <Download aria-hidden="true" className="h-5 w-5 shrink-0" />
                    <span className="truncate py-1">Download {recovered.file.filename}</span>
                    <span className="shrink-0 font-medium">{formatBytes(recovered.file.size)}</span>
                  </button>
                  {recovered.file.text_preview && (
                    <pre
                      tabIndex={0}
                      className="data max-h-64 overflow-y-auto whitespace-pre-wrap break-words bg-paper-white p-4"
                    >
                      {recovered.file.text_preview}
                    </pre>
                  )}
                </div>
              )}

              <details>
                <summary className="link inline-block cursor-pointer py-2">Technical details</summary>
                <p className="data mt-1 break-all text-ink-soft">
                  WLYR v{recovered.format_version}, {recovered.cipher}, {recovered.kdf},{' '}
                  {formatBytes(recovered.container_bytes)}
                  <br />
                  SHA-256 {recovered.carrier_metadata.sha256}
                </p>
              </details>
            </div>
          ) : (
            <p className="m-auto max-w-[26ch] text-center text-lg text-ink-soft">
              {busy
                ? 'Reading the hidden layer.'
                : 'This side is blank until the right password brings the secret up.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
