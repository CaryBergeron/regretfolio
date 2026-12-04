import { useEffect, useState } from 'react';
import { track } from '../analytics';
import { Close, Logo } from './Icons';

// Captured as early as possible: Chrome/Android/desktop fire this once, before React mounts sometimes.
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as BIPEvent;
  listeners.forEach((l) => l());
});

const KEY = 'rf-install-dismissed';
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || isIOS();

const ShareIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ verticalAlign: '-3px' }}>
    <path d="M12 3v12M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
  </svg>
);
const AddIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ verticalAlign: '-3px' }}>
    <rect x="3" y="3" width="18" height="18" rx="4" /><path d="M12 8v8M8 12h8" />
  </svg>
);

// Shown on the dashboard on phones that haven't installed the app yet.
export function InstallPrompt() {
  const [, force] = useState(0);
  const [hidden, setHidden] = useState(() => {
    try { return isStandalone() || !isMobile() || localStorage.getItem(KEY) === '1'; } catch { return isStandalone() || !isMobile(); }
  });
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => { const l = () => force((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  if (hidden) return null;

  const ios = isIOS();
  const canPrompt = !!deferred;
  if (!ios && !canPrompt) return null; // Other browsers: nothing reliable to offer.

  const dismiss = () => { try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } setHidden(true); };
  const install = async () => {
    if (deferred) {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      if (outcome === 'accepted') { track('pwa_installed'); setHidden(true); }
      force((n) => n + 1);
    } else setShowSteps(true);
  };

  return (
    <div style={{ padding: '12px 16px 0' }}>
      <div style={{ border: '1px solid var(--line)', borderRadius: 16, padding: '14px 14px 14px 16px', background: 'var(--bg)', boxShadow: 'var(--shadow)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Logo size={36} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Get the RegretFolio app</div>
            <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>Log a regret in one tap from your home screen. Free, no app store.</div>
          </div>
          <button className="icon-btn" aria-label="Dismiss" onClick={dismiss} style={{ width: 36, height: 36, flex: 'none' }}><Close size={16} /></button>
        </div>
        {!showSteps ? (
          <button className="btn btn-primary" style={{ width: '100%', marginTop: 12 }} onClick={install}>{ios ? 'Show me how (5 seconds)' : 'Install app'}</button>
        ) : (
          <ol style={{ margin: '12px 0 0', paddingLeft: 22, fontSize: 15, lineHeight: 1.7 }}>
            <li>Tap <b>Share</b> <ShareIcon /> in Safari's toolbar{/CriOS/.test(navigator.userAgent) ? ' (top right in Chrome)' : ' (bottom of the screen)'}.</li>
            <li>Scroll down and tap <b>Add to Home Screen</b> <AddIcon />, then <b>Add</b>.</li>
          </ol>
        )}
      </div>
    </div>
  );
}
