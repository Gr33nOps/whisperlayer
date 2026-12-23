import React from 'react';

const ENGINE_NOTES = {
  browser: 'Your pictures and passwords stay in this browser tab. Nothing is uploaded.',
  python: 'Pictures are processed by the connected WhisperLayer Python server.',
  connecting: 'Checking where pictures will be processed.',
};

export default function Footer({ engineMode }) {
  return (
    <footer className="bg-room-deep">
      <div className="wrap flex flex-wrap items-baseline justify-between gap-x-10 gap-y-3 py-7">
        <p>{ENGINE_NOTES[engineMode]}</p>
        <a
          href="https://github.com/Gr33nOps/whisperlayer"
          target="_blank"
          rel="noreferrer"
          className="link"
        >
          Read the source on GitHub
        </a>
      </div>
    </footer>
  );
}
