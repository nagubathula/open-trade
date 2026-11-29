'use client';

import React from 'react';
import { useTrading } from '@/lib/store';
import { Keyboard, X } from 'lucide-react';

const SHORTCUT_GROUPS = [
  {
    title: 'Chart & Navigation',
    items: [
      { keys: ['A–Z'], label: 'Type Anywhere to Search Any Symbol' },
      { keys: ['1–9'], label: 'Type Digits to Switch Timeframe' },
      { keys: ['Shift', 'F'], label: 'Toggle Zen Distraction-Free Mode' },
      { keys: ['⌘', 'K'], label: 'Symbol Search (100,000+ global tickers)' },
      { keys: ['Alt', 'G'], label: 'Go to Date' },
      { keys: ['Alt', 'R'], label: 'Reset Chart View (or Double-Click Chart)' },
      { keys: ['Alt', 'A'], label: 'Create Price Alert' },
      { keys: ['Alt', 'O'], label: 'Toggle Symbolwise Options Chain' },
      { keys: ['Alt', 'I'], label: 'Toggle On-Chart OI Profile' },
      { keys: ['Alt', 'S'], label: 'Download Chart PNG Snapshot' },
      { keys: ['Shift', '→'], label: 'Bar Replay: Step Forward (All Synced Charts)' },
      { keys: ['Shift', '←'], label: 'Bar Replay: Step Backward (All Synced Charts)' },
      { keys: ['Shift', '↓'], label: 'Bar Replay: Play / Pause' },
      { keys: ['?'], label: 'Open Keyboard Shortcuts' },
    ],
  },
  {
    title: 'Drawing Tools',
    items: [
      { keys: ['Alt', 'T'], label: 'Trend Line' },
      { keys: ['Alt', 'H'], label: 'Horizontal Line' },
      { keys: ['Alt', 'V'], label: 'Vertical Line' },
      { keys: ['Alt', 'F'], label: 'Fibonacci Retracement' },
      { keys: ['⌘', 'Z'], label: 'Undo Last Drawing' },
      { keys: ['Del'], label: 'Delete Selected Drawing' },
      { keys: ['Esc'], label: 'Cancel Active Tool / Deselect' },
    ],
  },
];

export function ShortcutsModal() {
  const { shortcutsModalOpen, setShortcutsModalOpen } = useTrading();
  if (!shortcutsModalOpen) return null;

  return (
    <div
      onClick={() => setShortcutsModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tv-popover max-h-[78vh] w-[92vw] max-w-[540px] overflow-hidden rounded-lg text-xs"
      >
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-tv-text">
            <Keyboard className="h-4 w-4 text-tv-blue" />
            Keyboard Shortcuts
          </div>
          <button
            onClick={() => setShortcutsModalOpen(false)}
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-5 overflow-y-auto p-4 sm:grid-cols-2">
          {SHORTCUT_GROUPS.map((g) => (
            <div key={g.title} className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-tv-muted">
                {g.title}
              </div>
              <div className="space-y-1.5">
                {g.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 rounded bg-tv-surface2/50 px-2.5 py-1.5"
                  >
                    <span className="text-tv-text">{item.label}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="rounded border border-tv-border bg-tv-bg px-1.5 py-0.5 font-mono text-[10px] font-semibold text-tv-text"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
