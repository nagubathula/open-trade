'use client';

import React, { useState } from 'react';
import { useTrading } from '@/lib/store';
import { CalendarDays, X } from 'lucide-react';

export function GoToDateModal() {
  const { goToDateModalOpen, setGoToDateModalOpen, requestGoToDate } = useTrading();
  const [dateStr, setDateStr] = useState<string>(() => {
    const d = new Date(Date.now() - 30 * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  });

  if (!goToDateModalOpen) return null;

  const jumpDaysAgo = (days: number) => {
    const ts = Math.floor((Date.now() - days * 86400 * 1000) / 1000);
    requestGoToDate(ts);
    setGoToDateModalOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ms = Date.parse(dateStr);
    if (!Number.isFinite(ms)) return;
    requestGoToDate(Math.floor(ms / 1000));
    setGoToDateModalOpen(false);
  };

  return (
    <div
      onClick={() => setGoToDateModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="tv-popover w-[92vw] max-w-[380px] overflow-hidden rounded-lg text-xs"
      >
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-tv-text">
            <CalendarDays className="h-4 w-4 text-tv-blue" />
            Go to Date
          </div>
          <button
            type="button"
            onClick={() => setGoToDateModalOpen(false)}
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div>
            <label className="mb-1 block text-[11px] text-tv-muted">Select Target Date</label>
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full rounded border border-tv-border bg-tv-bg px-3 py-2 text-xs text-tv-text outline-none focus:border-tv-blue"
            />
          </div>

          <div>
            <div className="mb-1.5 text-[11px] text-tv-muted">Quick Jump</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: '7 Days Ago', days: 7 },
                { label: '1 Month Ago', days: 30 },
                { label: '3 Months Ago', days: 90 },
                { label: '6 Months Ago', days: 180 },
                { label: '1 Year Ago', days: 365 },
                { label: 'Today', days: 0 },
              ].map((p) => (
                <button
                  type="button"
                  key={p.label}
                  onClick={() => jumpDaysAgo(p.days)}
                  className="rounded border border-tv-border bg-tv-surface2 px-2 py-1.5 text-[11px] font-medium text-tv-text hover:border-tv-blue hover:bg-tv-hover"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-tv-border px-4 py-3">
          <button
            type="button"
            onClick={() => setGoToDateModalOpen(false)}
            className="rounded border border-tv-border px-3 py-1.5 text-tv-text hover:bg-tv-hover"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded bg-tv-blue px-4 py-1.5 font-semibold text-white hover:bg-tv-blueHover"
          >
            Go to
          </button>
        </div>
      </form>
    </div>
  );
}
