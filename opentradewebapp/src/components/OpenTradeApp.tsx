'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthProvider, useAuth } from '@/lib/auth';
import { TradingProvider, useTrading } from '@/lib/store';
import { TopToolbar } from './layout/TopToolbar';
import { FloatingFavoritesBar, LeftDrawingToolbar } from './layout/LeftDrawingToolbar';
import { BottomTimeBar } from './layout/BottomTimeBar';
import { TradingViewGlobalUX } from './layout/TradingViewGlobalUX';
import { MultiChartGrid } from './chart/MultiChartGrid';
import { RightSidebar } from './panels/RightSidebar';
import { RightIconRail } from './panels/RightIconRail';
import { BottomDockPanel } from './panels/BottomDockPanel';
import { SymbolSearchModal } from './modals/SymbolSearchModal';
import { QuickSearchModal } from './modals/QuickSearchModal';
import { IndicatorsModal } from './modals/IndicatorsModal';
import { AlertModal } from './modals/AlertModal';
import { SettingsModal } from './modals/SettingsModal';
import { IndicatorSettingsModal } from './modals/IndicatorSettingsModal';
import { AboutIndicatorModal } from './modals/AboutIndicatorModal';
import { GoToDateModal } from './modals/GoToDateModal';
import { ShortcutsModal } from './modals/ShortcutsModal';
import { AuthModal } from './modals/AuthModal';
import { AccountModal } from './modals/AccountModal';
import { Minimize2, X } from 'lucide-react';

function ToastStack() {
  const { toasts, dismissToast } = useTrading();
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-10 right-14 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`tv-popover pointer-events-auto flex w-72 items-start justify-between gap-2 rounded-md border-l-4 px-3 py-2 text-xs ${
            t.type === 'success'
              ? 'border-l-tv-green'
              : t.type === 'warning'
              ? 'border-l-amber-400'
              : t.type === 'error'
              ? 'border-l-tv-red'
              : 'border-l-tv-blue'
          }`}
        >
          <div>
            <div className="font-bold text-tv-text">{t.title}</div>
            <div className="mt-0.5 text-[11px] text-tv-muted">{t.message}</div>
          </div>
          <button
            onClick={() => dismissToast(t.id)}
            className="text-tv-muted hover:text-tv-text"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

function SuperchartsShell() {
  const [zenMode, setZenMode] = useState(false);
  const [showFavoritesBar, setShowFavoritesBar] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  return (
    <div className="pwa-safe-shell flex h-[100dvh] w-screen flex-col overflow-hidden bg-tv-bg text-tv-text">
      {/* Zone 1: Top Header Toolbar */}
      {!zenMode && <TopToolbar />}

      {/* Main Horizontal Workspace */}
      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
        {/* Zone 2: Left Drawing Toolbar */}
        {!zenMode && (
          <LeftDrawingToolbar
            showFavoritesBar={showFavoritesBar}
            onToggleFavoritesBar={() => setShowFavoritesBar((v) => !v)}
          />
        )}

        {/* Center Column: Chart Canvas + Range Bar + Collapsible Bottom Dock */}
        <div className="flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden">
          {/* Zone 3: Multi-Chart Canvas Area */}
          <div className="flex-1 min-h-0 w-full overflow-hidden">
            <MultiChartGrid />
          </div>

          {/* Chart Time-Range & Price Scale Footer */}
          {!zenMode && <BottomTimeBar />}

          {/* Zone 4: Collapsible Bottom Dock (Screener / Heatmap / Pine Editor / Strategy Tester / Trading Panel) */}
          {!zenMode && <BottomDockPanel />}
        </div>

        {/* Zone 5: Collapsible & Resizable Right Sidebar */}
        {!zenMode && <RightSidebar />}

        {/* Zone 6: Far-Right Vertical Icon Rail */}
        {!zenMode && <RightIconRail />}
      </div>

      {/* Exit Zen Chart Mode Pill */}
      {zenMode && (
        <button
          onClick={() => setZenMode(false)}
          title="Exit Zen Mode (Shift+F)"
          className="tv-popover fixed right-3 top-3 z-50 flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-tv-text hover:bg-tv-hover"
        >
          <Minimize2 className="h-3.5 w-3.5 text-tv-blue" />
          Exit Zen Mode
        </button>
      )}

      {/* Draggable Favorite Drawing Tools Bar */}
      {!zenMode && <FloatingFavoritesBar visible={showFavoritesBar} />}

      {/* Signature TradingView Type-Anywhere UX & Live Browser Tab Title */}
      <TradingViewGlobalUX onToggleZen={() => setZenMode((z) => !z)} />

      {/* TradingView Modals & Toasts */}
      <SymbolSearchModal />
      <QuickSearchModal onToggleZen={() => setZenMode((z) => !z)} />
      <IndicatorsModal />
      <IndicatorSettingsModal />
      <AboutIndicatorModal />
      <AlertModal />
      <SettingsModal />
      <GoToDateModal />
      <ShortcutsModal />
      <AuthModal />
      <AccountModal />
      <ToastStack />
    </div>
  );
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
      router.refresh();
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="pwa-safe-shell flex h-[100dvh] w-screen flex-col items-center justify-center gap-3 bg-[#131722] text-[#D1D4DC]">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 animate-pulse rounded-full bg-[#2962FF]" />
          <span className="text-lg font-bold tracking-tight">OpenTrade</span>
        </div>
        <span className="text-xs text-[#787B86]">
          {loading ? 'Verifying session...' : 'Redirecting to sign in...'}
        </span>
      </div>
    );
  }

  return <>{children}</>;
}

export function OpenTradeApp() {
  return (
    <AuthProvider>
      <AuthGate>
        <TradingProvider>
          <SuperchartsShell />
        </TradingProvider>
      </AuthGate>
    </AuthProvider>
  );
}
