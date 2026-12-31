import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaSnapshot {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
}

const listeners = new Set<() => void>();

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

const uaLower = typeof window !== 'undefined' ? window.navigator.userAgent.toLowerCase() : '';

let snapshot: PwaSnapshot = {
  deferredPrompt: null,
  isInstalled: detectStandalone(),
  isIOS: /iphone|ipad|ipod/.test(uaLower),
  isAndroid: /android/.test(uaLower),
};

let initialized = false;

function notify() {
  listeners.forEach((cb) => cb());
}

/**
 * Attach beforeinstallprompt and appinstalled listeners immediately at module
 * load so early Chromium events are never missed before SettingsView mounts.
 */
function ensurePwaListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const handleBeforeInstallPrompt = (e: Event) => {
    e.preventDefault();
    snapshot = { ...snapshot, deferredPrompt: e as BeforeInstallPromptEvent };
    notify();
  };

  const handleAppInstalled = () => {
    snapshot = { ...snapshot, isInstalled: true, deferredPrompt: null };
    notify();
  };

  const mq = window.matchMedia('(display-mode: standalone)');
  const handleDisplayModeChange = (ev: MediaQueryListEvent) => {
    if (ev.matches) {
      snapshot = { ...snapshot, isInstalled: true, deferredPrompt: null };
      notify();
    }
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', handleDisplayModeChange);
  }
}

// Run immediately on import (before React renders)
ensurePwaListeners();

export function usePWAInstall() {
  const [state, setState] = useState<PwaSnapshot>(() => {
    ensurePwaListeners();
    return snapshot;
  });

  useEffect(() => {
    ensurePwaListeners();
    const sync = () => setState(snapshot);
    listeners.add(sync);
    // Sync once in case event fired between initial render and effect commit
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    const promptEvent = snapshot.deferredPrompt;
    if (!promptEvent) return false;
    // Clear immediately because Chromium allows calling prompt() only once
    snapshot = { ...snapshot, deferredPrompt: null };
    notify();
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        snapshot = { ...snapshot, isInstalled: true, deferredPrompt: null };
        notify();
        return true;
      }
    } catch {
      // Prompt dismissed or blocked by browser policy
    }
    return false;
  };

  return {
    isInstallable: Boolean(state.deferredPrompt) && !state.isInstalled,
    isInstalled: state.isInstalled,
    isIOS: state.isIOS,
    isAndroid: state.isAndroid,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  return isOnline;
}
