'use client';

import React, { useState } from 'react';
import { useTrading } from '@/lib/store';
import { formatPrice, getSymbolInfo } from '@/lib/symbols';
import { BookOpen, Calendar, Plus, Trash2 } from 'lucide-react';

interface MacroEvent {
  id: string;
  country: 'US' | 'IN' | 'EU' | 'JP';
  time: string;
  date: string;
  title: string;
  impact: 'high' | 'medium';
  forecast: string;
  previous: string;
}

const MACRO_EVENTS: MacroEvent[] = [
  {
    id: 'ev-1',
    country: 'US',
    date: 'Mon',
    time: '20:30 IST',
    title: 'ISM Manufacturing PMI',
    impact: 'high',
    forecast: '49.2',
    previous: '48.7',
  },
  {
    id: 'ev-2',
    country: 'IN',
    date: 'Tue',
    time: '10:30 IST',
    title: 'HSBC India Manufacturing PMI',
    impact: 'medium',
    forecast: '57.3',
    previous: '57.1',
  },
  {
    id: 'ev-3',
    country: 'US',
    date: 'Wed',
    time: '18:45 IST',
    title: 'ADP Non-Farm Employment Change',
    impact: 'high',
    forecast: '158K',
    previous: '146K',
  },
  {
    id: 'ev-4',
    country: 'US',
    date: 'Thu',
    time: '19:00 IST',
    title: 'Initial Jobless Claims',
    impact: 'medium',
    forecast: '218K',
    previous: '215K',
  },
  {
    id: 'ev-5',
    country: 'IN',
    date: 'Fri',
    time: '10:00 IST',
    title: 'RBI MPC Interest Rate Decision',
    impact: 'high',
    forecast: '6.25%',
    previous: '6.25%',
  },
  {
    id: 'ev-6',
    country: 'US',
    date: 'Fri',
    time: '19:00 IST',
    title: 'US Non-Farm Payrolls (NFP) & Unemployment Rate',
    impact: 'high',
    forecast: '195K / 4.1%',
    previous: '182K / 4.1%',
  },
  {
    id: 'ev-7',
    country: 'US',
    date: 'Next Wed',
    time: '19:00 IST',
    title: 'US Core CPI (YoY) Inflation Report',
    impact: 'high',
    forecast: '2.9%',
    previous: '3.0%',
  },
  {
    id: 'ev-8',
    country: 'IN',
    date: 'Next Thu',
    time: '17:30 IST',
    title: 'India CPI Inflation (YoY)',
    impact: 'high',
    forecast: '4.65%',
    previous: '4.82%',
  },
  {
    id: 'ev-9',
    country: 'US',
    date: 'Next Wed',
    time: '00:30 IST',
    title: 'FOMC Federal Funds Rate Decision & Press Conf.',
    impact: 'high',
    forecast: '4.25%',
    previous: '4.50%',
  },
  {
    id: 'ev-10',
    country: 'EU',
    date: 'Next Thu',
    time: '18:45 IST',
    title: 'ECB Interest Rate Decision',
    impact: 'high',
    forecast: '2.75%',
    previous: '3.00%',
  },
];

export function EconomicCalendarView() {
  const [country, setCountry] = useState<'ALL' | 'US' | 'IN' | 'EU'>('ALL');
  const [highOnly, setHighOnly] = useState(false);

  const filtered = MACRO_EVENTS.filter((e) => {
    if (country !== 'ALL' && e.country !== country) return false;
    if (highOnly && e.impact !== 'high') return false;
    return true;
  });

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[36px] shrink-0 items-center justify-between border-b border-tv-border px-3">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-tv-text">
          <Calendar className="h-3.5 w-3.5 text-tv-blue" />
          Economic Calendar
        </span>
      </div>

      <div className="flex items-center justify-between gap-1 border-b border-tv-border px-2.5 py-1.5">
        <div className="flex gap-1">
          {(['ALL', 'US', 'IN', 'EU'] as const).map((c) => (
            <button
              key={c}
              onClick={() => setCountry(c)}
              className={`rounded px-2 py-0.5 text-[10.5px] font-semibold ${
                country === c
                  ? 'bg-tv-blue text-white'
                  : 'bg-tv-surface2 text-tv-muted hover:text-tv-text'
              }`}
            >
              {c === 'IN' ? 'India' : c}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-1 text-[10.5px] text-tv-muted">
          <input
            type="checkbox"
            checked={highOnly}
            onChange={(e) => setHighOnly(e.target.checked)}
            className="accent-tv-red"
          />
          High only
        </label>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
        {filtered.map((ev) => (
          <div
            key={ev.id}
            className="rounded border border-tv-border/70 bg-tv-surface2/40 p-2.5"
          >
            <div className="flex items-center justify-between text-[10px]">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-tv-hover px-1.5 py-0.5 font-bold text-tv-text">
                  {ev.country}
                </span>
                <span className="text-tv-muted">
                  {ev.date} · {ev.time}
                </span>
              </div>
              <span
                className={`rounded px-1.5 py-0.5 font-bold uppercase ${
                  ev.impact === 'high'
                    ? 'bg-tv-red/15 text-tv-red'
                    : 'bg-amber-500/15 text-amber-400'
                }`}
              >
                {ev.impact}
              </span>
            </div>
            <div className="mt-1.5 text-[12px] font-semibold leading-snug text-tv-text">
              {ev.title}
            </div>
            <div className="mt-1.5 flex items-center gap-3 text-[10.5px] text-tv-muted tabular-nums">
              <span>
                Forecast: <strong className="text-tv-text">{ev.forecast}</strong>
              </span>
              <span>
                Prior: <strong className="text-tv-text">{ev.previous}</strong>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TradingJournalView() {
  const {
    symbol,
    timeframe,
    quotes,
    journalNotes,
    addJournalNote,
    deleteJournalNote,
    setSymbol,
  } = useTrading();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [bias, setBias] = useState<'bullish' | 'bearish' | 'neutral'>('bullish');

  const info = getSymbolInfo(symbol);
  const price = quotes[symbol]?.price ?? info.basePrice;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) return;
    addJournalNote({
      symbol,
      timeframe,
      price,
      title: title.trim() || `${symbol} ${timeframe} Setup`,
      body: body.trim(),
      bias,
    });
    setTitle('');
    setBody('');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[36px] shrink-0 items-center justify-between border-b border-tv-border px-3">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-tv-text">
          <BookOpen className="h-3.5 w-3.5 text-tv-blue" />
          Ideas &amp; Notes
        </span>
        <span className="text-[11px] text-tv-muted">{journalNotes.length} notes</span>
      </div>

      {/* Quick Add Note Form */}
      <form onSubmit={handleAdd} className="space-y-2 border-b border-tv-border p-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-tv-text">
            {symbol} · {timeframe} @ {formatPrice(price, info.decimals)}
          </span>
          <div className="flex gap-1">
            {(['bullish', 'neutral', 'bearish'] as const).map((b) => (
              <button
                type="button"
                key={b}
                onClick={() => setBias(b)}
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                  bias === b
                    ? b === 'bullish'
                      ? 'bg-tv-green text-white'
                      : b === 'bearish'
                      ? 'bg-tv-red text-white'
                      : 'bg-tv-blue text-white'
                    : 'bg-tv-surface2 text-tv-muted'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Trade thesis / setup title..."
          className="w-full rounded border border-tv-border bg-tv-bg px-2.5 py-1.5 text-xs text-tv-text outline-none focus:border-tv-blue"
        />
        <textarea
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Entry plan, invalidation level, catalyst..."
          className="w-full resize-none rounded border border-tv-border bg-tv-bg px-2.5 py-1.5 text-xs text-tv-text outline-none focus:border-tv-blue"
        />
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-1 rounded bg-tv-blue py-1.5 text-xs font-semibold text-white hover:bg-tv-blueHover"
        >
          <Plus className="h-3.5 w-3.5" />
          Save Idea Note
        </button>
      </form>

      {/* Notes Feed */}
      <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
        {journalNotes.map((n) => (
          <div
            key={n.id}
            onClick={() => setSymbol(n.symbol)}
            className="cursor-pointer rounded border border-tv-border/70 bg-tv-surface2/40 p-2.5 transition-colors hover:bg-tv-hover/50"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-tv-text">{n.symbol}</span>
                <span className="text-[10px] text-tv-muted">{n.timeframe}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                    n.bias === 'bullish'
                      ? 'bg-tv-green/15 text-tv-green'
                      : n.bias === 'bearish'
                      ? 'bg-tv-red/15 text-tv-red'
                      : 'bg-tv-hover text-tv-muted'
                  }`}
                >
                  {n.bias}
                </span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteJournalNote(n.id);
                }}
                className="p-0.5 text-tv-muted hover:text-tv-red"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            <div className="mt-1 font-semibold text-tv-text">{n.title}</div>
            {n.body && <p className="mt-0.5 text-[11px] leading-snug text-tv-muted">{n.body}</p>}
            <div className="mt-1.5 text-[10px] text-tv-dim tabular-nums">
              @ {n.price} · {new Date(n.createdAt).toLocaleString()}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
