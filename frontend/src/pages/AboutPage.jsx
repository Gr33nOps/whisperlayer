import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';

function InteractiveLsbFlipper() {
  const base = { r: 168, g: 126, b: 64 };
  const [bits, setBits] = useState({ r: 1, g: 0, b: 1 });

  const mod = {
    r: (base.r & 0xfe) | bits.r,
    g: (base.g & 0xfe) | bits.g,
    b: (base.b & 0xfe) | bits.b,
  };

  const toBin = (n) => n.toString(2).padStart(8, '0');

  return (
    <div className="wl-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
        <h2 className="font-display text-lg font-semibold text-paper">
          Least significant bit flipper
        </h2>
        <span className="text-xs text-ash">Click the highlighted rightmost bit on R, G, or B</span>
      </div>

      <div className="grid gap-6 md:grid-cols-12 items-center">
        <div className="md:col-span-5 grid grid-cols-2 gap-3">
          <div>
            <div
              className="h-24 w-full rounded-md border border-white/15"
              style={{ backgroundColor: `rgb(${base.r}, ${base.g}, ${base.b})` }}
            />
            <div className="mt-2 text-xs text-paper">Original</div>
            <div className="font-mono text-xs text-ash">
              {base.r}, {base.g}, {base.b}
            </div>
          </div>

          <div>
            <div
              className="h-24 w-full rounded-md border border-[#e8a838]/50"
              style={{ backgroundColor: `rgb(${mod.r}, ${mod.g}, ${mod.b})` }}
            />
            <div className="mt-2 text-xs text-[#e8a838]">With hidden bits</div>
            <div className="font-mono text-xs text-paper">
              {mod.r}, {mod.g}, {mod.b}
            </div>
          </div>
        </div>

        <div className="md:col-span-7 divide-y divide-white/[0.08] border-t border-b border-white/[0.08] font-mono text-xs">
          {[
            { k: 'r', label: 'Red', val: mod.r, color: '#e05a52' },
            { k: 'g', label: 'Green', val: mod.g, color: '#4ac98b' },
            { k: 'b', label: 'Blue', val: mod.b, color: '#5b9cf6' },
          ].map(({ k, label, val, color }) => {
            const bin = toBin(val);
            return (
              <div key={k} className="flex items-center justify-between py-2.5">
                <span style={{ color }}>
                  {label} <span className="text-paper tabular-nums">{val}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="tracking-wider text-quiet">{bin.slice(0, 7)}</span>
                  <button
                    type="button"
                    onClick={() => setBits((prev) => ({ ...prev, [k]: prev[k] ^ 1 }))}
                    className="min-h-8 min-w-8 rounded border border-[#e8a838] bg-[#e8a838]/15 px-2.5 py-0.5 font-semibold text-[#e8a838] hover:bg-[#e8a838] hover:text-[#090a0c] transition-colors"
                  >
                    {bin.slice(7)}
                  </button>
                </div>
              </div>
            );
          })}
          <div className="py-2 text-right text-ash">
            Stored bits: <span className="text-[#e8a838] font-semibold">{bits.r}{bits.g}{bits.b}</span> · max color shift ±1/255
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AboutPage({ onNavigate }) {
  return (
    <section className="mx-auto w-full max-w-[1220px] px-4 pt-7 pb-16 sm:px-6 sm:pt-10 lg:px-8 lg:pt-14">
      <div className="max-w-[960px] space-y-8 sm:space-y-10">
      <div className="border-b border-white/[0.09] pb-6">
        <h1 className="font-display text-3xl font-bold tracking-[-0.035em] text-paper sm:text-4xl">
          How WhisperLayer works
        </h1>
        <p className="mt-1.5 max-w-[56ch] text-sm text-ash">
          Steganography hides the presence of a message; authenticated encryption protects its
          contents. WhisperLayer never writes plaintext into pixels.
        </p>
      </div>

      <InteractiveLsbFlipper />

      {/* Encryption vs Steganography — clean hairline architectural columns */}
      <div className="grid gap-8 border-t border-white/[0.09] pt-8 sm:grid-cols-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-paper">
            Authenticated encryption
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ash">
            Passwords derive a 256-bit key through Scrypt with a fresh 16-byte salt. Payloads are
            sealed with AES-256-GCM and a unique 12-byte nonce, binding header metadata as
            associated data so a wrong password or single flipped bit fails verification.
          </p>
        </div>

        <div>
          <h2 className="font-display text-lg font-semibold text-paper">
            Lossless LSB steganography
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ash">
            Encrypted bytes are written sequentially into bit 0 of Red, Green, and Blue channels
            (3 bits per pixel). Alpha transparency and unused trailing pixels remain unchanged.
            SHA-256 hashing catches any modification after transfer.
          </p>
        </div>
      </div>

      {/* WLYR v1 Binary Container Layout */}
      <div className="border-t border-white/[0.09] pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-4">
          <h2 className="font-display text-lg font-semibold text-paper">
            WLYR v1 container structure
          </h2>
          <span className="font-mono text-xs text-quiet">40-byte header + ciphertext</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-px overflow-hidden rounded-lg border border-white/[0.09] bg-white/[0.09] font-mono text-xs">
          {[
            ['Magic', '"WLYR"', '4 B'],
            ['Meta', 'v1 · Scrypt', '4 B'],
            ['Salt', 'Random', '16 B'],
            ['Nonce', 'Unique', '12 B'],
            ['Length', 'uint32', '4 B'],
            ['Cipher', 'AES-GCM', 'N + 16 B'],
          ].map(([k, v, sz]) => (
            <div key={k} className="bg-[#111317] p-3">
              <div className="text-[11px] text-[#e8a838]">{k}</div>
              <div className="mt-1 text-paper">{v}</div>
              <div className="mt-0.5 text-[11px] text-quiet">{sz}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Open-Source Research Credits */}
      <div className="border-t border-white/[0.09] pt-8">
        <h2 className="font-display text-lg font-semibold text-paper mb-4">
          Open-source research &amp; attribution
        </h2>
        <div className="divide-y divide-white/[0.08] border-t border-b border-white/[0.08] text-sm">
          {[
            ['StegOnline', 'WTFPL', 'Bit-plane inspection concepts', 'https://github.com/Ge0rg3/StegOnline'],
            ['Stegano', 'GPL-3.0 (concepts studied only)', 'Clean-room Python LSB implementation', 'https://github.com/cedricbonhomme/stegano'],
            ['Stego-Toolkit', 'MIT', 'Entropy and plane investigation concepts', 'https://github.com/dominicbreuker/stego-toolkit'],
            ['LSB-Steganography', 'MIT', 'Length-prefixed binary embedding concepts', 'https://github.com/RobinDavid/LSB-Steganography'],
          ].map(([name, lic, note, url]) => (
            <a
              key={name}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-4 py-3.5 hover:text-[#e8a838] transition-colors"
            >
              <div className="min-w-0">
                <span className="font-medium text-paper">{name}</span>
                <span className="ml-2.5 font-mono text-xs text-quiet">{lic}</span>
                <span className="block text-xs text-ash mt-0.5">{note}</span>
              </div>
              <ExternalLink className="h-4 w-4 shrink-0 text-quiet" />
            </a>
          ))}
        </div>

        <div className="mt-6">
          <button type="button" className="wl-btn-primary" onClick={() => onNavigate('hide')}>
            Hide a secret
          </button>
        </div>
      </div>
      </div>
    </section>
  );
}
