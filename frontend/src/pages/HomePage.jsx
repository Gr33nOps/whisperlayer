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

export default function HomePage({ onNavigate }) {
  return (
    <div className="mx-auto max-w-[1220px] px-5 sm:px-8">
      {/* ASYMMETRIC SPLIT HERO — Left typographic command, Right live working Bit-0 optical stage */}
      <section className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-12 lg:gap-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.19, 1, 0.22, 1] }}
          className="lg:col-span-5"
        >
          <h1 className="font-display text-[clamp(2.5rem,5.4vw,4.25rem)] font-bold leading-[1.02] tracking-[-0.04em] text-paper">
            Hide secrets.
            <br />
            <span className="text-ash">Reveal nothing.</span>
          </h1>

          <p className="mt-5 max-w-[40ch] text-[15px] leading-relaxed text-ash">
            Encrypt messages and small files with AES-256-GCM, then write the ciphertext into the
            least significant bit of lossless image pixels.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" className="wl-btn-primary" onClick={() => onNavigate('hide')}>
              Hide a secret
            </button>
            <button type="button" className="wl-btn-secondary" onClick={() => onNavigate('reveal')}>
              Reveal a secret
            </button>
          </div>

          <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/[0.09] pt-6 text-xs">
            <div>
              <dt className="text-quiet">Cipher</dt>
              <dd className="mt-1 font-mono text-paper">AES-256-GCM + Scrypt</dd>
            </div>
            <div>
              <dt className="text-quiet">Carriers</dt>
              <dd className="mt-1 font-mono text-paper">PNG, BMP, TIFF</dd>
            </div>
          </dl>
        </motion.div>

        <div className="lg:col-span-7">
          <OpticalHeroStage />
        </div>
      </section>

      {/* ARCHITECTURAL WORKBENCH LEDGER (No generic 3-card trio; hairline divide-y rows) */}
      <section className="border-t border-white/[0.09] py-14 sm:py-16">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-paper">
              Four tools, zero server uploads.
            </h2>
            <p className="mt-2.5 max-w-[32ch] text-sm leading-relaxed text-ash">
              JPEG, WebP, and GIF uploads convert automatically to lossless PNG before embedding so
              compression never wipes hidden bits.
            </p>
          </div>

          <div className="divide-y divide-white/[0.09] border-t border-b border-white/[0.09] lg:col-span-8">
            {WORKBENCH_ROWS.map((row) => (
              <button
                key={row.name}
                type="button"
                onClick={() => onNavigate(row.page)}
                className="group block w-full py-5 text-left transition-colors hover:bg-white/[0.02] px-2 -mx-2 rounded-lg"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6 transition-transform duration-200 ease-out group-hover:translate-x-1.5">
                  <div className="min-w-0">
                    <span className="font-display text-lg font-medium text-paper group-hover:text-[#e8a838] transition-colors">
                      {row.name}
                    </span>
                    <p className="mt-1 text-sm text-ash">{row.detail}</p>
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
