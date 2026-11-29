'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { INDICATOR_CATALOG, useTrading } from '@/lib/store';
import { inspectPineScript, PineInputDef, PineInputValue } from '@/lib/pinescript';
import { Code2, Settings, X } from 'lucide-react';

export function IndicatorSettingsModal() {
  const {
    editingIndicatorId,
    setEditingIndicatorId,
    indicators,
    updateIndicator,
    moveIndicatorPane,
    openIndicatorSourceCode,
  } = useTrading();
  const indicator = indicators.find((i) => i.id === editingIndicatorId) ?? null;

  const [tab, setTab] = useState<'inputs' | 'style'>('inputs');
  const [params, setParams] = useState<Record<string, number>>({});
  const [pineInputs, setPineInputs] = useState<Record<string, PineInputValue>>({});
  const [color, setColor] = useState('#2962FF');
  const [secondaryColor, setSecondaryColor] = useState('#FF6D00');
  const [paneMode, setPaneMode] = useState<'main' | 'sub'>('main');

  const pineInputDefs: PineInputDef[] = useMemo(() => {
    if (!indicator || indicator.type !== 'PINE_SCRIPT' || !indicator.pineCode) return [];
    const inspected = inspectPineScript(indicator.pineCode);
    return inspected.ok ? inspected.meta.inputs : [];
  }, [indicator]);

  useEffect(() => {
    if (indicator) {
      setParams(
        indicator.type === 'VOLUME'
          ? { heightPct: indicator.params.heightPct ?? 16 }
          : { ...indicator.params }
      );
      if (indicator.type === 'PINE_SCRIPT') {
        const defaults: Record<string, PineInputValue> = {};
        for (const def of pineInputDefs) {
          defaults[def.id] = indicator.pineInputs?.[def.id] ?? def.defval;
        }
        setPineInputs(defaults);
      } else {
        setPineInputs({});
      }
      setColor(indicator.color);
      setSecondaryColor(indicator.secondaryColor || '#FF6D00');
      setPaneMode(indicator.pane);
      setTab('inputs');
    }
  }, [indicator, pineInputDefs]);

  if (!indicator) return null;

  const catalog = INDICATOR_CATALOG.find((c) => c.type === indicator.type);

  const handleSave = () => {
    if (indicator.type === 'PINE_SCRIPT') {
      const numericParams: Record<string, number> = {};
      for (const [k, v] of Object.entries(pineInputs)) {
        if (typeof v === 'number' && Number.isFinite(v)) numericParams[k] = v;
      }
      updateIndicator(indicator.id, {
        params: numericParams,
        pineInputs,
        color,
        secondaryColor: indicator.secondaryColor ? secondaryColor : undefined,
      });
      if (paneMode !== indicator.pane) {
        moveIndicatorPane(indicator.id, paneMode);
      }
      setEditingIndicatorId(null);
      return;
    }

    const paramStr = indicator.type === 'VOLUME' ? '' : Object.values(params).join(' ');
    const shortName = catalog?.shortName ?? indicator.type;
    updateIndicator(indicator.id, {
      params,
      color,
      secondaryColor: indicator.secondaryColor ? secondaryColor : undefined,
      name: paramStr ? `${shortName} ${paramStr}` : shortName,
    });
    if (paneMode !== indicator.pane) {
      moveIndicatorPane(indicator.id, paneMode);
    }
    setEditingIndicatorId(null);
  };

  const handleReset = () => {
    if (indicator.type === 'PINE_SCRIPT') {
      const defaults: Record<string, PineInputValue> = {};
      for (const def of pineInputDefs) defaults[def.id] = def.defval;
      setPineInputs(defaults);
      return;
    }
    if (!catalog) return;
    setParams({ ...catalog.defaultParams });
    setColor(catalog.defaultColor);
    if (catalog.secondaryColor) setSecondaryColor(catalog.secondaryColor);
    setPaneMode(catalog.pane);
  };

  return (
    <div
      onClick={() => setEditingIndicatorId(null)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tv-popover w-[92vw] max-w-[400px] overflow-hidden rounded-lg text-xs"
      >
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-tv-text">
            <Settings className="h-4 w-4 text-tv-blue" />
            {catalog?.title ?? indicator.name}
          </div>
          <button
            onClick={() => setEditingIndicatorId(null)}
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-tv-border px-4 pt-2">
          {(['inputs', 'style'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`border-b-2 px-3 py-1.5 font-semibold capitalize transition-colors ${
                tab === t
                  ? 'border-tv-blue text-tv-blue'
                  : 'border-transparent text-tv-muted hover:text-tv-text'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="space-y-3 p-4">
          {tab === 'inputs' && (
            <>
              {indicator.type === 'VOLUME' ? (
                <div className="space-y-3.5">
                  {/* Placement Mode: Bottom Overlay vs Dedicated Separate Pane */}
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold text-tv-muted">
                      Volume Placement
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 rounded-md bg-tv-surface2 p-1">
                      <button
                        type="button"
                        onClick={() => setPaneMode('main')}
                        className={`rounded py-1.5 text-[11.5px] font-semibold transition-colors ${
                          paneMode === 'main'
                            ? 'bg-tv-blue text-white'
                            : 'text-tv-muted hover:text-tv-text'
                        }`}
                      >
                        Bottom Overlay (%)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaneMode('sub')}
                        className={`rounded py-1.5 text-[11.5px] font-semibold transition-colors ${
                          paneMode === 'sub'
                            ? 'bg-tv-blue text-white'
                            : 'text-tv-muted hover:text-tv-text'
                        }`}
                      >
                        Separate Pane
                      </button>
                    </div>
                    <p className="mt-1 text-[10.5px] text-tv-muted">
                      {paneMode === 'sub'
                        ? 'Dedicated resizable bottom pane — candles can never intersect Volume.'
                        : 'Occupies a fixed bottom % with a protected 6% buffer gap below candles. You can also drag the volume divider on the chart.'}
                    </p>
                  </div>

                  {/* Height Percentage Slider + Presets (Overlay Mode) */}
                  {paneMode === 'main' && (() => {
                    const hPct = Math.max(8, Math.min(38, params.heightPct ?? 16));
                    const gapPct = 6;
                    const pricePct = 100 - hPct - gapPct;
                    return (
                      <div className="rounded-md border border-tv-border bg-tv-surface2/50 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-tv-text">
                            Volume Height Occupation
                          </span>
                          <span className="font-bold text-tv-blue tabular-nums">{hPct}%</span>
                        </div>
                        <input
                          type="range"
                          min={8}
                          max={38}
                          value={hPct}
                          onChange={(e) =>
                            setParams((prev) => ({
                              ...prev,
                              heightPct: Number(e.target.value),
                            }))
                          }
                          className="h-1.5 w-full cursor-pointer accent-tv-blue"
                        />
                        <div className="grid grid-cols-5 gap-1">
                          {[10, 15, 20, 25, 30].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() =>
                                setParams((prev) => ({ ...prev, heightPct: pct }))
                              }
                              className={`rounded border py-1 text-[11px] font-semibold tabular-nums transition-colors ${
                                hPct === pct
                                  ? 'border-tv-blue bg-tv-blue/15 text-tv-blue'
                                  : 'border-tv-border text-tv-muted hover:text-tv-text'
                              }`}
                            >
                              {pct}%
                            </button>
                          ))}
                        </div>
                        {/* Visual Space Allocation Bar */}
                        <div className="pt-1">
                          <div className="flex h-2 w-full overflow-hidden rounded-full bg-tv-bg">
                            <div
                              style={{ width: `${pricePct}%` }}
                              className="bg-tv-blue/40"
                              title={`Price candles: ${pricePct}%`}
                            />
                            <div
                              style={{ width: `${gapPct}%` }}
                              className="bg-tv-border"
                              title={`Safe gap: ${gapPct}%`}
                            />
                            <div
                              style={{ width: `${hPct}%` }}
                              className="bg-tv-green/70"
                              title={`Volume zone: ${hPct}%`}
                            />
                          </div>
                          <div className="mt-1 flex justify-between text-[10px] text-tv-muted tabular-nums">
                            <span>Candles {pricePct}%</span>
                            <span>Gap {gapPct}%</span>
                            <span className="text-tv-green">Vol {hPct}%</span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : indicator.type === 'PINE_SCRIPT' ? (
                <div className="space-y-3">
                  {pineInputDefs.length === 0 ? (
                    <div className="py-3 text-center text-tv-muted">
                      This Pine Script defines no <code className="text-tv-text">input.*</code> parameters.
                    </div>
                  ) : (
                    pineInputDefs.map((def) => {
                      const val = pineInputs[def.id] ?? def.defval;
                      return (
                        <div key={def.id} className="flex items-center justify-between gap-3">
                          <label className="text-tv-text truncate">{def.title}</label>
                          {def.type === 'bool' ? (
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) =>
                                setPineInputs((prev) => ({ ...prev, [def.id]: e.target.checked }))
                              }
                              className="h-4 w-4 cursor-pointer accent-tv-blue"
                            />
                          ) : def.type === 'source' ? (
                            <select
                              value={String(val)}
                              onChange={(e) =>
                                setPineInputs((prev) => ({ ...prev, [def.id]: e.target.value }))
                              }
                              className="w-28 rounded border border-tv-border bg-tv-bg px-2 py-1.5 text-xs text-tv-text outline-none focus:border-tv-blue"
                            >
                              {(def.options ?? ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4']).map(
                                (opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                )
                              )}
                            </select>
                          ) : def.type === 'color' ? (
                            <input
                              type="color"
                              value={String(val).startsWith('#') ? String(val).slice(0, 7) : '#2962FF'}
                              onChange={(e) =>
                                setPineInputs((prev) => ({ ...prev, [def.id]: e.target.value }))
                              }
                              className="h-7 w-12 cursor-pointer rounded border border-tv-border bg-transparent"
                            />
                          ) : def.type === 'string' ? (
                            <input
                              type="text"
                              value={String(val)}
                              onChange={(e) =>
                                setPineInputs((prev) => ({ ...prev, [def.id]: e.target.value }))
                              }
                              className="w-32 rounded border border-tv-border bg-tv-bg px-2 py-1.5 text-xs text-tv-text outline-none focus:border-tv-blue"
                            />
                          ) : (
                            <input
                              type="number"
                              min={def.minval}
                              max={def.maxval}
                              step={def.step ?? (def.type === 'float' ? 0.1 : 1)}
                              value={Number(val)}
                              onChange={(e) => {
                                const num = parseFloat(e.target.value);
                                if (Number.isFinite(num)) {
                                  setPineInputs((prev) => ({
                                    ...prev,
                                    [def.id]: def.type === 'int' ? Math.round(num) : num,
                                  }));
                                }
                              }}
                              className="w-28 rounded border border-tv-border bg-tv-bg px-2.5 py-1.5 text-right text-xs text-tv-text tabular-nums outline-none focus:border-tv-blue"
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                  <div className="border-t border-tv-border pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const target = indicator;
                        setEditingIndicatorId(null);
                        openIndicatorSourceCode(target);
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded border border-tv-border py-1.5 text-[11px] font-medium text-tv-text hover:bg-tv-hover"
                    >
                      <Code2 className="h-3.5 w-3.5 text-tv-blue" />
                      Edit Source in Pine Editor (v{indicator.pineVersion ?? 6})
                    </button>
                  </div>
                </div>
              ) : Object.keys(params).length === 0 ? (
                <div className="py-4 text-center text-tv-muted">
                  This indicator has no numeric input parameters.
                </div>
              ) : (
                Object.entries(params).map(([key, val]) => (
                  <div key={key} className="flex items-center justify-between">
                    <label className="capitalize text-tv-text">{key}</label>
                    <input
                      type="number"
                      step={key === 'step' || key === 'max' || key === 'mult' ? '0.01' : '1'}
                      value={val}
                      onChange={(e) => {
                        const num = parseFloat(e.target.value);
                        if (Number.isFinite(num)) {
                          setParams((prev) => ({ ...prev, [key]: num }));
                        }
                      }}
                      className="w-28 rounded border border-tv-border bg-tv-bg px-2.5 py-1.5 text-right text-xs text-tv-text tabular-nums outline-none focus:border-tv-blue"
                    />
                  </div>
                ))
              )}
            </>
          )}

          {tab === 'style' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-tv-text">Primary Plot Color</span>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-7 w-12 cursor-pointer rounded border border-tv-border bg-transparent"
                />
              </div>
              {indicator.secondaryColor && (
                <div className="flex items-center justify-between">
                  <span className="text-tv-text">Secondary / Signal Color</span>
                  <input
                    type="color"
                    value={secondaryColor}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                    className="h-7 w-12 cursor-pointer rounded border border-tv-border bg-transparent"
                  />
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-tv-border px-4 py-3">
          <button onClick={handleReset} className="text-tv-muted hover:text-tv-text">
            Defaults
          </button>
          <div className="flex gap-2">
            <button
              onClick={() => setEditingIndicatorId(null)}
              className="rounded border border-tv-border px-3 py-1.5 font-medium text-tv-text hover:bg-tv-hover"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="rounded bg-tv-blue px-4 py-1.5 font-semibold text-white hover:bg-tv-blueHover"
            >
              Ok
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
