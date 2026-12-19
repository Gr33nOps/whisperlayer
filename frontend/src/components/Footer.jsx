import React from 'react';
import { BrandMark } from './Navbar';

export default function Footer({ onNavigate }) {
  return (
    <footer className="border-t border-white/[0.08] bg-[#090a0c]">
      <div className="mx-auto flex max-w-[1220px] flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6 lg:px-8 text-sm">
        <button
          type="button"
          onClick={() => {
            onNavigate('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2 font-display font-medium text-paper hover:text-[#e8a838] transition-colors"
        >
          <BrandMark size={18} />
          WhisperLayer
        </button>

        <div className="flex items-center gap-6 text-ash">
          <span>Privacy is not an illusion.</span>
          <a
            href="https://github.com/Gr33nOps/whisperlayer"
            target="_blank"
            rel="noreferrer"
            className="text-paper hover:text-[#e8a838] transition-colors"
          >
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
