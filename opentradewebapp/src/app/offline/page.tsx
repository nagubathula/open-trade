'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

export default function OfflinePage() {
  const [online, setOnline] = useState(false);

  useEffect(() => {
    setOnline(navigator.onLine);
    const onOnline = () => {
      setOnline(true);
      window.location.href = '/';
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return (
    <div className="flex h-[100dvh] w-full flex-col items-center justify-center bg-[#131722] px-6 text-center text-[#D1D4DC]">
      <div className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-[#2A2E39] bg-[#1E222D] p-7 shadow-2xl">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2962FF]/15 text-[#5B8DEF]">
          <WifiOff className="h-7 w-7" />
        </div>
        <h1 className="text-lg font-bold text-white">You&apos;re Offline</h1>
        <p className="mt-2 text-xs leading-relaxed text-[#9598A1]">
          OpenTrade requires an active internet connection for live market feeds, options chains,
          and cloud workspace sync. Your saved layouts and drawings remain safely stored.
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#2962FF] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E53E5] active:scale-[0.99]"
        >
          <RefreshCw className="h-4 w-4" />
          {online ? 'Reconnecting...' : 'Retry Connection'}
        </button>
      </div>
    </div>
  );
}
