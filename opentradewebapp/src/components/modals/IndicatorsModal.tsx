'use client';

import React, { useMemo, useState } from 'react';
import { INDICATOR_CATALOG, useTrading } from '@/lib/store';
import { STRATEGY_PRESETS, StrategyPresetId } from '@/lib/indicators';
import { PINE_TEMPLATES } from '@/lib/pinescript';
import { Code2, Plus, Search, Star, Trash2, X } from 'lucide-react';

const CATS = [
  'All',
  'My Scripts',
  'Favorites',
  'Moving Averages',
  'Trend & Channels',
  'Oscillators',
  'Volume & Volatility',
  'Strategies',
] as const;

export function IndicatorsModal() {
  const {
    indicatorsModalOpen,
    setIndicatorsModalOpen,
    indicators,
    addIndicator,
    removeIndicator,
    favoriteIndicators,
    toggleFavoriteIndicator,
    setActiveStrategyId,
    runActiveStrategy,
    savedScripts,
    addPineIndicatorFromCode,
    loadPineScriptIntoEditor,
    deletePineScript,
    setPineCode,
    setActiveScriptId,
    setBottomPanelOpen,
    setBottomPanelTab,
  } = useTrading();

  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<(typeof CATS)[number]>('All');

  const filteredSavedScripts = useMemo(() => {
    if (cat !== 'All' && cat !== 'My Scripts') return [];
    const q = query.trim().toLowerCase();
    return savedScripts.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q)
    );
  }, [savedScripts, query, cat]);

  const filteredIndicators = useMemo(() => {
    if (cat === 'Strategies' || cat === 'My Scripts') return [];
    const q = query.trim().toLowerCase();
    return INDICATOR_CATALOG.filter((item) => {
      if (cat === 'Favorites' && !favoriteIndicators.includes(item.type)) return false;
      if (cat !== 'All' && cat !== 'Favorites' && item.category !== cat) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.shortName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [query, cat, favoriteIndicators]);

  const filteredStrategies = useMemo(() => {
    if (cat !== 'All' && cat !== 'Strategies') return [];
    const q = query.trim().toLowerCase();
    return (Object.keys(STRATEGY_PRESETS) as StrategyPresetId[])
      .map((id) => ({ id, ...STRATEGY_PRESETS[id] }))
      .filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q)
      );
  }, [query, cat]);

  if (!indicatorsModalOpen) return null;

  return (
    <div
      onClick={() => setIndicatorsModalOpen(false)}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-[9vh] backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tv-popover flex h-[72vh] w-[92vw] max-w-[740px] flex-col overflow-hidden rounded-lg"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-3">
          <h2 className="text-[15px] font-bold text-tv-text">
            Indicators, Metrics &amp; Strategies
          </h2>
          <button
            onClick={() => setIndicatorsModalOpen(false)}
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="flex items-center gap-2 border-b border-tv-border px-4 py-2.5">
          <Search className="h-4 w-4 text-tv-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search indicators (EMA, RSI, MACD, Bollinger, VWAP, SuperTrend...)"
            className="w-full bg-transparent text-sm text-tv-text outline-none placeholder:text-tv-muted"
          />
        </div>

        {/* Body */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Left Categories */}
          <div className="w-[175px] shrink-0 border-r border-tv-border bg-tv-surface2/40 p-2 space-y-0.5 text-xs">
            {CATS.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`flex w-full items-center rounded px-2.5 py-2 text-left font-medium transition-colors ${
                  cat === c
                    ? 'bg-tv-blue/15 text-tv-blue font-semibold'
                    : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                }`}
              >
                {c}
              </button>
            ))}

            {/* Active Indicators Summary */}
            <div className="mt-4 border-t border-tv-border pt-3">
              <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                On Chart ({indicators.length})
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {indicators.map((ind) => (
                  <div
                    key={ind.id}
                    className="flex items-center justify-between rounded px-2 py-1 text-[11px] text-tv-text hover:bg-tv-hover"
                  >
                    <span className="truncate">{ind.name}</span>
                    <button
                      onClick={() => removeIndicator(ind.id)}
                      className="text-tv-muted hover:text-tv-red"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {(cat === 'My Scripts' || filteredSavedScripts.length > 0) && (
              <>
                <div className="flex items-center justify-between px-3 pt-1 pb-1">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-tv-muted">
                    My Pine Scripts (v5 / v6)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveScriptId(null);
                      setPineCode(PINE_TEMPLATES.blank_indicator);
                      setBottomPanelOpen(true);
                      setBottomPanelTab('pine_editor');
                      setIndicatorsModalOpen(false);
                    }}
                    className="flex items-center gap-1 rounded bg-tv-blue/15 px-2 py-0.5 text-[11px] font-semibold text-tv-blue hover:bg-tv-blue hover:text-white"
                  >
                    <Code2 className="h-3 w-3" />
                    New Pine Script
                  </button>
                </div>

                {filteredSavedScripts.length === 0 && cat === 'My Scripts' && (
                  <div className="px-3 py-6 text-center text-xs text-tv-muted">
                    No saved Pine scripts yet. Click &ldquo;New Pine Script&rdquo; to write or paste Pine v5/v6 code.
                  </div>
                )}

                {filteredSavedScripts.map((script) => (
                  <div
                    key={script.id}
                    onClick={() => {
                      if (script.kind === 'strategy') {
                        loadPineScriptIntoEditor(script);
                        setIndicatorsModalOpen(false);
                      } else {
                        const ok = addPineIndicatorFromCode(script.code, script.id);
                        if (ok) setIndicatorsModalOpen(false);
                      }
                    }}
                    className="group flex cursor-pointer items-center justify-between rounded-md px-3 py-2.5 transition-colors hover:bg-tv-hover"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-tv-blue/15 px-1.5 py-0.5 text-[10px] font-bold text-tv-blue">
                          PINE v{script.version}
                        </span>
                        <span className="truncate text-[13px] font-semibold text-tv-text">
                          {script.name}
                        </span>
                        <span className="rounded bg-tv-surface2 px-1.5 py-0.5 text-[10px] font-medium text-tv-muted">
                          {script.kind === 'strategy'
                            ? 'Strategy'
                            : script.overlay
                            ? 'Overlay'
                            : 'Sub-Pane'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-tv-muted">
                        Custom compiled Pine Script {script.kind}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Edit in Pine Editor"
                        onClick={(e) => {
                          e.stopPropagation();
                          loadPineScriptIntoEditor(script);
                          setIndicatorsModalOpen(false);
                        }}
                        className="rounded p-1.5 text-tv-muted hover:bg-tv-surface2 hover:text-tv-text"
                      >
                        <Code2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete script"
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePineScript(script.id);
                        }}
                        className="rounded p-1.5 text-tv-muted hover:bg-tv-surface2 hover:text-tv-red"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <button className="flex items-center gap-1 rounded bg-tv-blue/15 px-2.5 py-1 text-xs font-semibold text-tv-blue group-hover:bg-tv-blue group-hover:text-white">
                        <Plus className="h-3.5 w-3.5" />
                        {script.kind === 'strategy' ? 'Open' : 'Add'}
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )}

            {filteredIndicators.map((item) => {
              const isFav = favoriteIndicators.includes(item.type);
              return (
              <div
                key={item.type}
                onClick={() => addIndicator(item.type)}
                className="group flex cursor-pointer items-center justify-between rounded-md px-3 py-2.5 transition-colors hover:bg-tv-hover"
              >
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavoriteIndicator(item.type);
                    }}
                    className="mt-0.5 rounded p-0.5 text-tv-muted hover:text-amber-400"
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        isFav ? 'fill-amber-400 text-amber-400' : ''
                      }`}
                    />
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.defaultColor }}
                      />
                      <span className="text-[13px] font-semibold text-tv-text">
                        {item.title}
                      </span>
                      <span className="rounded bg-tv-surface2 px-1.5 py-0.5 text-[10px] font-medium text-tv-muted">
                        {item.pane === 'main' ? 'Overlay' : 'Sub-Pane'}
                      </span>
                    </div>
                    <div className="mt-0.5 pl-4 text-[11px] text-tv-muted">
                      {item.description}
                    </div>
                  </div>
                </div>
                <button className="flex items-center gap-1 rounded bg-tv-blue/15 px-2.5 py-1 text-xs font-semibold text-tv-blue opacity-80 transition-opacity group-hover:bg-tv-blue group-hover:text-white group-hover:opacity-100">
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
              );
            })}

            {filteredStrategies.length > 0 && (
              <>
                <div className="px-3 pt-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-tv-muted">
                  Built-in Trading Strategies (Backtestable)
                </div>
                {filteredStrategies.map((st) => (
                  <div
                    key={st.id}
                    onClick={() => {
                      setActiveStrategyId(st.id);
                      runActiveStrategy();
                      setIndicatorsModalOpen(false);
                    }}
                    className="group flex cursor-pointer items-center justify-between rounded-md px-3 py-2.5 transition-colors hover:bg-tv-hover"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-tv-green/15 px-1.5 py-0.5 text-[10px] font-bold text-tv-green">
                          STRATEGY
                        </span>
                        <span className="text-[13px] font-semibold text-tv-text">
                          {st.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-tv-muted">
                        {st.description}
                      </div>
                    </div>
                    <button className="rounded bg-tv-blue/15 px-2.5 py-1 text-xs font-semibold text-tv-blue group-hover:bg-tv-blue group-hover:text-white">
                      Run
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
