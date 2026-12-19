import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';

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

export default function Navbar({ activePage, onNavigate }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const go = (id) => {
    onNavigate(id);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090a0c]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 md:h-[68px] max-w-[1220px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={() => go('home')}
          className="inline-flex min-h-11 items-center gap-2.5 text-paper hover:text-white transition-colors"
          aria-label="WhisperLayer Home"
        >
          <BrandMark size={22} />
          <span className="font-display text-[16px] font-semibold tracking-[-0.02em]">
            WhisperLayer
          </span>
        </button>

        {/* Tablet & Desktop inline navigation */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-5 lg:gap-7"
        >
          {NAV_ITEMS.map(({ id, label }) => {
            const active = activePage === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-2 text-[15px] font-medium whitespace-nowrap transition-colors ${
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

        {/* Mobile menu trigger (44x44 touch target) */}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          className="md:hidden inline-flex size-11 items-center justify-center rounded-lg border border-white/[0.12] bg-[#111317] text-paper hover:border-[#e8a838]/60 transition-colors"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile drawer menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.nav
            id="mobile-navigation"
            aria-label="Mobile navigation"
            initial={{ opacity: 0, height: 0 }}
            animate={{
              opacity: 1,
              height: 'auto',
              transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
            }}
            exit={{
              opacity: 0,
              height: 0,
              transition: { duration: 0.14, ease: [0.4, 0, 1, 1] },
            }}
            className="md:hidden overflow-hidden border-t border-white/[0.08] bg-[#0b0c0f]"
          >
            <div className="grid grid-cols-2 gap-2 px-4 py-3.5 sm:px-6">
              {NAV_ITEMS.map(({ id, label }) => {
                const active = activePage === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => go(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-11 items-center justify-between rounded-lg border px-3.5 text-[15px] font-medium transition-colors ${
                      active
                        ? 'border-[#e8a838] bg-[#e8a838]/12 text-paper'
                        : 'border-white/[0.09] bg-[#111317] text-ash hover:text-paper'
                    }`}
                  >
                    <span>{label}</span>
                    {active && <span className="size-1.5 rounded-full bg-[#e8a838]" />}
                  </button>
                );
              })}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
