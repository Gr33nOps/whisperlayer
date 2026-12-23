import React, { useEffect, useRef } from 'react';
import {
  bitLayer,
  changeLayer,
  channelLayer,
  loadSample,
  photoPixels,
  writePhrase,
  writeSealedBytes,
} from '../lib/photoLab';

const W = 480;
const H = 320;

const FRAMES = [
  {
    page: 'hide',
    name: 'Hide',
    text: 'Seal a message, a text file or a PDF inside a picture with a password.',
    alt: 'The photograph with a secret inside, looking ordinary',
    render: (photo) => writeSealedBytes(photo, 9000),
  },
  {
    page: 'reveal',
    name: 'Reveal',
    text: 'Open the picture with the same password and take the original back out.',
    alt: 'The words Meet at dusk read out of the photograph',
    render: async (photo) => bitLayer(await writePhrase(photo, 'Meet at dusk')),
  },
  {
    page: 'xray',
    name: 'X-Ray',
    text: 'Pull any picture apart by color channel and by bit, down to one pixel.',
    alt: 'The photograph split into red, green and blue channels',
    render: channelLayer,
  },
  {
    page: 'integrity',
    name: 'Integrity',
    text: 'Compare two copies and see whether a single bit changed on the way.',
    alt: 'The photograph with every changed pixel lit up',
    render: (photo) => changeLayer(photo, writeSealedBytes(photo, 9000)),
  },
];

/** Four consecutive frames of the same photograph, each showing what one tool does to it. */
export default function FilmStrip() {
  const canvases = useRef([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const photo = photoPixels(await loadSample(), W, H);
      for (const [i, frame] of FRAMES.entries()) {
        const image = await frame.render(photo);
        if (cancelled) return;
        canvases.current[i]?.getContext('2d').putImageData(image, 0, 0);
      }
    })().catch(() => {}); // Frames stay black; names and text still work
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <nav aria-label="Tools" className="no-scrollbar snap-x snap-proximity overflow-x-auto bg-film">
      <div className="min-w-[68rem]">
        <div aria-hidden="true" className="perforations" />
        <ul className="grid grid-cols-4 gap-4 px-4">
          {FRAMES.map((frame, i) => (
            <li key={frame.page} className="snap-center">
              <a
                href={`#${frame.page}`}
                className="group relative block h-full pb-5 text-paper focus-visible:!outline-offset-[-3px]"
              >
                <canvas
                  ref={(el) => {
                    canvases.current[i] = el;
                  }}
                  width={W}
                  height={H}
                  role="img"
                  aria-label={frame.alt}
                  className="aspect-[3/2] w-full bg-room-deep"
                />
                <span className="mt-4 block font-display text-5xl font-extrabold leading-none decoration-signal decoration-4 underline-offset-8 group-hover:underline">
                  {frame.name}
                </span>
                <span className="mt-2.5 block max-w-[30ch] text-base leading-snug text-blush">
                  {frame.text}
                </span>
              </a>
            </li>
          ))}
        </ul>
        <div aria-hidden="true" className="perforations" />
      </div>
    </nav>
  );
}
