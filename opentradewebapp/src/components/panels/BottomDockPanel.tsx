'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useTrading } from '@/lib/store';
import { BottomPanelTab } from '@/types/trading';
import { formatPrice, formatVolume, registerCustomSymbol, SYMBOL_MAP } from '@/lib/symbols';
import { STRATEGY_PRESETS, StrategyPresetId } from '@/lib/indicators';
import { PINE_TEMPLATES } from '@/lib/pinescript';
import { formatDateOnlyInTimezone } from '@/lib/timezone';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  FilePlus2,
  Filter,
  LayoutGrid,
  LineChart,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RotateCcw,
  Save,
  Wallet,
  X,
} from 'lucide-react';
import { MarketHeatmapView } from './MarketHeatmapView';

const BOTTOM_TABS: { id: BottomPanelTab; label: string; icon: React.ReactNode }[] = [
  { id: 'screener', label: 'Market Screener', icon: <Filter className="h-3.5 w-3.5" /> },
  { id: 'heatmap', label: 'Market Heatmap', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
  { id: 'pine_editor', label: 'Pine Editor', icon: <Code2 className="h-3.5 w-3.5" /> },
  { id: 'strategy_tester', label: 'Strategy Tester', icon: <LineChart className="h-3.5 w-3.5" /> },
  { id: 'trading_panel', label: 'Trading Panel', icon: <Wallet className="h-3.5 w-3.5" /> },
];

export function BottomDockPanel() {
  const {
    bottomPanelOpen,
    setBottomPanelOpen,
    bottomPanelMaximized,
    setBottomPanelMaximized,
    bottomPanelTab,
    setBottomPanelTab,
    positions,
  } = useTrading();
  const [dockHeight, setDockHeight] = useState(276);

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = dockHeight;
    const onMove = (ev: PointerEvent) => {
      const delta = startY - ev.clientY;
      setDockHeight(Math.max(170, Math.min(window.innerHeight * 0.72, startH + delta)));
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

  const handleTabClick = (tab: BottomPanelTab) => {
    if (bottomPanelOpen && bottomPanelTab === tab) {
      setBottomPanelOpen(false);
    } else {
      setBottomPanelTab(tab);
      setBottomPanelOpen(true);
    }
  };

  return (
    <div
      style={
        !bottomPanelOpen
          ? { height: 34 }
          : bottomPanelMaximized
          ? { height: '62vh' }
          : { height: dockHeight }
      }
      className="relative flex w-full shrink-0 flex-col border-t border-tv-border bg-tv-surface"
    >
      {/* Top Drag Resize Handle (wide invisible touch hit area) */}
      {bottomPanelOpen && !bottomPanelMaximized && (
        <div
          onPointerDown={startResize}
          title="Drag to resize bottom panel"
          className="absolute -top-1.5 left-0 right-0 z-20 flex h-3 cursor-row-resize touch-none items-center"
        >
          <div className="h-[2px] w-full bg-transparent transition-colors hover:bg-tv-blue" />
        </div>
      )}
      {/* Tab Bar */}
      <div className="flex h-[36px] shrink-0 items-center justify-between border-b border-tv-border px-2">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
          {BOTTOM_TABS.map((t) => {
            const active = bottomPanelOpen && bottomPanelTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => handleTabClick(t.id)}
                className={`flex h-[28px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-tv-blue/15 text-tv-blue font-semibold'
                    : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.id === 'trading_panel' && positions.length > 0 && (
                  <span className="rounded-full bg-tv-blue px-1.5 text-[10px] font-bold text-white">
                    {positions.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          {bottomPanelOpen && (
            <button
              title={bottomPanelMaximized ? 'Restore Height' : 'Maximize Panel'}
              onClick={() => setBottomPanelMaximized(!bottomPanelMaximized)}
              className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
            >
              {bottomPanelMaximized ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            title={bottomPanelOpen ? 'Collapse Panel' : 'Expand Panel'}
            onClick={() => setBottomPanelOpen(!bottomPanelOpen)}
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            {bottomPanelOpen ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {bottomPanelOpen && (
        <div className="flex-1 min-h-0 overflow-hidden">
          {bottomPanelTab === 'screener' && <MarketScreenerView />}
          {bottomPanelTab === 'heatmap' && <MarketHeatmapView />}
          {bottomPanelTab === 'pine_editor' && <PineEditorView />}
          {bottomPanelTab === 'strategy_tester' && <StrategyTesterView />}
          {bottomPanelTab === 'trading_panel' && <TradingPanelView />}
        </div>
      )}
    </div>
  );
}

interface LiveScreenerRow {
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
  peRatio: number | null;
  sector: string;
  rating: string;
  currency: string;
}

function MarketScreenerView() {
  const { setSymbol, symbol, addToWatchlist } = useTrading();
  const [market, setMarket] = useState<'us_stocks' | 'india_stocks' | 'etfs' | 'crypto'>('us_stocks');
  const [sort, setSort] = useState<'market_cap' | 'gainers' | 'losers' | 'volume'>('market_cap');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<LiveScreenerRow[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        market,
        sort,
        limit: '150',
      });
      if (query.trim()) params.set('q', query.trim());
      fetch(`/api/screener?${params.toString()}`)
        .then((r) => r.json())
        .then((json) => {
          if (cancelled) return;
          setLoading(false);
          if (Array.isArray(json.rows)) setRows(json.rows);
          if (typeof json.totalCount === 'number') setTotalCount(json.totalCount);
        })
        .catch(() => {
          if (!cancelled) setLoading(false);
        });
    }, query ? 220 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [market, sort, query]);

  const registerAndOpen = (row: LiveScreenerRow, openChart = true) => {
    registerCustomSymbol({
      symbol: row.symbol,
      name: row.name,
      exchange: row.exchange,
      category: row.category,
      basePrice: row.price,
      decimals: row.price < 2 ? 4 : 2,
      volatility: 0.015,
      avgVolume: row.volume,
      marketCap: row.marketCap
        ? `${row.currency === 'INR' ? '₹' : '$'}${formatVolume(row.marketCap)}`
        : '—',
      sector: row.sector,
      color: row.exchange === 'NSE' ? '#FF9933' : '#2962FF',
      tvSymbol: row.tvSymbol,
      cnbcSymbol: row.cnbcSymbol,
      binanceSymbol: row.binanceSymbol,
      yahooSymbol: row.symbol,
    });
    if (openChart) setSymbol(row.symbol);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tv-border px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'us_stocks', label: 'US Stocks' },
              { id: 'india_stocks', label: 'India NSE' },
              { id: 'etfs', label: 'US ETFs' },
              { id: 'crypto', label: 'Crypto' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => setMarket(m.id)}
              className={`rounded px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                market === m.id
                  ? 'bg-tv-blue text-white'
                  : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
              }`}
            >
              {m.label}
            </button>
          ))}

          <div className="mx-1 h-4 w-px bg-tv-border" />

          {(
            [
              { id: 'market_cap', label: 'Top Mkt Cap' },
              { id: 'gainers', label: 'Top Gainers' },
              { id: 'losers', label: 'Top Losers' },
              { id: 'volume', label: 'Most Active' },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              onClick={() => setSort(s.id)}
              className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                sort === s.id
                  ? 'bg-tv-blue/15 text-tv-blue'
                  : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden text-[11px] text-tv-muted lg:inline tabular-nums">
            Showing {rows.length} of {totalCount.toLocaleString()} live tickers
          </span>
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-tv-blue" />}
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any stock..."
            className="w-44 rounded border border-tv-border bg-tv-bg px-2 py-0.5 text-xs text-tv-text outline-none focus:border-tv-blue"
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-xs tabular-nums">
          <thead className="sticky top-0 bg-tv-surface2 text-[11px] text-tv-muted">
            <tr>
              <th className="px-3 py-1.5 font-medium">Ticker</th>
              <th className="px-3 py-1.5 font-medium text-right">Price</th>
              <th className="px-3 py-1.5 font-medium text-right">Chg %</th>
              <th className="px-3 py-1.5 font-medium text-right">Volume</th>
              <th className="px-3 py-1.5 font-medium text-right">Market Cap</th>
              <th className="px-3 py-1.5 font-medium text-right">P/E</th>
              <th className="px-3 py-1.5 font-medium">Sector</th>
              <th className="px-3 py-1.5 font-medium text-right">Tech Rating</th>
              <th className="px-2 py-1.5 font-medium text-right">+</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isUp = row.changePercent >= 0;
              const dec = row.price < 2 ? 4 : 2;
              const currPrefix = row.currency === 'INR' ? '₹' : '$';
              return (
                <tr
                  key={row.symbol}
                  onClick={() => registerAndOpen(row, true)}
                  className={`cursor-pointer border-b border-tv-border/40 hover:bg-tv-hover/70 ${
                    symbol === row.symbol ? 'bg-tv-blue/10' : ''
                  }`}
                >
                  <td className="px-3 py-1.5">
                    <span className="font-bold text-tv-text">
                      {row.displaySymbol || row.symbol}
                    </span>
                    <span className="ml-1.5 rounded bg-tv-surface2 px-1 py-0.5 text-[9.5px] text-tv-muted">
                      {row.exchange}
                    </span>
                    <span className="ml-2 text-[11px] text-tv-muted">{row.name}</span>
                  </td>
                  <td className="px-3 py-1.5 text-right font-medium text-tv-text">
                    {currPrefix}
                    {formatPrice(row.price, dec)}
                  </td>
                  <td
                    className={`px-3 py-1.5 text-right font-semibold ${
                      isUp ? 'text-tv-green' : 'text-tv-red'
                    }`}
                  >
                    {isUp ? '+' : ''}
                    {row.changePercent.toFixed(2)}%
                  </td>
                  <td className="px-3 py-1.5 text-right text-tv-muted">
                    {formatVolume(row.volume)}
                  </td>
                  <td className="px-3 py-1.5 text-right text-tv-text">
                    {row.marketCap ? `${currPrefix}${formatVolume(row.marketCap)}` : '—'}
                  </td>
                  <td className="px-3 py-1.5 text-right text-tv-muted">
                    {row.peRatio ? row.peRatio.toFixed(1) : '—'}
                  </td>
                  <td className="px-3 py-1.5 text-tv-muted">{row.sector}</td>
                  <td className="px-3 py-1.5 text-right">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${
                        row.rating.includes('Buy')
                          ? 'bg-tv-blue/15 text-tv-blue'
                          : row.rating.includes('Sell')
                          ? 'bg-tv-red/15 text-tv-red'
                          : 'bg-tv-hover text-tv-muted'
                      }`}
                    >
                      {row.rating}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    <button
                      title="Add to My Watchlist"
                      onClick={(e) => {
                        e.stopPropagation();
                        registerAndOpen(row, false);
                        addToWatchlist(row.symbol);
                      }}
                      className="rounded p-1 text-tv-muted hover:bg-tv-blue hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PineEditorView() {
  const {
    activeStrategyId,
    setActiveStrategyId,
    pineCode,
    setPineCode,
    activeScriptId,
    setActiveScriptId,
    savedScripts,
    pineCompileResult,
    savePineScript,
    applyPineScriptToChart,
    showStrategyMarkers,
    setShowStrategyMarkers,
  } = useTrading();

  const lines = pineCode.split('\n');
  const errorLine = !pineCompileResult.ok ? pineCompileResult.error?.line ?? null : null;
  const isStrategy = pineCompileResult.ok && pineCompileResult.meta.kind === 'strategy';
  const versionTag = pineCompileResult.ok ? `v${pineCompileResult.meta.version}` : 'v6';

  const currentSelectValue = activeScriptId
    ? `saved:${activeScriptId}`
    : `strat:${activeStrategyId}`;

  const handleSelectChange = (val: string) => {
    if (val.startsWith('saved:')) {
      const id = val.slice(6);
      const found = savedScripts.find((s) => s.id === id);
      if (found) {
        setActiveScriptId(found.id);
        setPineCode(found.code);
      }
    } else if (val.startsWith('tmpl:')) {
      const key = val.slice(5) as keyof typeof PINE_TEMPLATES;
      if (PINE_TEMPLATES[key]) {
        setActiveScriptId(null);
        setPineCode(PINE_TEMPLATES[key]);
      }
    } else if (val.startsWith('strat:')) {
      const id = val.slice(6) as StrategyPresetId;
      if (STRATEGY_PRESETS[id]) {
        setActiveStrategyId(id);
      }
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tv-border bg-tv-surface2 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-tv-text">OpenScript</span>
          <span className="rounded bg-tv-blue/15 px-1.5 py-0.5 text-[10px] font-bold text-tv-blue">
            Pine {versionTag}
          </span>
          <select
            value={currentSelectValue}
            onChange={(e) => handleSelectChange(e.target.value)}
            className="max-w-[230px] rounded border border-tv-border bg-tv-bg px-2 py-0.5 text-xs text-tv-text outline-none focus:border-tv-blue"
          >
            {savedScripts.length > 0 && (
              <optgroup label="My Scripts">
                {savedScripts.map((s) => (
                  <option key={s.id} value={`saved:${s.id}`}>
                    {s.name} (v{s.version})
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Pine v6 Starter Templates">
              <option value="tmpl:blank_indicator">New Blank Indicator (v6)</option>
              <option value="tmpl:dual_ema_signals">Dual EMA Trend + Signals</option>
              <option value="tmpl:rsi_momentum_pane">RSI Momentum + Smoothed MA</option>
              <option value="tmpl:supertrend_v6">SuperTrend v6 Custom</option>
              <option value="tmpl:blank_strategy">New Blank Strategy (v6)</option>
            </optgroup>
            <optgroup label="Built-in Strategies">
              {(Object.keys(STRATEGY_PRESETS) as StrategyPresetId[]).map((id) => (
                <option key={id} value={`strat:${id}`}>
                  {STRATEGY_PRESETS[id].name}
                </option>
              ))}
            </optgroup>
          </select>

          <button
            type="button"
            title="New blank Pine v6 indicator"
            onClick={() => {
              setActiveScriptId(null);
              setPineCode(PINE_TEMPLATES.blank_indicator);
            }}
            className="flex items-center gap-1 rounded border border-tv-border px-2 py-0.5 text-[11px] text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <FilePlus2 className="h-3 w-3" />
            New
          </button>
          <button
            type="button"
            title="Save to My Scripts"
            onClick={() => savePineScript()}
            className="flex items-center gap-1 rounded border border-tv-border px-2 py-0.5 text-[11px] text-tv-text hover:bg-tv-hover"
          >
            <Save className="h-3 w-3" />
            Save
          </button>
        </div>

        <div className="flex items-center gap-2">
          {showStrategyMarkers && (
            <button
              onClick={() => setShowStrategyMarkers(false)}
              className="rounded border border-tv-border px-2 py-1 text-[11px] text-tv-muted hover:bg-tv-hover hover:text-tv-text"
            >
              Hide Signals
            </button>
          )}
          <button
            onClick={applyPineScriptToChart}
            disabled={!pineCompileResult.ok}
            className="flex items-center gap-1.5 rounded bg-tv-blue px-3 py-1 text-xs font-semibold text-white hover:bg-tv-blueHover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-3 w-3" />
            {isStrategy ? 'Add to Chart & Backtest' : 'Add to Chart'}
          </button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0 overflow-auto bg-tv-bg font-mono text-xs">
        <div className="select-none border-r border-tv-border bg-tv-surface px-2.5 py-2 text-right text-[11px] leading-5 text-tv-dim">
          {lines.map((_, i) => (
            <div
              key={i}
              className={
                errorLine === i + 1
                  ? 'rounded bg-tv-red/20 px-1 font-bold text-tv-red'
                  : ''
              }
            >
              {i + 1}
            </div>
          ))}
        </div>
        <textarea
          value={pineCode}
          onChange={(e) => setPineCode(e.target.value)}
          spellCheck={false}
          placeholder="//@version=6&#10;indicator(&quot;My Indicator&quot;, overlay=true)&#10;plot(ta.ema(close, 20))"
          className="min-h-full flex-1 resize-none bg-transparent p-2 font-mono text-xs leading-5 text-tv-text outline-none"
        />
      </div>

      {/* Live Compiler Diagnostics Bar */}
      <div
        className={`flex items-center justify-between border-t px-3 py-1 text-[11px] ${
          pineCompileResult.ok
            ? 'border-tv-border bg-tv-surface2/70 text-tv-muted'
            : 'border-tv-red/40 bg-tv-red/10 text-tv-red'
        }`}
      >
        {pineCompileResult.ok ? (
          <>
            <div className="flex items-center gap-2 truncate">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-tv-green" />
              <span className="font-medium text-tv-text truncate">
                {pineCompileResult.meta.title}
              </span>
              <span>
                · {pineCompileResult.meta.kind === 'strategy' ? 'Strategy' : 'Indicator'} (
                {pineCompileResult.meta.overlay ? 'Overlay' : 'Sub-Pane'})
              </span>
              <span>
                · {pineCompileResult.plots.length} plot{pineCompileResult.plots.length === 1 ? '' : 's'}
              </span>
              <span>
                · {pineCompileResult.meta.inputs.length} input
                {pineCompileResult.meta.inputs.length === 1 ? '' : 's'}
              </span>
            </div>
            <span className="shrink-0 tabular-nums text-[10px] text-tv-dim">
              Pine v{pineCompileResult.meta.version} · {pineCompileResult.executionMs}ms
            </span>
          </>
        ) : (
          <div className="flex items-center gap-2 truncate font-medium">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-tv-red" />
            <span className="truncate">
              Line {pineCompileResult.error?.line ?? 1}, Col {pineCompileResult.error?.col ?? 1} [
              {pineCompileResult.error?.phase ?? 'parser'}]: {pineCompileResult.error?.message}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function StrategyTesterView() {
  const {
    backtestResult,
    activeStrategyId,
    setActiveStrategyId,
    showStrategyMarkers,
    setShowStrategyMarkers,
    symbol,
    resolvedTimezone,
  } = useTrading();
  const [subTab, setSubTab] = useState<'overview' | 'trades'>('overview');
  const decimals = SYMBOL_MAP[symbol]?.decimals ?? 2;

  if (!backtestResult) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-tv-muted">
        Select a strategy in Pine Editor to inspect historical backtest results.
      </div>
    );
  }

  const curve = backtestResult.equityCurve;
  const minEq = Math.min(...curve.map((c) => c.value), 99000);
  const maxEq = Math.max(...curve.map((c) => c.value), 101000);
  const span = Math.max(1, maxEq - minEq);
  const svgW = 600;
  const svgH = 92;
  const polyPoints = curve
    .map((p, idx) => {
      const x = (idx / Math.max(1, curve.length - 1)) * svgW;
      const y = svgH - ((p.value - minEq) / span) * (svgH - 12) - 6;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tv-border px-3 py-1.5">
        <div className="flex items-center gap-2">
          <select
            value={activeStrategyId}
            onChange={(e) => setActiveStrategyId(e.target.value as StrategyPresetId)}
            className="rounded border border-tv-border bg-tv-bg px-2 py-0.5 text-xs font-semibold text-tv-text outline-none"
          >
            {(Object.keys(STRATEGY_PRESETS) as StrategyPresetId[]).map((id) => (
              <option key={id} value={id}>
                {STRATEGY_PRESETS[id].name}
              </option>
            ))}
          </select>
          <div className="flex gap-1 text-[11px]">
            <button
              onClick={() => setSubTab('overview')}
              className={`rounded px-2 py-0.5 font-medium ${
                subTab === 'overview'
                  ? 'bg-tv-blue/15 text-tv-blue'
                  : 'text-tv-muted hover:text-tv-text'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setSubTab('trades')}
              className={`rounded px-2 py-0.5 font-medium ${
                subTab === 'trades'
                  ? 'bg-tv-blue/15 text-tv-blue'
                  : 'text-tv-muted hover:text-tv-text'
              }`}
            >
              List of Trades ({backtestResult.totalTrades})
            </button>
          </div>
        </div>

        <label className="flex items-center gap-1.5 text-[11px] text-tv-muted cursor-pointer">
          <input
            type="checkbox"
            checked={showStrategyMarkers}
            onChange={(e) => setShowStrategyMarkers(e.target.checked)}
          />
          Show Buy/Sell Signals on Chart
        </label>
      </div>

      {subTab === 'overview' ? (
        <div className="flex flex-1 flex-col justify-between overflow-y-auto p-3">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 tabular-nums">
            <KPI
              label="Net Profit"
              value={`${backtestResult.netProfit >= 0 ? '+' : ''}$${backtestResult.netProfit.toLocaleString('en-US', { maximumFractionDigits: 0 })}`}
              sub={`${backtestResult.netProfitPercent >= 0 ? '+' : ''}${backtestResult.netProfitPercent.toFixed(2)}% (B&H ${backtestResult.buyAndHoldPercent >= 0 ? '+' : ''}${backtestResult.buyAndHoldPercent.toFixed(1)}%)`}
              positive={backtestResult.netProfit >= 0}
            />
            <KPI
              label="Total Closed Trades"
              value={String(backtestResult.totalTrades)}
              sub={`Max streak: ${backtestResult.maxConsecutiveWins}W / ${backtestResult.maxConsecutiveLosses}L`}
            />
            <KPI
              label="Percent Profitable"
              value={`${backtestResult.winRate.toFixed(1)}%`}
              sub={`${backtestResult.winningTrades}W / ${backtestResult.losingTrades}L`}
            />
            <KPI
              label="Profit Factor"
              value={backtestResult.profitFactor.toFixed(2)}
              sub={`Sharpe ${backtestResult.sharpeRatio.toFixed(2)} · Sortino ${backtestResult.sortinoRatio.toFixed(2)}`}
              positive={backtestResult.profitFactor >= 1}
            />
            <KPI
              label="Max Drawdown"
              value={`$${backtestResult.maxDrawdown.toLocaleString('en-US', { maximumFractionDigits: 0 })}`}
              sub={`${backtestResult.maxDrawdownPercent.toFixed(2)}%`}
              positive={false}
            />
            <KPI
              label="Avg / Best / Worst"
              value={`${backtestResult.avgTrade >= 0 ? '+' : ''}$${backtestResult.avgTrade.toFixed(0)}`}
              sub={`+$${backtestResult.largestWin.toFixed(0)} / -$${Math.abs(backtestResult.largestLoss).toFixed(0)}`}
              positive={backtestResult.avgTrade >= 0}
            />
          </div>

          <div className="mt-3 rounded border border-tv-border/60 bg-tv-bg p-2">
            <div className="mb-1 flex justify-between text-[10.5px] text-tv-muted">
              <span>Equity Curve ($100,000 Initial Capital)</span>
              <span className="tabular-nums">
                Range: ${minEq.toLocaleString('en-US', { maximumFractionDigits: 0 })} – $
                {maxEq.toLocaleString('en-US', { maximumFractionDigits: 0 })}
              </span>
            </div>
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              preserveAspectRatio="none"
              className="h-[88px] w-full"
            >
              <defs>
                <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={backtestResult.netProfit >= 0 ? '#089981' : '#F23645'}
                    stopOpacity="0.35"
                  />
                  <stop
                    offset="100%"
                    stopColor={backtestResult.netProfit >= 0 ? '#089981' : '#F23645'}
                    stopOpacity="0"
                  />
                </linearGradient>
              </defs>
              {polyPoints && (
                <>
                  <polygon
                    points={`0,${svgH} ${polyPoints} ${svgW},${svgH}`}
                    fill="url(#eqGrad)"
                  />
                  <polyline
                    points={polyPoints}
                    fill="none"
                    stroke={backtestResult.netProfit >= 0 ? '#089981' : '#F23645'}
                    strokeWidth="2"
                  />
                </>
              )}
            </svg>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead className="sticky top-0 bg-tv-surface2 text-[11px] text-tv-muted">
              <tr>
                <th className="px-3 py-1.5">#</th>
                <th className="px-3 py-1.5">Type</th>
                <th className="px-3 py-1.5">Entry Date</th>
                <th className="px-3 py-1.5 text-right">Entry Price</th>
                <th className="px-3 py-1.5">Exit Date</th>
                <th className="px-3 py-1.5 text-right">Exit Price</th>
                <th className="px-3 py-1.5 text-right">P&amp;L</th>
                <th className="px-3 py-1.5 text-right">Cum. Profit</th>
              </tr>
            </thead>
            <tbody>
              {backtestResult.trades.map((tr) => (
                <tr key={tr.id} className="border-b border-tv-border/40 hover:bg-tv-hover/60">
                  <td className="px-3 py-1 text-tv-muted">{tr.id}</td>
                  <td className="px-3 py-1 font-semibold text-tv-blue">{tr.side}</td>
                  <td className="px-3 py-1 text-tv-muted">
                    {formatDateOnlyInTimezone(tr.entryTime, resolvedTimezone)}
                  </td>
                  <td className="px-3 py-1 text-right">{formatPrice(tr.entryPrice, decimals)}</td>
                  <td className="px-3 py-1 text-tv-muted">
                    {formatDateOnlyInTimezone(tr.exitTime, resolvedTimezone)}
                  </td>
                  <td className="px-3 py-1 text-right">{formatPrice(tr.exitPrice, decimals)}</td>
                  <td
                    className={`px-3 py-1 text-right font-semibold ${
                      tr.pnl >= 0 ? 'text-tv-green' : 'text-tv-red'
                    }`}
                  >
                    {tr.pnl >= 0 ? '+' : ''}${tr.pnl.toFixed(0)} ({tr.pnlPercent >= 0 ? '+' : ''}
                    {tr.pnlPercent.toFixed(2)}%)
                  </td>
                  <td
                    className={`px-3 py-1 text-right ${
                      tr.cumulativePnl >= 0 ? 'text-tv-green' : 'text-tv-red'
                    }`}
                  >
                    {tr.cumulativePnl >= 0 ? '+' : ''}${tr.cumulativePnl.toFixed(0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function KPI({
  label,
  value,
  sub,
  positive,
}: {
  label: string;
  value: string;
  sub?: string;
  positive?: boolean;
}) {
  return (
    <div className="rounded border border-tv-border/60 bg-tv-surface2/50 px-2.5 py-2">
      <div className="text-[10.5px] text-tv-muted">{label}</div>
      <div
        className={`mt-0.5 text-sm font-bold ${
          positive === true
            ? 'text-tv-green'
            : positive === false
            ? 'text-tv-red'
            : 'text-tv-text'
        }`}
      >
        {value}
      </div>
      {sub && <div className="text-[10px] text-tv-muted">{sub}</div>}
    </div>
  );
}

function TradingPanelView() {
  const {
    cashBalance,
    positions,
    orders,
    closedTrades,
    quotes,
    closePosition,
    cancelOrder,
    resetPaperAccount,
    setSymbol,
    setRightPanelTab,
    setRightPanelOpen,
  } = useTrading();

  const [tab, setTab] = useState<'positions' | 'orders' | 'history'>('positions');

  const unrealizedPnl = useMemo(() => {
    return positions.reduce((sum, p) => {
      const q = quotes[p.symbol];
      const mark = q ? q.price : p.entryPrice;
      const diff = p.side === 'long' ? mark - p.entryPrice : p.entryPrice - mark;
      return sum + diff * p.qty;
    }, 0);
  }, [positions, quotes]);

  const realizedPnl = useMemo(
    () => closedTrades.reduce((s, t) => s + t.pnl, 0),
    [closedTrades]
  );

  const equity = cashBalance + unrealizedPnl;
  const workingOrders = orders.filter((o) => o.status === 'working');

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-tv-border bg-tv-surface2 px-3 py-1.5 text-xs tabular-nums">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5 font-bold text-tv-blue">
            <span className="h-2 w-2 rounded-full bg-tv-green" />
            Paper Trading
          </div>
          <div>
            <span className="text-tv-muted">Account Balance: </span>
            <span className="font-semibold text-tv-text">
              ${cashBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div>
            <span className="text-tv-muted">Equity: </span>
            <span className="font-semibold text-tv-text">
              ${equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div>
            <span className="text-tv-muted">Open P&amp;L: </span>
            <span
              className={`font-semibold ${
                unrealizedPnl >= 0 ? 'text-tv-green' : 'text-tv-red'
              }`}
            >
              {unrealizedPnl >= 0 ? '+' : ''}${unrealizedPnl.toFixed(2)}
            </span>
          </div>
          <div className="hidden md:block">
            <span className="text-tv-muted">Realized P&amp;L: </span>
            <span
              className={`font-semibold ${
                realizedPnl >= 0 ? 'text-tv-green' : 'text-tv-red'
              }`}
            >
              {realizedPnl >= 0 ? '+' : ''}${realizedPnl.toFixed(2)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setRightPanelTab('order_panel');
              setRightPanelOpen(true);
            }}
            className="rounded bg-tv-blue px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-tv-blueHover"
          >
            New Order
          </button>
          <button
            onClick={resetPaperAccount}
            title="Reset Paper Account"
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex gap-1 border-b border-tv-border px-3 py-1 text-[11px]">
        <button
          onClick={() => setTab('positions')}
          className={`rounded px-2 py-0.5 font-medium ${
            tab === 'positions'
              ? 'bg-tv-blue/15 text-tv-blue'
              : 'text-tv-muted hover:text-tv-text'
          }`}
        >
          Positions ({positions.length})
        </button>
        <button
          onClick={() => setTab('orders')}
          className={`rounded px-2 py-0.5 font-medium ${
            tab === 'orders'
              ? 'bg-tv-blue/15 text-tv-blue'
              : 'text-tv-muted hover:text-tv-text'
          }`}
        >
          Orders ({workingOrders.length})
        </button>
        <button
          onClick={() => setTab('history')}
          className={`rounded px-2 py-0.5 font-medium ${
            tab === 'history'
              ? 'bg-tv-blue/15 text-tv-blue'
              : 'text-tv-muted hover:text-tv-text'
          }`}
        >
          History ({closedTrades.length})
        </button>
      </div>

      <div className="flex-1 overflow-auto">
        {tab === 'positions' && (
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead className="sticky top-0 bg-tv-surface2 text-[11px] text-tv-muted">
              <tr>
                <th className="px-3 py-1.5">Symbol</th>
                <th className="px-3 py-1.5">Side</th>
                <th className="px-3 py-1.5 text-right">Qty</th>
                <th className="px-3 py-1.5 text-right">Avg Fill Price</th>
                <th className="px-3 py-1.5 text-right">Last Price</th>
                <th className="px-3 py-1.5 text-right">Take Profit</th>
                <th className="px-3 py-1.5 text-right">Stop Loss</th>
                <th className="px-3 py-1.5 text-right">Unrealized P&amp;L</th>
                <th className="px-3 py-1.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {positions.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-tv-muted">
                    No open paper positions. Click Buy / Sell on the chart or open the Order Panel to trade.
                  </td>
                </tr>
              )}
              {positions.map((pos) => {
                const info = SYMBOL_MAP[pos.symbol];
                const dec = info?.decimals ?? 2;
                const mark = quotes[pos.symbol]?.price ?? pos.entryPrice;
                const diff =
                  pos.side === 'long' ? mark - pos.entryPrice : pos.entryPrice - mark;
                const pnl = diff * pos.qty;
                const pct = (diff / pos.entryPrice) * 100;
                return (
                  <tr
                    key={pos.id}
                    onClick={() => setSymbol(pos.symbol)}
                    className="cursor-pointer border-b border-tv-border/40 hover:bg-tv-hover/60"
                  >
                    <td className="px-3 py-1.5 font-bold text-tv-text">{pos.symbol}</td>
                    <td
                      className={`px-3 py-1.5 font-semibold uppercase ${
                        pos.side === 'long' ? 'text-tv-green' : 'text-tv-red'
                      }`}
                    >
                      {pos.side}
                    </td>
                    <td className="px-3 py-1.5 text-right">{pos.qty}</td>
                    <td className="px-3 py-1.5 text-right">
                      {formatPrice(pos.entryPrice, dec)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-medium">
                      {formatPrice(mark, dec)}
                    </td>
                    <td className="px-3 py-1.5 text-right text-tv-green">
                      {pos.takeProfit ? formatPrice(pos.takeProfit, dec) : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-right text-tv-red">
                      {pos.stopLoss ? formatPrice(pos.stopLoss, dec) : '—'}
                    </td>
                    <td
                      className={`px-3 py-1.5 text-right font-semibold ${
                        pnl >= 0 ? 'text-tv-green' : 'text-tv-red'
                      }`}
                    >
                      {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} ({pct >= 0 ? '+' : ''}
                      {pct.toFixed(2)}%)
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          closePosition(pos.id);
                        }}
                        className="rounded border border-tv-border px-2 py-0.5 text-[11px] text-tv-muted hover:border-tv-red hover:bg-tv-red hover:text-white"
                      >
                        Close
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {tab === 'orders' && (
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead className="sticky top-0 bg-tv-surface2 text-[11px] text-tv-muted">
              <tr>
                <th className="px-3 py-1.5">Symbol</th>
                <th className="px-3 py-1.5">Side</th>
                <th className="px-3 py-1.5">Type</th>
                <th className="px-3 py-1.5 text-right">Qty</th>
                <th className="px-3 py-1.5 text-right">Price</th>
                <th className="px-3 py-1.5">Status</th>
                <th className="px-3 py-1.5 text-right">Cancel</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-tv-muted">
                    No limit or stop orders yet. Right-click on the chart to place a Limit order!
                  </td>
                </tr>
              )}
              {orders.map((ord) => (
                <tr key={ord.id} className="border-b border-tv-border/40">
                  <td className="px-3 py-1.5 font-bold text-tv-text">{ord.symbol}</td>
                  <td
                    className={`px-3 py-1.5 font-semibold uppercase ${
                      ord.side === 'buy' ? 'text-tv-blue' : 'text-tv-red'
                    }`}
                  >
                    {ord.side}
                  </td>
                  <td className="px-3 py-1.5 uppercase text-tv-muted">{ord.type}</td>
                  <td className="px-3 py-1.5 text-right">{ord.qty}</td>
                  <td className="px-3 py-1.5 text-right">{ord.price}</td>
                  <td className="px-3 py-1.5 capitalize text-tv-muted">{ord.status}</td>
                  <td className="px-3 py-1.5 text-right">
                    {ord.status === 'working' && (
                      <button
                        onClick={() => cancelOrder(ord.id)}
                        className="rounded p-1 text-tv-muted hover:text-tv-red"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'history' && (
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead className="sticky top-0 bg-tv-surface2 text-[11px] text-tv-muted">
              <tr>
                <th className="px-3 py-1.5">Symbol</th>
                <th className="px-3 py-1.5">Side</th>
                <th className="px-3 py-1.5 text-right">Qty</th>
                <th className="px-3 py-1.5 text-right">Entry</th>
                <th className="px-3 py-1.5 text-right">Exit</th>
                <th className="px-3 py-1.5 text-right">Realized P&amp;L</th>
              </tr>
            </thead>
            <tbody>
              {closedTrades.map((t) => (
                <tr key={t.id} className="border-b border-tv-border/40">
                  <td className="px-3 py-1.5 font-bold text-tv-text">{t.symbol}</td>
                  <td className="px-3 py-1.5 uppercase text-tv-muted">{t.side}</td>
                  <td className="px-3 py-1.5 text-right">{t.qty}</td>
                  <td className="px-3 py-1.5 text-right">{t.entryPrice}</td>
                  <td className="px-3 py-1.5 text-right">{t.exitPrice}</td>
                  <td
                    className={`px-3 py-1.5 text-right font-semibold ${
                      t.pnl >= 0 ? 'text-tv-green' : 'text-tv-red'
                    }`}
                  >
                    {t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)} ({t.pnlPercent >= 0 ? '+' : ''}
                    {t.pnlPercent.toFixed(2)}%)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
