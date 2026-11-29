'use client';

import React, { useEffect, useState } from 'react';
import { useTrading } from '@/lib/store';
import { formatPrice, formatVolume, registerCustomSymbol } from '@/lib/symbols';
import { Loader2 } from 'lucide-react';

interface HeatmapTile {
  symbol: string;
  displaySymbol?: string;
  tvSymbol: string;
  cnbcSymbol: string;
  binanceSymbol?: string;
  name: string;
  exchange: string;
  category: 'stocks' | 'crypto';
  price: number;
  changePercent: number;
  volume: number;
  marketCap: number | null;
  sector: string;
  currency: string;
}

function tileColor(pct: number): string {
  if (pct >= 3) return '#056656';
  if (pct >= 1.5) return '#089981';
  if (pct >= 0.25) return '#0f5c52';
  if (pct > -0.25) return '#363a45';
  if (pct > -1.5) return '#7f242c';
  if (pct > -3) return '#c22b38';
  return '#f23645';
}

export function MarketHeatmapView() {
  const { setSymbol } = useTrading();
  const [market, setMarket] = useState<'us_stocks' | 'india_stocks' | 'crypto'>('us_stocks');
  const [tiles, setTiles] = useState<HeatmapTile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/screener?market=${market}&sort=market_cap&limit=42`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        setLoading(false);
        if (Array.isArray(json.rows)) setTiles(json.rows);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [market]);

  const handleClick = (t: HeatmapTile) => {
    registerCustomSymbol({
      symbol: t.symbol,
      name: t.name,
      exchange: t.exchange,
      category: t.category,
      basePrice: t.price,
      decimals: t.price < 2 ? 4 : 2,
      volatility: 0.015,
      avgVolume: t.volume,
      marketCap: t.marketCap
        ? `${t.currency === 'INR' ? '₹' : '$'}${formatVolume(t.marketCap)}`
        : '—',
      sector: t.sector,
      color: t.exchange === 'NSE' ? '#FF9933' : '#2962FF',
      tvSymbol: t.tvSymbol,
      cnbcSymbol: t.cnbcSymbol,
      binanceSymbol: t.binanceSymbol,
      yahooSymbol: t.symbol,
    });
    setSymbol(t.symbol);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-tv-border px-3 py-1.5">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'us_stocks', label: 'S&P / US Mega Caps' },
              { id: 'india_stocks', label: 'India NSE Nifty 50' },
              { id: 'crypto', label: 'Crypto Market' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => setMarket(m.id)}
              className={`rounded px-2.5 py-0.5 text-[11px] font-semibold ${
                market === m.id
                  ? 'bg-tv-blue text-white'
                  : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[10.5px] text-tv-muted">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-tv-blue" />}
          <span className="hidden items-center gap-1 sm:flex">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#f23645]" /> -3%
            <span className="h-2.5 w-2.5 rounded-sm bg-[#363a45]" /> 0%
            <span className="h-2.5 w-2.5 rounded-sm bg-[#089981]" /> +3%
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5">
        <div className="grid grid-cols-4 gap-1 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
          {tiles.map((t, idx) => {
            const isLarge = idx < 4;
            const isMed = idx >= 4 && idx < 12;
            return (
              <button
                key={t.symbol}
                onClick={() => handleClick(t)}
                title={`${t.name} (${t.exchange}) · ${t.sector} · ${t.currency === 'INR' ? '₹' : '$'}${formatPrice(t.price, t.price < 2 ? 4 : 2)}`}
                style={{ backgroundColor: tileColor(t.changePercent) }}
                className={`flex flex-col items-center justify-center rounded p-1.5 text-center text-white transition-transform hover:z-10 hover:scale-[1.03] hover:ring-2 hover:ring-white ${
                  isLarge
                    ? 'col-span-2 row-span-2 min-h-[78px]'
                    : isMed
                    ? 'col-span-2 min-h-[52px]'
                    : 'min-h-[52px]'
                }`}
              >
                <span className={`font-bold leading-tight ${isLarge ? 'text-sm' : 'text-[11px]'}`}>
                  {t.displaySymbol || t.symbol}
                </span>
                <span className={`font-semibold tabular-nums ${isLarge ? 'text-xs' : 'text-[10px]'}`}>
                  {t.changePercent >= 0 ? '+' : ''}
                  {t.changePercent.toFixed(2)}%
                </span>
                {isLarge && (
                  <span className="mt-0.5 text-[10px] opacity-85 tabular-nums">
                    {t.currency === 'INR' ? '₹' : '$'}
                    {formatPrice(t.price, t.price < 2 ? 4 : 2)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
