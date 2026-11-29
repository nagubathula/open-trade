'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IChartApi, ISeriesApi, Logical } from 'lightweight-charts';
import { OptionChainResponse, OptionStrikeRow } from '@/types/trading';
import { useTrading } from '@/lib/store';
import { formatVolume, getSymbolInfo } from '@/lib/symbols';
import {
  fetchOptionChainShared,
  getCachedOptionChain,
  subscribeOptionChain,
} from '@/lib/optionsClientCache';
import { layoutSyncBus } from '@/lib/layoutSyncBus';

interface OiProfileOverlayProps {
  chart: IChartApi | null;
  series: ISeriesApi<'Candlestick' | 'Bar' | 'Line' | 'Area' | 'Baseline' | 'Histogram'> | null;
  containerRef: React.RefObject<HTMLDivElement | null>;
  width: number;
  height: number;
  symbol: string;
  paneId: string;
  candlesLen: number;
  syncVersion: number;
}

function formatStrikeCompact(strike: number): string {
  const isWhole = Math.abs(strike - Math.round(strike)) < 1e-6;
  return strike.toLocaleString('en-US', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  });
}

function formatSignedVolume(val: number): string {
  if (!Number.isFinite(val)) return '0';
  const sign = val > 0 ? '+' : val < 0 ? '-' : '';
  return `${sign}${formatVolume(Math.abs(val))}`;
}

export function OiProfileOverlay({
  chart,
  series,
  containerRef,
  width,
  height,
  symbol,
  paneId,
  candlesLen,
  syncVersion,
}: OiProfileOverlayProps) {
  const {
    oiProfile,
    isOiProfileEnabledForPane,
    quotes,
    setRightPanelTab,
    setRightPanelOpen,
  } = useTrading();

  const enabled = isOiProfileEnabledForPane(paneId);
  const symbolInfo = useMemo(() => getSymbolInfo(symbol), [symbol]);
  const quote = quotes[symbol];
  const liveSpot = quote?.price ?? symbolInfo.basePrice;

  const [chainData, setChainData] = useState<OptionChainResponse | null>(() =>
    getCachedOptionChain(symbol)
  );
  const [coordTick, setCoordTick] = useState(0);
  const [localHoveredStrike, setLocalHoveredStrike] = useState<number | null>(null);
  const [syncedHoveredStrike, setSyncedHoveredStrike] = useState<number | null>(null);

  const rafRef = useRef<number | null>(null);

  // Fetch & subscribe to shared symbol option chain (deduplicated across multi-chart panes!)
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const existing = getCachedOptionChain(symbol);
    if (existing) {
      setChainData(existing);
    }

    const unsub = subscribeOptionChain(symbol, (data) => {
      if (!cancelled) setChainData(data);
    });

    fetchOptionChainShared({
      symbol,
      info: symbolInfo,
      spot: liveSpot,
      change: quote?.change ?? 0,
      changePercent: quote?.changePercent ?? 0,
    }).then((data) => {
      if (!cancelled && data) setChainData(data);
    });

    const refreshTimer = setInterval(() => {
      fetchOptionChainShared({
        symbol,
        info: symbolInfo,
        spot: liveSpot,
        change: quote?.change ?? 0,
        changePercent: quote?.changePercent ?? 0,
      });
    }, 25_000);

    return () => {
      cancelled = true;
      unsub();
      clearInterval(refreshTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, symbol]);

  // Listen to vertical Y-axis drag / wheel zoom / resize so OI bars stay 60fps locked to strike prices
  useEffect(() => {
    if (!enabled || !chart || !containerRef.current) return;
    const el = containerRef.current;

    const scheduleTick = () => {
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        setCoordTick((t) => (t + 1) % 100000);
      });
    };

    const onWheel = () => scheduleTick();
    const onPointerMove = (e: PointerEvent) => {
      if (e.buttons > 0) scheduleTick();
    };
    const onPointerUp = () => scheduleTick();

    el.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });

    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [enabled, chart, containerRef]);

  // Cross-chart OI Strike Hover Sync via layoutSyncBus
  useEffect(() => {
    if (!enabled || !oiProfile.syncAcrossCharts) {
      setSyncedHoveredStrike(null);
      return;
    }
    return layoutSyncBus.subscribeOiHover((evt) => {
      if (evt.sourcePaneId === paneId) return;
      if (evt.symbol.toUpperCase() === symbol.toUpperCase()) {
        setSyncedHoveredStrike(evt.strike);
      } else {
        setSyncedHoveredStrike(null);
      }
    });
  }, [enabled, oiProfile.syncAcrossCharts, paneId, symbol]);

  // Active expiration group (synced across all panes via oiProfile.selectedExpiry)
  const expGroup = useMemo(() => {
    if (!chainData?.expirations?.length) return null;
    if (oiProfile.selectedExpiry) {
      const matched = chainData.expirations.find((e) => e.expiry === oiProfile.selectedExpiry);
      if (matched) return matched;
    }
    return chainData.expirations[0];
  }, [chainData, oiProfile.selectedExpiry]);

  const callColor = oiProfile.callColor || '#d95863';
  const putColor = oiProfile.putColor || '#2ea688';
  const isChangeMode = oiProfile.metric === 'oi_change';

  // Compute pixel layout for every visible strike bar using candle bar counts
  const computed = useMemo(() => {
    void syncVersion;
    void coordTick;
    void candlesLen;

    if (!enabled || !expGroup || !chart || !series || width < 140 || height < 100) {
      return null;
    }

    let priceScaleW = 68;
    try {
      const w = chart.priceScale('right').width();
      if (typeof w === 'number' && Number.isFinite(w) && w > 24 && w < 160) {
        priceScaleW = w;
      }
    } catch {
      // fallback to 68px
    }

    const plotRight = Math.max(60, width - priceScaleW);

    // Measure exact pixel width of 1 candle bar on this chart's current zoom & timeframe!
    let barSpacingPx = 8;
    try {
      const ts = chart.timeScale();
      const logicalRange = ts.getVisibleLogicalRange();
      if (logicalRange && logicalRange.to > logicalRange.from) {
        const visibleBars = Math.max(1, logicalRange.to - logicalRange.from);
        barSpacingPx = plotRight / visibleBars;
      } else {
        const x0 = ts.logicalToCoordinate(0 as Logical);
        const x1 = ts.logicalToCoordinate(1 as Logical);
        if (x0 !== null && x1 !== null && Math.abs(Number(x1) - Number(x0)) > 0.5) {
          barSpacingPx = Math.abs(Number(x1) - Number(x0));
        }
      }
    } catch {
      // fallback
    }

    const targetCandles = Math.max(3, Math.min(120, oiProfile.barLengthCandles || 20));
    // Exact candle-count length clamped safely within plot area (up to 78% of plot width)
    const maxBarW = Math.max(
      24,
      Math.min(plotRight * 0.78, targetCandles * barSpacingPx)
    );

    // Optional strike range window around spot
    let rows = expGroup.strikes;
    if (oiProfile.strikeRange > 0 && rows.length > oiProfile.strikeRange * 2 + 1) {
      let atmIdx = 0;
      let minDist = Infinity;
      rows.forEach((r, idx) => {
        const d = Math.abs(r.strike - liveSpot);
        if (d < minDist) {
          minDist = d;
          atmIdx = idx;
        }
      });
      rows = rows.slice(
        Math.max(0, atmIdx - oiProfile.strikeRange),
        Math.min(rows.length, atmIdx + oiProfile.strikeRange + 1)
      );
    }

    const getVal = (row: OptionStrikeRow, side: 'call' | 'put'): number => {
      const leg = side === 'call' ? row.call : row.put;
      if (oiProfile.metric === 'oi_change') return leg.oiChange ?? 0;
      if (oiProfile.metric === 'volume') return leg.volume;
      return leg.openInterest;
    };

    // Key levels across full expiration
    let maxCallRow = expGroup.strikes[0];
    let maxPutRow = expGroup.strikes[0];
    for (const r of expGroup.strikes) {
      if (getVal(r, 'call') > getVal(maxCallRow, 'call')) maxCallRow = r;
      if (getVal(r, 'put') > getVal(maxPutRow, 'put')) maxPutRow = r;
    }

    interface PlottedStrike {
      row: OptionStrikeRow;
      y: number;
      callVal: number;
      putVal: number;
    }

    const rawPlotted: PlottedStrike[] = [];
    for (const row of rows) {
      const yCoord = series.priceToCoordinate(row.strike);
      if (yCoord === null || !Number.isFinite(Number(yCoord))) continue;
      const y = Number(yCoord);
      if (y < 14 || y > height - 28) continue;
      rawPlotted.push({
        row,
        y,
        callVal: getVal(row, 'call'),
        putVal: getVal(row, 'put'),
      });
    }

    if (rawPlotted.length === 0) return null;

    // Sort top-to-bottom by Y coordinate
    rawPlotted.sort((a, b) => a.y - b.y);

    // On higher timeframes (e.g. 1D/1W), strikes can compress vertically to <6px apart.
    // Intelligently thin overlapping vertical slots while keeping highest-magnitude / key wall strikes
    // so bars remain bold and clearly visible to the eyes on EVERY timeframe!
    const minSlotPx = 9;
    const plotted: PlottedStrike[] = [];
    for (const item of rawPlotted) {
      const prev = plotted[plotted.length - 1];
      if (!prev || Math.abs(item.y - prev.y) >= minSlotPx) {
        plotted.push(item);
      } else {
        const itemIsKey =
          item.row.strike === maxCallRow?.strike || item.row.strike === maxPutRow?.strike;
        const prevIsKey =
          prev.row.strike === maxCallRow?.strike || prev.row.strike === maxPutRow?.strike;
        const itemMag = Math.max(Math.abs(item.callVal), Math.abs(item.putVal));
        const prevMag = Math.max(Math.abs(prev.callVal), Math.abs(prev.putVal));
        if ((itemIsKey && !prevIsKey) || (!prevIsKey && itemMag > prevMag)) {
          plotted[plotted.length - 1] = item;
        }
      }
    }

    // Measure median pixel distance between rendered strikes to size paired bars cleanly
    const gaps: number[] = [];
    for (let i = 1; i < plotted.length; i++) {
      const g = Math.abs(plotted[i].y - plotted[i - 1].y);
      if (g > 1) gaps.push(g);
    }
    gaps.sort((a, b) => a - b);
    const stepPx = gaps.length > 0 ? gaps[Math.floor(gaps.length / 2)] : 28;

    // Always keep at least 3px per bar (6px per strike pair) so it's clearly visible even on 1W!
    const barH = Math.max(3, Math.min(9, Math.floor((stepPx * 0.48) / 2)));
    const maxAbsVal = Math.max(
      1,
      ...plotted.map((p) => Math.max(Math.abs(p.callVal), Math.abs(p.putVal)))
    );

    const coordOrNull = (price: number): number | null => {
      const c = series.priceToCoordinate(price);
      if (c === null || !Number.isFinite(Number(c))) return null;
      const n = Number(c);
      return n >= 14 && n <= height - 28 ? n : null;
    };

    const maxCallY = maxCallRow ? coordOrNull(maxCallRow.strike) : null;
    const maxPutY = maxPutRow ? coordOrNull(maxPutRow.strike) : null;
    const maxPainY = expGroup.maxPain ? coordOrNull(expGroup.maxPain) : null;

    return {
      priceScaleW,
      plotRight,
      maxBarW,
      barSpacingPx,
      targetCandles,
      stepPx,
      barH,
      maxAbsVal,
      plotted,
      maxCallStrike: maxCallRow?.strike ?? null,
      maxPutStrike: maxPutRow?.strike ?? null,
      maxCallY,
      maxPutY,
      maxPainY,
    };
  }, [
    enabled,
    expGroup,
    chart,
    series,
    width,
    height,
    oiProfile.barLengthCandles,
    oiProfile.strikeRange,
    oiProfile.metric,
    liveSpot,
    syncVersion,
    coordTick,
    candlesLen,
  ]);

  if (!enabled || !computed || !expGroup) return null;

  const activeHighlightStrike = localHoveredStrike ?? syncedHoveredStrike;
  const hoveredItem =
    localHoveredStrike !== null
      ? computed.plotted.find((p) => p.row.strike === localHoveredStrike) ?? null
      : null;

  const handleZoneMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    let closest: { strike: number; dist: number } | null = null;
    for (const item of computed.plotted) {
      const dist = Math.abs(item.y - y);
      if (dist <= Math.max(12, computed.stepPx * 0.55)) {
        if (!closest || dist < closest.dist) {
          closest = { strike: item.row.strike, dist };
        }
      }
    }
    const nextStrike = closest ? closest.strike : null;
    if (nextStrike !== localHoveredStrike) {
      setLocalHoveredStrike(nextStrike);
      if (oiProfile.syncAcrossCharts) {
        layoutSyncBus.emitOiHover({
          sourcePaneId: paneId,
          symbol,
          strike: nextStrike,
        });
      }
    }
  };

  const handleZoneMouseLeave = () => {
    setLocalHoveredStrike(null);
    if (oiProfile.syncAcrossCharts) {
      layoutSyncBus.emitOiHover({
        sourcePaneId: paneId,
        symbol,
        strike: null,
      });
    }
  };

  const opacity = Math.max(0.25, Math.min(0.95, oiProfile.opacity));
  const showBarText = oiProfile.showLabels && computed.stepPx >= 22 && computed.maxBarW >= 58;
  const metricLabel =
    oiProfile.metric === 'oi_change'
      ? 'ΔOI'
      : oiProfile.metric === 'volume'
      ? 'Vol'
      : 'OI';

  return (
    <div className="pointer-events-none absolute inset-0 z-[6] overflow-hidden select-none">
      {/* SVG OI Profile Bars & Key Levels */}
      <svg width={width} height={height} className="block h-full w-full">
        {/* Optional Key OI Reference Dotted Lines (Resistance / Support / Max Pain) */}
        {oiProfile.showKeyLevels && (
          <g>
            {computed.maxCallY !== null && computed.maxCallStrike !== null && (
              <g>
                <line
                  x1={0}
                  y1={computed.maxCallY}
                  x2={computed.plotRight}
                  y2={computed.maxCallY}
                  stroke={callColor}
                  strokeWidth={1}
                  strokeDasharray="2 3"
                  opacity={0.5}
                />
                <text
                  x={Math.max(84, computed.plotRight - computed.maxBarW - 6)}
                  y={computed.maxCallY - 3}
                  textAnchor="end"
                  fill={callColor}
                  fontSize={9}
                  fontWeight={600}
                  opacity={0.9}
                >
                  {isChangeMode ? 'CE ΔMax' : 'CE Wall'}{' '}
                  {formatStrikeCompact(computed.maxCallStrike)}
                </text>
              </g>
            )}

            {computed.maxPutY !== null && computed.maxPutStrike !== null && (
              <g>
                <line
                  x1={0}
                  y1={computed.maxPutY}
                  x2={computed.plotRight}
                  y2={computed.maxPutY}
                  stroke={putColor}
                  strokeWidth={1}
                  strokeDasharray="2 3"
                  opacity={0.5}
                />
                <text
                  x={Math.max(84, computed.plotRight - computed.maxBarW - 6)}
                  y={computed.maxPutY + 10}
                  textAnchor="end"
                  fill={putColor}
                  fontSize={9}
                  fontWeight={600}
                  opacity={0.9}
                >
                  {isChangeMode ? 'PE ΔMax' : 'PE Wall'}{' '}
                  {formatStrikeCompact(computed.maxPutStrike)}
                </text>
              </g>
            )}

            {computed.maxPainY !== null &&
              expGroup.maxPain !== computed.maxCallStrike &&
              expGroup.maxPain !== computed.maxPutStrike && (
                <g>
                  <line
                    x1={0}
                    y1={computed.maxPainY}
                    x2={computed.plotRight}
                    y2={computed.maxPainY}
                    stroke="#F59E0B"
                    strokeWidth={1}
                    strokeDasharray="3 4"
                    opacity={0.4}
                  />
                </g>
              )}
          </g>
        )}

        {/* Paired Call OI (top) & Put OI (bottom) Horizontal Bars at each Strike */}
        {computed.plotted.map(({ row, y, callVal, putVal }) => {
          const callAbs = Math.abs(callVal);
          const putAbs = Math.abs(putVal);
          const callW = Math.max(2, (callAbs / computed.maxAbsVal) * computed.maxBarW);
          const putW = Math.max(2, (putAbs / computed.maxAbsVal) * computed.maxBarW);
          const callNeg = isChangeMode && callVal < 0;
          const putNeg = isChangeMode && putVal < 0;

          const isHighlighted = activeHighlightStrike === row.strike;
          const isMaxCall = computed.maxCallStrike === row.strike;
          const isMaxPut = computed.maxPutStrike === row.strike;

          const callTop = y - computed.barH - 0.5;
          const putTop = y + 0.5;

          const baseCallOp = isHighlighted
            ? Math.min(0.95, opacity + 0.25)
            : isMaxCall
            ? Math.min(0.88, opacity + 0.14)
            : opacity;
          const basePutOp = isHighlighted
            ? Math.min(0.95, opacity + 0.25)
            : isMaxPut
            ? Math.min(0.88, opacity + 0.14)
            : opacity;

          // For negative Change in OI (unwinding), draw translucent outlined/dashed bar
          const callFillOp = callNeg ? baseCallOp * 0.24 : baseCallOp;
          const putFillOp = putNeg ? basePutOp * 0.24 : basePutOp;

          const callIsDom = callAbs >= putAbs;
          const dominantVal = callIsDom ? callVal : putVal;
          const dominantW = Math.max(callW, putW);

          return (
            <g key={row.strike}>
              {/* Synchronized Strike Highlight Guide Line across ALL panes */}
              {isHighlighted && (
                <line
                  x1={0}
                  y1={y}
                  x2={computed.plotRight}
                  y2={y}
                  stroke="#94a3b8"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                  opacity={0.55}
                />
              )}

              {/* Call OI / ΔOI Bar (Top bar of strike pair) */}
              <rect
                x={computed.plotRight - callW}
                y={callTop}
                width={callW}
                height={computed.barH}
                rx={1}
                fill={callColor}
                fillOpacity={callFillOp}
                stroke={callNeg || isHighlighted || isMaxCall ? callColor : 'none'}
                strokeWidth={callNeg ? 1 : isHighlighted ? 1 : 0.6}
                strokeDasharray={callNeg ? '2 1.5' : undefined}
              />

              {/* Put OI / ΔOI Bar (Bottom bar of strike pair) */}
              <rect
                x={computed.plotRight - putW}
                y={putTop}
                width={putW}
                height={computed.barH}
                rx={1}
                fill={putColor}
                fillOpacity={putFillOp}
                stroke={putNeg || isHighlighted || isMaxPut ? putColor : 'none'}
                strokeWidth={putNeg ? 1 : isHighlighted ? 1 : 0.6}
                strokeDasharray={putNeg ? '2 1.5' : undefined}
              />

              {/* Optional Compact Value Label on prominent strikes */}
              {showBarText && (dominantW > computed.maxBarW * 0.3 || isHighlighted) && (
                <text
                  x={computed.plotRight - dominantW - 4}
                  y={y + 3}
                  textAnchor="end"
                  fill={callIsDom ? callColor : putColor}
                  fontSize={9}
                  fontWeight={isHighlighted ? 700 : 500}
                  opacity={isHighlighted ? 1 : 0.9}
                >
                  {isChangeMode
                    ? formatSignedVolume(dominantVal)
                    : formatVolume(Math.abs(dominantVal))}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Narrow Right-Edge Hover/Click Hit Zone strictly over the OI Profile Bars */}
      <div
        style={{
          right: computed.priceScaleW,
          width: Math.min(computed.maxBarW + 8, width * 0.45),
          top: 16,
          bottom: 28,
        }}
        onMouseMove={handleZoneMouseMove}
        onMouseLeave={handleZoneMouseLeave}
        onClick={(e) => {
          if (localHoveredStrike !== null) {
            e.stopPropagation();
            setRightPanelTab('options');
            setRightPanelOpen(true);
          }
        }}
        title="Hover strikes to inspect OI · Click to open Options Chain"
        className="pointer-events-auto absolute cursor-pointer"
      />

      {/* Compact On-Chart OI Expiry, Bar-Count & PCR Pill (Bottom-Right of Plot) */}
      <div
        style={{ right: computed.priceScaleW + 6, bottom: 30 }}
        className="pointer-events-auto absolute flex items-center gap-1.5 rounded border border-tv-border/70 bg-tv-surface/85 px-1.5 py-0.5 text-[9.5px] text-tv-muted backdrop-blur-sm tabular-nums"
      >
        <span className="inline-flex items-center gap-1">
          <span
            className="h-1.5 w-1.5 rounded-sm"
            style={{ backgroundColor: callColor }}
          />
          <span
            className="h-1.5 w-1.5 rounded-sm"
            style={{ backgroundColor: putColor }}
          />
        </span>
        <span className="font-semibold text-tv-text">{metricLabel}</span>
        <span>{expGroup.label}</span>
        <span>·</span>
        <span>{computed.targetCandles}b</span>
        <span>·</span>
        <span>
          PCR <strong className="text-tv-text">{expGroup.pcrOi.toFixed(2)}</strong>
        </span>
      </div>

      {/* Floating Strike Tooltip when hovering an OI Bar */}
      {hoveredItem && (
        <div
          style={{
            right: Math.min(
              width - 210,
              computed.priceScaleW + computed.maxBarW + 12
            ),
            top: Math.max(18, Math.min(height - 150, hoveredItem.y - 50)),
          }}
          className="tv-popover pointer-events-none absolute z-30 w-[212px] rounded-md px-2.5 py-2 text-[10.5px] tabular-nums"
        >
          <div className="mb-1 flex items-center justify-between border-b border-tv-border/70 pb-1">
            <span className="font-bold text-tv-text">
              {symbol.replace(/\.(NS|BO)$/, '')} {formatStrikeCompact(hoveredItem.row.strike)}
            </span>
            <span className="rounded bg-tv-hover px-1 py-0.5 text-[9px] font-semibold text-tv-muted">
              {expGroup.label} ({expGroup.dte}d)
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span
                className="flex items-center gap-1.5 font-medium"
                style={{ color: callColor }}
              >
                <span
                  className="h-2 w-2 rounded-sm"
                  style={{ backgroundColor: callColor }}
                />
                Call {oiProfile.metric === 'oi_change' ? 'ΔOI' : oiProfile.metric === 'volume' ? 'Vol' : 'OI'}
              </span>
              <span className="font-semibold text-tv-text">
                {isChangeMode
                  ? formatSignedVolume(hoveredItem.callVal)
                  : formatVolume(hoveredItem.callVal)}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span
                className="flex items-center gap-1.5 font-medium"
                style={{ color: putColor }}
              >
                <span
                  className="h-2 w-2 rounded-sm"
                  style={{ backgroundColor: putColor }}
                />
                Put {oiProfile.metric === 'oi_change' ? 'ΔOI' : oiProfile.metric === 'volume' ? 'Vol' : 'OI'}
              </span>
              <span className="font-semibold text-tv-text">
                {isChangeMode
                  ? formatSignedVolume(hoveredItem.putVal)
                  : formatVolume(hoveredItem.putVal)}
              </span>
            </div>

            {/* Secondary line showing Chg OI when in Total OI mode, or Total OI when in Chg OI mode */}
            <div className="flex items-center justify-between border-t border-tv-border/40 pt-1 text-[9.5px] text-tv-muted">
              <span>
                {isChangeMode ? 'Total OI:' : 'Chg OI:'}
              </span>
              <span>
                CE{' '}
                <strong className="text-tv-text">
                  {isChangeMode
                    ? formatVolume(hoveredItem.row.call.openInterest)
                    : formatSignedVolume(hoveredItem.row.call.oiChange ?? 0)}
                </strong>{' '}
                · PE{' '}
                <strong className="text-tv-text">
                  {isChangeMode
                    ? formatVolume(hoveredItem.row.put.openInterest)
                    : formatSignedVolume(hoveredItem.row.put.oiChange ?? 0)}
                </strong>
              </span>
            </div>
          </div>

          <div className="mt-1 flex items-center justify-between border-t border-tv-border/60 pt-1 text-[9.5px] text-tv-muted">
            <span>
              CE {hoveredItem.row.call.lastPrice.toFixed(1)} · PE{' '}
              {hoveredItem.row.put.lastPrice.toFixed(1)}
            </span>
            <span>
              PCR{' '}
              <strong className="text-tv-text">
                {(
                  hoveredItem.row.put.openInterest /
                  Math.max(1, hoveredItem.row.call.openInterest)
                ).toFixed(2)}
              </strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
