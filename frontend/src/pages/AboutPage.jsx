import React, { useState } from 'react';
import PageHeader from '../components/PageHeader';

const BASE = [168, 126, 64];
const NAMES = ['Red', 'Green', 'Blue'];

function BitFlipper() {
  const [bits, setBits] = useState([1, 0, 1]);
  const mixed = BASE.map((value, i) => (value & 0xfe) | bits[i]);

  return (
    <div className="sheet grid lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)]">
      {/* The two colors touch, so the eye can hunt for an edge that is barely there */}
      <div className="grid min-h-[14rem] grid-cols-2">
        <div className="flex items-end p-4 font-semibold text-ink" style={{ backgroundColor: `rgb(${BASE})` }}>
          Original pixel
        </div>
        <div className="flex items-end p-4 font-semibold text-ink" style={{ backgroundColor: `rgb(${mixed})` }}>
          Carrying {bits.join('')}
        </div>
      </div>

      <div className="p-4 sm:p-7">
        <h2 className="text-4xl">Try to see the edge</h2>
        <p className="mt-2 max-w-[48ch] text-ink-soft">
          One pixel holds three hidden bits. Flip them and the color moves by at most 1 in 255.
        </p>
        <div className="data mt-5 space-y-2 !text-lg">
          {NAMES.map((name, i) => {
            const binary = mixed[i].toString(2).padStart(8, '0');
            return (
              <div key={name} className="flex items-center gap-4">
                <span className="w-14 font-sans font-semibold">{name}</span>
                <span className="w-10 text-right">{mixed[i]}</span>
                <span className="ml-auto flex items-center sm:ml-6">
                  <span className="tracking-[0.15em]">{binary.slice(0, 7)}</span>
                  <button
                    type="button"
                    aria-label={`Flip the last ${name.toLowerCase()} bit, now ${bits[i]}`}
                    onClick={() => setBits((prev) => prev.map((b, j) => (j === i ? b ^ 1 : b)))}
                    className="ml-1 size-11 bg-ink font-bold text-signal hover:bg-stop hover:text-paper-white"
                  >
                    {bits[i]}
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const HEADER_FIELDS = [
  { name: 'WLYR', bytes: 4, text: 'The four letters that mark a WhisperLayer picture.' },
  { name: 'Settings', bytes: 4, text: 'Format version, key method, and whether there is a message, a file or both.' },
  { name: 'Salt', bytes: 16, text: 'Random. Makes the same password produce a different key every time.' },
  { name: 'Nonce', bytes: 12, text: 'Random. Used once for this encryption and never again.' },
  { name: 'Length', bytes: 4, text: 'How many sealed bytes follow.' },
];
const FIELD_COLORS = ['bg-signal text-ink', 'bg-paper text-ink', 'bg-blush text-ink', 'bg-film text-paper', 'bg-paper text-ink'];

const SOURCES = [
  ['StegOnline', 'WTFPL', 'Exploring pictures one bit plane at a time', 'https://github.com/Ge0rg3/StegOnline'],
  ['Stegano', 'GPL-3.0, concepts studied only', 'Hiding data in the lowest bits', 'https://github.com/cedricbonhomme/stegano'],
  ['Stego-Toolkit', 'MIT', 'Using entropy to look for hidden data', 'https://github.com/dominicbreuker/stego-toolkit'],
  ['LSB-Steganography', 'MIT', 'Storing the length ahead of the data', 'https://github.com/RobinDavid/LSB-Steganography'],
];

export default function AboutPage() {
  return (
    <section className="wrap pb-20">
      <PageHeader title="How it works">
        Two old ideas together. Encryption makes the message unreadable. Steganography hides that
        there is a message.
      </PageHeader>

      <BitFlipper />

      <div className="grid gap-x-16 gap-y-12 py-16 lg:grid-cols-[7fr_5fr] lg:py-20">
        <div>
          <h2 className="text-5xl">First it is locked</h2>
          <div className="mt-4 max-w-[58ch] space-y-4 text-lg text-blush">
            <p>
              Your password goes through Scrypt, which is slow on purpose, so guessing passwords is
              expensive. The result is a 256-bit key.
            </p>
            <p>
              That key seals your message with AES-256-GCM. If the password is wrong, or a single
              sealed bit was changed on the way, it refuses to open instead of returning garbage.
            </p>
          </div>
        </div>
        <div>
          <h2 className="text-5xl">Then it is scattered</h2>
          <p className="mt-4 max-w-[48ch] text-lg text-blush">
            The sealed bytes replace the last bit of red, green and blue, pixel after pixel from the
            top left corner. Transparency and unused pixels are left alone. An image of 1200 × 800
            has room for about 350 KB.
          </p>
        </div>
      </div>

      <div>
        <h2 className="text-5xl">The first 40 bytes</h2>
        <p className="mt-3 max-w-[60ch] text-lg text-blush">
          Every sealed picture begins with the same header, drawn here to scale. The encrypted
          message follows it.
        </p>
        <div className="mt-6 flex h-24 sm:h-28" aria-hidden="true">
          {HEADER_FIELDS.map((field, i) => (
            <div
              key={field.name}
              style={{ flexGrow: field.bytes, flexBasis: 0 }}
              className={`flex min-w-0 items-end overflow-hidden p-1.5 font-display text-xl font-extrabold leading-none sm:p-3 sm:text-3xl ${FIELD_COLORS[i]}`}
            >
              {field.bytes}
            </div>
          ))}
        </div>
        <dl className="mt-5 grid gap-x-10 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {HEADER_FIELDS.map((field, i) => (
            <div key={field.name} className="flex gap-3">
              <span aria-hidden="true" className={`mt-1.5 size-4 shrink-0 ${FIELD_COLORS[i]}`} />
              <div>
                <dt className="font-semibold">
                  {field.name}, {field.bytes} bytes
                </dt>
                <dd className="max-w-[38ch] text-blush">{field.text}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>

      <div className="pt-16 lg:pt-20">
        <h2 className="text-5xl">Learned from</h2>
        <ul className="mt-5 grid gap-x-16 gap-y-5 sm:grid-cols-2">
          {SOURCES.map(([name, license, idea, url]) => (
            <li key={name}>
              <a href={url} target="_blank" rel="noreferrer" className="link text-lg">
                {name}
              </a>
              <span className="block text-blush">
                {idea}. {license}.
              </span>
            </li>
          ))}
        </ul>
        <a href="#hide" className="btn btn-signal mt-12">
          Hide a secret
        </a>
      </div>
    </section>
  );
}
