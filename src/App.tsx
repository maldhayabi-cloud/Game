import { useCallback, useEffect, useState } from 'react';
import { TopNav } from './components/TopNav';
import { HomePage } from './pages/HomePage';
import { HowToPlayPage } from './pages/HowToPlayPage';
import { SetupPage } from './pages/SetupPage';
import { DisplayPage } from './pages/DisplayPage';
import { RefereePage } from './pages/RefereePage';
import { TrialPage } from './pages/TrialPage';
import { SourcesPage } from './pages/SourcesPage';
import { AdminPage } from './pages/AdminPage';

export default function App() {
  const [path, setPath] = useState(() => window.location.pathname);

  const navigate = useCallback((nextPath: string) => {
    window.history.pushState({}, '', nextPath);
    setPath(nextPath.split('?')[0]);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const displayMatch = /^\/display\/([A-Za-z0-9]+)\/?$/.exec(path);
  const trialMatch = /^\/trial\/([A-Za-z0-9]+)\/?$/.exec(path);
  const isRefereeRoute = path === '/referee';
  const hideTopNav = Boolean(displayMatch) || isRefereeRoute;

  return (
    <div className="min-h-dvh bg-[#070D19] text-slate-100">
      {!hideTopNav && <TopNav currentPath={path} onNavigate={navigate} />}

      {displayMatch ? (
        <DisplayPage roomCode={displayMatch[1]} onNavigate={navigate} />
      ) : isRefereeRoute ? (
        <RefereePage onNavigate={navigate} />
      ) : trialMatch ? (
        <TrialPage roomCode={trialMatch[1]} onNavigate={navigate} />
      ) : path === '/trial' ? (
        <TrialPage onNavigate={navigate} />
      ) : path === '/setup' ? (
        <SetupPage onNavigate={navigate} />
      ) : path === '/how-to-play' ? (
        <HowToPlayPage onNavigate={navigate} />
      ) : path === '/sources' ? (
        <SourcesPage />
      ) : path === '/admin' ? (
        <AdminPage />
      ) : (
        <HomePage onNavigate={navigate} />
      )}
    </div>
  );
}
