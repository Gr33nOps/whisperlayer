import React from 'react';
import FilmStrip from '../components/FilmStrip';
import PrintUnderLens from '../components/PrintUnderLens';

export default function HomePage() {
  return (
    <>
      {/* The print runs off the right edge of the page, like a sheet too big for the bench */}
      <section className="grid items-center gap-x-10 gap-y-8 pb-14 pt-6 lg:grid-cols-[minmax(20rem,5fr)_9fr] lg:pb-20 lg:pt-8 lg:pl-[max(3rem,calc((100%-1320px)/2+3rem))]">
        <div className="px-4 sm:px-8 lg:px-0">
          <h1
            tabIndex={-1}
            className="text-[clamp(4.25rem,21vw,7.5rem)] leading-[0.82] lg:text-[clamp(6rem,10.4vw,10.5rem)]"
          >
            Hide secrets. Reveal nothing.
          </h1>
          <p className="mt-6 max-w-[36ch] text-xl leading-snug text-blush">
            Put an encrypted message inside an ordinary picture. Nobody can see it is there, and only
            your password opens it.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#hide" className="btn btn-signal">
              Hide a secret
            </a>
            <a href="#reveal" className="btn btn-line">
              Reveal a secret
            </a>
          </div>
        </div>
        <PrintUnderLens />
      </section>

      <FilmStrip />

      <section className="wrap grid gap-x-16 gap-y-6 py-16 lg:grid-cols-[5fr_7fr] lg:py-24">
        <h2 className="text-6xl sm:text-7xl">Send it as a file, not as a photo.</h2>
        <div className="max-w-[60ch] space-y-4 text-lg text-blush lg:pt-2">
          <p>
            Many chat apps and social sites compress the pictures you post. You will not notice, but
            the secret will be gone. Attach the image as a document or a file so every pixel arrives
            as it left.
          </p>
          <p>
            In the demonstration above, your words are written as plain letters so you can read them.
            The real tool encrypts first with AES-256-GCM, so what it leaves in the picture is noise
            to anyone without the password.
          </p>
          <p>
            <a href="#about" className="link text-paper">
              See how it works
            </a>
          </p>
        </div>
      </section>
    </>
  );
}
