import React from 'react';
import { motion } from 'framer-motion';
import OpticalHeroStage from '../components/OpticalHeroStage';

const WORKBENCH_ROWS = [
  {
    name: 'Hide a secret',
    detail: 'Encrypt messages or TXT/PDF files with AES-256-GCM and embed them into RGB bit 0.',
    meta: 'PNG · BMP · TIFF',
    page: 'hide',
  },
  {
    name: 'Reveal a secret',
    detail: 'Verify the 128-bit authentication tag and extract the original message or file.',
    meta: 'Scrypt · AES-256-GCM',
    page: 'reveal',
  },
  {
    name: 'Image X-Ray',
    detail: 'Isolate RGB channels and bit planes 0 through 7 with live coordinate and binary inspection.',
    meta: '8 planes · 400% zoom',
    page: 'xray',
  },
  {
    name: 'Image integrity',
    detail: 'Compare SHA-256 digests and measure pixel deltas down to a single least-significant bit.',
    meta: 'SHA-256 · PSNR',
    page: 'integrity',
  },
];

export default function HomePage({ onNavigate, engineMode }) {
  const carriersText = engineMode === 'python' ? 'PNG, BMP, TIFF' : 'PNG, BMP';
  const rows = WORKBENCH_ROWS.map((row) =>
    row.page === 'hide' ? { ...row, meta: engineMode === 'python' ? 'PNG · BMP · TIFF' : 'PNG · BMP' } : row
  );

  return (
    <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8">
      {/* ASYMMETRIC SPLIT HERO — Balanced single-column on phone/portrait tablet, 5/7 split on lg+ */}
      <section className="grid items-center gap-8 pt-8 pb-12 sm:gap-10 sm:py-14 lg:grid-cols-12 lg:gap-10 lg:py-20">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.19, 1, 0.22, 1] }}
          className="max-w-[600px] lg:max-w-none lg:col-span-6"
        >
          <h1 className="font-display text-[clamp(2rem,9vw,3.75rem)] lg:text-[clamp(2.5rem,4.4vw,4rem)] font-bold leading-[1.1] tracking-[-0.035em] text-paper pb-[0.12em] [text-wrap:nowrap]">
            <span className="block">Hide secrets.</span>
            <span className="block text-ash">Reveal nothing.</span>
          </h1>

          <p className="mt-4 max-w-[42ch] text-[15px] leading-relaxed text-ash sm:mt-5">
            Encrypt messages and small files with AES-256-GCM, then write the ciphertext into the
            least significant bit of lossless image pixels.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:flex sm:flex-wrap sm:gap-3">
            <button type="button" className="wl-btn-primary w-full sm:w-auto" onClick={() => onNavigate('hide')}>
              Hide a secret
            </button>
            <button type="button" className="wl-btn-secondary w-full sm:w-auto" onClick={() => onNavigate('reveal')}>
              Reveal a secret
            </button>
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/[0.09] pt-5 sm:mt-10 sm:pt-6 text-xs">
            <div>
              <dt className="text-quiet">Cipher</dt>
              <dd className="mt-1 font-mono text-paper">AES-256-GCM + Scrypt</dd>
            </div>
            <div>
              <dt className="text-quiet">Carriers</dt>
              <dd className="mt-1 font-mono text-paper">{carriersText}</dd>
            </div>
          </dl>
        </motion.div>

        <div className="w-full max-w-[680px] lg:max-w-none lg:col-span-6">
          <OpticalHeroStage />
        </div>
      </section>

      {/* ARCHITECTURAL WORKBENCH LEDGER */}
      <section className="border-t border-white/[0.09] py-10 sm:py-14 lg:py-16">
        <div className="grid gap-6 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-4">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-paper">
              {engineMode === 'python' ? 'Four tools, one pixel pipeline.' : 'Four tools, zero server uploads.'}
            </h2>
            <p className="mt-2.5 max-w-[34ch] text-sm leading-relaxed text-ash">
              JPEG, WebP, and GIF uploads convert automatically to lossless PNG before embedding so
              compression never wipes hidden bits.
            </p>
          </div>

          <div className="divide-y divide-white/[0.09] border-t border-b border-white/[0.09] md:col-span-8">
            {rows.map((row) => (
              <button
                key={row.name}
                type="button"
                onClick={() => onNavigate(row.page)}
                className="group block w-full py-4 sm:py-5 text-left transition-colors hover:bg-white/[0.02]"
              >
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                  <div className="min-w-0 transition-transform duration-200 ease-out group-hover:translate-x-1">
                    <span className="font-display text-base sm:text-lg font-medium text-paper group-hover:text-[#e8a838] transition-colors">
                      {row.name}
                    </span>
                    <p className="mt-1 text-sm text-ash leading-relaxed">{row.detail}</p>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-quiet group-hover:text-paper transition-colors">
                    {row.meta}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
