'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTrading } from '@/lib/store';
import {
  findBuiltinByTvSymbol,
  registerCustomSymbol,
  SYMBOLS,
} from '@/lib/symbols';
import { parseSpreadFormula } from '@/lib/marketData';
import { AssetCategory, SymbolInfo } from '@/types/trading';
import type {
  HighlightSegment,
  SearchContractItem,
  SearchSymbolItem,
} from '@/app/api/search/route';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';

type SearchCategoryId =
  | 'all'
  | 'stocks'
  | 'funds'
  | 'futures'
  | 'forex'
  | 'crypto'
  | 'indices'
  | 'bonds'
  | 'economy'
  | 'options';

const CATEGORIES: { id: SearchCategoryId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'stocks', label: 'Stocks' },
  { id: 'funds', label: 'Funds' },
  { id: 'futures', label: 'Futures' },
  { id: 'forex', label: 'Forex' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'indices', label: 'Indices' },
  { id: 'bonds', label: 'Bonds' },
  { id: 'economy', label: 'Economy' },
  { id: 'options', label: 'Options' },
];

function detectUserCountryCode(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'IN';
    if (tz.startsWith('Europe/London')) return 'GB';
    if (tz.startsWith('Asia/Tokyo')) return 'JP';
    if (tz.startsWith('Asia/Hong_Kong')) return 'HK';
    if (tz.startsWith('Asia/Singapore')) return 'SG';
    if (tz.startsWith('Australia/')) return 'AU';
    if (tz.startsWith('Europe/Berlin') || tz.startsWith('Europe/Frankfurt')) return 'DE';
    if (tz.startsWith('America/Toronto')) return 'CA';
  } catch {
    // ignore
  }
  return 'US';
}

function getCategoryColor(category: AssetCategory, exchange: string, displaySymbol: string): string {
  const sym = displaySymbol.toUpperCase();
  if (sym === 'XAUUSD' || sym.startsWith('GOLD')) return '#EAB308';
  if (sym === 'XAGUSD' || sym.startsWith('SILVER')) return '#94A3B8';
  const ex = exchange.toUpperCase();
  if (ex === 'NSE' || ex === 'BSE' || ex === 'MCX') return '#FF9933';
  switch (category) {
    case 'crypto':
      return '#F7931A';
    case 'forex':
      return '#2563EB';
    case 'commodities':
      return '#EAB308';
    case 'futures':
      return '#D97706';
    case 'funds':
      return '#10B981';
    case 'indices':
      return '#0EA5E9';
    case 'bonds':
      return '#6366F1';
    case 'economy':
      return '#8B5CF6';
    case 'options':
      return '#EC4899';
    default:
      return '#2962FF';
  }
}

function resolveCanonicalKey(tvSymbol: string): string {
  const builtin = findBuiltinByTvSymbol(tvSymbol);
  return builtin ? builtin.symbol : tvSymbol.toUpperCase();
}

function inferDecimals(item: SearchSymbolItem): number {
  if (item.category === 'forex') {
    return item.displaySymbol.includes('JPY') ? 3 : 5;
  }
  if (item.displaySymbol === 'XAGUSD') return 3;
  return 2;
}

function toSymbolInfo(item: SearchSymbolItem): SymbolInfo {
  const canonicalKey = resolveCanonicalKey(item.tvSymbol);
  const builtin = findBuiltinByTvSymbol(item.tvSymbol);
  if (builtin) {
    return {
      ...builtin,
      logoUrl: item.logoUrl || builtin.logoUrl,
      logoUrl2: item.logoUrl2 || builtin.logoUrl2,
      sourceLogoUrl: item.sourceLogoUrl || builtin.sourceLogoUrl,
    };
  }
  return {
    symbol: canonicalKey,
    displaySymbol: item.displaySymbol,
    name: item.name,
    exchange: item.exchange,
    category: item.category,
    basePrice: 100,
    decimals: inferDecimals(item),
    volatility: 0.015,
    avgVolume: 5000000,
    marketCap: '—',
    sector: item.sector,
    color: getCategoryColor(item.category, item.exchange, item.displaySymbol),
    yahooSymbol: item.yahooSymbol,
    tvSymbol: item.tvSymbol,
    cnbcSymbol: item.cnbcSymbol,
    binanceSymbol: item.binanceSymbol,
    nasdaqAssetClass: item.nasdaqAssetClass,
    logoUrl: item.logoUrl,
    logoUrl2: item.logoUrl2,
    sourceLogoUrl: item.sourceLogoUrl,
    rawType: item.rawType,
    typespecs: item.typespecs,
    currencyCode: item.currencyCode,
    country: item.country,
  };
}

function contractToSymbolInfo(
  parent: SearchSymbolItem,
  contract: SearchContractItem
): SymbolInfo {
  return {
    symbol: contract.tvSymbol.toUpperCase(),
    displaySymbol: contract.displaySymbol,
    name: contract.name,
    exchange: contract.exchange,
    category: 'futures',
    basePrice: 100,
    decimals: 2,
    volatility: 0.015,
    avgVolume: 500000,
    marketCap: '—',
    sector: `${parent.currencyCode} · FUTURES`,
    color: getCategoryColor('futures', contract.exchange, contract.displaySymbol),
    yahooSymbol: contract.displaySymbol,
    tvSymbol: contract.tvSymbol,
    cnbcSymbol: contract.cnbcSymbol,
    logoUrl: parent.logoUrl,
    sourceLogoUrl: contract.sourceLogoUrl || parent.sourceLogoUrl,
    rawType: 'futures',
    typespecs: contract.typespecs,
    currencyCode: parent.currencyCode,
    country: parent.country,
  };
}

function localToSearchItem(s: SymbolInfo): SearchSymbolItem {
  const tvSym = s.tvSymbol || `${s.exchange}:${s.symbol}`;
  const rawType =
    s.rawType ||
    (s.category === 'commodities'
      ? 'commodity'
      : s.category === 'indices'
      ? 'index'
      : s.category === 'stocks'
      ? 'stock'
      : s.category);
  return {
    symbol: s.symbol,
    displaySymbol: s.displaySymbol || s.symbol,
    symbolParts: [{ text: s.displaySymbol || s.symbol, match: false }],
    name: s.name,
    descriptionParts: [{ text: s.name, match: false }],
    exchange: s.exchange,
    exchangePrefix: tvSym.split(':')[0] || s.exchange,
    category: s.category,
    rawType,
    typespecs: s.typespecs || [],
    typeBadge: rawType.toUpperCase(),
    sector: s.sector,
    currencyCode: s.currencyCode || (s.exchange === 'NSE' || s.exchange === 'BSE' ? 'INR' : 'USD'),
    yahooSymbol: s.yahooSymbol || s.symbol,
    tvSymbol: tvSym,
    cnbcSymbol: s.cnbcSymbol || s.symbol,
    binanceSymbol: s.binanceSymbol,
    nasdaqAssetClass: s.nasdaqAssetClass,
    logoUrl: s.logoUrl,
    logoUrl2: s.logoUrl2,
    sourceLogoUrl: s.sourceLogoUrl,
  };
}

function HighlightedText({
  parts,
  fallback,
  highlightClass = 'text-[#2962FF]',
}: {
  parts?: HighlightSegment[];
  fallback: string;
  highlightClass?: string;
}) {
  if (!parts || parts.length === 0) {
    return <>{fallback}</>;
  }
  return (
    <>
      {parts.map((p, i) =>
        p.match ? (
          <span key={i} className={highlightClass}>
            {p.text}
          </span>
        ) : (
          <React.Fragment key={i}>{p.text}</React.Fragment>
        )
      )}
    </>
  );
}

function SymbolAvatar({
  logoUrl,
  logoUrl2,
  fallbackText,
  color,
}: {
  logoUrl?: string;
  logoUrl2?: string;
  fallbackText: string;
  color: string;
}) {
  const [err1, setErr1] = useState(false);
  const [err2, setErr2] = useState(false);

  if (logoUrl && logoUrl2 && !err1 && !err2) {
    return (
      <div className="relative h-8 w-8 shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl2}
          alt=""
          loading="lazy"
          onError={() => setErr2(true)}
          className="absolute bottom-0 right-0 h-5 w-5 rounded-full object-cover ring-1 ring-tv-surface"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl}
          alt=""
          loading="lazy"
          onError={() => setErr1(true)}
          className="absolute left-0 top-0 h-5 w-5 rounded-full object-cover ring-1 ring-tv-surface"
        />
      </div>
    );
  }

  if (logoUrl && !err1) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt=""
        loading="lazy"
        onError={() => setErr1(true)}
        className="h-8 w-8 shrink-0 rounded-full bg-tv-surface2 object-cover"
      />
    );
  }

  return (
    <div
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
      style={{ backgroundColor: color }}
    >
      {fallbackText.slice(0, 2)}
    </div>
  );
}

function ExchangeAvatar({
  sourceLogoUrl,
  exchange,
}: {
  sourceLogoUrl?: string;
  exchange: string;
}) {
  const [err, setErr] = useState(false);
  if (sourceLogoUrl && !err) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={sourceLogoUrl}
        alt={exchange}
        loading="lazy"
        onError={() => setErr(true)}
        className="h-5 w-5 shrink-0 rounded-full bg-tv-surface2 object-cover"
      />
    );
  }
  return (
    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-tv-surface2 text-[9px] font-bold text-tv-muted">
      {exchange.slice(0, 2).toUpperCase()}
    </span>
  );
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
    watchlist,
    watchlistFlags,
    addToWatchlist,
    removeFromWatchlist,
    pushToast,
  } = useTrading();

  const isOpen = symbolModalOpen || compareModalOpen;
  const isCompare = compareModalOpen;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategoryId>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [remoteResults, setRemoteResults] = useState<SearchSymbolItem[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextStart, setNextStart] = useState(0);
  const [symbolsRemaining, setSymbolsRemaining] = useState(0);
  const [remoteFailed, setRemoteFailed] = useState(false);
  const [expandedContracts, setExpandedContracts] = useState<Record<string, boolean>>({});

  const countryCode = useMemo(() => detectUserCountryCode(), []);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestIdRef = useRef(0);

  // Listen for TradingView type-anywhere symbol search seeding
  useEffect(() => {
    const onSeed = (e: Event) => {
      const ch = (e as CustomEvent<string>).detail;
      if (typeof ch === 'string' && ch) setQuery(ch);
    };
    window.addEventListener('opentrade:seed-search', onSeed);
    return () => window.removeEventListener('opentrade:seed-search', onSeed);
  }, []);

  // Fetch live TradingView Global Symbol Search (initial page for BOTH empty & typed queries!)
  useEffect(() => {
    if (!isOpen) return;

    const reqId = ++requestIdRef.current;
    const q = query.trim();
    const delayMs = q ? 160 : 0;

    setSearchingRemote(true);
    setRemoteFailed(false);
    setExpandedContracts({});

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q,
          type: category,
          country: countryCode,
          start: '0',
        });
        const res = await fetch(`/api/search?${params.toString()}`);
        if (reqId !== requestIdRef.current) return;
        if (!res.ok) {
          setRemoteFailed(true);
          return;
        }
        const json = await res.json();
        if (reqId !== requestIdRef.current) return;
        if (Array.isArray(json.results)) {
          setRemoteResults(json.results);
          setHasMore(Boolean(json.hasMore));
          setNextStart(typeof json.nextStart === 'number' ? json.nextStart : json.results.length);
          setSymbolsRemaining(
            typeof json.symbolsRemaining === 'number' ? json.symbolsRemaining : 0
          );
          if (listContainerRef.current) {
            listContainerRef.current.scrollTop = 0;
          }
        } else {
          setRemoteFailed(true);
        }
      } catch {
        if (reqId === requestIdRef.current) {
          setRemoteFailed(true);
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setSearchingRemote(false);
        }
      }
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [query, category, isOpen, countryCode]);

  const loadMore = useCallback(async () => {
    if (loadingMore || searchingRemote || !hasMore) return;
    const reqId = requestIdRef.current;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        q: query.trim(),
        type: category,
        country: countryCode,
        start: String(nextStart),
      });
      const res = await fetch(`/api/search?${params.toString()}`);
      if (reqId !== requestIdRef.current || !res.ok) return;
      const json = await res.json();
      if (reqId !== requestIdRef.current) return;
      const incoming: SearchSymbolItem[] = Array.isArray(json.results) ? json.results : [];
      if (incoming.length > 0) {
        setRemoteResults((prev) => {
          const seen = new Set(prev.map((p) => p.tvSymbol));
          const fresh = incoming.filter((item) => !seen.has(item.tvSymbol));
          return fresh.length > 0 ? [...prev, ...fresh] : prev;
        });
      }
      setHasMore(Boolean(json.hasMore) && incoming.length > 0);
      setNextStart(
        typeof json.nextStart === 'number' ? json.nextStart : nextStart + incoming.length
      );
      setSymbolsRemaining(
        typeof json.symbolsRemaining === 'number' ? json.symbolsRemaining : 0
      );
    } catch {
      // ignore load-more failure
    } finally {
      if (reqId === requestIdRef.current) {
        setLoadingMore(false);
      }
    }
  }, [loadingMore, searchingRemote, hasMore, query, category, countryCode, nextStart]);

  const handleListScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 220) {
        loadMore();
      }
    },
    [loadMore]
  );

  // Build final list: optional Spread Ratio formula + full remote TradingView results (with offline local fallback)
  const displayResults: SearchSymbolItem[] = useMemo(() => {
    const merged: SearchSymbolItem[] = [];
    const spreadMatch = parseSpreadFormula(query);
    if (spreadMatch) {
      const formulaSym = `${spreadMatch.left}/${spreadMatch.right}`;
      merged.push({
        symbol: formulaSym,
        displaySymbol: formulaSym,
        symbolParts: [{ text: formulaSym, match: true }],
        name: `Spread Ratio: ${spreadMatch.left} ÷ ${spreadMatch.right}`,
        descriptionParts: [
          { text: `Spread Ratio: ${spreadMatch.left} ÷ ${spreadMatch.right}`, match: false },
        ],
        exchange: 'SPREAD',
        exchangePrefix: 'SPREAD',
        category: 'indices',
        rawType: 'spread',
        typespecs: ['formula'],
        typeBadge: 'SPREAD FORMULA',
        sector: 'Custom Spread Formula',
        currencyCode: 'USD',
        yahooSymbol: formulaSym,
        tvSymbol: formulaSym,
        cnbcSymbol: formulaSym,
      });
    }

    if (remoteResults.length > 0) {
      merged.push(...remoteResults);
      return merged;
    }

    // Fallback to local built-in SYMBOLS only when remote failed or returned nothing after finishing
    if (remoteFailed || (!searchingRemote && remoteResults.length === 0)) {
      const q = query.trim().toLowerCase();
      const localMatches = SYMBOLS.filter((s) => {
        if (category !== 'all' && s.category !== category) return false;
        if (!q) return true;
        return (
          s.symbol.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.exchange.toLowerCase().includes(q) ||
          s.sector.toLowerCase().includes(q)
        );
      }).map(localToSearchItem);
      merged.push(...localMatches);
    }

    return merged;
  }, [query, category, remoteResults, remoteFailed, searchingRemote]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, category, isOpen]);

  const close = () => {
    setSymbolModalOpen(false);
    setCompareModalOpen(false);
    setQuery('');
    setExpandedContracts({});
  };

  const selectInfo = (info: SymbolInfo) => {
    registerCustomSymbol(info);
    if (isCompare) {
      if (info.symbol === symbol) {
        pushToast('Compare', 'Choose a different symbol to compare against', 'warning');
        return;
      }
      setCompareSymbol(info.symbol);
      pushToast('Compare Overlay', `Comparing ${symbol} vs ${info.displaySymbol || info.symbol}`, 'info');
    } else {
      setSymbol(info.symbol);
    }
    close();
  };

  const handleChooseItem = (item: SearchSymbolItem) => {
    selectInfo(toSymbolInfo(item));
  };

  const handleChooseContract = (parent: SearchSymbolItem, contract: SearchContractItem) => {
    selectInfo(contractToSymbolInfo(parent, contract));
  };

  const toggleWatchlistForInfo = (info: SymbolInfo, e: React.MouseEvent) => {
    e.stopPropagation();
    registerCustomSymbol(info);
    if (watchlist.includes(info.symbol)) {
      removeFromWatchlist(info.symbol);
      pushToast('Watchlist', `Removed ${info.displaySymbol || info.symbol} from watchlist`, 'info');
    } else {
      addToWatchlist(info.symbol);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={close}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 pt-[7vh] backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tv-popover flex max-h-[82vh] w-[94vw] max-w-[740px] flex-col overflow-hidden rounded-xl border border-tv-border shadow-2xl"
      >
        {/* Top Search Input Bar (TradingView Style) */}
        <div className="flex items-center gap-2.5 border-b border-tv-border px-4 py-3">
          <Search className="h-[18px] w-[18px] shrink-0 text-tv-muted" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(displayResults.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && displayResults[selectedIndex]) {
                handleChooseItem(displayResults[selectedIndex]);
              }
            }}
            placeholder={
              isCompare
                ? 'Compare symbol (e.g. XAUUSD, SPX, NIFTY, AAPL, BTCUSD)...'
                : 'Search symbol (e.g. XAUUSD, GOLD, RELIANCE, NIFTY, AAPL, BTCUSD)...'
            }
            className="w-full bg-transparent text-[15px] font-medium text-tv-text outline-none placeholder:font-normal placeholder:text-tv-muted"
          />
          {searchingRemote && (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-tv-blue" />
          )}
          {query && (
            <button
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="shrink-0 rounded px-2 py-1 text-xs font-medium text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
            >
              Clear
            </button>
          )}
          {compareSymbol && isCompare && (
            <button
              onClick={() => {
                setCompareSymbol(null);
                close();
              }}
              className="shrink-0 rounded bg-tv-red/15 px-2 py-1 text-[11px] font-medium text-tv-red hover:bg-tv-red hover:text-white"
            >
              Remove ({compareSymbol})
            </button>
          )}
          <button
            onClick={close}
            title="Close (Esc)"
            className="shrink-0 rounded p-1 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Exact TradingView Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-tv-border px-4 py-2.5 [scrollbar-width:none]">
          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setCategory(c.id)}
                className={`shrink-0 rounded-full px-3.5 py-1 text-[12.5px] font-medium transition-colors ${
                  active
                    ? 'bg-tv-text text-tv-bg'
                    : 'bg-tv-surface2 text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        {/* Full Scrollable Results List */}
        <div
          ref={listContainerRef}
          onScroll={handleListScroll}
          className="min-h-[320px] flex-1 overflow-y-auto"
        >
          {searchingRemote && displayResults.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-tv-muted">
              <Loader2 className="h-5 w-5 animate-spin text-tv-blue" />
              <span>Searching global markets...</span>
            </div>
          )}

          {!searchingRemote && displayResults.length === 0 && (
            <div className="py-16 text-center text-xs text-tv-muted">
              No symbols match &quot;{query}&quot;
            </div>
          )}

          {displayResults.map((item, idx) => {
            const canonicalKey = resolveCanonicalKey(item.tvSymbol);
            const inWatchlist = watchlist.includes(canonicalKey);
            const flagColor = watchlistFlags[canonicalKey];
            const isHighlighted = idx === selectedIndex;
            const hasContracts = Boolean(item.contracts && item.contracts.length > 0);
            const isExpanded = Boolean(expandedContracts[item.tvSymbol]);
            const fallbackColor = getCategoryColor(
              item.category,
              item.exchange,
              item.displaySymbol
            );

            return (
              <React.Fragment key={item.tvSymbol}>
                <div
                  onClick={() => handleChooseItem(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex cursor-pointer items-center justify-between gap-3 border-b border-tv-border/40 px-4 py-2.5 transition-colors ${
                    isHighlighted ? 'bg-tv-hover/80' : 'hover:bg-tv-hover/50'
                  }`}
                >
                  {/* Left: Symbol Logo + Ticker + Description + Type Badge */}
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <SymbolAvatar
                      logoUrl={item.logoUrl}
                      logoUrl2={item.logoUrl2}
                      fallbackText={item.displaySymbol}
                      color={fallbackColor}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[14px] font-semibold tracking-tight text-tv-text">
                          <HighlightedText
                            parts={item.symbolParts}
                            fallback={item.displaySymbol}
                          />
                        </span>
                        {flagColor && (
                          <span
                            title="Flagged in Watchlist"
                            className="inline-block h-3 w-2.5 shrink-0 rounded-[1px]"
                            style={{
                              backgroundColor: flagColor,
                              clipPath: 'polygon(0 0, 100% 0, 75% 50%, 100% 100%, 0 100%)',
                            }}
                          />
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-tv-muted">
                        <span className="max-w-[320px] truncate">
                          <HighlightedText
                            parts={item.descriptionParts}
                            fallback={item.name}
                          />
                        </span>
                        {item.typeBadge && (
                          <span className="shrink-0 rounded bg-tv-surface2 px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-wide text-tv-muted">
                            {item.typeBadge}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Exchange Name + Contracts Dropdown + Exchange Logo + Watchlist Toggle */}
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="text-[12.5px] font-medium text-tv-muted">
                      {item.exchange}
                    </span>

                    {hasContracts && item.contracts && (
                      <button
                        type="button"
                        title={`Show ${item.contracts.length} contracts`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedContracts((prev) => ({
                            ...prev,
                            [item.tvSymbol]: !prev[item.tvSymbol],
                          }));
                        }}
                        className="flex items-center gap-0.5 rounded-full bg-tv-surface2 px-2 py-0.5 text-[11px] font-semibold text-tv-text transition-colors hover:bg-tv-border"
                      >
                        <span>+{item.contracts.length}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                      </button>
                    )}

                    <ExchangeAvatar
                      sourceLogoUrl={item.sourceLogoUrl}
                      exchange={item.exchange}
                    />

                    {!isCompare && (
                      <button
                        type="button"
                        title={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
                        onClick={(e) => toggleWatchlistForInfo(toSymbolInfo(item), e)}
                        className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                          inWatchlist
                            ? 'text-tv-text hover:bg-tv-hover hover:text-tv-red'
                            : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                        }`}
                      >
                        {inWatchlist ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Futures Contracts Sub-list (e.g., MCX GOLD +8) */}
                {hasContracts && isExpanded && item.contracts && (
                  <div className="border-b border-tv-border/40 bg-tv-surface2/40">
                    {item.contracts.map((contract) => {
                      const cKey = contract.tvSymbol.toUpperCase();
                      const cInWatchlist = watchlist.includes(cKey);
                      const cFlag = watchlistFlags[cKey];
                      return (
                        <div
                          key={contract.tvSymbol}
                          onClick={() => handleChooseContract(item, contract)}
                          className="flex cursor-pointer items-center justify-between gap-3 border-t border-tv-border/30 py-2 pl-14 pr-4 text-xs transition-colors hover:bg-tv-hover/70"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="font-semibold text-tv-text">
                              {contract.displaySymbol}
                            </span>
                            {cFlag && (
                              <span
                                className="inline-block h-2.5 w-2 shrink-0 rounded-[1px]"
                                style={{
                                  backgroundColor: cFlag,
                                  clipPath: 'polygon(0 0, 100% 0, 75% 50%, 100% 100%, 0 100%)',
                                }}
                              />
                            )}
                            <span className="truncate text-tv-muted">
                              {contract.description}
                            </span>
                            {contract.typespecs.includes('continuous') && (
                              <span className="rounded bg-tv-surface2 px-1.5 py-[1px] text-[9px] font-semibold uppercase text-tv-muted">
                                CONTINUOUS
                              </span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2.5">
                            <span className="text-[11px] text-tv-muted">{contract.exchange}</span>
                            <ExchangeAvatar
                              sourceLogoUrl={contract.sourceLogoUrl || item.sourceLogoUrl}
                              exchange={contract.exchange}
                            />
                            {!isCompare && (
                              <button
                                type="button"
                                title={cInWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
                                onClick={(e) =>
                                  toggleWatchlistForInfo(contractToSymbolInfo(item, contract), e)
                                }
                                className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                                  cInWatchlist
                                    ? 'text-tv-text hover:bg-tv-hover hover:text-tv-red'
                                    : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                                }`}
                              >
                                {cInWatchlist ? (
                                  <Check className="h-4 w-4" />
                                ) : (
                                  <Plus className="h-4 w-4" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {/* Infinite Scroll Loader / Load More Footer */}
          {hasMore && (
            <div className="flex items-center justify-center border-t border-tv-border/40 py-3">
              <button
                type="button"
                disabled={loadingMore}
                onClick={loadMore}
                className="flex items-center gap-2 rounded-md bg-tv-surface2 px-3.5 py-1.5 text-xs font-medium text-tv-text transition-colors hover:bg-tv-hover disabled:opacity-60"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-tv-blue" />
                    <span>Loading more symbols...</span>
                  </>
                ) : (
                  <span>
                    Load more symbols
                    {symbolsRemaining > 0
                      ? ` (${symbolsRemaining.toLocaleString()} more)`
                      : ''}
                  </span>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
