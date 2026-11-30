'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Download, PlusSquare, RefreshCw, Share, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

interface PwaContextValue {
  canInstall: boolean;
  isStandalone: boolean;
  isIos: boolean;
  isOnline: boolean;
  hasUpdate: boolean;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'ios-guide' | 'unavailable'>;
  applyUpdate: () => void;
}

const PwaContext = createContext<PwaContextValue>({
  canInstall: false,
  isStandalone: false,
  isIos: false,
  isOnline: true,
  hasUpdate: false,
  triggerInstall: async () => 'unavailable',
  applyUpdate: () => {},
});

export function usePwa() {
  return useContext(PwaContext);
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true
  );
}

function detectIos(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isAppleTouch = /iPad|iPhone|iPod/.test(ua);
  // iPadOS 13+ reports Macintosh in UA with multi-touch support
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isAppleTouch || isIpadOs;
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [hasUpdate, setHasUpdate] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);

  useEffect(() => {
    setIsStandalone(detectStandalone());
    setIsIos(detectIos());
    setIsOnline(navigator.onLine);

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setShowIosGuide(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    const standaloneMql = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = () => setIsStandalone(detectStandalone());
    standaloneMql.addEventListener?.('change', onDisplayModeChange);

    // Register Service Worker
    if ('serviceWorker' in navigator) {
      const register = async () => {
        try {
          const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
          if (reg.waiting) {
            waitingWorkerRef.current = reg.waiting;
            setHasUpdate(true);
          }
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                waitingWorkerRef.current = newWorker;
                setHasUpdate(true);
              }
            });
          });
        } catch {
          // Ignore SW registration errors (e.g., unsupported dev context or private mode)
        }
      };
      register();
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      standaloneMql.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  const canInstall = !isStandalone && (Boolean(deferredPrompt) || isIos);

  const triggerInstall = useCallback(async () => {
    if (isStandalone) return 'unavailable' as const;
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setDeferredPrompt(null);
        }
        return choice.outcome;
      } catch {
        return 'unavailable' as const;
      }
    }
    if (isIos) {
      setShowIosGuide(true);
      return 'ios-guide' as const;
    }
    return 'unavailable' as const;
  }, [deferredPrompt, isIos, isStandalone]);

  const applyUpdate = useCallback(() => {
    const waiting = waitingWorkerRef.current;
    if (waiting) {
      waiting.postMessage({ type: 'SKIP_WAITING' });
      navigator.serviceWorker?.addEventListener(
        'controllerchange',
        () => {
          window.location.reload();
        },
        { once: true }
      );
    } else {
      window.location.reload();
    }
  }, []);

  return (
    <PwaContext.Provider
      value={{
        canInstall,
        isStandalone,
        isIos,
        isOnline,
        hasUpdate,
        triggerInstall,
        applyUpdate,
      }}
    >
      {children}

      {/* Non-intrusive Offline Connectivity Pill */}
      {!isOnline && (
        <div
          role="status"
          className="fixed left-1/2 top-2 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-500/40 bg-[#1E222D]/95 px-3.5 py-1.5 text-xs font-medium text-amber-300 shadow-2xl backdrop-blur"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>Offline — live market feeds paused</span>
        </div>
      )}

      {/* PWA Update Available Banner */}
      {hasUpdate && (
        <div className="tv-popover fixed bottom-12 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-3 rounded-lg border border-tv-blue/50 px-3.5 py-2 text-xs shadow-2xl">
          <span className="font-medium text-tv-text">New OpenTrade update ready</span>
          <button
            type="button"
            onClick={applyUpdate}
            className="flex items-center gap-1 rounded bg-tv-blue px-2.5 py-1 font-semibold text-white transition-colors hover:bg-tv-blueHover"
          >
            <RefreshCw className="h-3 w-3" />
            Update
          </button>
          <button
            type="button"
            aria-label="Dismiss update notice"
            onClick={() => setHasUpdate(false)}
            className="rounded p-1 text-tv-muted hover:text-tv-text"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* iPadOS / iOS Safari Add-to-Home-Screen Install Guide Modal */}
      {showIosGuide && (
        <div
          onClick={() => setShowIosGuide(false)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="tv-popover w-full max-w-sm rounded-2xl p-5 text-tv-text shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-tv-blue/15 text-tv-blue">
                  <Download className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-tv-text">Install OpenTrade App</h3>
                  <p className="text-[11px] text-tv-muted">Full-screen standalone app on iPad &amp; iPhone</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-tv-muted hover:bg-tv-hover hover:text-tv-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="mt-4 space-y-3 text-xs text-tv-text">
              <li className="flex items-start gap-3 rounded-lg border border-tv-border bg-tv-surface2/60 p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tv-blue text-[11px] font-bold text-white">
                  1
                </span>
                <div className="leading-relaxed">
                  Tap the <strong className="inline-flex items-center gap-1 font-semibold text-white"><Share className="inline h-3.5 w-3.5 text-tv-blue" /> Share</strong> button in Safari&apos;s toolbar.
                </div>
              </li>
              <li className="flex items-start gap-3 rounded-lg border border-tv-border bg-tv-surface2/60 p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tv-blue text-[11px] font-bold text-white">
                  2
                </span>
                <div className="leading-relaxed">
                  Scroll down and tap <strong className="inline-flex items-center gap-1 font-semibold text-white"><PlusSquare className="inline h-3.5 w-3.5 text-tv-blue" /> Add to Home Screen</strong>, then tap <strong>Add</strong>.
                </div>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-4 flex min-h-[42px] w-full items-center justify-center rounded-lg bg-tv-blue text-xs font-semibold text-white hover:bg-tv-blueHover"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}
