'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useTrading } from '@/lib/store';
import {
  formatPrice,
  formatVolume,
  getNewsForSymbol,
  getSymbolInfo,
  registerCustomSymbol,
  SYMBOLS,
} from '@/lib/symbols';
import { calcMonthlySeasonality, computeTechnicalSummary } from '@/lib/indicators';
import { formatDateTimeInTimezone, getTimezoneOffsetLabel } from '@/lib/timezone';
import {
  Bell,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Pause,
  Play,
  Plus,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';

import { DomPanel } from './DomPanel';
import { EconomicCalendarView, TradingJournalView } from './CalendarAndJournalPanels';
import { OptionsPanel } from './OptionsPanel';

interface ScreenerItem {
  symbol: string;
  displaySymbol?: string;
  tvSymbol: string;
  cnbcSymbol: string;
  binanceSymbol?: string;
  name: string;
  exchange: string;
  category: 'stocks' | 'crypto';
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  marketCap: number | null;
  sector: string;
  currency: string;
}

export function RightSidebar() {
  const { rightPanelOpen, setRightPanelOpen, rightPanelTab } = useTrading();
  const [width, setWidth] = useState(312);
  const [optionsWidth, setOptionsWidth] = useState(590);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isOverlayMode = viewportWidth < 1024;
  const isOptionsTab = rightPanelTab === 'options';
  const rawWidth = isOptionsTab ? optionsWidth : width;
  const maxAllowedWidth = Math.max(260, viewportWidth - 52);
  const activeWidth = isOverlayMode ? Math.min(rawWidth, maxAllowedWidth) : rawWidth;

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = activeWidth;
    const onMove = (ev: PointerEvent) => {
      const delta = startX - ev.clientX;
      if (isOptionsTab) {
        setOptionsWidth(Math.max(320, Math.min(960, startW + delta)));
      } else {
        setWidth(Math.max(240, Math.min(540, startW + delta)));
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  if (!rightPanelOpen) return null;

  return (
    <>
      {/* Translucent tap-to-close backdrop on tablets & compact screens */}
      {isOverlayMode && (
        <div
          onClick={() => setRightPanelOpen(false)}
          className="fixed bottom-0 left-0 right-[44px] top-[38px] z-30 bg-black/45 backdrop-blur-[1px]"
        />
      )}

      <aside
        style={{ width: activeWidth }}
        className={
          isOverlayMode
            ? 'fixed bottom-0 right-[44px] top-[38px] z-40 flex flex-col overflow-hidden border-l border-tv-border bg-tv-surface text-xs shadow-2xl'
            : 'relative flex h-full shrink-0 flex-col overflow-hidden border-l border-tv-border bg-tv-surface text-xs'
        }
      >
        {/* TradingView Resizable Split Handle (wide touch grab zone) */}
        <div
          onPointerDown={startResize}
          title="Drag to resize panel"
          className="absolute bottom-0 -left-1.5 top-0 z-20 flex w-3 cursor-col-resize touch-none justify-center"
        >
          <div className="h-full w-[2px] bg-transparent transition-colors hover:bg-tv-blue" />
        </div>
        {rightPanelTab === 'watchlist' && <WatchlistAndDetailsView />}
        {rightPanelTab === 'options' && (
          <OptionsPanel
            isExpandedWidth={optionsWidth >= 760}
            onToggleExpandWidth={() =>
              setOptionsWidth((w) => (w >= 760 ? 590 : 820))
            }
          />
        )}
        {rightPanelTab === 'alerts' && <AlertsPanelView />}
        {rightPanelTab === 'data_window' && <DataWindowView />}
        {rightPanelTab === 'hotlists' && <HotlistsView />}
        {rightPanelTab === 'calendar' && <EconomicCalendarView />}
        {rightPanelTab === 'dom' && <DomPanel />}
        {rightPanelTab === 'order_panel' && <OrderPanelView />}
        {rightPanelTab === 'journal' && <TradingJournalView />}
        {rightPanelTab === 'object_tree' && <ObjectTreeView />}
      </aside>
    </>
  );
}

function WatchlistAndDetailsView() {
  const {
    watchlist,
    watchlistFlags,
    toggleWatchlistFlag,
    removeFromWatchlist,
    quotes,
    symbol,
    setSymbol,
    setSymbolModalOpen,
    setRightPanelTab,
    setRightPanelOpen,
    visibleCandles,
  } = useTrading();

  const [sortBy, setSortBy] = useState<'default' | 'symbol' | 'price' | 'change'>('default');
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [detailTab, setDetailTab] = useState<'overview' | 'technicals' | 'news'>('overview');
  const [listMode, setListMode] = useState<'my' | 'us_stocks' | 'india_stocks' | 'etfs' | 'crypto'>('my');
  const [listFilter, setListFilter] = useState('');
  const [flagFilter, setFlagFilter] = useState<string>('');
  const [marketItems, setMarketItems] = useState<ScreenerItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  // Load 100+ live stocks when user switches the Watchlist dropdown to US Top 100 / India NSE Top 100 / ETFs / Crypto
  useEffect(() => {
    if (listMode === 'my') return;
    let cancelled = false;
    setLoadingList(true);
    const load = () => {
      fetch(`/api/screener?market=${listMode}&sort=market_cap&limit=100`)
        .then((r) => r.json())
        .then((json) => {
          if (cancelled) return;
          setLoadingList(false);
          if (Array.isArray(json.rows)) setMarketItems(json.rows);
        })
        .catch(() => {
          if (!cancelled) setLoadingList(false);
        });
    };
    load();
    const timer = setInterval(load, 12000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [listMode]);

  const selectScreenerStock = (item: ScreenerItem) => {
    registerCustomSymbol({
      symbol: item.symbol,
      name: item.name,
      exchange: item.exchange,
      category: item.category,
      basePrice: item.price,
      decimals: item.price < 2 ? 4 : 2,
      volatility: 0.015,
      avgVolume: item.volume,
      marketCap: item.marketCap ? `${item.currency === 'INR' ? '₹' : '$'}${formatVolume(item.marketCap)}` : '—',
      sector: item.sector,
      color: item.exchange === 'NSE' ? '#FF9933' : '#2962FF',
      tvSymbol: item.tvSymbol,
      cnbcSymbol: item.cnbcSymbol,
      binanceSymbol: item.binanceSymbol,
      yahooSymbol: item.symbol,
    });
    setSymbol(item.symbol);
  };

  const sortedWatchlist = useMemo(() => {
    const qLower = listFilter.trim().toLowerCase();
    const arr = watchlist.filter((sym) => {
      if (flagFilter && watchlistFlags[sym] !== flagFilter) return false;
      if (qLower) {
        const info = getSymbolInfo(sym);
        return (
          sym.toLowerCase().includes(qLower) ||
          info.name.toLowerCase().includes(qLower)
        );
      }
      return true;
    });
    if (sortBy === 'default') return arr;
    return [...arr].sort((a, b) => {
      if (sortBy === 'symbol') return a.localeCompare(b) * sortDir;
      const qa = quotes[a];
      const qb = quotes[b];
      if (!qa || !qb) return 0;
      if (sortBy === 'price') return (qa.price - qb.price) * sortDir;
      return (qa.changePercent - qb.changePercent) * sortDir;
    });
  }, [watchlist, watchlistFlags, flagFilter, listFilter, sortBy, sortDir, quotes]);

  const filteredMarketItems = useMemo(() => {
    const qLower = listFilter.trim().toLowerCase();
    if (!qLower) return marketItems;
    return marketItems.filter(
      (i) =>
        i.symbol.toLowerCase().includes(qLower) ||
        i.name.toLowerCase().includes(qLower)
    );
  }, [marketItems, listFilter]);

  const toggleSort = (col: 'symbol' | 'price' | 'change') => {
    if (sortBy === col) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortBy(col);
      setSortDir(-1);
    }
  };

  const info = getSymbolInfo(symbol);
  const activeQuote = quotes[symbol];
  const tech = useMemo(() => computeTechnicalSummary(visibleCandles), [visibleCandles]);
  const seasonality = useMemo(() => calcMonthlySeasonality(visibleCandles), [visibleCandles]);
  const news = useMemo(() => getNewsForSymbol(symbol), [symbol]);

  const dayLow = activeQuote?.low ?? info.basePrice * 0.98;
  const dayHigh = activeQuote?.high ?? info.basePrice * 1.02;
  const dayPct =
    dayHigh > dayLow && activeQuote
      ? Math.max(0, Math.min(100, ((activeQuote.price - dayLow) / (dayHigh - dayLow)) * 100))
      : 50;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top Half: Watchlist */}
      <div className="flex h-[52%] min-h-[200px] flex-col border-b border-tv-border">
        <div className="flex h-[36px] shrink-0 items-center justify-between gap-1 border-b border-tv-border px-2.5">
          <select
            value={listMode}
            onChange={(e) =>
              setListMode(e.target.value as 'my' | 'us_stocks' | 'india_stocks' | 'etfs' | 'crypto')
            }
            className="max-w-[210px] cursor-pointer rounded bg-transparent py-0.5 text-[12.5px] font-semibold text-tv-text outline-none hover:bg-tv-hover"
          >
            <option value="my" className="bg-tv-bg text-tv-text">
              My Watchlist ({watchlist.length})
            </option>
            <option value="us_stocks" className="bg-tv-bg text-tv-text">
              US Stocks — Top 100
            </option>
            <option value="india_stocks" className="bg-tv-bg text-tv-text">
              India NSE — Top 100
            </option>
            <option value="etfs" className="bg-tv-bg text-tv-text">
              US ETFs — Top 100
            </option>
            <option value="crypto" className="bg-tv-bg text-tv-text">
              Crypto — Top 60 Live
            </option>
          </select>
          <div className="flex items-center gap-1">
            {loadingList && <Loader2 className="h-3.5 w-3.5 animate-spin text-tv-blue" />}
            <button
              title="Search & Add Any Global Symbol (⌘K)"
              onClick={() => setSymbolModalOpen(true)}
              className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Quick Watchlist Filter & Color Flag Filter Dots (Exact TradingView UX) */}
        <div className="flex items-center justify-between gap-1.5 border-b border-tv-border px-2.5 py-1">
          <input
            value={listFilter}
            onChange={(e) => setListFilter(e.target.value)}
            placeholder="Filter list..."
            className="w-full min-w-0 bg-transparent text-[11px] text-tv-text outline-none placeholder:text-tv-dim"
          />
          {listMode === 'my' && (
            <div className="flex shrink-0 items-center gap-1">
              {['#F23645', '#2962FF', '#089981', '#F59E0B'].map((c) => (
                <button
                  key={c}
                  title={flagFilter === c ? 'Clear flag filter' : 'Filter by flag color'}
                  onClick={() => setFlagFilter((curr) => (curr === c ? '' : c))}
                  style={{ backgroundColor: c }}
                  className={`h-2.5 w-2.5 rounded-full transition-transform ${
                    flagFilter === c
                      ? 'scale-125 ring-2 ring-white'
                      : 'opacity-45 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Column Header */}
        <div className="grid grid-cols-[1fr_76px_54px_56px] items-center border-b border-tv-border px-2.5 py-1.5 text-[11px] font-medium text-tv-muted">
          <button onClick={() => toggleSort('symbol')} className="text-left hover:text-tv-text">
            Symbol
          </button>
          <button onClick={() => toggleSort('price')} className="text-right hover:text-tv-text">
            Last
          </button>
          <span className="text-right">Chg</span>
          <button onClick={() => toggleSort('change')} className="text-right hover:text-tv-text">
            Chg%
          </button>
        </div>

        {/* Watchlist Rows */}
        <div className="flex-1 overflow-y-auto">
          {listMode !== 'my'
            ? filteredMarketItems.map((item) => {
                const isSelected = item.symbol === symbol;
                const isUp = item.changePercent >= 0;
                const dec = item.price < 2 ? 4 : 2;
                return (
                  <div
                    key={item.symbol}
                    onClick={() => selectScreenerStock(item)}
                    className={`grid cursor-pointer grid-cols-[1fr_76px_54px_56px] items-center border-b border-tv-border/40 px-2.5 py-1.5 transition-colors ${
                      isSelected ? 'bg-tv-blue/15' : 'hover:bg-tv-hover/70'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 overflow-hidden">
                      <span
                        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                        style={{
                          backgroundColor: item.exchange === 'NSE' ? '#FF9933' : '#2962FF',
                        }}
                      >
                        {(item.displaySymbol || item.symbol).slice(0, 1)}
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`truncate text-[12px] font-semibold leading-tight ${
                            isSelected ? 'text-tv-blue' : 'text-tv-text'
                          }`}
                        >
                          {item.displaySymbol || item.symbol}
                        </div>
                        <div className="truncate text-[9.5px] text-tv-muted">
                          {item.name}
                        </div>
                      </div>
                    </div>
                    <span className="text-right font-medium text-tv-text tabular-nums">
                      {formatPrice(item.price, dec)}
                    </span>
                    <span
                      className={`text-right text-[11px] tabular-nums ${
                        isUp ? 'text-tv-green' : 'text-tv-red'
                      }`}
                    >
                      {isUp ? '+' : ''}
                      {item.change.toFixed(dec > 2 ? 3 : 2)}
                    </span>
                    <span
                      className={`text-right text-[11px] font-medium tabular-nums ${
                        isUp ? 'text-tv-green' : 'text-tv-red'
                      }`}
                    >
                      {isUp ? '+' : ''}
                      {item.changePercent.toFixed(2)}%
                    </span>
                  </div>
                );
              })
            : sortedWatchlist.map((sym) => {
            const symInfo = getSymbolInfo(sym);
            const q = quotes[sym];
            const displayPrice = q?.price ?? symInfo.basePrice;
            const displayChange = q?.change ?? 0;
            const displayChangePct = q?.changePercent ?? 0;
            const isSelected = sym === symbol;
            const isUp = displayChange >= 0;
            const flagColor = watchlistFlags[sym];
            return (
              <div
                key={sym}
                onClick={() => setSymbol(sym)}
                className={`group relative grid cursor-pointer grid-cols-[1fr_76px_54px_56px] items-center border-b border-tv-border/40 px-2.5 py-1.5 transition-colors ${
                  isSelected ? 'bg-tv-blue/15' : 'hover:bg-tv-hover/70'
                }`}
              >
                <button
                  title="Toggle Flag"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleWatchlistFlag(sym);
                  }}
                  className="absolute bottom-0 left-0 top-0 w-1.5 transition-opacity hover:opacity-100"
                  style={{
                    backgroundColor: flagColor || 'transparent',
                  }}
                />
                <div className="flex items-center gap-1.5 overflow-hidden pl-1">
                  {symInfo.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={symInfo.logoUrl}
                      alt=""
                      loading="lazy"
                      className="h-4 w-4 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                      style={{ backgroundColor: symInfo.color }}
                    >
                      {(symInfo.displaySymbol || sym).slice(0, 1)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div
                      className={`truncate text-[12px] font-semibold leading-tight ${
                        isSelected ? 'text-tv-blue' : 'text-tv-text'
                      }`}
                    >
                      {symInfo.displaySymbol || sym}
                    </div>
                    {sym.includes(':') && (
                      <div className="truncate text-[9px] leading-tight text-tv-muted">
                        {symInfo.exchange}
                      </div>
                    )}
                  </div>
                </div>
                <span
                  key={`${sym}-${q?.price ?? 'na'}`}
                  className={`rounded px-0.5 text-right font-medium text-tv-text tabular-nums ${
                    q?.direction === 'up'
                      ? 'tv-flash-up'
                      : q?.direction === 'down'
                      ? 'tv-flash-down'
                      : ''
                  }`}
                >
                  {q ? formatPrice(displayPrice, symInfo.decimals) : '…'}
                </span>
                <span
                  className={`text-right text-[11px] tabular-nums ${
                    isUp ? 'text-tv-green' : 'text-tv-red'
                  }`}
                >
                  {q ? `${isUp ? '+' : ''}${displayChange.toFixed(symInfo.decimals > 2 ? 3 : 2)}` : '—'}
                </span>
                <span
                  className={`text-right text-[11px] font-medium tabular-nums ${
                    isUp ? 'text-tv-green' : 'text-tv-red'
                  }`}
                >
                  {q ? `${isUp ? '+' : ''}${displayChangePct.toFixed(2)}%` : '—'}
                </span>

                <button
                  title="Remove from watchlist"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFromWatchlist(sym);
                  }}
                  className={`absolute right-1 hidden rounded bg-tv-surface2 p-0.5 text-tv-muted hover:text-tv-red group-hover:flex ${
                    isSelected ? 'touch-reveal-flex' : ''
                  }`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Half: Symbol Details, Technicals Gauge, & News */}
      <div className="flex flex-1 flex-col overflow-y-auto p-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            {info.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={info.logoUrl}
                alt=""
                className="h-8 w-8 shrink-0 rounded-full bg-tv-surface2 object-cover"
              />
            ) : (
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                style={{ backgroundColor: info.color }}
              >
                {(info.displaySymbol || info.symbol).slice(0, 2)}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold text-tv-text">
                  {info.displaySymbol || info.symbol}
                </span>
                <span className="shrink-0 rounded bg-tv-hover px-1 py-0.5 text-[10px] font-medium text-tv-muted">
                  {info.exchange}
                </span>
              </div>
              <div className="max-w-[190px] truncate text-[11px] text-tv-muted">
                {info.name}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              title={`Open ${info.symbol} Options Chain (Alt+O)`}
              onClick={() => {
                setRightPanelTab('options');
                setRightPanelOpen(true);
              }}
              className="rounded-full bg-tv-blue/15 px-2 py-0.5 text-[10px] font-semibold text-tv-blue transition-colors hover:bg-tv-blue hover:text-white"
            >
              Options
            </button>
            <span className="flex items-center gap-1 rounded-full bg-tv-green/15 px-1.5 py-0.5 text-[10px] font-semibold text-tv-green">
              <span className="h-1.5 w-1.5 rounded-full bg-tv-green" />
              Open
            </span>
          </div>
        </div>

        {activeQuote && (
          <div className="mt-2.5 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold tracking-tight text-tv-text">
              {formatPrice(activeQuote.price, info.decimals)}
            </span>
            <span
              className={`text-xs font-semibold ${
                activeQuote.change >= 0 ? 'text-tv-green' : 'text-tv-red'
              }`}
            >
              {activeQuote.change >= 0 ? '+' : ''}
              {formatPrice(activeQuote.change, info.decimals)} (
              {activeQuote.changePercent >= 0 ? '+' : ''}
              {activeQuote.changePercent.toFixed(2)}%)
            </span>
          </div>
        )}

        <div className="mt-3 flex gap-1 border-b border-tv-border pb-1.5 text-[11px]">
          {(['overview', 'technicals', 'news'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setDetailTab(t)}
              className={`rounded px-2 py-1 font-medium capitalize transition-colors ${
                detailTab === t
                  ? 'bg-tv-blue/15 text-tv-blue'
                  : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {detailTab === 'overview' && (
          <div className="mt-2.5 space-y-3">
            <div>
              <div className="mb-1 flex justify-between text-[11px] text-tv-muted tabular-nums">
                <span>Day&apos;s Range</span>
                <span>
                  {formatPrice(dayLow, info.decimals)} – {formatPrice(dayHigh, info.decimals)}
                </span>
              </div>
              <div className="relative h-1.5 w-full rounded-full bg-tv-border">
                <div
                  className="h-full rounded-full bg-tv-blue"
                  style={{ width: `${dayPct}%` }}
                />
                <div
                  className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-tv-bg bg-tv-blue"
                  style={{ left: `${dayPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
              <div className="flex justify-between border-b border-tv-border/40 pb-1">
                <span className="text-tv-muted">Volume</span>
                <span className="font-medium text-tv-text tabular-nums">
                  {formatVolume(activeQuote?.volume ?? info.avgVolume)}
                </span>
              </div>
              <div className="flex justify-between border-b border-tv-border/40 pb-1">
                <span className="text-tv-muted">Avg Vol</span>
                <span className="font-medium text-tv-text tabular-nums">
                  {formatVolume(info.avgVolume)}
                </span>
              </div>
              <div className="flex justify-between border-b border-tv-border/40 pb-1">
                <span className="text-tv-muted">Mkt Cap</span>
                <span className="font-medium text-tv-text">{info.marketCap}</span>
              </div>
              <div className="flex justify-between border-b border-tv-border/40 pb-1">
                <span className="text-tv-muted">Sector</span>
                <span className="max-w-[85px] truncate font-medium text-tv-text">
                  {info.sector}
                </span>
              </div>
            </div>

            <TechnicalsGauge
              score={tech.score}
              label={tech.label}
              buyCount={tech.buyCount}
              neutralCount={tech.neutralCount}
              sellCount={tech.sellCount}
            />
          </div>
        )}

        {detailTab === 'technicals' && (
          <div className="mt-2.5 space-y-3">
            <TechnicalsGauge
              score={tech.score}
              label={tech.label}
              buyCount={tech.buyCount}
              neutralCount={tech.neutralCount}
              sellCount={tech.sellCount}
            />
            <div className="space-y-1.5 rounded border border-tv-border bg-tv-surface2 p-2.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-tv-muted">RSI (14)</span>
                <span className="font-semibold text-tv-text tabular-nums">
                  {tech.rsi.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-tv-muted">MACD Hist</span>
                <span
                  className={`font-semibold tabular-nums ${
                    tech.macdHist >= 0 ? 'text-tv-green' : 'text-tv-red'
                  }`}
                >
                  {tech.macdHist >= 0 ? '+' : ''}
                  {tech.macdHist.toFixed(3)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-tv-muted">Oscillator Signal</span>
                <span className="font-semibold text-tv-blue">{tech.label}</span>
              </div>
            </div>

            {/* TradingView Premium: Monthly Seasonality Heatmap */}
            <div className="rounded border border-tv-border bg-tv-surface2/60 p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-tv-text">Seasonality (Monthly Avg %)</span>
                <span className="rounded bg-tv-blue/15 px-1 text-[9px] font-bold text-tv-blue">
                  PRO
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 text-center text-[10px] tabular-nums">
                {seasonality.map((m) => (
                  <div
                    key={m.month}
                    className={`rounded py-1 ${
                      m.count === 0
                        ? 'bg-tv-bg/60 text-tv-dim'
                        : m.avgReturn >= 0
                        ? 'bg-tv-green/20 text-tv-green'
                        : 'bg-tv-red/20 text-tv-red'
                    }`}
                  >
                    <div className="font-semibold">{m.month}</div>
                    <div>
                      {m.count === 0
                        ? '—'
                        : `${m.avgReturn >= 0 ? '+' : ''}${m.avgReturn.toFixed(1)}%`}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {detailTab === 'news' && (
          <div className="mt-2 space-y-2">
            {news.map((item) => (
              <div
                key={item.id}
                className="cursor-pointer rounded border border-tv-border/60 p-2 transition-colors hover:bg-tv-hover/60"
              >
                <div className="mb-0.5 flex items-center justify-between text-[10px] text-tv-muted">
                  <span className="font-semibold text-tv-blue">{item.source}</span>
                  <span>{item.timeAgo}</span>
                </div>
                <p className="text-[11.5px] leading-snug text-tv-text">
                  {item.headline}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TechnicalsGauge({
  score,
  label,
  buyCount,
  neutralCount,
  sellCount,
}: {
  score: number;
  label: string;
  buyCount: number;
  neutralCount: number;
  sellCount: number;
}) {
  const angle = Math.max(-80, Math.min(80, score * 80));
  const labelColor =
    score >= 0.15 ? '#2962FF' : score <= -0.15 ? '#F23645' : '#787B86';

  return (
    <div className="rounded border border-tv-border/60 bg-tv-surface2/50 p-2.5">
      <div className="mb-1 text-[11px] font-semibold text-tv-text">Technicals</div>
      <div className="flex flex-col items-center">
        <svg viewBox="0 0 200 108" className="h-[88px] w-[176px]">
          <path
            d="M 20 95 A 80 80 0 0 1 65 23"
            fill="none"
            stroke="#F23645"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.85"
          />
          <path
            d="M 71 20 A 80 80 0 0 1 129 20"
            fill="none"
            stroke="#787B86"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.65"
          />
          <path
            d="M 135 23 A 80 80 0 0 1 180 95"
            fill="none"
            stroke="#2962FF"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.9"
          />
          <g transform={`translate(100, 95) rotate(${angle})`}>
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="-64"
              stroke={labelColor}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="0" cy="0" r="5" fill={labelColor} />
          </g>
          <text x="12" y="106" fontSize="9" fill="#F23645" fontWeight="600">
            Sell
          </text>
          <text x="84" y="12" fontSize="9" fill="#787B86" fontWeight="600">
            Neutral
          </text>
          <text x="168" y="106" fontSize="9" fill="#2962FF" fontWeight="600">
            Buy
          </text>
        </svg>

        <div className="mt-0.5 text-sm font-bold" style={{ color: labelColor }}>
          {label}
        </div>
        <div className="mt-1.5 flex w-full justify-around text-[11px] tabular-nums">
          <div className="flex flex-col items-center">
            <span className="font-bold text-tv-red">{sellCount}</span>
            <span className="text-[10px] text-tv-muted">Sell</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="font-bold text-tv-muted">{neutralCount}</span>
            <span className="text-[10px] text-tv-muted">Neutral</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="font-bold text-tv-blue">{buyCount}</span>
            <span className="text-[10px] text-tv-muted">Buy</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function AlertsPanelView() {
  const { alerts, openAlertModalAtPrice, deleteAlert, toggleAlertActive } = useTrading();

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[36px] items-center justify-between border-b border-tv-border px-3">
        <span className="text-[13px] font-semibold text-tv-text">Alerts</span>
        <button
          onClick={() => openAlertModalAtPrice()}
          className="flex items-center gap-1 rounded bg-tv-blue px-2 py-1 text-[11px] font-medium text-white hover:bg-tv-blueHover"
        >
          <Plus className="h-3 w-3" />
          New Alert
        </button>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-2">
        {alerts.length === 0 && (
          <div className="py-12 text-center text-tv-muted">
            <Bell className="mx-auto mb-2 h-6 w-6 opacity-40" />
            No price alerts set yet.
          </div>
        )}
        {alerts.map((al) => (
          <div
            key={al.id}
            className="rounded border border-tv-border bg-tv-surface2/60 p-2.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    al.triggered
                      ? 'bg-amber-400'
                      : al.active
                      ? 'bg-tv-green'
                      : 'bg-tv-muted'
                  }`}
                />
                <span className="font-bold text-tv-text">{al.symbol}</span>
                <span className="rounded bg-tv-hover px-1.5 py-0.5 text-[10px] text-tv-muted">
                  {al.triggered ? 'Triggered' : al.active ? 'Active' : 'Paused'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => toggleAlertActive(al.id)}
                  title={al.active ? 'Pause' : 'Resume'}
                  className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
                >
                  {al.active ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                <button
                  onClick={() => deleteAlert(al.id)}
                  title="Delete Alert"
                  className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-red"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
            <div className="mt-1 text-[11px] font-medium text-tv-text">{al.name}</div>
            <div className="mt-0.5 text-[11px] text-tv-muted tabular-nums">
              {al.condition.replace('_', ' ')} @{' '}
              <span className="font-semibold text-amber-400">{al.price}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DataWindowView() {
  const { symbol, crosshair, visibleCandles, indicators, resolvedTimezone } = useTrading();
  const info = getSymbolInfo(symbol);
  const candle = crosshair.candle ?? visibleCandles[visibleCandles.length - 1];
  const change = candle ? candle.close - candle.open : 0;
  const pct = candle && candle.open ? (change / candle.open) * 100 : 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[36px] items-center justify-between border-b border-tv-border px-3">
        <span className="text-[13px] font-semibold text-tv-text">Data Window</span>
        <span className="text-[11px] text-tv-muted">{symbol}</span>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3 tabular-nums">
        {candle && (
          <>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-tv-muted">
              {symbol} · {info.exchange}
            </div>
            <Row
              label={`Date / Time (${getTimezoneOffsetLabel(resolvedTimezone)})`}
              value={formatDateTimeInTimezone(candle.time, resolvedTimezone, true)}
            />
            <Row label="Open" value={formatPrice(candle.open, info.decimals)} />
            <Row label="High" value={formatPrice(candle.high, info.decimals)} />
            <Row label="Low" value={formatPrice(candle.low, info.decimals)} />
            <Row label="Close" value={formatPrice(candle.close, info.decimals)} />
            <Row
              label="Change"
              value={`${change >= 0 ? '+' : ''}${formatPrice(change, info.decimals)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`}
              valueClass={change >= 0 ? 'text-tv-green' : 'text-tv-red'}
            />
            <Row label="Volume" value={formatVolume(candle.volume)} />
          </>
        )}

        {indicators.length > 0 && (
          <>
            <div className="mt-4 border-t border-tv-border pt-2 text-[11px] font-semibold uppercase tracking-wider text-tv-muted">
              Active Indicators
            </div>
            {indicators.map((ind) => {
              const val = crosshair.indicatorValues[ind.id]?.value;
              return (
                <Row
                  key={ind.id}
                  label={ind.name}
                  value={val != null ? formatPrice(val, info.decimals) : '—'}
                  colorDot={ind.color}
                />
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  valueClass,
  colorDot,
}: {
  label: string;
  value: string;
  valueClass?: string;
  colorDot?: string;
}) {
  return (
    <div className="flex items-center justify-between border-b border-tv-border/40 py-1 text-[11.5px]">
      <span className="flex items-center gap-1.5 text-tv-muted">
        {colorDot && (
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorDot }} />
        )}
        {label}
      </span>
      <span className={`font-medium ${valueClass ?? 'text-tv-text'}`}>{value}</span>
    </div>
  );
}

function HotlistsView() {
  const { setSymbol } = useTrading();
  const [market, setMarket] = useState<'us_stocks' | 'india_stocks' | 'crypto'>('us_stocks');
  const [mode, setMode] = useState<'gainers' | 'losers' | 'volume'>('gainers');
  const [items, setItems] = useState<ScreenerItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/screener?market=${market}&sort=${mode}&limit=50`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        setLoading(false);
        if (Array.isArray(json.rows)) setItems(json.rows);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [market, mode]);

  const handleOpen = (item: ScreenerItem) => {
    registerCustomSymbol({
      symbol: item.symbol,
      name: item.name,
      exchange: item.exchange,
      category: item.category,
      basePrice: item.price,
      decimals: item.price < 2 ? 4 : 2,
      volatility: 0.015,
      avgVolume: item.volume,
      marketCap: item.marketCap ? formatVolume(item.marketCap) : '—',
      sector: item.sector,
      color: item.exchange === 'NSE' ? '#FF9933' : '#2962FF',
      tvSymbol: item.tvSymbol,
      cnbcSymbol: item.cnbcSymbol,
      binanceSymbol: item.binanceSymbol,
      yahooSymbol: item.symbol,
    });
    setSymbol(item.symbol);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[36px] items-center justify-between border-b border-tv-border px-3">
        <span className="text-[13px] font-semibold text-tv-text">Hotlists</span>
        <select
          value={market}
          onChange={(e) => setMarket(e.target.value as 'us_stocks' | 'india_stocks' | 'crypto')}
          className="rounded border border-tv-border bg-tv-bg px-1.5 py-0.5 text-[11px] text-tv-text outline-none"
        >
          <option value="us_stocks">US Market</option>
          <option value="india_stocks">India NSE</option>
          <option value="crypto">Crypto</option>
        </select>
      </div>
      <div className="flex gap-1 border-b border-tv-border p-2">
        {(
          [
            { id: 'gainers', label: 'Top Gainers' },
            { id: 'losers', label: 'Top Losers' },
            { id: 'volume', label: 'Most Active' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setMode(tab.id)}
            className={`flex-1 rounded py-1 text-[11px] font-medium ${
              mode === tab.id
                ? 'bg-tv-blue text-white'
                : 'bg-tv-surface2 text-tv-muted hover:text-tv-text'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto">
        {loading && items.length === 0 && (
          <div className="flex items-center justify-center gap-2 py-10 text-tv-muted">
            <Loader2 className="h-4 w-4 animate-spin text-tv-blue" />
            Loading live movers...
          </div>
        )}
        {items.map((item) => (
          <div
            key={item.symbol}
            onClick={() => handleOpen(item)}
            className="flex cursor-pointer items-center justify-between border-b border-tv-border/40 px-3 py-2 hover:bg-tv-hover"
          >
            <div className="min-w-0 pr-2">
              <div className="truncate font-semibold text-tv-text">
                {item.displaySymbol || item.symbol}
              </div>
              <div className="truncate text-[10px] text-tv-muted">
                {item.name} · {item.exchange}
              </div>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <div className="font-medium text-tv-text">
                {formatPrice(item.price, item.price < 2 ? 4 : 2)}
              </div>
              <div
                className={`text-[11px] font-semibold ${
                  item.changePercent >= 0 ? 'text-tv-green' : 'text-tv-red'
                }`}
              >
                {item.changePercent >= 0 ? '+' : ''}
                {item.changePercent.toFixed(2)}%
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function OrderPanelView() {
  const { symbol, quotes, placeOrder, cashBalance } = useTrading();
  const info = getSymbolInfo(symbol);
  const quote = quotes[symbol];
  const livePrice = quote?.price ?? info.basePrice;

  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [orderType, setOrderType] = useState<'market' | 'limit' | 'stop'>('market');
  const [qty, setQty] = useState<string>(livePrice > 1000 ? '0.25' : '10');
  const [limitPrice, setLimitPrice] = useState<string>(livePrice.toFixed(info.decimals));
  const [useTP, setUseTP] = useState(false);
  const [useSL, setUseSL] = useState(false);
  const [tpPrice, setTpPrice] = useState<string>(
    (livePrice * 1.04).toFixed(info.decimals)
  );
  const [slPrice, setSlPrice] = useState<string>(
    (livePrice * 0.98).toFixed(info.decimals)
  );

  const parsedQty = Math.max(0, parseFloat(qty) || 0);
  const execPrice =
    orderType === 'market'
      ? side === 'buy'
        ? quote?.ask ?? livePrice
        : quote?.bid ?? livePrice
      : parseFloat(limitPrice) || livePrice;
  const orderValue = parsedQty * execPrice;

  const handleSubmit = () => {
    if (parsedQty <= 0) return;
    placeOrder({
      symbol,
      side,
      type: orderType,
      qty: parsedQty,
      price: orderType === 'market' ? undefined : execPrice,
      takeProfit: useTP ? parseFloat(tpPrice) || undefined : undefined,
      stopLoss: useSL ? parseFloat(slPrice) || undefined : undefined,
    });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[36px] items-center justify-between border-b border-tv-border px-3">
        <span className="text-[13px] font-semibold text-tv-text">Order Panel</span>
        <span className="rounded bg-tv-blue/15 px-1.5 py-0.5 text-[10px] font-semibold text-tv-blue">
          Paper Trading
        </span>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-tv-text">{symbol}</span>
          <span className="text-xs text-tv-muted tabular-nums">
            Avail: ${cashBalance.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => setSide('sell')}
            className={`rounded border py-2 text-center transition-colors ${
              side === 'sell'
                ? 'border-tv-red bg-tv-red font-bold text-white'
                : 'border-tv-border bg-tv-surface2 text-tv-muted hover:text-tv-text'
            }`}
          >
            <div className="text-[10px] uppercase opacity-80">Sell</div>
            <div className="text-xs font-bold tabular-nums">
              {formatPrice(quote?.bid ?? livePrice, info.decimals)}
            </div>
          </button>
          <button
            onClick={() => setSide('buy')}
            className={`rounded border py-2 text-center transition-colors ${
              side === 'buy'
                ? 'border-tv-blue bg-tv-blue font-bold text-white'
                : 'border-tv-border bg-tv-surface2 text-tv-muted hover:text-tv-text'
            }`}
          >
            <div className="text-[10px] uppercase opacity-80">Buy</div>
            <div className="text-xs font-bold tabular-nums">
              {formatPrice(quote?.ask ?? livePrice, info.decimals)}
            </div>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded bg-tv-surface2 p-0.5">
          {(['market', 'limit', 'stop'] as const).map((t) => (
            <button
              key={t}
              onClick={() => {
                setOrderType(t);
                setLimitPrice(livePrice.toFixed(info.decimals));
              }}
              className={`rounded py-1 text-[11px] font-medium capitalize ${
                orderType === t
                  ? 'bg-tv-bg text-tv-text shadow'
                  : 'text-tv-muted hover:text-tv-text'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {orderType !== 'market' && (
          <div>
            <label className="mb-1 block text-[11px] text-tv-muted">
              {orderType === 'limit' ? 'Limit Price' : 'Stop Price'}
            </label>
            <input
              type="number"
              step="any"
              value={limitPrice}
              onChange={(e) => setLimitPrice(e.target.value)}
              className="w-full rounded border border-tv-border bg-tv-bg px-2.5 py-1.5 text-xs text-tv-text tabular-nums outline-none focus:border-tv-blue"
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-[11px] text-tv-muted">Units (Qty)</label>
          <input
            type="number"
            step="any"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="w-full rounded border border-tv-border bg-tv-bg px-2.5 py-1.5 text-xs text-tv-text tabular-nums outline-none focus:border-tv-blue"
          />
          <div className="mt-1.5 grid grid-cols-4 gap-1">
            {['0.1', '0.5', '1', '10'].map((preset) => (
              <button
                key={preset}
                onClick={() => setQty(preset)}
                className="rounded border border-tv-border bg-tv-surface2 py-0.5 text-[10.5px] text-tv-muted hover:bg-tv-hover hover:text-tv-text"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-tv-border pt-2.5">
          <label className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 text-tv-text">
              <input
                type="checkbox"
                checked={useTP}
                onChange={(e) => {
                  setUseTP(e.target.checked);
                  setTpPrice(
                    (livePrice * (side === 'buy' ? 1.04 : 0.96)).toFixed(info.decimals)
                  );
                }}
              />
              Take Profit
            </span>
            {useTP && (
              <input
                type="number"
                step="any"
                value={tpPrice}
                onChange={(e) => setTpPrice(e.target.value)}
                className="w-28 rounded border border-tv-green/60 bg-tv-bg px-2 py-0.5 text-right text-[11px] text-tv-text tabular-nums outline-none"
              />
            )}
          </label>

          <label className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 text-tv-text">
              <input
                type="checkbox"
                checked={useSL}
                onChange={(e) => {
                  setUseSL(e.target.checked);
                  setSlPrice(
                    (livePrice * (side === 'buy' ? 0.98 : 1.02)).toFixed(info.decimals)
                  );
                }}
              />
              Stop Loss
            </span>
            {useSL && (
              <input
                type="number"
                step="any"
                value={slPrice}
                onChange={(e) => setSlPrice(e.target.value)}
                className="w-28 rounded border border-tv-red/60 bg-tv-bg px-2 py-0.5 text-right text-[11px] text-tv-text tabular-nums outline-none"
              />
            )}
          </label>
        </div>

        <div className="space-y-1 rounded bg-tv-surface2 p-2.5 text-[11px] tabular-nums">
          <div className="flex justify-between">
            <span className="text-tv-muted">Est. Value</span>
            <span className="font-semibold text-tv-text">
              ${orderValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-tv-muted">Commission</span>
            <span className="text-tv-green">$0.00 (Paper)</span>
          </div>
        </div>

        <button
          onClick={handleSubmit}
          className={`w-full rounded py-2.5 text-xs font-bold text-white transition-colors ${
            side === 'buy'
              ? 'bg-tv-blue hover:bg-tv-blueHover'
              : 'bg-tv-red hover:bg-red-600'
          }`}
        >
          {side === 'buy' ? 'Buy' : 'Sell'} {parsedQty} {symbol} @{' '}
          {orderType === 'market' ? 'MKT' : formatPrice(execPrice, info.decimals)}
        </button>
      </div>
    </div>
  );
}

function ObjectTreeView() {
  const {
    symbol,
    indicators,
    toggleIndicatorVisibility,
    removeIndicator,
    drawings,
    selectedDrawingId,
    setSelectedDrawingId,
    updateDrawing,
    deleteDrawing,
  } = useTrading();

  const symDrawings = drawings.filter((d) => d.symbol === symbol);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[36px] items-center justify-between border-b border-tv-border px-3">
        <span className="text-[13px] font-semibold text-tv-text">Object Tree</span>
        <span className="text-[11px] text-tv-muted">
          {indicators.length + symDrawings.length} objects
        </span>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-2">
        <div>
          <div className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
            Indicators ({indicators.length})
          </div>
          {indicators.map((ind) => (
            <div
              key={ind.id}
              className="flex items-center justify-between rounded px-2 py-1.5 hover:bg-tv-hover"
            >
              <span className="flex items-center gap-2 text-tv-text">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ind.color }} />
                {ind.name}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => toggleIndicatorVisibility(ind.id)}
                  className="p-0.5 text-tv-muted hover:text-tv-text"
                >
                  {ind.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  onClick={() => removeIndicator(ind.id)}
                  className="p-0.5 text-tv-muted hover:text-tv-red"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div>
          <div className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
            Drawings on {symbol} ({symDrawings.length})
          </div>
          {symDrawings.length === 0 && (
            <div className="px-2 py-3 text-[11px] text-tv-muted">
              Use the left toolbar to draw trendlines, Fibonacci levels, boxes, or positions.
            </div>
          )}
          {symDrawings.map((d) => (
            <div
              key={d.id}
              onClick={() => setSelectedDrawingId(d.id)}
              className={`flex cursor-pointer items-center justify-between rounded px-2 py-1.5 ${
                selectedDrawingId === d.id ? 'bg-tv-blue/15 text-tv-blue' : 'hover:bg-tv-hover'
              }`}
            >
              <span className="flex items-center gap-2 capitalize">
                <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: d.color }} />
                {d.type.replace('_', ' ')}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    updateDrawing(d.id, { visible: !d.visible });
                  }}
                  className="p-0.5 text-tv-muted hover:text-tv-text"
                >
                  {d.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    updateDrawing(d.id, { locked: !d.locked });
                  }}
                  className="p-0.5 text-tv-muted hover:text-tv-text"
                >
                  {d.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteDrawing(d.id);
                  }}
                  className="p-0.5 text-tv-muted hover:text-tv-red"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
