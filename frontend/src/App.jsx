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
import { checkHealth } from './services/api';

const VALID_PAGES = new Set(['home', 'hide', 'reveal', 'xray', 'integrity', 'about']);

function getInitialPage() {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'x-ray') return 'xray';
  return VALID_PAGES.has(hash) ? hash : 'home';
}

export default function App() {
  const [activePage, setActivePage] = useState(getInitialPage);
  const [backendOnline, setBackendOnline] = useState(null);
  const [sharedArtifact, setSharedArtifact] = useState(null);

  const navigate = (page) => {
    const target = VALID_PAGES.has(page) ? page : 'home';
    setActivePage(target);
    window.history.replaceState(null, '', target === 'home' ? '#home' : `#${target}`);
  };

  useEffect(() => {
    const onHashChange = () => setActivePage(getInitialPage());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    let active = true;
    const ping = async () => {
      try {
        await checkHealth();
        if (active) setBackendOnline(true);
      } catch {
        if (active) setBackendOnline(false);
      }
    };
    ping();
    const timer = setInterval(ping, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-screen flex-col text-paper">
        <CursorBackground />

        <Navbar activePage={activePage} onNavigate={navigate} backendOnline={backendOnline} />

        {backendOnline === false && (
          <div className="border-b border-[#e05a52]/40 bg-[#e05a52]/12 px-4 py-2 text-center text-xs text-paper">
            Local Flask backend (<code className="font-mono">127.0.0.1:5000</code>) is offline.
            Start <code className="font-mono">backend/app.py</code>.
          </div>
        )}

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
              {activePage === 'home' && <HomePage onNavigate={navigate} />}
              {activePage === 'hide' && (
                <HideSecretPage
                  onNavigate={navigate}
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
  );
}
