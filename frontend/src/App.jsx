import React, { useEffect, useRef, useState } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import HideSecretPage from './pages/HideSecretPage';
import RevealSecretPage from './pages/RevealSecretPage';
import ImageXRayPage from './pages/ImageXRayPage';
import IntegrityPage from './pages/IntegrityPage';
import AboutPage from './pages/AboutPage';
import { EngineContext } from './engineContext';
import { detectEngine } from './services/api';

const PAGE_TITLES = {
  home: 'WhisperLayer: hide a message inside a picture',
  hide: 'Hide a secret | WhisperLayer',
  reveal: 'Reveal a secret | WhisperLayer',
  xray: 'X-Ray | WhisperLayer',
  integrity: 'Integrity | WhisperLayer',
  about: 'How it works | WhisperLayer',
};

function pageFromHash() {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'x-ray') return 'xray';
  return Object.hasOwn(PAGE_TITLES, hash) ? hash : 'home';
}

export default function App() {
  const [activePage, setActivePage] = useState(pageFromHash);
  const [engineMode, setEngineMode] = useState('connecting'); // 'python' | 'browser' | 'connecting'
  const [sharedArtifact, setSharedArtifact] = useState(null);
  const firstPage = useRef(true);

  // Links are plain #page anchors, so Back, Forward and "open in new tab" all work
  useEffect(() => {
    const onHashChange = () => setActivePage(pageFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    document.title = PAGE_TITLES[activePage];
    if (firstPage.current) {
      firstPage.current = false;
      return;
    }
    window.scrollTo(0, 0);
    document.querySelector('main h1')?.focus({ preventScroll: true });
  }, [activePage]);

  // A file dropped outside a drop zone would otherwise navigate away and discard the form
  useEffect(() => {
    const blockFileDrop = (e) => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    };
    window.addEventListener('dragover', blockFileDrop);
    window.addEventListener('drop', blockFileDrop);
    return () => {
      window.removeEventListener('dragover', blockFileDrop);
      window.removeEventListener('drop', blockFileDrop);
    };
  }, []);

  useEffect(() => {
    let active = true;
    detectEngine().then(({ mode }) => {
      if (active) setEngineMode(mode);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <EngineContext.Provider value={engineMode}>
      <div className="flex min-h-screen flex-col">
        <Navbar activePage={activePage} />
        <main className="flex-1">
          {activePage === 'home' && <HomePage />}
          {activePage === 'hide' && (
            <HideSecretPage
              engineMode={engineMode}
              sharedArtifact={sharedArtifact}
              onShareEncodedArtifact={setSharedArtifact}
            />
          )}
          {activePage === 'reveal' && <RevealSecretPage sharedArtifact={sharedArtifact} />}
          {activePage === 'xray' && <ImageXRayPage sharedArtifact={sharedArtifact} />}
          {activePage === 'integrity' && <IntegrityPage sharedArtifact={sharedArtifact} />}
          {activePage === 'about' && <AboutPage />}
        </main>
        <Footer engineMode={engineMode} />
      </div>
    </EngineContext.Provider>
  );
}
