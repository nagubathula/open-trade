'use client';

import React, { useEffect, useState } from 'react';
import { useTrading } from '@/lib/store';
import { parseTimeframe } from '@/lib/timeframes';
import { formatPrice, getSymbolInfo } from '@/lib/symbols';

/**
 * Signature TradingView Power-User UX:
 * 1. Updates browser tab title live: "BTCUSD 59,191.47 ▲ +1.24% — OpenTrade"
 * 2. Type digits anywhere on the chart (e.g. "5", "15", "60", "240") -> opens Change Interval dialog
 * 3. Type letters anywhere on the chart (e.g. "NVDA", "RELIANCE") -> opens Symbol Search pre-filled
 * 4. Press Shift+F -> toggles distraction-free Zen Chart Mode
 */
export function TradingViewGlobalUX({
  onToggleZen,
}: {
  onToggleZen: () => void;
}) {
  const {
    symbol,
    quotes,
    setTimeframe,
    rightPanelOpen,
    setRightPanelOpen,
    rightPanelTab,
    setRightPanelTab,
    toggleOiProfile,
    symbolModalOpen,
    setSymbolModalOpen,
    quickSearchModalOpen,
    indicatorsModalOpen,
    alertModalOpen,
    settingsModalOpen,
    goToDateModalOpen,
    shortcutsModalOpen,
    editingIndicatorId,
    pushToast,
  } = useTrading();

  const [intervalModalOpen, setIntervalModalOpen] = useState(false);
  const [intervalInput, setIntervalInput] = useState('');

  const anyModalOpen =
    symbolModalOpen ||
    quickSearchModalOpen ||
    indicatorsModalOpen ||
    alertModalOpen ||
    settingsModalOpen ||
    goToDateModalOpen ||
    shortcutsModalOpen ||
    Boolean(editingIndicatorId);

  // 1. Live Browser Tab Title (exact TradingView format)
  useEffect(() => {
    const q = quotes[symbol];
    const info = getSymbolInfo(symbol);
    if (q) {
      const arrow = q.changePercent >= 0 ? '▲' : '▼';
      const sign = q.changePercent >= 0 ? '+' : '';
      document.title = `${symbol} ${formatPrice(q.price, info.decimals)} ${arrow} ${sign}${q.changePercent.toFixed(2)}% — OpenTrade`;
    } else {
      document.title = `${symbol} — OpenTrade Supercharts`;
    }
  }, [symbol, quotes]);

  // 2. Type-anywhere keyboard listener + Alt+O Options toggle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      // Alt+O -> Toggle Options Chain right panel
      if (e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyO') {
        e.preventDefault();
        if (rightPanelOpen && rightPanelTab === 'options') {
          setRightPanelOpen(false);
        } else {
          setRightPanelTab('options');
          setRightPanelOpen(true);
        }
        return;
      }

      // Alt+I -> Toggle On-Chart OI Profile
      if (e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyI') {
        e.preventDefault();
        toggleOiProfile();
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (anyModalOpen || intervalModalOpen) return;

      // Shift+F -> Zen Chart Mode
      if (e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        onToggleZen();
        return;
      }

      // Digits 1-9 -> TradingView Change Interval popup!
      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        setIntervalInput(e.key);
        setIntervalModalOpen(true);
        return;
      }

      // Letters A-Z -> Open Symbol Search directly!
      if (/^[a-zA-Z]$/.test(e.key) && !e.shiftKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('opentrade:seed-search', { detail: e.key.toUpperCase() }));
        setSymbolModalOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    anyModalOpen,
    intervalModalOpen,
    setSymbolModalOpen,
    onToggleZen,
    rightPanelOpen,
    rightPanelTab,
    setRightPanelOpen,
    setRightPanelTab,
    toggleOiProfile,
  ]);

  if (!intervalModalOpen) return null;

  const matched = parseTimeframe(intervalInput);

  const commitInterval = (e: React.FormEvent) => {
    e.preventDefault();
    if (matched) {
      setTimeframe(matched.value);
      pushToast('Interval Changed', `Switched chart to ${matched.label} (${matched.value})`, 'info');
    }
    setIntervalModalOpen(false);
    setIntervalInput('');
  };

  return (
    <div
      onClick={() => setIntervalModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[1px]"
    >
      <form
        onSubmit={commitInterval}
        onClick={(e) => e.stopPropagation()}
        className="tv-popover w-[280px] rounded-lg p-4 text-center"
      >
        <div className="mb-2 text-xs font-semibold text-tv-muted">Change interval</div>
        <input
          autoFocus
          value={intervalInput}
          onChange={(e) => setIntervalInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIntervalModalOpen(false);
              setIntervalInput('');
            }
          }}
          className="w-full rounded border border-tv-blue bg-tv-bg px-3 py-2 text-center text-lg font-bold tracking-wider text-tv-text tabular-nums outline-none"
        />
        <div className="mt-2 text-xs font-medium text-tv-blue">
          {matched
            ? `${matched.label} (${matched.value})`
            : 'Try 1, 5, 7, 15, 30, 60, 2h, 1D, 1W, 1M'}
        </div>
      </form>
    </div>
  );
}
