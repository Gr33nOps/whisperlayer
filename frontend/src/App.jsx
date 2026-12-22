import React, { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import CursorBackground from './components/CursorBackground';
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

const VALID_PAGES = new Set(['home', 'hide', 'reveal', 'xray', 'integrity', 'about']);

function getInitialPage() {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'x-ray') return 'xray';
  return VALID_PAGES.has(hash) ? hash : 'home';
}

export default function App() {
  const [activePage, setActivePage] = useState(getInitialPage);
  const [engineMode, setEngineMode] = useState('connecting'); // 'python' | 'browser' | 'connecting'
  const [sharedArtifact, setSharedArtifact] = useState(null);

  const navigate = (page) => {
    const target = VALID_PAGES.has(page) ? page : 'home';
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (target === activePage) return;
    setActivePage(target);
    window.history.pushState(null, '', `#${target}`);
  };

  useEffect(() => {
    const onHashChange = () => setActivePage(getInitialPage());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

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
      <MotionConfig reducedMotion="user">
        <div className="relative flex min-h-screen flex-col text-paper">
          <CursorBackground />

          <Navbar activePage={activePage} onNavigate={navigate} />

          <main className="relative z-10 flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={activePage}
                initial={{ opacity: 0, y: 8 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] },
                }}
                exit={{
                  opacity: 0,
                  y: -4,
                  transition: { duration: 0.13, ease: [0.4, 0, 1, 1] },
                }}
              >
                {activePage === 'home' && <HomePage onNavigate={navigate} engineMode={engineMode} />}
                {activePage === 'hide' && (
                  <HideSecretPage
                    onNavigate={navigate}
                    engineMode={engineMode}
                    onShareEncodedArtifact={setSharedArtifact}
                  />
                )}
                {activePage === 'reveal' && <RevealSecretPage sharedArtifact={sharedArtifact} />}
                {activePage === 'xray' && <ImageXRayPage sharedArtifact={sharedArtifact} />}
                {activePage === 'integrity' && <IntegrityPage sharedArtifact={sharedArtifact} />}
                {activePage === 'about' && <AboutPage onNavigate={navigate} />}
              </motion.div>
            </AnimatePresence>
          </main>

          <Footer onNavigate={navigate} />
        </div>
      </MotionConfig>
    </EngineContext.Provider>
  );
}
