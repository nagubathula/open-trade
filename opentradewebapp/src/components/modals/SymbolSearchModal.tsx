'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useTrading } from '@/lib/store';
import { formatPrice, registerCustomSymbol, SYMBOLS } from '@/lib/symbols';
import { parseSpreadFormula } from '@/lib/marketData';
import { AssetCategory, SymbolInfo } from '@/types/trading';
import { Check, Globe, Loader2, Plus, Search, X } from 'lucide-react';

const CATEGORIES: { id: 'all' | 'india' | AssetCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'india', label: 'India NSE' },
  { id: 'stocks', label: 'US Stocks' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'indices', label: 'Indices' },
  { id: 'forex', label: 'Forex' },
  { id: 'commodities', label: 'Commodities' },
];

interface RemoteSearchItem {
  symbol: string;
  name: string;
  exchange: string;
  category: AssetCategory;
  sector: string;
  yahooSymbol: string;
  tvSymbol?: string;
  cnbcSymbol?: string;
  binanceSymbol?: string;
  nasdaqAssetClass?: 'stocks' | 'etf' | 'index';
}

export function SymbolSearchModal() {
  const {
    symbolModalOpen,
    setSymbolModalOpen,
    compareModalOpen,
    setCompareModalOpen,
    symbol,
    setSymbol,
    compareSymbol,
    setCompareSymbol,
    quotes,
    watchlist,
    addToWatchlist,
    pushToast,
  } = useTrading();

  const isOpen = symbolModalOpen || compareModalOpen;
  const isCompare = compareModalOpen;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'india' | AssetCategory>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [remoteResults, setRemoteResults] = useState<RemoteSearchItem[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);

  // Listen for TradingView type-anywhere symbol search seeding
  useEffect(() => {
    const onSeed = (e: Event) => {
      const ch = (e as CustomEvent<string>).detail;
      if (typeof ch === 'string' && ch) setQuery(ch);
    };
    window.addEventListener('opentrade:seed-search', onSeed);
    return () => window.removeEventListener('opentrade:seed-search', onSeed);
  }, []);

  // Live TradingView Global Symbol Search (100,000+ US, India NSE, ETF, Crypto, Forex tickers)
  useEffect(() => {
    const q = query.trim();
    if (!isOpen || q.length < 1) {
      setRemoteResults([]);
      setSearchingRemote(false);
      return;
    }

    let cancelled = false;
    setSearchingRemote(true);
    const timer = setTimeout(async () => {
      try {
        const typeParam = category !== 'all' ? `&type=${encodeURIComponent(category)}` : '';
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}${typeParam}`);
        if (!res.ok || cancelled) return;
        const json = await res.json();
        if (!cancelled && Array.isArray(json.results)) {
          setRemoteResults(json.results);
        }
      } catch {
        // Ignore remote search failure
      } finally {
        if (!cancelled) setSearchingRemote(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, category, isOpen]);

  const combinedResults: (SymbolInfo & { isRemote?: boolean })[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const localMatches = SYMBOLS.filter((s) => {
      const isIndian = s.exchange === 'NSE' || s.exchange === 'BSE';
      if (category === 'india') {
        if (!isIndian) return false;
      } else if (category === 'stocks') {
        if (s.category !== 'stocks' || isIndian) return false;
      } else if (category !== 'all' && s.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        s.symbol.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.exchange.toLowerCase().includes(q) ||
        s.sector.toLowerCase().includes(q)
      );
    });

    const seen = new Set(localMatches.map((s) => s.symbol.toUpperCase()));
    const merged: (SymbolInfo & { isRemote?: boolean })[] = [];

    // TradingView Premium: Custom Spread / Ratio Formula (e.g. BTCUSD/ETHUSD, AAPL/SPY, XAUUSD/XAGUSD)
    const spreadMatch = parseSpreadFormula(query);
    if (spreadMatch) {
      const formulaSym = `${spreadMatch.left}/${spreadMatch.right}`;
      merged.push({
        symbol: formulaSym,
        name: `Spread Ratio: ${spreadMatch.left} ÷ ${spreadMatch.right}`,
        exchange: 'SPREAD',
        category: 'indices',
        basePrice: 1,
        decimals: 4,
        volatility: 0.015,
        avgVolume: 0,
        marketCap: 'PRO',
        sector: 'Custom Spread Formula',
        color: '#9C27B0',
        isRemote: true,
      });
      seen.add(formulaSym);
    }

    merged.push(...localMatches);

    for (const r of remoteResults) {
      const symUpper = r.symbol.toUpperCase();
      if (seen.has(symUpper)) continue;
      const isIndian = r.exchange === 'NSE' || r.exchange === 'BSE';
      if (category === 'india' && !isIndian) continue;
      if (category !== 'all' && category !== 'india' && r.category !== category) continue;
      seen.add(symUpper);
      merged.push({
        symbol: symUpper,
        name: r.name,
        exchange: r.exchange,
        category: r.category,
        basePrice: 100,
        decimals: r.category === 'forex' ? 4 : 2,
        volatility: 0.015,
        avgVolume: 5000000,
        marketCap: '—',
        sector: r.sector,
        color: r.exchange === 'NSE' || r.exchange === 'BSE' ? '#FF9933' : '#2962FF',
        yahooSymbol: r.yahooSymbol,
        tvSymbol: r.tvSymbol,
        cnbcSymbol: r.cnbcSymbol,
        binanceSymbol: r.binanceSymbol,
        nasdaqAssetClass: r.nasdaqAssetClass,
        isRemote: true,
      });
    }

    return merged;
  }, [query, category, remoteResults]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, category, isOpen]);

  const close = () => {
    setSymbolModalOpen(false);
    setCompareModalOpen(false);
    setQuery('');
    setRemoteResults([]);
  };

  const handleChoose = (item: SymbolInfo & { isRemote?: boolean }) => {
    if (item.isRemote) {
      registerCustomSymbol(item);
    }
    if (isCompare) {
      if (item.symbol === symbol) {
        pushToast('Compare', 'Choose a different symbol to compare against', 'warning');
        return;
      }
      setCompareSymbol(item.symbol);
      pushToast('Compare Overlay', `Comparing ${symbol} vs ${item.symbol}`, 'info');
    } else {
      setSymbol(item.symbol);
    }
    close();
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={close}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-[10vh] backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tv-popover flex max-h-[74vh] w-[92vw] max-w-[660px] flex-col overflow-hidden rounded-lg"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-3">
          <h2 className="text-[15px] font-bold text-tv-text">
            {isCompare ? 'Compare Symbol' : 'Symbol Search'}
          </h2>
          <button
            onClick={close}
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search Input */}
        <div className="flex items-center gap-2 border-b border-tv-border px-4 py-2.5">
          <Search className="h-4 w-4 text-tv-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(combinedResults.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && combinedResults[selectedIndex]) {
                handleChoose(combinedResults[selectedIndex]);
              }
            }}
            placeholder="Search any US or Indian NSE stock (e.g. RELIANCE, TCS, BANKNIFTY, SUZLON, AAPL, NVDA)..."
            className="w-full bg-transparent text-sm text-tv-text outline-none placeholder:text-tv-muted"
          />
          {searchingRemote && (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-tv-blue" />
          )}
          {compareSymbol && isCompare && (
            <button
              onClick={() => {
                setCompareSymbol(null);
                close();
              }}
              className="shrink-0 rounded bg-tv-red/15 px-2 py-0.5 text-[11px] font-medium text-tv-red hover:bg-tv-red hover:text-white"
            >
              Clear ({compareSymbol})
            </button>
          )}
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-tv-border px-4 py-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                category === c.id
                  ? 'bg-tv-text text-tv-bg'
                  : 'bg-tv-surface2 text-tv-muted hover:bg-tv-hover hover:text-tv-text'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto">
          {combinedResults.length === 0 && !searchingRemote && (
            <div className="py-12 text-center text-xs text-tv-muted">
              No symbols match &quot;{query}&quot;
            </div>
          )}
          {combinedResults.map((s, idx) => {
            const q = quotes[s.symbol];
            const inWatchlist = watchlist.includes(s.symbol);
            const isHighlighted = idx === selectedIndex;
            return (
              <div
                key={s.symbol}
                onClick={() => handleChoose(s)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`flex cursor-pointer items-center justify-between border-b border-tv-border/40 px-4 py-2.5 text-xs transition-colors ${
                  isHighlighted ? 'bg-tv-hover' : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                    style={{ backgroundColor: s.color }}
                  >
                    {s.isRemote ? (
                      <Globe className="h-3.5 w-3.5" />
                    ) : (
                      s.symbol.slice(0, 2)
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-tv-text">{s.symbol}</span>
                      <span className="truncate text-tv-muted">{s.name}</span>
                    </div>
                    <div className="text-[10.5px] text-tv-muted">{s.sector}</div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {q && (
                    <div className="hidden text-right tabular-nums sm:block">
                      <div className="font-semibold text-tv-text">
                        {formatPrice(q.price, s.decimals)}
                      </div>
                      <div
                        className={`text-[10.5px] ${
                          q.changePercent >= 0 ? 'text-tv-green' : 'text-tv-red'
                        }`}
                      >
                        {q.changePercent >= 0 ? '+' : ''}
                        {q.changePercent.toFixed(2)}%
                      </div>
                    </div>
                  )}

                  <span className="w-16 text-right text-[10.5px] uppercase text-tv-muted">
                    {s.category}
                  </span>
                  <span className="w-20 truncate rounded bg-tv-surface2 px-1.5 py-0.5 text-center text-[10px] font-semibold text-tv-text">
                    {s.exchange}
                  </span>

                  {!isCompare && (
                    <button
                      title={inWatchlist ? 'In Watchlist' : 'Add to Watchlist'}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (s.isRemote) registerCustomSymbol(s);
                        if (!inWatchlist) addToWatchlist(s.symbol);
                      }}
                      className={`rounded p-1 transition-colors ${
                        inWatchlist
                          ? 'text-tv-green'
                          : 'text-tv-muted hover:bg-tv-blue hover:text-white'
                      }`}
                    >
                      {inWatchlist ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
