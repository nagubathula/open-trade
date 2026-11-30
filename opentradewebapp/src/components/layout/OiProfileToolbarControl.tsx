'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTrading } from '@/lib/store';
import { OptionChainResponse } from '@/types/trading';
import { getSymbolInfo } from '@/lib/symbols';
import {
  fetchOptionChainShared,
  getCachedOptionChain,
  subscribeOptionChain,
} from '@/lib/optionsClientCache';
import { ArrowLeftRight, Check, ChevronDown, ExternalLink, Link2, RotateCcw } from 'lucide-react';

const CALL_SWATCHES = ['#d95863', '#F23645', '#F97316', '#2962FF', '#A855F7'];
const PUT_SWATCHES = ['#2ea688', '#089981', '#22C55E', '#06B6D4', '#EAB308'];
const CANDLE_LENGTH_PRESETS = [10, 20, 35, 50, 80];

const DEFAULT_CALL_COLOR = '#d95863';
const DEFAULT_PUT_COLOR = '#2ea688';

export function OiProfileToolbarControl() {
  const {
    symbol,
    quotes,
    activePaneId,
    oiProfile,
    updateOiProfile,
    toggleOiProfile,
    isOiProfileEnabledForPane,
    setRightPanelTab,
    setRightPanelOpen,
  } = useTrading();

  const [menuOpen, setMenuOpen] = useState(false);
  const [chain, setChain] = useState<OptionChainResponse | null>(() =>
    getCachedOptionChain(symbol)
  );
  const containerRef = useRef<HTMLDivElement>(null);

  const isEnabled = isOiProfileEnabledForPane(activePaneId);
  const info = useMemo(() => getSymbolInfo(symbol), [symbol]);
  const liveSpot = quotes[symbol]?.price ?? info.basePrice;

  const callColor = oiProfile.callColor || DEFAULT_CALL_COLOR;
  const putColor = oiProfile.putColor || DEFAULT_PUT_COLOR;
  const barLengthCandles = oiProfile.barLengthCandles || 20;

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, []);

  // Keep expiry list fresh when popover is opened or OI Profile is enabled
  useEffect(() => {
    const cached = getCachedOptionChain(symbol);
    if (cached) setChain(cached);

    const unsub = subscribeOptionChain(symbol, (data) => setChain(data));
    if (menuOpen || isEnabled) {
      fetchOptionChainShared({
        symbol,
        info,
        spot: liveSpot,
        change: quotes[symbol]?.change ?? 0,
        changePercent: quotes[symbol]?.changePercent ?? 0,
      }).then((data) => {
        if (data) setChain(data);
      });
    }
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, menuOpen, isEnabled]);

  const activeExpiryObj = useMemo(() => {
    if (!chain?.expirations?.length) return null;
    if (oiProfile.selectedExpiry) {
      return (
        chain.expirations.find((e) => e.expiry === oiProfile.selectedExpiry) ||
        chain.expirations[0]
      );
    }
    return chain.expirations[0];
  }, [chain, oiProfile.selectedExpiry]);

  return (
    <div ref={containerRef} className="relative flex items-center">
      {/* Upstox-style Split Control: [✓] OI Profile | ⌄ */}
      <div
        className={`flex h-[30px] items-center rounded transition-colors ${
          isEnabled
            ? 'bg-tv-blue/12 text-tv-text'
            : 'text-tv-text hover:bg-tv-hover'
        }`}
      >
        <button
          type="button"
          onClick={() => toggleOiProfile(activePaneId)}
          title="Toggle On-Chart OI Profile (Alt+I)"
          className="flex h-full items-center gap-1.5 rounded-l px-2 text-xs font-medium transition-colors hover:bg-tv-hover/80"
        >
          <span
            className={`flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border transition-colors ${
              isEnabled
                ? 'border-tv-blue bg-tv-blue text-white'
                : 'border-tv-muted/70 bg-transparent'
            }`}
          >
            {isEnabled && <Check className="h-2.5 w-2.5 stroke-[3]" />}
          </span>
          <span className="hidden lg:inline whitespace-nowrap">OI Profile</span>
          <span className="inline lg:hidden text-[11px] font-semibold">OI</span>
        </button>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          title="OI Profile Settings (Expiry, Change in OI, Bar Length, Colors)"
          className={`flex h-full items-center rounded-r px-1 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text ${
            menuOpen ? 'bg-tv-hover text-tv-text' : ''
          }`}
        >
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>

      {/* OI Profile Settings Popover */}
      {menuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="tv-popover absolute left-0 top-[36px] z-50 max-h-[82vh] w-[312px] overflow-y-auto rounded-lg p-3 text-xs"
        >
          {/* Header */}
          <div className="mb-2.5 flex items-center justify-between border-b border-tv-border pb-2">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-tv-text">OI Profile</span>
              <span className="rounded bg-tv-hover px-1.5 py-0.5 text-[10px] font-semibold text-tv-muted">
                {symbol.replace(/\.(NS|BO)$/, '')}
              </span>
            </div>
            <button
              onClick={() => {
                setRightPanelTab('options');
                setRightPanelOpen(true);
                setMenuOpen(false);
              }}
              className="flex items-center gap-1 text-[11px] font-semibold text-tv-blue hover:underline"
            >
              <span>Option Chain</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          </div>

          <div className="space-y-3">
            {/* Expiry Selector */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[10.5px] font-medium text-tv-muted">
                <span>Expiry</span>
                {activeExpiryObj && (
                  <span className="tabular-nums text-tv-text">
                    PCR {activeExpiryObj.pcrOi.toFixed(2)} · Max Pain{' '}
                    {activeExpiryObj.maxPain.toLocaleString('en-US')}
                  </span>
                )}
              </div>
              <select
                value={oiProfile.selectedExpiry}
                onChange={(e) => {
                  updateOiProfile({ selectedExpiry: e.target.value, enabled: true });
                }}
                className="w-full cursor-pointer rounded border border-tv-border bg-tv-bg px-2 py-1.5 text-[11.5px] text-tv-text outline-none focus:border-tv-blue"
              >
                <option value="" className="bg-tv-bg">
                  Nearest Expiry
                  {chain?.expirations?.[0]
                    ? ` — ${chain.expirations[0].label} (${chain.expirations[0].dte} DTE)`
                    : ''}
                </option>
                {(chain?.expirations || []).map((exp) => (
                  <option key={exp.expiry} value={exp.expiry} className="bg-tv-bg">
                    {exp.label} ({exp.dte} DTE) · IV {exp.atmIv.toFixed(1)}%
                  </option>
                ))}
              </select>
            </div>

            {/* Metric Mode: Open Interest | Change in OI | Volume */}
            <div>
              <div className="mb-1 text-[10.5px] font-medium text-tv-muted">Profile Data</div>
              <div className="grid grid-cols-3 gap-1 rounded-md bg-tv-surface2 p-0.5">
                {(
                  [
                    ['oi', 'Total OI'],
                    ['oi_change', 'Chg in OI'],
                    ['volume', 'Volume'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    onClick={() => updateOiProfile({ metric: m, enabled: true })}
                    className={`rounded py-1 text-[11px] font-semibold transition-colors ${
                      oiProfile.metric === m
                        ? 'bg-tv-blue text-white'
                        : 'text-tv-muted hover:text-tv-text'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {oiProfile.metric === 'oi_change' && (
                <div className="mt-1 text-[10px] text-tv-muted">
                  Solid bar = +OI buildup · Dashed outline = −OI unwinding
                </div>
              )}
            </div>

            {/* Bar Length Selection in Candle Bar Counts */}
            <div className="rounded-md border border-tv-border/70 bg-tv-surface2/40 p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-tv-text">
                  Bar Length (Candles)
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={3}
                    max={120}
                    value={barLengthCandles}
                    onChange={(e) => {
                      const v = Math.max(3, Math.min(120, Number(e.target.value) || 3));
                      updateOiProfile({ barLengthCandles: v, enabled: true });
                    }}
                    className="w-12 rounded border border-tv-border bg-tv-bg px-1.5 py-0.5 text-right text-[11px] font-semibold text-tv-text tabular-nums outline-none focus:border-tv-blue"
                  />
                  <span className="text-[10px] text-tv-muted">bars</span>
                </div>
              </div>

              <input
                type="range"
                min={3}
                max={120}
                value={barLengthCandles}
                onChange={(e) =>
                  updateOiProfile({ barLengthCandles: Number(e.target.value), enabled: true })
                }
                className="h-1.5 w-full cursor-pointer accent-tv-blue"
              />

              <div className="mt-1.5 grid grid-cols-5 gap-1">
                {CANDLE_LENGTH_PRESETS.map((n) => (
                  <button
                    key={n}
                    onClick={() => updateOiProfile({ barLengthCandles: n, enabled: true })}
                    className={`rounded border py-0.5 text-[10.5px] font-semibold tabular-nums transition-colors ${
                      barLengthCandles === n
                        ? 'border-tv-blue bg-tv-blue/15 text-tv-blue'
                        : 'border-tv-border text-tv-muted hover:text-tv-text'
                    }`}
                  >
                    {n}b
                  </button>
                ))}
              </div>
              <div className="mt-1 text-[9.5px] text-tv-muted">
                Scales bar width to exact candle bar counts across all timeframes.
              </div>
            </div>

            {/* Color Selection for Call OI & Put OI */}
            <div className="rounded-md border border-tv-border/70 bg-tv-surface2/40 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-tv-text">Bar Colors</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Swap Call & Put colors"
                    onClick={() =>
                      updateOiProfile({ callColor: putColor, putColor: callColor })
                    }
                    className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-tv-muted hover:bg-tv-hover hover:text-tv-text"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    Swap
                  </button>
                  <button
                    type="button"
                    title="Reset default colors"
                    onClick={() =>
                      updateOiProfile({
                        callColor: DEFAULT_CALL_COLOR,
                        putColor: DEFAULT_PUT_COLOR,
                      })
                    }
                    className="rounded p-0.5 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Call OI Color Row */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-tv-muted">Call OI (Res)</span>
                <div className="flex items-center gap-1.5">
                  {CALL_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateOiProfile({ callColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={`h-4 w-4 rounded-sm transition-transform ${
                        callColor.toLowerCase() === hex.toLowerCase()
                          ? 'scale-110 ring-2 ring-white'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    />
                  ))}
                  <label
                    title="Pick custom Call OI color"
                    className="relative flex h-4 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-sm border border-tv-border"
                    style={{ backgroundColor: callColor }}
                  >
                    <input
                      type="color"
                      value={callColor}
                      onChange={(e) => updateOiProfile({ callColor: e.target.value })}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                  </label>
                </div>
              </div>

              {/* Put OI Color Row */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-tv-muted">Put OI (Sup)</span>
                <div className="flex items-center gap-1.5">
                  {PUT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateOiProfile({ putColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={`h-4 w-4 rounded-sm transition-transform ${
                        putColor.toLowerCase() === hex.toLowerCase()
                          ? 'scale-110 ring-2 ring-white'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    />
                  ))}
                  <label
                    title="Pick custom Put OI color"
                    className="relative flex h-4 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-sm border border-tv-border"
                    style={{ backgroundColor: putColor }}
                  >
                    <input
                      type="color"
                      value={putColor}
                      onChange={(e) => updateOiProfile({ putColor: e.target.value })}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Chart Sync Toggle (Multi-Chart Layout Sync) */}
            <div className="flex items-center justify-between gap-2 rounded-md border border-tv-border/70 bg-tv-surface2/50 px-2.5 py-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-tv-text">
                  <Link2 className="h-3.5 w-3.5 text-tv-blue" />
                  <span>Sync across all charts</span>
                </div>
                <div className="text-[10px] text-tv-muted">
                  Sync OI bars, expiry & strike hover on all panes
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={oiProfile.syncAcrossCharts}
                onClick={() =>
                  updateOiProfile({ syncAcrossCharts: !oiProfile.syncAcrossCharts })
                }
                className={`relative inline-flex h-[18px] w-[32px] shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  oiProfile.syncAcrossCharts ? 'bg-tv-blue' : 'bg-tv-border'
                }`}
              >
                <span
                  className={`inline-block h-[14px] w-[14px] transform rounded-full bg-white transition-transform ${
                    oiProfile.syncAcrossCharts ? 'translate-x-[16px]' : 'translate-x-[2px]'
                  }`}
                />
              </button>
            </div>

            {/* Strike Window + Opacity */}
            <div className="grid grid-cols-2 gap-2.5 items-center">
              <div>
                <div className="mb-1 text-[10.5px] font-medium text-tv-muted">Strikes</div>
                <select
                  value={oiProfile.strikeRange}
                  onChange={(e) => updateOiProfile({ strikeRange: Number(e.target.value) })}
                  className="w-full cursor-pointer rounded border border-tv-border bg-tv-bg px-1.5 py-1 text-[11px] text-tv-text outline-none"
                >
                  <option value={0} className="bg-tv-bg">
                    Auto Visible
                  </option>
                  <option value={6} className="bg-tv-bg">
                    ±6 Strikes
                  </option>
                  <option value={10} className="bg-tv-bg">
                    ±10 Strikes
                  </option>
                  <option value={15} className="bg-tv-bg">
                    ±15 Strikes
                  </option>
                  <option value={20} className="bg-tv-bg">
                    ±20 Strikes
                  </option>
                </select>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[10.5px] text-tv-muted tabular-nums">
                  <span>Opacity</span>
                  <span>{Math.round(oiProfile.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={95}
                  value={Math.round(oiProfile.opacity * 100)}
                  onChange={(e) => updateOiProfile({ opacity: Number(e.target.value) / 100 })}
                  className="h-1.5 w-full cursor-pointer accent-tv-blue"
                />
              </div>
            </div>

            {/* Checkboxes: Key Levels & Labels */}
            <div className="space-y-1.5">
              <label className="flex cursor-pointer items-center justify-between text-[11.5px] text-tv-text">
                <span>Key Levels (CE/PE Wall & Max Pain)</span>
                <input
                  type="checkbox"
                  checked={oiProfile.showKeyLevels}
                  onChange={(e) => updateOiProfile({ showKeyLevels: e.target.checked })}
                  className="h-3.5 w-3.5 accent-tv-blue"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between text-[11.5px] text-tv-text">
                <span>Show Value Labels</span>
                <input
                  type="checkbox"
                  checked={oiProfile.showLabels}
                  onChange={(e) => updateOiProfile({ showLabels: e.target.checked })}
                  className="h-3.5 w-3.5 accent-tv-blue"
                />
              </label>
            </div>

            {/* Legend */}
            <div className="flex items-center justify-between border-t border-tv-border/70 pt-2 text-[10px] text-tv-muted">
              <span className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: callColor }}
                />
                Call OI (Resistance)
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: putColor }}
                />
                Put OI (Support)
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
