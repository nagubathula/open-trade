'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTrading } from '@/lib/store';
import {
  OptionChainResponse,
  OptionContract,
  OptionExpirationGroup,
  OptionStrategyLeg,
  OptionStrikeRow,
  SymbolInfo,
} from '@/types/trading';
import {
  formatPrice,
  formatVolume,
  getSymbolInfo,
  registerCustomSymbol,
  SYMBOLS,
} from '@/lib/symbols';
import { evaluateStrategyPayoff } from '@/lib/optionsMath';
import { fetchOptionChainShared } from '@/lib/optionsClientCache';
import { layoutSyncBus } from '@/lib/layoutSyncBus';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Columns3,
  Link2,
  Link2Off,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

type OptionsMainTab = 'chain' | 'builder' | 'finder' | 'volatility' | 'volume';
type StrategyViewMode = 'single' | 'vertical' | 'straddle' | 'strangle';
type ExpiryFilterMode = 'all' | 'weekly' | 'monthly' | 'quarterly' | string;
type SideFilterMode = 'both' | 'calls' | 'puts';
type PriceDisplayMode = 'close' | 'mid' | 'bid_ask';

export type OptionalColumnKey =
  | 'iv'
  | 'volume'
  | 'open_int'
  | 'oi_change'
  | 'last'
  | 'chg'
  | 'bid_ask'
  | 'delta'
  | 'theta'
  | 'gamma'
  | 'vega';

const ALL_COLUMN_META: { key: OptionalColumnKey; label: string; short: string }[] = [
  { key: 'iv', label: 'Implied Volatility (IV)', short: 'IV' },
  { key: 'volume', label: 'Volume & Vol/OI', short: 'Volume' },
  { key: 'open_int', label: 'Open Interest', short: 'Open int' },
  { key: 'oi_change', label: 'Change in OI (ΔOI)', short: 'Chg OI' },
  { key: 'last', label: 'Last Price (LTP)', short: 'Last' },
  { key: 'chg', label: 'Change %', short: 'Chg%' },
  { key: 'bid_ask', label: 'Bid / Ask', short: 'Bid/Ask' },
  { key: 'delta', label: 'Delta (Δ)', short: 'Delta' },
  { key: 'theta', label: 'Theta (Θ)', short: 'Theta' },
  { key: 'gamma', label: 'Gamma (Γ)', short: 'Gamma' },
  { key: 'vega', label: 'Vega (ν)', short: 'Vega' },
];

const QUICK_OPTION_SYMBOLS = [
  'NIFTY',
  'BANKNIFTY',
  'SENSEX',
  'RELIANCE.NS',
  'HDFCBANK.NS',
  'TCS.NS',
  'SPY',
  'QQQ',
  'SPX',
  'AAPL',
  'NVDA',
  'TSLA',
  'BTCUSD',
  'ETHUSD',
];

function formatInt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Math.round(n).toLocaleString('en-US');
}

function formatStrike(strike: number): string {
  if (!Number.isFinite(strike)) return '—';
  const isWhole = Math.abs(strike - Math.round(strike)) < 1e-6;
  return strike.toLocaleString('en-US', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  });
}

function formatMoney(val: number, currency: string): string {
  const sym = currency === 'INR' ? '₹' : '$';
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1e7 && currency === 'INR') return `${sign}${sym}${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5 && currency === 'INR') return `${sign}${sym}${(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${sym}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${sym}${abs.toFixed(2)}`;
}

interface OptionsPanelProps {
  isExpandedWidth?: boolean;
  onToggleExpandWidth?: () => void;
}

export function OptionsPanel({
  isExpandedWidth = false,
  onToggleExpandWidth,
}: OptionsPanelProps) {
  const {
    symbol: chartSymbol,
    setSymbol: setChartSymbol,
    quotes,
    activePaneId,
    isOiProfileEnabledForPane,
    toggleOiProfile,
    setRightPanelOpen,
    pushToast,
  } = useTrading();
  const oiProfileActive = isOiProfileEnabledForPane(activePaneId);

  // Symbol sync: follows chart symbol by default, or user can pick independently
  const [syncWithChart, setSyncWithChart] = useState(true);
  const [optionSymbol, setOptionSymbol] = useState<string>(chartSymbol);

  useEffect(() => {
    if (syncWithChart) {
      setOptionSymbol(chartSymbol);
    }
  }, [chartSymbol, syncWithChart]);

  const activeSymInfo: SymbolInfo = useMemo(
    () => getSymbolInfo(optionSymbol),
    [optionSymbol]
  );
  const liveQuote = quotes[optionSymbol];
  const liveSpot = liveQuote?.price ?? activeSymInfo.basePrice;
  const liveChange = liveQuote?.change ?? 0;
  const liveChangePct = liveQuote?.changePercent ?? 0;

  // Main UI states
  const [activeTab, setActiveTab] = useState<OptionsMainTab>('chain');
  const [chainData, setChainData] = useState<OptionChainResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshTick, setRefreshTick] = useState(0);

  // Chain filters (matching TradingView controls)
  const [priceBasis, setPriceBasis] = useState<PriceDisplayMode>('close');
  const [strategyMode, setStrategyMode] = useState<StrategyViewMode>('single');
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilterMode>('all');
  const [strikeRange, setStrikeRange] = useState<number>(6); // ±6 strikes default like screenshot; 999 = all
  const [spreadWidth, setSpreadWidth] = useState<number>(1);
  const [sideFilter, setSideFilter] = useState<SideFilterMode>('both');
  const [strikeDesc, setStrikeDesc] = useState<boolean>(true); // ↓ Strike descending like screenshot

  // Customizable columns (default exact match to TradingView screenshot: IV | Volume | Open int)
  const [visibleCols, setVisibleCols] = useState<OptionalColumnKey[]>([
    'iv',
    'volume',
    'open_int',
  ]);
  const [colMenuOpen, setColMenuOpen] = useState(false);

  // Expanded expiration accordions (first expiry open by default)
  const [expandedExpiries, setExpandedExpiries] = useState<Record<string, boolean>>({});
  // Selected contract for inline inspector
  const [inspectedRowKey, setInspectedRowKey] = useState<string | null>(null);

  // Strategy Builder state (shared across Chain, Strategy builder, Strategy finder)
  const [strategyLegs, setStrategyLegs] = useState<OptionStrategyLeg[]>([]);

  // Symbol Picker Popover
  const [symbolPickerOpen, setSymbolPickerOpen] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<
    Array<{
      symbol: string;
      name: string;
      exchange: string;
      category: SymbolInfo['category'];
      sector: string;
      tvSymbol: string;
      cnbcSymbol: string;
      binanceSymbol?: string;
    }>
  >([]);
  const [searchingRemote, setSearchingRemote] = useState(false);

  const colMenuRef = useRef<HTMLDivElement>(null);
  const symPickerRef = useRef<HTMLDivElement>(null);

  // Close popovers on outside tap/click
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setColMenuOpen(false);
      }
      if (symPickerRef.current && !symPickerRef.current.contains(e.target as Node)) {
        setSymbolPickerOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, []);

  // Remote symbol search inside symbol selector dropdown
  useEffect(() => {
    if (!symbolPickerOpen) return;
    const q = symbolQuery.trim();
    if (q.length < 2) {
      setRemoteResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearchingRemote(true);
      fetch(`/api/search?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((json) => {
          if (!cancelled && Array.isArray(json?.results)) {
            setRemoteResults(json.results.slice(0, 12));
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSearchingRemote(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [symbolQuery, symbolPickerOpen]);

  // Fetch symbolwise option chain
  const spotAnchorRef = useRef<number>(liveSpot);
  useEffect(() => {
    spotAnchorRef.current = liveSpot;
  }, [liveSpot]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setInspectedRowKey(null);

    fetchOptionChainShared({
      symbol: optionSymbol,
      info: activeSymInfo,
      spot: spotAnchorRef.current || activeSymInfo.basePrice,
      change: liveChange,
      changePercent: liveChangePct,
      forceRefresh: refreshTick > 0,
    })
      .then((data) => {
        if (cancelled) return;
        if (data) {
          setChainData(data);
          if (data.expirations?.length > 0) {
            setExpandedExpiries({ [data.expirations[0].expiry]: true });
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionSymbol, refreshTick]);

  // Clear strategy legs when switching underlying symbol
  useEffect(() => {
    setStrategyLegs([]);
  }, [optionSymbol]);

  const effectiveSpot = liveQuote?.price ?? chainData?.spotPrice ?? activeSymInfo.basePrice;
  const displayTicker = chainData?.displaySymbol || optionSymbol.replace(/\.(NS|BO)$/, '');
  const displayExchange = chainData?.exchange || activeSymInfo.exchange;
  const currency = chainData?.currency || (displayExchange === 'NSE' || displayExchange === 'BSE' ? 'INR' : 'USD');

  const handleSelectSymbol = useCallback(
    (sym: string, customMeta?: Partial<SymbolInfo>) => {
      if (customMeta && !SYMBOLS.some((s) => s.symbol === sym)) {
        registerCustomSymbol({
          symbol: sym,
          name: customMeta.name || sym,
          exchange: customMeta.exchange || 'NASDAQ',
          category: customMeta.category || 'stocks',
          basePrice: customMeta.basePrice || 100,
          decimals: 2,
          volatility: 0.016,
          avgVolume: 5000000,
          marketCap: '—',
          sector: customMeta.sector || 'Equity',
          color: customMeta.exchange === 'NSE' ? '#FF9933' : '#2962FF',
          tvSymbol: customMeta.tvSymbol,
          cnbcSymbol: customMeta.cnbcSymbol,
          binanceSymbol: customMeta.binanceSymbol,
          yahooSymbol: sym,
        });
      }
      setOptionSymbol(sym);
      if (syncWithChart) {
        setChartSymbol(sym);
      }
      setSymbolPickerOpen(false);
      setSymbolQuery('');
    },
    [syncWithChart, setChartSymbol]
  );

  const toggleColumn = (key: OptionalColumnKey) => {
    setVisibleCols((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev; // keep at least 1 column
        return prev.filter((k) => k !== key);
      }
      // Keep canonical column ordering
      const next = [...prev, key];
      return ALL_COLUMN_META.map((m) => m.key).filter((k) => next.includes(k));
    });
  };

  const addLegToBuilder = useCallback(
    (contract: OptionContract, expGroup: OptionExpirationGroup, action: 'buy' | 'sell') => {
      const newLeg: OptionStrategyLeg = {
        id: `${contract.contractSymbol}-${action}-${Date.now()}`,
        side: contract.side,
        action,
        strike: contract.strike,
        expiry: expGroup.expiry,
        expiryLabel: expGroup.label,
        dte: expGroup.dte,
        qty: 1,
        premium: contract.lastPrice,
        iv: contract.iv,
        delta: contract.delta,
        gamma: contract.gamma,
        theta: contract.theta,
        vega: contract.vega,
      };
      setStrategyLegs((prev) => [...prev, newLeg]);
      pushToast(
        'Added to Strategy Builder',
        `${action === 'buy' ? 'Buy' : 'Sell'} 1× ${displayTicker} ${formatStrike(contract.strike)} ${contract.side.toUpperCase()} (${expGroup.label}) @ ${contract.lastPrice.toFixed(2)}`,
        'success'
      );
    },
    [displayTicker, pushToast]
  );

  // Filter expirations based on dropdown
  const filteredExpirations = useMemo(() => {
    if (!chainData?.expirations) return [];
    const list = chainData.expirations;
    if (expiryFilter === 'all') return list;
    if (expiryFilter === 'weekly') return list.filter((e) => e.isWeekly || e.dte <= 21);
    if (expiryFilter === 'monthly') return list.filter((e) => e.isMonthly);
    if (expiryFilter === 'quarterly') return list.filter((e) => e.isQuarterly);
    return list.filter((e) => e.expiry === expiryFilter);
  }, [chainData, expiryFilter]);

  const localSymbolMatches = useMemo(() => {
    const q = symbolQuery.trim().toLowerCase();
    if (!q) {
      return QUICK_OPTION_SYMBOLS.map((s) => getSymbolInfo(s));
    }
    return SYMBOLS.filter(
      (s) =>
        s.symbol.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.exchange.toLowerCase().includes(q)
    ).slice(0, 14);
  }, [symbolQuery]);

  // Toggle expand/collapse for an expiration accordion
  const toggleExpiry = (expiry: string) => {
    setExpandedExpiries((prev) => ({
      ...prev,
      [expiry]: !prev[expiry],
    }));
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-tv-surface text-tv-text select-none">
      {/* Top Header Bar — Exact TradingView Options Drawer Header */}
      <div className="flex h-[38px] shrink-0 items-center justify-between border-b border-tv-border px-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-tv-border/90 text-tv-muted">
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M2.5 5h4.5M2.5 11h4.5M9 5h4.5M9 11h4.5M8 2.5v11" strokeLinecap="round" />
            </svg>
          </span>
          <span className="text-[13px] font-semibold tracking-tight text-tv-text">Options</span>
          {chainData && (
            <span
              title={
                chainData.isLive
                  ? chainData.source === 'tradingview'
                    ? 'Live option chain feed'
                    : `Live option chain feed (${chainData.source.toUpperCase()})`
                  : 'Black-Scholes quantitative model anchored to live spot price'
              }
              className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide ${
                chainData.isLive
                  ? 'bg-tv-green/15 text-tv-green'
                  : 'bg-tv-blue/15 text-tv-blue'
              }`}
            >
              {chainData.isLive
                ? chainData.source === 'tradingview'
                  ? 'LIVE'
                  : `LIVE · ${chainData.source}`
                : 'LIVE SPOT · BS'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            title="Toggle On-Chart OI Profile (Alt+I)"
            onClick={() => toggleOiProfile(activePaneId)}
            className={`mr-0.5 flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-semibold transition-colors ${
              oiProfileActive
                ? 'bg-tv-blue/20 text-tv-blue'
                : 'bg-tv-surface2 text-tv-muted hover:bg-tv-hover hover:text-tv-text'
            }`}
          >
            <span className="inline-flex flex-col gap-[1.5px]">
              <span className="h-[2px] w-2 rounded-sm bg-[#d95863]" />
              <span className="h-[2px] w-1.5 rounded-sm bg-[#2ea688]" />
            </span>
            <span>OI Profile</span>
          </button>
          <button
            title="Refresh option chain"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="rounded p-1 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-tv-blue' : ''}`} />
          </button>
          {onToggleExpandWidth && (
            <button
              title={isExpandedWidth ? 'Restore sidebar width' : 'Expand Options panel'}
              onClick={onToggleExpandWidth}
              className="rounded p-1 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
            >
              {isExpandedWidth ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            title="Minimize panel"
            onClick={() => setRightPanelOpen(false)}
            className="rounded p-1 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            title="Close Options"
            onClick={() => setRightPanelOpen(false)}
            className="rounded p-1 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Primary Pill Tabs Row: Chain | Strategy builder | Strategy finder | Volatility | Volume */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto px-3 pb-2 pt-2.5">
        {(
          [
            { id: 'chain', label: 'Chain' },
            { id: 'builder', label: 'Strategy builder' },
            { id: 'finder', label: 'Strategy finder' },
            { id: 'volatility', label: 'Volatility' },
            { id: 'volume', label: 'Volume' },
          ] as { id: OptionsMainTab; label: string }[]
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                isActive
                  ? 'bg-tv-text text-tv-bg'
                  : 'bg-tv-surface2 text-tv-text/80 hover:bg-tv-hover hover:text-tv-text'
              }`}
            >
              <span>{tab.label}</span>
              {tab.id === 'builder' && strategyLegs.length > 0 && (
                <span
                  className={`flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                    isActive ? 'bg-tv-blue text-white' : 'bg-tv-blue/20 text-tv-blue'
                  }`}
                >
                  {strategyLegs.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Controls Bar Row 1: Symbol Selector • Close/Status • Strategy Mode • Expirations */}
      <div className="shrink-0 space-y-1.5 border-b border-tv-border/70 px-3 pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Symbol Selector Pill (NIFTY • NSE v) */}
          <div className="relative" ref={symPickerRef}>
            <button
              onClick={() => setSymbolPickerOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-full border border-tv-border bg-tv-surface2/80 px-2.5 py-1 text-[12px] font-semibold text-tv-text transition-colors hover:border-tv-muted hover:bg-tv-hover"
            >
              <span
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                style={{ backgroundColor: activeSymInfo.color }}
              >
                {displayTicker.slice(0, 2)}
              </span>
              <span>{displayTicker}</span>
              <span className="text-tv-muted">•</span>
              <span className="font-medium text-tv-muted">{displayExchange}</span>
              <ChevronDown className="h-3.5 w-3.5 text-tv-muted" />
            </button>

            {symbolPickerOpen && (
              <div className="tv-popover absolute left-0 top-full z-40 mt-1.5 w-[290px] overflow-hidden rounded-lg">
                <div className="flex items-center gap-1.5 border-b border-tv-border px-2.5 py-2">
                  <Search className="h-3.5 w-3.5 shrink-0 text-tv-muted" />
                  <input
                    autoFocus
                    value={symbolQuery}
                    onChange={(e) => setSymbolQuery(e.target.value)}
                    placeholder="Search NIFTY, AAPL, SPY, BTC..."
                    className="w-full bg-transparent text-[12px] text-tv-text outline-none placeholder:text-tv-dim"
                  />
                  {searchingRemote && (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-tv-blue" />
                  )}
                </div>

                {/* Sync with chart toggle */}
                <div className="flex items-center justify-between border-b border-tv-border/70 bg-tv-surface2/50 px-2.5 py-1.5 text-[11px]">
                  <span className="flex items-center gap-1.5 text-tv-muted">
                    {syncWithChart ? (
                      <Link2 className="h-3.5 w-3.5 text-tv-blue" />
                    ) : (
                      <Link2Off className="h-3.5 w-3.5 text-tv-muted" />
                    )}
                    Sync symbol with chart
                  </span>
                  <button
                    onClick={() => {
                      const next = !syncWithChart;
                      setSyncWithChart(next);
                      if (next) setOptionSymbol(chartSymbol);
                    }}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      syncWithChart
                        ? 'bg-tv-blue/20 text-tv-blue'
                        : 'bg-tv-hover text-tv-muted'
                    }`}
                  >
                    {syncWithChart ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="max-h-[260px] overflow-y-auto py-1">
                  {localSymbolMatches.map((s) => {
                    const isSel = s.symbol === optionSymbol;
                    const q = quotes[s.symbol];
                    return (
                      <button
                        key={s.symbol}
                        onClick={() => handleSelectSymbol(s.symbol)}
                        className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left transition-colors ${
                          isSel ? 'bg-tv-blue/15' : 'hover:bg-tv-hover/70'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                            style={{ backgroundColor: s.color }}
                          >
                            {s.symbol.slice(0, 2)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-[12px] font-semibold ${
                                  isSel ? 'text-tv-blue' : 'text-tv-text'
                                }`}
                              >
                                {s.symbol.replace(/\.(NS|BO)$/, '')}
                              </span>
                              <span className="rounded bg-tv-hover px-1 text-[9.5px] text-tv-muted">
                                {s.exchange}
                              </span>
                            </div>
                            <div className="truncate text-[10px] text-tv-muted">
                              {s.name}
                            </div>
                          </div>
                        </div>
                        <span className="ml-2 shrink-0 text-[11px] font-medium text-tv-text tabular-nums">
                          {formatPrice(q?.price ?? s.basePrice, s.decimals)}
                        </span>
                      </button>
                    );
                  })}

                  {remoteResults.length > 0 && (
                    <>
                      <div className="border-t border-tv-border/60 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                        Global Search Results
                      </div>
                      {remoteResults
                        .filter((r) => !localSymbolMatches.some((l) => l.symbol === r.symbol))
                        .map((r) => (
                          <button
                            key={r.symbol}
                            onClick={() =>
                              handleSelectSymbol(r.symbol, {
                                name: r.name,
                                exchange: r.exchange,
                                category: r.category,
                                sector: r.sector,
                                tvSymbol: r.tvSymbol,
                                cnbcSymbol: r.cnbcSymbol,
                                binanceSymbol: r.binanceSymbol,
                              })
                            }
                            className="flex w-full items-center justify-between px-2.5 py-1.5 text-left hover:bg-tv-hover/70"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[12px] font-semibold text-tv-text">
                                  {r.symbol.replace(/\.(NS|BO)$/, '')}
                                </span>
                                <span className="rounded bg-tv-hover px-1 text-[9.5px] text-tv-muted">
                                  {r.exchange}
                                </span>
                              </div>
                              <div className="truncate text-[10px] text-tv-muted">
                                {r.name}
                              </div>
                            </div>
                          </button>
                        ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Price Basis / Market Status Pill (— Close / ● Live / Mid) */}
          <button
            title="Click to switch option price reference (Close/LTP, Mid, Bid/Ask)"
            onClick={() =>
              setPriceBasis((m) =>
                m === 'close' ? 'mid' : m === 'mid' ? 'bid_ask' : 'close'
              )
            }
            className="flex items-center gap-1.5 rounded-full bg-tv-surface2 px-2.5 py-1 text-[11.5px] font-medium text-tv-text/90 transition-colors hover:bg-tv-hover"
          >
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                chainData?.isLive ? 'bg-tv-green' : 'bg-tv-muted'
              }`}
            />
            <span>
              {priceBasis === 'close'
                ? 'Close'
                : priceBasis === 'mid'
                ? 'Mid'
                : 'Bid/Ask'}
            </span>
          </button>

          {activeTab === 'chain' && (
            <>
              {/* Strategy Type Selector (Single options v) */}
              <div className="relative">
                <select
                  value={strategyMode}
                  onChange={(e) => setStrategyMode(e.target.value as StrategyViewMode)}
                  className="cursor-pointer appearance-none rounded-md border border-tv-border bg-tv-surface2/60 py-1 pl-2.5 pr-6 text-[11.5px] font-medium text-tv-text outline-none transition-colors hover:border-tv-muted"
                >
                  <option value="single" className="bg-tv-bg text-tv-text">
                    Single options
                  </option>
                  <option value="vertical" className="bg-tv-bg text-tv-text">
                    Vertical spread
                  </option>
                  <option value="straddle" className="bg-tv-bg text-tv-text">
                    Straddle
                  </option>
                  <option value="strangle" className="bg-tv-bg text-tv-text">
                    Strangle
                  </option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tv-muted" />
              </div>

              {/* Expirations Filter (All expirations v) */}
              <div className="relative">
                <select
                  value={expiryFilter}
                  onChange={(e) => setExpiryFilter(e.target.value)}
                  className="max-w-[140px] cursor-pointer appearance-none rounded-md border border-tv-border bg-tv-surface2/60 py-1 pl-2.5 pr-6 text-[11.5px] font-medium text-tv-text outline-none transition-colors hover:border-tv-muted"
                >
                  <option value="all" className="bg-tv-bg text-tv-text">
                    All expirations
                  </option>
                  <option value="weekly" className="bg-tv-bg text-tv-text">
                    Weekly
                  </option>
                  <option value="monthly" className="bg-tv-bg text-tv-text">
                    Monthly
                  </option>
                  <option value="quarterly" className="bg-tv-bg text-tv-text">
                    Quarterly
                  </option>
                  {(chainData?.expirations || []).map((exp) => (
                    <option
                      key={exp.expiry}
                      value={exp.expiry}
                      className="bg-tv-bg text-tv-text"
                    >
                      {exp.label} ({exp.dte} DTE)
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tv-muted" />
              </div>
            </>
          )}
        </div>

        {/* Controls Bar Row 2 (Chain tab only): ±6 strikes • Spread • Calls and puts */}
        {activeTab === 'chain' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Strikes Count Dropdown */}
            <div className="relative">
              <select
                value={strikeRange}
                onChange={(e) => setStrikeRange(Number(e.target.value))}
                className="cursor-pointer appearance-none rounded-md border border-tv-border bg-tv-surface2/60 py-1 pl-2.5 pr-6 text-[11.5px] font-medium text-tv-text outline-none transition-colors hover:border-tv-muted"
              >
                <option value={4} className="bg-tv-bg text-tv-text">
                  ±4 strikes
                </option>
                <option value={6} className="bg-tv-bg text-tv-text">
                  ±6 strikes
                </option>
                <option value={10} className="bg-tv-bg text-tv-text">
                  ±10 strikes
                </option>
                <option value={15} className="bg-tv-bg text-tv-text">
                  ±15 strikes
                </option>
                <option value={20} className="bg-tv-bg text-tv-text">
                  ±20 strikes
                </option>
                <option value={999} className="bg-tv-bg text-tv-text">
                  All strikes
                </option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tv-muted" />
            </div>

            {/* Spread Dropdown (Dimmed on Single options, Active on Spreads — exact TradingView behavior) */}
            <div className="relative">
              <select
                disabled={strategyMode === 'single'}
                value={spreadWidth}
                onChange={(e) => setSpreadWidth(Number(e.target.value))}
                title={
                  strategyMode === 'single'
                    ? 'Select Vertical spread or Strangle to configure spread width'
                    : 'Strike distance between legs'
                }
                className={`appearance-none rounded-md border border-tv-border bg-tv-surface2/60 py-1 pl-2.5 pr-6 text-[11.5px] font-medium outline-none transition-colors ${
                  strategyMode === 'single'
                    ? 'cursor-not-allowed text-tv-dim opacity-55'
                    : 'cursor-pointer text-tv-text hover:border-tv-muted'
                }`}
              >
                {strategyMode === 'single' ? (
                  <option value={1} className="bg-tv-bg text-tv-text">
                    Spread
                  </option>
                ) : (
                  <>
                    <option value={1} className="bg-tv-bg text-tv-text">
                      Spread: 1 strike
                    </option>
                    <option value={2} className="bg-tv-bg text-tv-text">
                      Spread: 2 strikes
                    </option>
                    <option value={3} className="bg-tv-bg text-tv-text">
                      Spread: 3 strikes
                    </option>
                    <option value={5} className="bg-tv-bg text-tv-text">
                      Spread: 5 strikes
                    </option>
                  </>
                )}
              </select>
              <ChevronDown
                className={`pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
                  strategyMode === 'single' ? 'text-tv-dim opacity-55' : 'text-tv-muted'
                }`}
              />
            </div>

            {/* Calls and puts filter */}
            <div className="relative">
              <select
                value={sideFilter}
                onChange={(e) => setSideFilter(e.target.value as SideFilterMode)}
                className="cursor-pointer appearance-none rounded-md border border-tv-border bg-tv-surface2/60 py-1 pl-2.5 pr-6 text-[11.5px] font-medium text-tv-text outline-none transition-colors hover:border-tv-muted"
              >
                <option value="both" className="bg-tv-bg text-tv-text">
                  Calls and puts
                </option>
                <option value="calls" className="bg-tv-bg text-tv-text">
                  Calls only
                </option>
                <option value="puts" className="bg-tv-bg text-tv-text">
                  Puts only
                </option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tv-muted" />
            </div>

            {/* Quick Summary Metrics Pill on wider panels */}
            {chainData && chainData.expirations[0] && (
              <div className="ml-auto hidden items-center gap-2 text-[10.5px] text-tv-muted tabular-nums sm:flex">
                <span>
                  PCR:{' '}
                  <strong className="text-tv-text">
                    {chainData.expirations[0].pcrOi.toFixed(2)}
                  </strong>
                </span>
                <span>
                  Max Pain:{' '}
                  <strong className="text-tv-text">
                    {formatStrike(chainData.expirations[0].maxPain)}
                  </strong>
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {loading && !chainData ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-tv-muted">
          <Loader2 className="h-5 w-5 animate-spin text-tv-blue" />
          <span className="text-xs">Loading {displayTicker} option chain…</span>
        </div>
      ) : !chainData || chainData.expirations.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-tv-muted">
          <span className="text-xs">No option contracts available for {displayTicker}.</span>
        </div>
      ) : activeTab === 'chain' ? (
        <ChainTableView
          chainData={chainData}
          expirations={filteredExpirations}
          spotPrice={effectiveSpot}
          displayTicker={displayTicker}
          symbolColor={activeSymInfo.color}
          decimals={activeSymInfo.decimals}
          currency={currency}
          visibleCols={visibleCols}
          sideFilter={sideFilter}
          strikeRange={strikeRange}
          strikeDesc={strikeDesc}
          strategyMode={strategyMode}
          spreadWidth={spreadWidth}
          priceBasis={priceBasis}
          expandedExpiries={expandedExpiries}
          inspectedRowKey={inspectedRowKey}
          colMenuOpen={colMenuOpen}
          colMenuRef={colMenuRef}
          onToggleSortStrike={() => setStrikeDesc((d) => !d)}
          onToggleColMenu={() => setColMenuOpen((o) => !o)}
          onToggleColumn={toggleColumn}
          onToggleExpiry={toggleExpiry}
          onInspectRow={(key) => setInspectedRowKey((curr) => (curr === key ? null : key))}
          onAddLeg={addLegToBuilder}
          onAddSpread={(expGroup, rowIdx, rows, side) => {
            const leg1 = rows[rowIdx];
            const leg2 = rows[Math.min(rows.length - 1, Math.max(0, rowIdx + spreadWidth))];
            if (!leg1 || !leg2 || leg1.strike === leg2.strike) return;
            addLegToBuilder(side === 'call' ? leg1.call : leg1.put, expGroup, 'buy');
            addLegToBuilder(side === 'call' ? leg2.call : leg2.put, expGroup, 'sell');
            setActiveTab('builder');
          }}
        />
      ) : activeTab === 'builder' ? (
        <StrategyBuilderView
          chainData={chainData}
          spotPrice={effectiveSpot}
          displayTicker={displayTicker}
          currency={currency}
          legs={strategyLegs}
          setLegs={setStrategyLegs}
          onSwitchToChain={() => setActiveTab('chain')}
        />
      ) : activeTab === 'finder' ? (
        <StrategyFinderView
          chainData={chainData}
          spotPrice={effectiveSpot}
          displayTicker={displayTicker}
          currency={currency}
          onLoadStrategy={(legs) => {
            setStrategyLegs(legs);
            setActiveTab('builder');
          }}
        />
      ) : activeTab === 'volatility' ? (
        <VolatilityView
          chainData={chainData}
          spotPrice={effectiveSpot}
          displayTicker={displayTicker}
        />
      ) : (
        <VolumeOiView
          chainData={chainData}
          spotPrice={effectiveSpot}
          displayTicker={displayTicker}
        />
      )}
    </div>
  );
}

/* ============================================================================
 * 1. CHAIN TAB — PIXEL-ACCURATE TRADINGVIEW OPTION CHAIN TABLE
 * ============================================================================ */

function ChainTableView({
  chainData,
  expirations,
  spotPrice,
  displayTicker,
  symbolColor,
  decimals,
  currency,
  visibleCols,
  sideFilter,
  strikeRange,
  strikeDesc,
  strategyMode,
  spreadWidth,
  priceBasis,
  expandedExpiries,
  inspectedRowKey,
  colMenuOpen,
  colMenuRef,
  onToggleSortStrike,
  onToggleColMenu,
  onToggleColumn,
  onToggleExpiry,
  onInspectRow,
  onAddLeg,
  onAddSpread,
}: {
  chainData: OptionChainResponse;
  expirations: OptionExpirationGroup[];
  spotPrice: number;
  displayTicker: string;
  symbolColor: string;
  decimals: number;
  currency: string;
  visibleCols: OptionalColumnKey[];
  sideFilter: SideFilterMode;
  strikeRange: number;
  strikeDesc: boolean;
  strategyMode: StrategyViewMode;
  spreadWidth: number;
  priceBasis: PriceDisplayMode;
  expandedExpiries: Record<string, boolean>;
  inspectedRowKey: string | null;
  colMenuOpen: boolean;
  colMenuRef: React.RefObject<HTMLDivElement>;
  onToggleSortStrike: () => void;
  onToggleColMenu: () => void;
  onToggleColumn: (key: OptionalColumnKey) => void;
  onToggleExpiry: (expiry: string) => void;
  onInspectRow: (key: string) => void;
  onAddLeg: (c: OptionContract, exp: OptionExpirationGroup, action: 'buy' | 'sell') => void;
  onAddSpread: (
    exp: OptionExpirationGroup,
    rowIdx: number,
    rows: OptionStrikeRow[],
    side: 'call' | 'put'
  ) => void;
}) {
  // Calls columns left-to-right: e.g. [IV, Volume, Open int]
  // Puts columns left-to-right (mirrored outward from Strike!): [Open int, Volume, IV]
  const callCols = visibleCols;
  const putCols = useMemo(() => [...visibleCols].reverse(), [visibleCols]);

  const colWidthTemplate = (cols: OptionalColumnKey[]) =>
    cols
      .map((c) => {
        if (c === 'volume') return 'minmax(74px, 1.2fr)';
        if (c === 'open_int') return 'minmax(72px, 1.15fr)';
        if (c === 'bid_ask') return 'minmax(78px, 1.15fr)';
        if (c === 'iv') return 'minmax(50px, 0.8fr)';
        return 'minmax(52px, 0.85fr)';
      })
      .join(' ');

  const gridTemplate = useMemo(() => {
    if (sideFilter === 'calls') {
      return `${colWidthTemplate(callCols)} 76px`;
    }
    if (sideFilter === 'puts') {
      return `76px ${colWidthTemplate(putCols)}`;
    }
    return `${colWidthTemplate(callCols)} 74px ${colWidthTemplate(putCols)}`;
  }, [sideFilter, callCols, putCols]);

  const renderHeaderLabel = (key: OptionalColumnKey, align: 'left' | 'right') => {
    if (key === 'volume') {
      return (
        <div
          key={key}
          className={`flex flex-col leading-tight ${
            align === 'right' ? 'items-end text-right' : 'items-start text-left'
          }`}
        >
          <span>Volume</span>
          <span className="text-[9.5px] font-normal text-tv-dim">Vol / Open int</span>
        </div>
      );
    }
    const meta = ALL_COLUMN_META.find((m) => m.key === key);
    return (
      <div
        key={key}
        className={align === 'right' ? 'text-right' : 'text-left'}
      >
        {meta?.short || key}
      </div>
    );
  };

  const renderContractCell = (
    key: OptionalColumnKey,
    contract: OptionContract,
    maxOi: number,
    side: 'call' | 'put'
  ) => {
    const isCall = side === 'call';
    const alignRight = isCall; // Calls right-align toward Strike; Puts left-align away from Strike (or IV right-aligned at outer edge)

    switch (key) {
      case 'iv':
        return (
          <div
            key={key}
            className={`text-[11.5px] text-tv-text/90 tabular-nums ${
              isCall ? 'text-left pl-1' : 'text-right pr-1'
            }`}
          >
            {contract.iv.toFixed(2)}%
          </div>
        );

      case 'volume':
        return (
          <div
            key={key}
            className={`flex flex-col leading-tight tabular-nums ${
              isCall ? 'items-end text-right' : 'items-end text-right'
            }`}
          >
            <span className="text-[11.5px] text-tv-text">
              {formatInt(contract.volume)}
            </span>
            <span className="text-[9.5px] text-tv-muted">
              {contract.volOiRatio.toFixed(2)}
            </span>
          </div>
        );

      case 'open_int': {
        const barPct = Math.max(2, Math.min(100, (contract.openInterest / Math.max(1, maxOi)) * 100));
        return (
          <div
            key={key}
            className={`flex flex-col gap-1 tabular-nums ${
              isCall ? 'items-end pr-1.5' : 'items-start pl-1.5'
            }`}
          >
            <span
              className={`text-[11.5px] font-medium leading-none ${
                isCall ? 'text-[#3b82f6]' : 'text-[#ef5350]'
              }`}
            >
              {formatInt(contract.openInterest)}
            </span>
            {/* Symmetrical Butterfly OI Progress Bar (exact TradingView look) */}
            <div
              className={`flex h-[3px] w-full overflow-hidden rounded-full ${
                isCall ? 'justify-end bg-[#1d2c48]' : 'justify-start bg-[#3a1c22]'
              }`}
            >
              <div
                className={`h-full rounded-full ${
                  isCall ? 'bg-[#2962FF]' : 'bg-[#F23645]'
                }`}
                style={{ width: `${barPct}%` }}
              />
            </div>
          </div>
        );
      }

      case 'oi_change': {
        const chg = contract.oiChange ?? 0;
        const pos = chg >= 0;
        return (
          <div
            key={key}
            className={`text-[11px] font-medium tabular-nums ${
              pos ? 'text-tv-green' : 'text-tv-red'
            } ${alignRight ? 'text-right' : 'text-left'}`}
          >
            {pos ? '+' : '-'}
            {formatVolume(Math.abs(chg))}
          </div>
        );
      }

      case 'last': {
        const displayPx =
          priceBasis === 'mid'
            ? (contract.bid + contract.ask) / 2
            : contract.lastPrice;
        return (
          <div
            key={key}
            className={`text-[11.5px] font-medium text-tv-text tabular-nums ${
              alignRight ? 'text-right' : 'text-left'
            }`}
          >
            {displayPx.toFixed(2)}
          </div>
        );
      }

      case 'chg': {
        const up = contract.changePercent >= 0;
        return (
          <div
            key={key}
            className={`text-[11px] font-medium tabular-nums ${
              up ? 'text-tv-green' : 'text-tv-red'
            } ${alignRight ? 'text-right' : 'text-left'}`}
          >
            {up ? '+' : ''}
            {contract.changePercent.toFixed(1)}%
          </div>
        );
      }

      case 'bid_ask':
        return (
          <div
            key={key}
            className={`text-[10.5px] text-tv-text/90 tabular-nums ${
              alignRight ? 'text-right' : 'text-left'
            }`}
          >
            <span className="text-tv-green">{contract.bid.toFixed(1)}</span>
            <span className="mx-0.5 text-tv-dim">/</span>
            <span className="text-tv-red">{contract.ask.toFixed(1)}</span>
          </div>
        );

      case 'delta':
        return (
          <div
            key={key}
            className={`text-[11px] text-tv-text/90 tabular-nums ${
              alignRight ? 'text-right' : 'text-left'
            }`}
          >
            {contract.delta.toFixed(2)}
          </div>
        );

      case 'theta':
        return (
          <div
            key={key}
            className={`text-[11px] text-tv-red/90 tabular-nums ${
              alignRight ? 'text-right' : 'text-left'
            }`}
          >
            {contract.theta.toFixed(2)}
          </div>
        );

      case 'gamma':
        return (
          <div
            key={key}
            className={`text-[11px] text-tv-muted tabular-nums ${
              alignRight ? 'text-right' : 'text-left'
            }`}
          >
            {contract.gamma.toFixed(4)}
          </div>
        );

      case 'vega':
        return (
          <div
            key={key}
            className={`text-[11px] text-tv-muted tabular-nums ${
              alignRight ? 'text-right' : 'text-left'
            }`}
          >
            {contract.vega.toFixed(2)}
          </div>
        );
    }
  };

  return (
    <div className="flex flex-1 flex-col min-h-0 overflow-hidden">
      {/* Super Header: Calls | Puts */}
      <div className="flex shrink-0 items-center border-b border-tv-border/60 bg-tv-surface px-2.5 py-1 text-[11.5px] font-semibold text-tv-text">
        {sideFilter !== 'puts' && (
          <div className="flex-1 text-center">Calls</div>
        )}
        {sideFilter === 'both' && <div className="w-[74px] shrink-0" />}
        {sideFilter !== 'calls' && (
          <div className="flex-1 text-center">Puts</div>
        )}
      </div>

      {/* Column Headers + Column Customization Button */}
      <div className="relative flex shrink-0 items-center border-b border-tv-border bg-tv-surface px-2.5 py-1.5 text-[11px] font-medium text-tv-muted">
        <div
          className="grid flex-1 items-center gap-1"
          style={{ gridTemplateColumns: gridTemplate }}
        >
          {sideFilter !== 'puts' &&
            callCols.map((c) => renderHeaderLabel(c, c === 'iv' ? 'left' : 'right'))}

          <button
            onClick={onToggleSortStrike}
            title="Toggle Strike sort order (Ascending / Descending)"
            className="flex items-center justify-center gap-0.5 font-semibold text-tv-text transition-colors hover:text-tv-blue"
          >
            {strikeDesc ? (
              <ArrowDown className="h-3 w-3" />
            ) : (
              <ArrowUp className="h-3 w-3" />
            )}
            <span>Strike</span>
          </button>

          {sideFilter !== 'calls' &&
            putCols.map((c) => renderHeaderLabel(c, c === 'open_int' ? 'left' : 'right'))}
        </div>

        {/* Column Picker Icon (|||) */}
        <div className="relative ml-1 shrink-0" ref={colMenuRef}>
          <button
            title="Customize option chain columns"
            onClick={onToggleColMenu}
            className={`rounded p-1 transition-colors ${
              colMenuOpen
                ? 'bg-tv-blue/20 text-tv-blue'
                : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" />
          </button>

          {colMenuOpen && (
            <div className="tv-popover absolute right-0 top-full z-40 mt-1 w-[210px] rounded-lg p-1.5">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-tv-muted">
                Visible Columns
              </div>
              {ALL_COLUMN_META.map((col) => {
                const checked = visibleCols.includes(col.key);
                return (
                  <button
                    key={col.key}
                    onClick={() => onToggleColumn(col.key)}
                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11.5px] text-tv-text hover:bg-tv-hover"
                  >
                    <span>{col.label}</span>
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded border ${
                        checked
                          ? 'border-tv-blue bg-tv-blue text-white'
                          : 'border-tv-border bg-transparent'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Expiration Accordions List */}
      <div className="flex-1 overflow-y-auto overflow-x-auto">
        {expirations.map((expGroup) => {
          const isOpen = Boolean(expandedExpiries[expGroup.expiry]);

          // Slice strikes to ±strikeRange around ATM
          let atmIdx = 0;
          let minDiff = Infinity;
          expGroup.strikes.forEach((s, idx) => {
            const diff = Math.abs(s.strike - spotPrice);
            if (diff < minDiff) {
              minDiff = diff;
              atmIdx = idx;
            }
          });

          const slicedAsc =
            strikeRange >= 500
              ? expGroup.strikes
              : expGroup.strikes.slice(
                  Math.max(0, atmIdx - strikeRange),
                  Math.min(expGroup.strikes.length, atmIdx + strikeRange + 1)
                );

          const orderedRows = strikeDesc ? [...slicedAsc].reverse() : slicedAsc;

          // Determine where to inject the centered Spot Price Pill Divider
          let spotDividerBeforeIdx = -1;
          for (let i = 0; i < orderedRows.length; i++) {
            const cur = orderedRows[i].strike;
            const prev = i > 0 ? orderedRows[i - 1].strike : null;
            if (strikeDesc) {
              if (prev !== null && prev >= spotPrice && cur < spotPrice) {
                spotDividerBeforeIdx = i;
                break;
              }
            } else {
              if (prev !== null && prev <= spotPrice && cur > spotPrice) {
                spotDividerBeforeIdx = i;
                break;
              }
            }
          }
          if (spotDividerBeforeIdx === -1 && orderedRows.length > 0) {
            spotDividerBeforeIdx = Math.floor(orderedRows.length / 2);
          }

          return (
            <div key={expGroup.expiry} className="border-b border-tv-border/70">
              {/* Expiration Accordion Header */}
              <button
                onClick={() => onToggleExpiry(expGroup.expiry)}
                className="sticky top-0 z-10 flex w-full items-center justify-between bg-tv-surface2/95 px-2.5 py-2 text-left backdrop-blur-sm transition-colors hover:bg-tv-hover/80"
              >
                <div className="flex items-center gap-2">
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 text-tv-muted" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-tv-muted" />
                  )}
                  <span className="text-[12px] font-semibold text-tv-text">
                    {expGroup.label}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      expGroup.dte <= 7
                        ? 'bg-[#3e1a22] text-[#f27983]'
                        : 'bg-tv-hover text-tv-muted'
                    }`}
                  >
                    {expGroup.dte} DTE
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[10.5px] text-tv-muted tabular-nums">
                  <span>IV {expGroup.atmIv.toFixed(1)}%</span>
                  <span className="hidden sm:inline">
                    ±{formatPrice(expGroup.expectedMove, decimals)}
                  </span>
                </div>
              </button>

              {/* Expanded Strike Rows */}
              {isOpen && (
                <div className="divide-y divide-tv-border/35">
                  {orderedRows.map((row, rowIdx) => {
                    const callItm = row.strike < spotPrice;
                    const putItm = row.strike > spotPrice;
                    const rowKey = `${expGroup.expiry}|${row.strike}`;
                    const isInspected = inspectedRowKey === rowKey;

                    return (
                      <React.Fragment key={rowKey}>
                        {/* Centered TradingView Spot Price Divider Pill */}
                        {rowIdx === spotDividerBeforeIdx && (
                          <div className="relative flex items-center justify-center bg-tv-bg/60 py-1.5">
                            <div className="absolute inset-x-0 top-1/2 h-px bg-tv-border/80" />
                            <div className="relative z-10 flex items-center gap-1.5 rounded-full bg-tv-text px-3 py-0.5 text-[11.5px] font-bold text-tv-bg shadow-sm tabular-nums">
                              <span
                                className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-bold text-white"
                                style={{ backgroundColor: symbolColor }}
                              >
                                {displayTicker.slice(0, 2)}
                              </span>
                              <span>{displayTicker}</span>
                              <span>{formatPrice(spotPrice, decimals)}</span>
                            </div>
                          </div>
                        )}

                        {/* Option Strike Row */}
                        <div
                          className="group/row relative"
                          onMouseEnter={() =>
                            layoutSyncBus.emitOiHover({
                              sourcePaneId: 'options-panel',
                              symbol: chainData.symbol,
                              strike: row.strike,
                            })
                          }
                          onMouseLeave={() =>
                            layoutSyncBus.emitOiHover({
                              sourcePaneId: 'options-panel',
                              symbol: chainData.symbol,
                              strike: null,
                            })
                          }
                        >
                          <div
                            onClick={() => onInspectRow(rowKey)}
                            className="grid cursor-pointer items-stretch transition-colors hover:bg-tv-hover/40"
                            style={{ gridTemplateColumns: gridTemplate }}
                          >
                            {/* CALLS SIDE */}
                            {sideFilter !== 'puts' && (
                              <div
                                className={`group/call relative col-span-1 grid items-center gap-1 px-2 py-1.5 transition-colors ${
                                  callItm
                                    ? 'bg-[#5c1a27]/25 dark:bg-[#5c1a27]/30'
                                    : ''
                                }`}
                                style={{
                                  gridColumn: `span ${callCols.length} / span ${callCols.length}`,
                                  gridTemplateColumns: colWidthTemplate(callCols),
                                }}
                              >
                                {callCols.map((colKey) =>
                                  renderContractCell(colKey, row.call, expGroup.maxCallOi, 'call')
                                )}

                                {/* Hover Quick Trade / Strategy Leg Pills */}
                                <div className="pointer-events-none absolute inset-y-0 left-1.5 z-10 hidden items-center gap-1 group-hover/call:flex">
                                  <button
                                    title={
                                      strategyMode === 'single'
                                        ? 'Buy Call (Add to Strategy Builder)'
                                        : `Add Call ${strategyMode} to Strategy Builder`
                                    }
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (strategyMode === 'vertical') {
                                        onAddSpread(expGroup, rowIdx, orderedRows, 'call');
                                      } else {
                                        onAddLeg(row.call, expGroup, 'buy');
                                      }
                                    }}
                                    className="pointer-events-auto rounded bg-tv-green px-1.5 py-0.5 text-[9.5px] font-bold text-white shadow hover:brightness-110"
                                  >
                                    B
                                  </button>
                                  <button
                                    title="Sell Call (Add to Strategy Builder)"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onAddLeg(row.call, expGroup, 'sell');
                                    }}
                                    className="pointer-events-auto rounded bg-tv-red px-1.5 py-0.5 text-[9.5px] font-bold text-white shadow hover:brightness-110"
                                  >
                                    S
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* CENTER STRIKE PILL */}
                            <div className="flex items-center justify-center bg-tv-surface/80 px-1 py-1.5">
                              <span
                                className={`rounded border px-2 py-0.5 text-[11.5px] font-medium tabular-nums ${
                                  Math.abs(row.strike - spotPrice) <= chainData.strikeStep * 0.55
                                    ? 'border-tv-blue/70 bg-tv-blue/15 font-bold text-tv-text'
                                    : 'border-tv-border/80 bg-tv-surface2/70 text-tv-text/90'
                                }`}
                              >
                                {formatStrike(row.strike)}
                              </span>
                            </div>

                            {/* PUTS SIDE */}
                            {sideFilter !== 'calls' && (
                              <div
                                className={`group/put relative grid items-center gap-1 px-2 py-1.5 transition-colors ${
                                  putItm
                                    ? 'bg-[#5c1a27]/25 dark:bg-[#5c1a27]/30'
                                    : ''
                                }`}
                                style={{
                                  gridColumn: `span ${putCols.length} / span ${putCols.length}`,
                                  gridTemplateColumns: colWidthTemplate(putCols),
                                }}
                              >
                                {putCols.map((colKey) =>
                                  renderContractCell(colKey, row.put, expGroup.maxPutOi, 'put')
                                )}

                                {/* Hover Quick Trade / Strategy Leg Pills */}
                                <div className="pointer-events-none absolute inset-y-0 right-1.5 z-10 hidden items-center gap-1 group-hover/put:flex">
                                  <button
                                    title={
                                      strategyMode === 'single'
                                        ? 'Buy Put (Add to Strategy Builder)'
                                        : `Add Put ${strategyMode} to Strategy Builder`
                                    }
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (strategyMode === 'vertical') {
                                        onAddSpread(expGroup, rowIdx, orderedRows, 'put');
                                      } else {
                                        onAddLeg(row.put, expGroup, 'buy');
                                      }
                                    }}
                                    className="pointer-events-auto rounded bg-tv-green px-1.5 py-0.5 text-[9.5px] font-bold text-white shadow hover:brightness-110"
                                  >
                                    B
                                  </button>
                                  <button
                                    title="Sell Put (Add to Strategy Builder)"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onAddLeg(row.put, expGroup, 'sell');
                                    }}
                                    className="pointer-events-auto rounded bg-tv-red px-1.5 py-0.5 text-[9.5px] font-bold text-white shadow hover:brightness-110"
                                  >
                                    S
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Expandable Inline Contract Greeks & Quote Inspector */}
                          {isInspected && (
                            <div className="grid grid-cols-2 gap-2 border-t border-tv-border/60 bg-tv-surface2/90 px-3 py-2 text-[10.5px] tabular-nums">
                              {/* Call Details */}
                              <div className="space-y-1 rounded border border-tv-border/70 bg-tv-surface/70 p-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-[#3b82f6]">
                                    {formatStrike(row.strike)} CALL · {expGroup.label}
                                  </span>
                                  <span className="font-bold text-tv-text">
                                    {currency === 'INR' ? '₹' : '$'}
                                    {row.call.lastPrice.toFixed(2)}
                                  </span>
                                </div>
                                <div className="flex justify-between text-tv-muted">
                                  <span>
                                    Bid/Ask: {row.call.bid.toFixed(2)} / {row.call.ask.toFixed(2)}
                                  </span>
                                  <span>
                                    Intr: {row.call.intrinsic.toFixed(1)} · Ext:{' '}
                                    {row.call.extrinsic.toFixed(1)}
                                  </span>
                                </div>
                                <div className="grid grid-cols-4 gap-1 pt-0.5 text-[10px]">
                                  <span>Δ {row.call.delta.toFixed(3)}</span>
                                  <span>Γ {row.call.gamma.toFixed(4)}</span>
                                  <span className="text-tv-red">
                                    Θ {row.call.theta.toFixed(2)}
                                  </span>
                                  <span>ν {row.call.vega.toFixed(2)}</span>
                                </div>
                                <div className="flex gap-1.5 pt-1">
                                  <button
                                    onClick={() => onAddLeg(row.call, expGroup, 'buy')}
                                    className="flex-1 rounded bg-tv-green/20 py-1 font-semibold text-tv-green hover:bg-tv-green hover:text-white"
                                  >
                                    + Buy Call
                                  </button>
                                  <button
                                    onClick={() => onAddLeg(row.call, expGroup, 'sell')}
                                    className="flex-1 rounded bg-tv-red/20 py-1 font-semibold text-tv-red hover:bg-tv-red hover:text-white"
                                  >
                                    + Sell Call
                                  </button>
                                </div>
                              </div>

                              {/* Put Details */}
                              <div className="space-y-1 rounded border border-tv-border/70 bg-tv-surface/70 p-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-[#ef5350]">
                                    {formatStrike(row.strike)} PUT · {expGroup.label}
                                  </span>
                                  <span className="font-bold text-tv-text">
                                    {currency === 'INR' ? '₹' : '$'}
                                    {row.put.lastPrice.toFixed(2)}
                                  </span>
                                </div>
                                <div className="flex justify-between text-tv-muted">
                                  <span>
                                    Bid/Ask: {row.put.bid.toFixed(2)} / {row.put.ask.toFixed(2)}
                                  </span>
                                  <span>
                                    Intr: {row.put.intrinsic.toFixed(1)} · Ext:{' '}
                                    {row.put.extrinsic.toFixed(1)}
                                  </span>
                                </div>
                                <div className="grid grid-cols-4 gap-1 pt-0.5 text-[10px]">
                                  <span>Δ {row.put.delta.toFixed(3)}</span>
                                  <span>Γ {row.put.gamma.toFixed(4)}</span>
                                  <span className="text-tv-red">
                                    Θ {row.put.theta.toFixed(2)}
                                  </span>
                                  <span>ν {row.put.vega.toFixed(2)}</span>
                                </div>
                                <div className="flex gap-1.5 pt-1">
                                  <button
                                    onClick={() => onAddLeg(row.put, expGroup, 'buy')}
                                    className="flex-1 rounded bg-tv-green/20 py-1 font-semibold text-tv-green hover:bg-tv-green hover:text-white"
                                  >
                                    + Buy Put
                                  </button>
                                  <button
                                    onClick={() => onAddLeg(row.put, expGroup, 'sell')}
                                    className="flex-1 rounded bg-tv-red/20 py-1 font-semibold text-tv-red hover:bg-tv-red hover:text-white"
                                  >
                                    + Sell Put
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. STRATEGY BUILDER TAB — LIVE PAYOFF DIAGRAM & MULTI-LEG GREEKS
 * ============================================================================ */

function StrategyBuilderView({
  chainData,
  spotPrice,
  displayTicker,
  currency,
  legs,
  setLegs,
  onSwitchToChain,
}: {
  chainData: OptionChainResponse;
  spotPrice: number;
  displayTicker: string;
  currency: string;
  legs: OptionStrategyLeg[];
  setLegs: React.Dispatch<React.SetStateAction<OptionStrategyLeg[]>>;
  onSwitchToChain: () => void;
}) {
  const [selectedExpiry, setSelectedExpiry] = useState<string>(
    chainData.expirations[0]?.expiry || ''
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const expGroup =
    chainData.expirations.find((e) => e.expiry === selectedExpiry) ||
    chainData.expirations[0];

  const applyPreset = (
    preset:
      | 'long_call'
      | 'long_put'
      | 'bull_call'
      | 'bear_put'
      | 'straddle'
      | 'strangle'
      | 'iron_condor'
      | 'iron_butterfly'
  ) => {
    if (!expGroup || expGroup.strikes.length < 5) return;
    let atmIdx = 0;
    let minD = Infinity;
    expGroup.strikes.forEach((s, idx) => {
      const d = Math.abs(s.strike - spotPrice);
      if (d < minD) {
        minD = d;
        atmIdx = idx;
      }
    });
    const at = (offset: number) =>
      expGroup.strikes[
        Math.max(0, Math.min(expGroup.strikes.length - 1, atmIdx + offset))
      ];
    const mk = (
      row: OptionStrikeRow,
      side: 'call' | 'put',
      action: 'buy' | 'sell',
      tag: string
    ): OptionStrategyLeg => {
      const c = side === 'call' ? row.call : row.put;
      return {
        id: `${preset}-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        side,
        action,
        strike: c.strike,
        expiry: expGroup.expiry,
        expiryLabel: expGroup.label,
        dte: expGroup.dte,
        qty: 1,
        premium: c.lastPrice,
        iv: c.iv,
        delta: c.delta,
        gamma: c.gamma,
        theta: c.theta,
        vega: c.vega,
      };
    };

    if (preset === 'long_call') setLegs([mk(at(0), 'call', 'buy', '1')]);
    else if (preset === 'long_put') setLegs([mk(at(0), 'put', 'buy', '1')]);
    else if (preset === 'bull_call')
      setLegs([mk(at(0), 'call', 'buy', '1'), mk(at(2), 'call', 'sell', '2')]);
    else if (preset === 'bear_put')
      setLegs([mk(at(0), 'put', 'buy', '1'), mk(at(-2), 'put', 'sell', '2')]);
    else if (preset === 'straddle')
      setLegs([mk(at(0), 'call', 'buy', '1'), mk(at(0), 'put', 'buy', '2')]);
    else if (preset === 'strangle')
      setLegs([mk(at(2), 'call', 'buy', '1'), mk(at(-2), 'put', 'buy', '2')]);
    else if (preset === 'iron_condor')
      setLegs([
        mk(at(-4), 'put', 'buy', '1'),
        mk(at(-2), 'put', 'sell', '2'),
        mk(at(2), 'call', 'sell', '3'),
        mk(at(4), 'call', 'buy', '4'),
      ]);
    else if (preset === 'iron_butterfly')
      setLegs([
        mk(at(-3), 'put', 'buy', '1'),
        mk(at(0), 'put', 'sell', '2'),
        mk(at(0), 'call', 'sell', '3'),
        mk(at(3), 'call', 'buy', '4'),
      ]);
  };

  const payoff = useMemo(
    () => evaluateStrategyPayoff(legs, spotPrice, chainData.lotSize, currency),
    [legs, spotPrice, chainData.lotSize, currency]
  );

  // SVG dimensions
  const W = 500;
  const H = 190;
  const padL = 52;
  const padR = 14;
  const padT = 16;
  const padB = 26;

  const chartGeom = useMemo(() => {
    const pts = payoff.points;
    if (pts.length < 2) return null;
    const minX = pts[0].price;
    const maxX = pts[pts.length - 1].price;
    const allY = pts.flatMap((p) => [p.expiryPnl, p.todayPnl, 0]);
    const rawMinY = Math.min(...allY);
    const rawMaxY = Math.max(...allY);
    const spanY = Math.max(10, rawMaxY - rawMinY);
    const minY = rawMinY - spanY * 0.1;
    const maxY = rawMaxY + spanY * 0.1;

    const toX = (price: number) => padL + ((price - minX) / Math.max(1e-6, maxX - minX)) * (W - padL - padR);
    const toY = (pnl: number) => padT + ((maxY - pnl) / Math.max(1e-6, maxY - minY)) * (H - padT - padB);
    const zeroY = toY(0);

    const expiryPath = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.price).toFixed(1)} ${toY(p.expiryPnl).toFixed(1)}`)
      .join(' ');
    const todayPath = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.price).toFixed(1)} ${toY(p.todayPnl).toFixed(1)}`)
      .join(' ');

    const profitArea =
      `M ${toX(pts[0].price).toFixed(1)} ${zeroY.toFixed(1)} ` +
      pts
        .map((p) => `L ${toX(p.price).toFixed(1)} ${toY(Math.max(0, p.expiryPnl)).toFixed(1)}`)
        .join(' ') +
      ` L ${toX(pts[pts.length - 1].price).toFixed(1)} ${zeroY.toFixed(1)} Z`;

    const lossArea =
      `M ${toX(pts[0].price).toFixed(1)} ${zeroY.toFixed(1)} ` +
      pts
        .map((p) => `L ${toX(p.price).toFixed(1)} ${toY(Math.min(0, p.expiryPnl)).toFixed(1)}`)
        .join(' ') +
      ` L ${toX(pts[pts.length - 1].price).toFixed(1)} ${zeroY.toFixed(1)} Z`;

    return {
      minX,
      maxX,
      minY,
      maxY,
      toX,
      toY,
      zeroY,
      expiryPath,
      todayPath,
      profitArea,
      lossArea,
    };
  }, [payoff.points]);

  const hoveredPoint =
    hoverIdx !== null && payoff.points[hoverIdx] ? payoff.points[hoverIdx] : null;

  return (
    <div className="flex flex-1 flex-col overflow-y-auto p-3 space-y-3">
      {/* Quick Strategy Presets */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-tv-muted">Quick Strategy Templates</span>
          <select
            value={expGroup?.expiry || ''}
            onChange={(e) => setSelectedExpiry(e.target.value)}
            className="rounded border border-tv-border bg-tv-surface2 px-2 py-0.5 text-[11px] text-tv-text outline-none"
          >
            {chainData.expirations.map((e) => (
              <option key={e.expiry} value={e.expiry} className="bg-tv-bg">
                {e.label} ({e.dte} DTE)
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['long_call', 'Long Call'],
              ['long_put', 'Long Put'],
              ['bull_call', 'Bull Call Spread'],
              ['bear_put', 'Bear Put Spread'],
              ['straddle', 'Long Straddle'],
              ['strangle', 'Long Strangle'],
              ['iron_condor', 'Iron Condor'],
              ['iron_butterfly', 'Iron Butterfly'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => applyPreset(id)}
              className="rounded-md border border-tv-border bg-tv-surface2/80 px-2 py-1 text-[11px] font-medium text-tv-text transition-colors hover:border-tv-blue hover:text-tv-blue"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {legs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-tv-border bg-tv-surface2/30 px-4 py-10 text-center">
          <Sparkles className="mb-2 h-6 w-6 text-tv-blue opacity-80" />
          <div className="text-xs font-semibold text-tv-text">
            Build a custom {displayTicker} option strategy
          </div>
          <p className="mt-1 max-w-[300px] text-[11px] text-tv-muted">
            Pick a preset template above, or hover any strike in the Chain tab and click{' '}
            <strong className="text-tv-green">B</strong> /{' '}
            <strong className="text-tv-red">S</strong> to add legs.
          </p>
          <button
            onClick={onSwitchToChain}
            className="mt-3 rounded-md bg-tv-blue px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-tv-blueHover"
          >
            Browse Option Chain
          </button>
        </div>
      ) : (
        <>
          {/* Interactive SVG Payoff Diagram */}
          <div className="rounded-lg border border-tv-border bg-tv-surface2/40 p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-tv-text">Payoff Diagram</span>
                <span className="flex items-center gap-1 text-[10px] text-tv-muted">
                  <span className="inline-block h-0.5 w-3 bg-tv-green" /> At Expiry
                </span>
                <span className="flex items-center gap-1 text-[10px] text-tv-muted">
                  <span className="inline-block h-0.5 w-3 border-t border-dashed border-tv-blue" />{' '}
                  Today (T+0)
                </span>
              </div>
              {hoveredPoint && (
                <div className="text-[10.5px] font-semibold tabular-nums">
                  <span className="text-tv-muted">
                    @{formatStrike(hoveredPoint.price)}:{' '}
                  </span>
                  <span
                    className={
                      hoveredPoint.expiryPnl >= 0 ? 'text-tv-green' : 'text-tv-red'
                    }
                  >
                    {hoveredPoint.expiryPnl >= 0 ? '+' : ''}
                    {formatMoney(hoveredPoint.expiryPnl, currency)}
                  </span>
                </div>
              )}
            </div>

            {chartGeom && (
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="h-[190px] w-full cursor-crosshair"
                onMouseLeave={() => setHoverIdx(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = ((e.clientX - rect.left) / rect.width) * W;
                  const frac = Math.max(
                    0,
                    Math.min(1, (relX - padL) / (W - padL - padR))
                  );
                  setHoverIdx(Math.round(frac * (payoff.points.length - 1)));
                }}
              >
                {/* Profit & Loss Fills */}
                <path d={chartGeom.profitArea} fill="#089981" fillOpacity="0.18" />
                <path d={chartGeom.lossArea} fill="#F23645" fillOpacity="0.18" />

                {/* Zero Breakeven Axis */}
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={chartGeom.zeroY}
                  y2={chartGeom.zeroY}
                  stroke="#787B86"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.7"
                />

                {/* Current Spot Vertical Line */}
                <line
                  x1={chartGeom.toX(spotPrice)}
                  x2={chartGeom.toX(spotPrice)}
                  y1={padT}
                  y2={H - padB}
                  stroke="#d1d4dc"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                  opacity="0.65"
                />

                {/* T+0 Theoretical Curve */}
                <path
                  d={chartGeom.todayPath}
                  fill="none"
                  stroke="#2962FF"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />

                {/* Expiry Payoff Curve */}
                <path
                  d={chartGeom.expiryPath}
                  fill="none"
                  stroke="#089981"
                  strokeWidth="2"
                />

                {/* Breakeven Dots */}
                {payoff.breakevens.map((be, i) => (
                  <circle
                    key={i}
                    cx={chartGeom.toX(be)}
                    cy={chartGeom.zeroY}
                    r="3.5"
                    fill="#F59E0B"
                    stroke="#131722"
                    strokeWidth="1"
                  />
                ))}

                {/* Hover Crosshair */}
                {hoveredPoint && (
                  <>
                    <line
                      x1={chartGeom.toX(hoveredPoint.price)}
                      x2={chartGeom.toX(hoveredPoint.price)}
                      y1={padT}
                      y2={H - padB}
                      stroke="#2962FF"
                      strokeWidth="1"
                      opacity="0.8"
                    />
                    <circle
                      cx={chartGeom.toX(hoveredPoint.price)}
                      cy={chartGeom.toY(hoveredPoint.expiryPnl)}
                      r="4"
                      fill={hoveredPoint.expiryPnl >= 0 ? '#089981' : '#F23645'}
                      stroke="#ffffff"
                      strokeWidth="1.2"
                    />
                  </>
                )}

                {/* Y-Axis Labels */}
                <text x="4" y={padT + 8} fill="#787B86" fontSize="9.5">
                  {formatMoney(chartGeom.maxY, currency)}
                </text>
                <text x="4" y={chartGeom.zeroY + 3} fill="#d1d4dc" fontSize="9.5">
                  0
                </text>
                <text x="4" y={H - padB} fill="#787B86" fontSize="9.5">
                  {formatMoney(chartGeom.minY, currency)}
                </text>

                {/* X-Axis Labels */}
                <text x={padL} y={H - 6} fill="#787B86" fontSize="9.5">
                  {formatStrike(chartGeom.minX)}
                </text>
                <text
                  x={chartGeom.toX(spotPrice)}
                  y={H - 6}
                  textAnchor="middle"
                  fill="#d1d4dc"
                  fontSize="9.5"
                  fontWeight="600"
                >
                  Spot {formatStrike(spotPrice)}
                </text>
                <text
                  x={W - padR}
                  y={H - 6}
                  textAnchor="end"
                  fill="#787B86"
                  fontSize="9.5"
                >
                  {formatStrike(chartGeom.maxX)}
                </text>
              </svg>
            )}
          </div>

          {/* Strategy Metrics KPIs */}
          <div className="grid grid-cols-2 gap-2 text-[11px] tabular-nums sm:grid-cols-4">
            <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
              <div className="text-[10px] text-tv-muted">Max Profit</div>
              <div className="mt-0.5 font-bold text-tv-green">
                {payoff.maxProfit === 'Unlimited'
                  ? 'Unlimited'
                  : formatMoney(payoff.maxProfit, currency)}
              </div>
            </div>
            <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
              <div className="text-[10px] text-tv-muted">Max Loss</div>
              <div className="mt-0.5 font-bold text-tv-red">
                {payoff.maxLoss === 'Unlimited'
                  ? 'Unlimited'
                  : formatMoney(payoff.maxLoss, currency)}
              </div>
            </div>
            <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
              <div className="text-[10px] text-tv-muted">Prob. of Profit</div>
              <div className="mt-0.5 font-bold text-tv-blue">{payoff.probOfProfit}%</div>
            </div>
            <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
              <div className="text-[10px] text-tv-muted">
                {payoff.netDebitCredit >= 0 ? 'Net Debit' : 'Net Credit'}
              </div>
              <div className="mt-0.5 font-bold text-tv-text">
                {formatMoney(Math.abs(payoff.netDebitCredit), currency)}
              </div>
            </div>
          </div>

          {/* Breakevens & Portfolio Net Greeks */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-tv-border bg-tv-surface2/40 px-2.5 py-2 text-[11px] tabular-nums">
            <div>
              <span className="text-tv-muted">Breakeven(s): </span>
              <strong className="text-amber-400">
                {payoff.breakevens.length > 0
                  ? payoff.breakevens.map(formatStrike).join(' / ')
                  : '—'}
              </strong>
            </div>
            <div className="flex items-center gap-3 text-[10.5px]">
              <span>
                Δ <strong>{payoff.netDelta.toFixed(2)}</strong>
              </span>
              <span>
                Γ <strong>{payoff.netGamma.toFixed(4)}</strong>
              </span>
              <span className={payoff.netTheta >= 0 ? 'text-tv-green' : 'text-tv-red'}>
                Θ <strong>{payoff.netTheta.toFixed(1)}</strong>/d
              </span>
              <span>
                ν <strong>{payoff.netVega.toFixed(1)}</strong>
              </span>
            </div>
          </div>

          {/* Active Legs Editor */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-tv-muted">
                Strategy Legs ({legs.length}) · Lot {chainData.lotSize}
              </span>
              <button
                onClick={() => setLegs([])}
                className="text-[11px] text-tv-muted hover:text-tv-red"
              >
                Clear all
              </button>
            </div>

            {legs.map((leg) => (
              <div
                key={leg.id}
                className="flex items-center justify-between gap-2 rounded border border-tv-border bg-tv-surface2/60 px-2.5 py-1.5 text-[11.5px] tabular-nums"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    onClick={() =>
                      setLegs((prev) =>
                        prev.map((l) =>
                          l.id === leg.id
                            ? { ...l, action: l.action === 'buy' ? 'sell' : 'buy' }
                            : l
                        )
                      )
                    }
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      leg.action === 'buy'
                        ? 'bg-tv-green/20 text-tv-green'
                        : 'bg-tv-red/20 text-tv-red'
                    }`}
                  >
                    {leg.action}
                  </button>
                  <span className="font-semibold text-tv-text">
                    {formatStrike(leg.strike)}{' '}
                    <span
                      className={
                        leg.side === 'call' ? 'text-[#3b82f6]' : 'text-[#ef5350]'
                      }
                    >
                      {leg.side.toUpperCase()}
                    </span>
                  </span>
                  <span className="truncate text-[10.5px] text-tv-muted">
                    {leg.expiryLabel}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-tv-muted">@{leg.premium.toFixed(2)}</span>
                  <div className="flex items-center rounded border border-tv-border bg-tv-bg">
                    <button
                      onClick={() =>
                        setLegs((prev) =>
                          prev.map((l) =>
                            l.id === leg.id ? { ...l, qty: Math.max(1, l.qty - 1) } : l
                          )
                        )
                      }
                      className="px-1.5 py-0.5 text-tv-muted hover:text-tv-text"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="px-1.5 text-[11px] font-semibold">{leg.qty}</span>
                    <button
                      onClick={() =>
                        setLegs((prev) =>
                          prev.map((l) =>
                            l.id === leg.id ? { ...l, qty: l.qty + 1 } : l
                          )
                        )
                      }
                      className="px-1.5 py-0.5 text-tv-muted hover:text-tv-text"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <button
                    onClick={() =>
                      setLegs((prev) => prev.filter((l) => l.id !== leg.id))
                    }
                    className="text-tv-muted hover:text-tv-red"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. STRATEGY FINDER TAB — OUTLOOK-BASED AUTO STRATEGY RANKER
 * ============================================================================ */

function StrategyFinderView({
  chainData,
  spotPrice,
  displayTicker,
  currency,
  onLoadStrategy,
}: {
  chainData: OptionChainResponse;
  spotPrice: number;
  displayTicker: string;
  currency: string;
  onLoadStrategy: (legs: OptionStrategyLeg[]) => void;
}) {
  const [outlook, setOutlook] = useState<'bullish' | 'neutral' | 'bearish' | 'volatile'>('bullish');
  const [selectedExpiry, setSelectedExpiry] = useState<string>(
    chainData.expirations[0]?.expiry || ''
  );

  const expGroup =
    chainData.expirations.find((e) => e.expiry === selectedExpiry) ||
    chainData.expirations[0];

  const recommendations = useMemo(() => {
    if (!expGroup || expGroup.strikes.length < 7) return [];
    let atmIdx = 0;
    let minD = Infinity;
    expGroup.strikes.forEach((s, idx) => {
      const d = Math.abs(s.strike - spotPrice);
      if (d < minD) {
        minD = d;
        atmIdx = idx;
      }
    });
    const at = (offset: number) =>
      expGroup.strikes[
        Math.max(0, Math.min(expGroup.strikes.length - 1, atmIdx + offset))
      ];
    const mk = (
      row: OptionStrikeRow,
      side: 'call' | 'put',
      action: 'buy' | 'sell',
      id: string
    ): OptionStrategyLeg => {
      const c = side === 'call' ? row.call : row.put;
      return {
        id: `finder-${id}-${c.strike}`,
        side,
        action,
        strike: c.strike,
        expiry: expGroup.expiry,
        expiryLabel: expGroup.label,
        dte: expGroup.dte,
        qty: 1,
        premium: c.lastPrice,
        iv: c.iv,
        delta: c.delta,
        gamma: c.gamma,
        theta: c.theta,
        vega: c.vega,
      };
    };

    const candidates: { name: string; desc: string; legs: OptionStrategyLeg[] }[] =
      outlook === 'bullish'
        ? [
            {
              name: 'Bull Call Spread',
              desc: 'Defined-risk bullish debit spread',
              legs: [mk(at(0), 'call', 'buy', '1'), mk(at(2), 'call', 'sell', '2')],
            },
            {
              name: 'Bull Put Credit Spread',
              desc: 'Collect theta decay while staying bullish',
              legs: [mk(at(-1), 'put', 'sell', '1'), mk(at(-3), 'put', 'buy', '2')],
            },
            {
              name: 'Long Call (ATM)',
              desc: 'Uncapped upside leverage on breakout',
              legs: [mk(at(0), 'call', 'buy', '1')],
            },
          ]
        : outlook === 'bearish'
        ? [
            {
              name: 'Bear Put Spread',
              desc: 'Defined-risk bearish debit spread',
              legs: [mk(at(0), 'put', 'buy', '1'), mk(at(-2), 'put', 'sell', '2')],
            },
            {
              name: 'Bear Call Credit Spread',
              desc: 'Earn premium below overhead resistance',
              legs: [mk(at(1), 'call', 'sell', '1'), mk(at(3), 'call', 'buy', '2')],
            },
            {
              name: 'Long Put (ATM)',
              desc: 'High convex downside payoff',
              legs: [mk(at(0), 'put', 'buy', '1')],
            },
          ]
        : outlook === 'neutral'
        ? [
            {
              name: 'Iron Condor',
              desc: 'High probability range-bound income strategy',
              legs: [
                mk(at(-4), 'put', 'buy', '1'),
                mk(at(-2), 'put', 'sell', '2'),
                mk(at(2), 'call', 'sell', '3'),
                mk(at(4), 'call', 'buy', '4'),
              ],
            },
            {
              name: 'Iron Butterfly',
              desc: 'Max credit right at spot price',
              legs: [
                mk(at(-3), 'put', 'buy', '1'),
                mk(at(0), 'put', 'sell', '2'),
                mk(at(0), 'call', 'sell', '3'),
                mk(at(3), 'call', 'buy', '4'),
              ],
            },
            {
              name: 'Short Strangle',
              desc: 'Wide profit zone harvesting IV crush',
              legs: [mk(at(-2), 'put', 'sell', '1'), mk(at(2), 'call', 'sell', '2')],
            },
          ]
        : [
            {
              name: 'Long Straddle',
              desc: 'Profits from large breakout in either direction',
              legs: [mk(at(0), 'call', 'buy', '1'), mk(at(0), 'put', 'buy', '2')],
            },
            {
              name: 'Long Strangle',
              desc: 'Lower-cost volatility expansion play',
              legs: [mk(at(2), 'call', 'buy', '1'), mk(at(-2), 'put', 'buy', '2')],
            },
          ];

    return candidates.map((c) => ({
      ...c,
      summary: evaluateStrategyPayoff(c.legs, spotPrice, chainData.lotSize, currency),
    }));
  }, [expGroup, outlook, spotPrice, chainData.lotSize, currency]);

  return (
    <div className="flex flex-1 flex-col overflow-y-auto p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg bg-tv-surface2 p-1">
          {(
            [
              ['bullish', 'Bullish'],
              ['neutral', 'Neutral'],
              ['bearish', 'Bearish'],
              ['volatile', 'Volatile'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setOutlook(id)}
              className={`rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                outlook === id
                  ? id === 'bullish'
                    ? 'bg-tv-green text-white'
                    : id === 'bearish'
                    ? 'bg-tv-red text-white'
                    : 'bg-tv-blue text-white'
                  : 'text-tv-muted hover:text-tv-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={expGroup?.expiry || ''}
          onChange={(e) => setSelectedExpiry(e.target.value)}
          className="rounded border border-tv-border bg-tv-surface2 px-2 py-1 text-[11px] text-tv-text outline-none"
        >
          {chainData.expirations.map((e) => (
            <option key={e.expiry} value={e.expiry} className="bg-tv-bg">
              {e.label} ({e.dte} DTE)
            </option>
          ))}
        </select>
      </div>

      <div className="text-[11px] text-tv-muted">
        Top <strong className="text-tv-text capitalize">{outlook}</strong> option setups for{' '}
        <strong className="text-tv-text">{displayTicker}</strong> · Expiry{' '}
        <strong className="text-tv-text">{expGroup?.label}</strong>
      </div>

      <div className="space-y-2.5">
        {recommendations.map((rec) => (
          <div
            key={rec.name}
            className="rounded-lg border border-tv-border bg-tv-surface2/50 p-3 transition-colors hover:border-tv-blue/60"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[12.5px] font-bold text-tv-text">{rec.name}</div>
                <div className="text-[11px] text-tv-muted">{rec.desc}</div>
              </div>
              <button
                onClick={() => onLoadStrategy(rec.legs)}
                className="shrink-0 rounded-md bg-tv-blue px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-tv-blueHover"
              >
                Open in Builder
              </button>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] tabular-nums">
              {rec.legs.map((l) => (
                <span
                  key={l.id}
                  className={`rounded px-1.5 py-0.5 font-semibold ${
                    l.action === 'buy'
                      ? 'bg-tv-green/15 text-tv-green'
                      : 'bg-tv-red/15 text-tv-red'
                  }`}
                >
                  {l.action === 'buy' ? '+' : '-'}1 {formatStrike(l.strike)}{' '}
                  {l.side === 'call' ? 'CE' : 'PE'}
                </span>
              ))}
            </div>

            <div className="mt-2.5 grid grid-cols-4 gap-2 border-t border-tv-border/60 pt-2 text-[11px] tabular-nums">
              <div>
                <div className="text-[10px] text-tv-muted">Max Profit</div>
                <div className="font-bold text-tv-green">
                  {rec.summary.maxProfit === 'Unlimited'
                    ? 'Unlimited'
                    : formatMoney(rec.summary.maxProfit, currency)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-tv-muted">Max Loss</div>
                <div className="font-bold text-tv-red">
                  {rec.summary.maxLoss === 'Unlimited'
                    ? 'Unlimited'
                    : formatMoney(rec.summary.maxLoss, currency)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-tv-muted">POP</div>
                <div className="font-bold text-tv-blue">{rec.summary.probOfProfit}%</div>
              </div>
              <div>
                <div className="text-[10px] text-tv-muted">
                  {rec.summary.netDebitCredit >= 0 ? 'Debit' : 'Credit'}
                </div>
                <div className="font-bold text-tv-text">
                  {formatMoney(Math.abs(rec.summary.netDebitCredit), currency)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. VOLATILITY TAB — IV SMILE / SKEW & TERM STRUCTURE
 * ============================================================================ */

function VolatilityView({
  chainData,
  spotPrice,
  displayTicker,
}: {
  chainData: OptionChainResponse;
  spotPrice: number;
  displayTicker: string;
}) {
  const [selectedExpiry, setSelectedExpiry] = useState<string>(
    chainData.expirations[0]?.expiry || ''
  );
  const expGroup =
    chainData.expirations.find((e) => e.expiry === selectedExpiry) ||
    chainData.expirations[0];

  const smileRows = useMemo(() => {
    if (!expGroup) return [];
    let atmIdx = 0;
    let minD = Infinity;
    expGroup.strikes.forEach((s, idx) => {
      const d = Math.abs(s.strike - spotPrice);
      if (d < minD) {
        minD = d;
        atmIdx = idx;
      }
    });
    return expGroup.strikes.slice(
      Math.max(0, atmIdx - 10),
      Math.min(expGroup.strikes.length, atmIdx + 11)
    );
  }, [expGroup, spotPrice]);

  const W = 480;
  const H = 170;
  const padL = 40;
  const padR = 14;
  const padT = 16;
  const padB = 26;

  const smileSvg = useMemo(() => {
    if (smileRows.length < 2) return null;
    const minX = smileRows[0].strike;
    const maxX = smileRows[smileRows.length - 1].strike;
    const allIv = smileRows.flatMap((r) => [r.call.iv, r.put.iv]);
    const minY = Math.max(0, Math.min(...allIv) - 1.5);
    const maxY = Math.max(...allIv) + 1.5;

    const toX = (k: number) => padL + ((k - minX) / Math.max(1e-6, maxX - minX)) * (W - padL - padR);
    const toY = (iv: number) => padT + ((maxY - iv) / Math.max(1e-6, maxY - minY)) * (H - padT - padB);

    const callPath = smileRows
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${toX(r.strike).toFixed(1)} ${toY(r.call.iv).toFixed(1)}`)
      .join(' ');
    const putPath = smileRows
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${toX(r.strike).toFixed(1)} ${toY(r.put.iv).toFixed(1)}`)
      .join(' ');

    return { minX, maxX, minY, maxY, toX, toY, callPath, putPath };
  }, [smileRows]);

  const termSvg = useMemo(() => {
    const exps = chainData.expirations.slice(0, 10);
    if (exps.length < 2) return null;
    const allIv = exps.map((e) => e.atmIv);
    const minY = Math.max(0, Math.min(...allIv) - 1.5);
    const maxY = Math.max(...allIv) + 1.5;
    const toX = (idx: number) => padL + (idx / Math.max(1, exps.length - 1)) * (W - padL - padR);
    const toY = (iv: number) => padT + ((maxY - iv) / Math.max(1e-6, maxY - minY)) * (H - padT - padB);
    const path = exps
      .map((e, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(e.atmIv).toFixed(1)}`)
      .join(' ');
    return { exps, minY, maxY, toX, toY, path };
  }, [chainData.expirations]);

  const expectedMovePct =
    expGroup && spotPrice > 0 ? (expGroup.expectedMove / spotPrice) * 100 : 0;

  return (
    <div className="flex flex-1 flex-col overflow-y-auto p-3 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-tv-text">
          {displayTicker} Volatility Analytics
        </span>
        <select
          value={expGroup?.expiry || ''}
          onChange={(e) => setSelectedExpiry(e.target.value)}
          className="rounded border border-tv-border bg-tv-surface2 px-2 py-1 text-[11px] text-tv-text outline-none"
        >
          {chainData.expirations.map((e) => (
            <option key={e.expiry} value={e.expiry} className="bg-tv-bg">
              {e.label} ({e.dte} DTE)
            </option>
          ))}
        </select>
      </div>

      {/* KPI Cards */}
      {expGroup && (
        <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
          <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
            <div className="text-[10px] text-tv-muted">ATM Implied Vol</div>
            <div className="mt-0.5 text-sm font-bold text-tv-blue">
              {expGroup.atmIv.toFixed(2)}%
            </div>
          </div>
          <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
            <div className="text-[10px] text-tv-muted">Expected Move</div>
            <div className="mt-0.5 text-sm font-bold text-tv-text">
              ±{formatStrike(expGroup.expectedMove)} ({expectedMovePct.toFixed(1)}%)
            </div>
          </div>
          <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
            <div className="text-[10px] text-tv-muted">Days to Expiry</div>
            <div className="mt-0.5 text-sm font-bold text-tv-text">{expGroup.dte} DTE</div>
          </div>
        </div>
      )}

      {/* Volatility Smile / Skew Chart */}
      <div className="rounded-lg border border-tv-border bg-tv-surface2/40 p-2.5">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-tv-text">Volatility Smile (IV vs Strike)</span>
          <div className="flex items-center gap-3 text-[10px]">
            <span className="flex items-center gap-1 text-[#3b82f6]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#3b82f6]" /> Call IV
            </span>
            <span className="flex items-center gap-1 text-[#ef5350]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ef5350]" /> Put IV
            </span>
          </div>
        </div>
        {smileSvg && (
          <svg viewBox={`0 0 ${W} ${H}`} className="h-[165px] w-full">
            <line
              x1={smileSvg.toX(spotPrice)}
              x2={smileSvg.toX(spotPrice)}
              y1={padT}
              y2={H - padB}
              stroke="#787B86"
              strokeDasharray="3 3"
              opacity="0.6"
            />
            <path d={smileSvg.callPath} fill="none" stroke="#3b82f6" strokeWidth="2" />
            <path d={smileSvg.putPath} fill="none" stroke="#ef5350" strokeWidth="1.8" strokeDasharray="4 2" />
            <text x="4" y={padT + 8} fill="#787B86" fontSize="9.5">
              {smileSvg.maxY.toFixed(1)}%
            </text>
            <text x="4" y={H - padB} fill="#787B86" fontSize="9.5">
              {smileSvg.minY.toFixed(1)}%
            </text>
            <text x={padL} y={H - 6} fill="#787B86" fontSize="9.5">
              {formatStrike(smileSvg.minX)}
            </text>
            <text
              x={smileSvg.toX(spotPrice)}
              y={H - 6}
              textAnchor="middle"
              fill="#d1d4dc"
              fontSize="9.5"
              fontWeight="600"
            >
              Spot {formatStrike(spotPrice)}
            </text>
            <text x={W - padR} y={H - 6} textAnchor="end" fill="#787B86" fontSize="9.5">
              {formatStrike(smileSvg.maxX)}
            </text>
          </svg>
        )}
      </div>

      {/* Volatility Term Structure Chart */}
      <div className="rounded-lg border border-tv-border bg-tv-surface2/40 p-2.5">
        <div className="mb-1 text-[11px] font-semibold text-tv-text">
          IV Term Structure (Across Expirations)
        </div>
        {termSvg && (
          <svg viewBox={`0 0 ${W} ${H}`} className="h-[155px] w-full">
            <path d={termSvg.path} fill="none" stroke="#2962FF" strokeWidth="2" />
            {termSvg.exps.map((e, i) => (
              <g key={e.expiry}>
                <circle
                  cx={termSvg.toX(i)}
                  cy={termSvg.toY(e.atmIv)}
                  r="3.2"
                  fill="#2962FF"
                />
                {i % Math.max(1, Math.floor(termSvg.exps.length / 5)) === 0 && (
                  <text
                    x={termSvg.toX(i)}
                    y={H - 6}
                    textAnchor="middle"
                    fill="#787B86"
                    fontSize="9"
                  >
                    {e.dte}d
                  </text>
                )}
              </g>
            ))}
            <text x="4" y={padT + 8} fill="#787B86" fontSize="9.5">
              {termSvg.maxY.toFixed(1)}%
            </text>
            <text x="4" y={H - padB} fill="#787B86" fontSize="9.5">
              {termSvg.minY.toFixed(1)}%
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. VOLUME & OPEN INTEREST TAB — OI PROFILE, PCR & MAX PAIN
 * ============================================================================ */

function VolumeOiView({
  chainData,
  spotPrice,
  displayTicker,
}: {
  chainData: OptionChainResponse;
  spotPrice: number;
  displayTicker: string;
}) {
  const [selectedExpiry, setSelectedExpiry] = useState<string>(
    chainData.expirations[0]?.expiry || ''
  );
  const [metric, setMetric] = useState<'oi' | 'oi_change' | 'volume'>('oi');

  const expGroup =
    chainData.expirations.find((e) => e.expiry === selectedExpiry) ||
    chainData.expirations[0];

  const rows = useMemo(() => {
    if (!expGroup) return [];
    let atmIdx = 0;
    let minD = Infinity;
    expGroup.strikes.forEach((s, idx) => {
      const d = Math.abs(s.strike - spotPrice);
      if (d < minD) {
        minD = d;
        atmIdx = idx;
      }
    });
    return expGroup.strikes.slice(
      Math.max(0, atmIdx - 9),
      Math.min(expGroup.strikes.length, atmIdx + 10)
    );
  }, [expGroup, spotPrice]);

  const maxMetric = useMemo(() => {
    return Math.max(
      1,
      ...rows.map((r) =>
        metric === 'oi'
          ? Math.max(r.call.openInterest, r.put.openInterest)
          : metric === 'oi_change'
          ? Math.max(Math.abs(r.call.oiChange ?? 0), Math.abs(r.put.oiChange ?? 0))
          : Math.max(r.call.volume, r.put.volume)
      )
    );
  }, [rows, metric]);

  const highestCallOiRow = useMemo(() => {
    if (!expGroup?.strikes.length) return null;
    return expGroup.strikes.reduce((best, r) =>
      r.call.openInterest > best.call.openInterest ? r : best
    );
  }, [expGroup]);

  const highestPutOiRow = useMemo(() => {
    if (!expGroup?.strikes.length) return null;
    return expGroup.strikes.reduce((best, r) =>
      r.put.openInterest > best.put.openInterest ? r : best
    );
  }, [expGroup]);

  return (
    <div className="flex flex-1 flex-col overflow-y-auto p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg bg-tv-surface2 p-0.5">
          <button
            onClick={() => setMetric('oi')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
              metric === 'oi' ? 'bg-tv-blue text-white' : 'text-tv-muted hover:text-tv-text'
            }`}
          >
            Open Interest
          </button>
          <button
            onClick={() => setMetric('oi_change')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
              metric === 'oi_change' ? 'bg-tv-blue text-white' : 'text-tv-muted hover:text-tv-text'
            }`}
          >
            Chg in OI
          </button>
          <button
            onClick={() => setMetric('volume')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
              metric === 'volume' ? 'bg-tv-blue text-white' : 'text-tv-muted hover:text-tv-text'
            }`}
          >
            Volume
          </button>
        </div>

        <select
          value={expGroup?.expiry || ''}
          onChange={(e) => setSelectedExpiry(e.target.value)}
          className="rounded border border-tv-border bg-tv-surface2 px-2 py-1 text-[11px] text-tv-text outline-none"
        >
          {chainData.expirations.map((e) => (
            <option key={e.expiry} value={e.expiry} className="bg-tv-bg">
              {e.label} ({e.dte} DTE)
            </option>
          ))}
        </select>
      </div>

      {/* Market Structure Summary KPIs */}
      {expGroup && (
        <div className="grid grid-cols-2 gap-2 text-[11px] tabular-nums sm:grid-cols-4">
          <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
            <div className="text-[10px] text-tv-muted">PCR (OI / Vol)</div>
            <div className="mt-0.5 font-bold text-tv-text">
              {expGroup.pcrOi.toFixed(2)}{' '}
              <span className="text-[10px] font-normal text-tv-muted">
                / {expGroup.pcrVol.toFixed(2)}
              </span>
            </div>
          </div>
          <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
            <div className="text-[10px] text-tv-muted">Max Pain</div>
            <div className="mt-0.5 font-bold text-amber-400">
              {formatStrike(expGroup.maxPain)}
            </div>
          </div>
          <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
            <div className="text-[10px] text-tv-muted">Call Wall (Res)</div>
            <div className="mt-0.5 font-bold text-[#3b82f6]">
              {highestCallOiRow ? formatStrike(highestCallOiRow.strike) : '—'}
            </div>
          </div>
          <div className="rounded border border-tv-border bg-tv-surface2/60 p-2">
            <div className="text-[10px] text-tv-muted">Put Wall (Sup)</div>
            <div className="mt-0.5 font-bold text-[#ef5350]">
              {highestPutOiRow ? formatStrike(highestPutOiRow.strike) : '—'}
            </div>
          </div>
        </div>
      )}

      {/* Horizontal Mirrored Call vs Put Distribution Chart */}
      <div className="rounded-lg border border-tv-border bg-tv-surface2/40 p-2.5">
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-tv-text">
            {displayTicker}{' '}
            {metric === 'oi'
              ? 'Open Interest'
              : metric === 'oi_change'
              ? 'Change in OI'
              : 'Volume'}{' '}
            by Strike
          </span>
          <div className="flex items-center gap-3 text-[10.5px] tabular-nums">
            <span className="text-[#3b82f6]">
              Calls:{' '}
              {metric === 'oi_change'
                ? (() => {
                    const tot = rows.reduce((s, r) => s + (r.call.oiChange ?? 0), 0);
                    return `${tot >= 0 ? '+' : '-'}${formatVolume(Math.abs(tot))}`;
                  })()
                : formatVolume(
                    metric === 'oi'
                      ? expGroup?.totalCallOi || 0
                      : expGroup?.totalCallVolume || 0
                  )}
            </span>
            <span className="text-[#ef5350]">
              Puts:{' '}
              {metric === 'oi_change'
                ? (() => {
                    const tot = rows.reduce((s, r) => s + (r.put.oiChange ?? 0), 0);
                    return `${tot >= 0 ? '+' : '-'}${formatVolume(Math.abs(tot))}`;
                  })()
                : formatVolume(
                    metric === 'oi'
                      ? expGroup?.totalPutOi || 0
                      : expGroup?.totalPutVolume || 0
                  )}
            </span>
          </div>
        </div>

        <div className="space-y-1 tabular-nums">
          {[...rows].reverse().map((r) => {
            const callVal =
              metric === 'oi'
                ? r.call.openInterest
                : metric === 'oi_change'
                ? r.call.oiChange ?? 0
                : r.call.volume;
            const putVal =
              metric === 'oi'
                ? r.put.openInterest
                : metric === 'oi_change'
                ? r.put.oiChange ?? 0
                : r.put.volume;
            const callPct = Math.max(1, (Math.abs(callVal) / maxMetric) * 100);
            const putPct = Math.max(1, (Math.abs(putVal) / maxMetric) * 100);
            const isAtm = Math.abs(r.strike - spotPrice) <= chainData.strikeStep * 0.55;
            const fmtVal = (v: number) =>
              metric === 'oi_change'
                ? `${v >= 0 ? '+' : '-'}${formatVolume(Math.abs(v))}`
                : formatVolume(v);

            return (
              <div
                key={r.strike}
                className={`grid grid-cols-[1fr_66px_1fr] items-center gap-1.5 rounded px-1 py-0.5 text-[10.5px] ${
                  isAtm ? 'bg-tv-blue/15 font-semibold' : ''
                }`}
              >
                {/* Calls Bar (Right-aligned) */}
                <div className="flex items-center justify-end gap-1.5">
                  <span className="text-[10px] text-tv-muted">
                    {fmtVal(callVal)}
                  </span>
                  <div className="flex h-3 w-[65%] justify-end overflow-hidden rounded-sm bg-tv-bg/60">
                    <div
                      className={`h-full rounded-sm ${
                        metric === 'oi_change' && callVal < 0
                          ? 'border border-dashed border-[#2962FF] bg-[#2962FF]/25'
                          : 'bg-[#2962FF]'
                      }`}
                      style={{ width: `${callPct}%` }}
                    />
                  </div>
                </div>

                {/* Strike */}
                <div className="text-center font-medium text-tv-text">
                  {formatStrike(r.strike)}
                </div>

                {/* Puts Bar (Left-aligned) */}
                <div className="flex items-center justify-start gap-1.5">
                  <div className="flex h-3 w-[65%] justify-start overflow-hidden rounded-sm bg-tv-bg/60">
                    <div
                      className={`h-full rounded-sm ${
                        metric === 'oi_change' && putVal < 0
                          ? 'border border-dashed border-[#F23645] bg-[#F23645]/25'
                          : 'bg-[#F23645]'
                      }`}
                      style={{ width: `${putPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-tv-muted">
                    {fmtVal(putVal)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
