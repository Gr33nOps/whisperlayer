import React from 'react';

const NAV_ITEMS = [
  { id: 'hide', label: 'Hide' },
  { id: 'reveal', label: 'Reveal' },
  { id: 'xray', label: 'X-Ray' },
  { id: 'integrity', label: 'Integrity' },
  { id: 'about', label: 'How it works' },
];

/** A print with a safelight lens resting on it. */
export function BrandMark({ className = 'h-7 w-7' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 28 24" className={className}>
      <path fill="#e6e7e4" d="M0 0h28v24H0z" />
      <path fill="#0f0908" d="M3 3h22v18H3z" />
      <circle cx="16" cy="12" r="6" fill="#f7b02e" />
    </svg>
  );
}

export default function Navbar({ activePage }) {
  return (
    <header className="wrap flex flex-wrap items-center justify-between gap-x-8 pt-3 sm:pt-5">
      <a
        href="#home"
        aria-current={activePage === 'home' ? 'page' : undefined}
        className="inline-flex min-h-11 items-center gap-3 font-display text-[1.75rem] font-extrabold leading-none"
      >
        <BrandMark />
        WhisperLayer
      </a>

      {/* Five short condensed words fit a phone, so nothing hides behind a menu button */}
      <nav
        aria-label="Main navigation"
        className="-mx-2 flex w-full justify-between sm:mx-0 sm:w-auto sm:gap-4 lg:gap-6"
      >
        {NAV_ITEMS.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={activePage === id ? 'page' : undefined}
            className="inline-flex min-h-11 items-center whitespace-nowrap px-2 font-display text-[1.375rem] font-bold leading-none decoration-signal decoration-[3px] underline-offset-[7px] hover:text-signal aria-[current=page]:underline sm:text-2xl"
          >
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}
