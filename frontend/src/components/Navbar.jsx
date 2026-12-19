import React from 'react';
import { motion } from 'framer-motion';

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'hide', label: 'Hide' },
  { id: 'reveal', label: 'Reveal' },
  { id: 'xray', label: 'X-Ray' },
  { id: 'integrity', label: 'Integrity' },
  { id: 'about', label: 'About' },
];

export function BrandMark({ size = 22 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        rx="3"
        stroke="currentColor"
        strokeOpacity="0.32"
        strokeWidth="1.4"
      />
      <path d="M6.5 8.5h11M6.5 12h7.5M6.5 15.5h11" stroke="#e8a838" strokeWidth="1.6" />
    </svg>
  );
}

export default function Navbar({ activePage, onNavigate, backendOnline }) {
  const go = (id) => {
    onNavigate(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090a0c]/88 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1220px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3 sm:px-8 lg:h-[68px] lg:flex-nowrap lg:py-0">
        {/* Brand outside menu */}
        <button
          type="button"
          onClick={() => go('home')}
          className="inline-flex items-center gap-2.5 text-paper hover:text-white transition-colors"
          aria-label="WhisperLayer Home"
        >
          <BrandMark size={22} />
          <span className="font-display text-[16px] font-semibold tracking-[-0.02em]">
            WhisperLayer
          </span>
        </button>

        {/* Native-spaced ~15px menu with physical sliding amber hairline */}
        <nav
          aria-label="Main navigation"
          className="order-3 flex w-full items-center justify-between gap-1 overflow-x-auto overflow-y-hidden border-t border-white/[0.06] pt-2 lg:order-2 lg:w-auto lg:overflow-visible lg:justify-center lg:gap-6 lg:border-0 lg:pt-0"
        >
          {NAV_ITEMS.map(({ id, label }) => {
            const active = activePage === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1.5 text-[15px] font-medium whitespace-nowrap transition-colors ${
                  active ? 'text-paper' : 'text-ash hover:text-paper'
                }`}
              >
                {label}
                {active && (
                  <motion.span
                    layoutId="wlOpticalNavLine"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#e8a838]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Quiet live local engine telemetry */}
        <div
          className="order-2 inline-flex items-center gap-2 text-xs font-mono lg:order-3"
          title="Local Python Flask cryptography engine status"
        >
          <span
            className={`size-1.5 rounded-full ${
              backendOnline === true
                ? 'bg-[#4ac98b]'
                : backendOnline === false
                  ? 'bg-[#e05a52]'
                  : 'bg-[#67655f]'
            }`}
          />
          <span
            className={
              backendOnline === true
                ? 'text-ash'
                : backendOnline === false
                  ? 'text-[#e05a52]'
                  : 'text-quiet'
            }
          >
            {backendOnline === true
              ? 'Local engine'
              : backendOnline === false
                ? 'Engine offline'
                : 'Connecting'}
          </span>
        </div>
      </div>
    </header>
  );
}
