'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IChartApi, ISeriesApi, Time } from 'lightweight-charts';
import { Candle, ChartSettings, ChartType } from '@/types/trading';
import { KagiSegment, PnFColumn } from '@/lib/marketData';
import { formatVolume } from '@/lib/symbols';

export const OVERLAY_CHART_TYPES = new Set<ChartType>([
  'volume_candles',
  'hlc_area',
  'volume_footprint',
  'tpo',
  'session_volume_profile',
  'kagi',
  'point_and_figure',
]);

interface ChartStyleOverlayProps {
  chartType: ChartType;
  chart: IChartApi | null;
  series: ISeriesApi<'Candlestick' | 'Bar' | 'Line' | 'Area' | 'Baseline' | 'Histogram'> | null;
  containerRef: React.RefObject<HTMLDivElement | null>;
  width: number;
  height: number;
  candles: Candle[];
  kagiSegments?: KagiSegment[];
  pnfColumns?: PnFColumn[];
  settings: ChartSettings;
  syncVersion: number;
}

const TPO_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const TPO_COLORS = [
  '#2962FF',
  '#089981',
  '#26A69A',
  '#7E57C2',
  '#EC407A',
  '#FF9800',
  '#00BCD4',
  '#4CAF50',
];

export function ChartStyleOverlay({
  chartType,
  chart,
  series,
  containerRef,
  width,
  height,
  candles,
  kagiSegments,
  pnfColumns,
  settings,
  syncVersion,
}: ChartStyleOverlayProps) {
  const isNeeded = OVERLAY_CHART_TYPES.has(chartType);
  const [coordTick, setCoordTick] = useState(0);
  const rafRef = useRef<number | null>(null);

  // Stay 60fps locked to vertical Y-axis drag / wheel zoom / resize
  useEffect(() => {
    if (!isNeeded || !chart || !containerRef.current) return;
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
  }, [isNeeded, chart, containerRef]);

  const geometry = useMemo(() => {
    void syncVersion;
    void coordTick;

    if (!isNeeded || !chart || !series || width < 100 || height < 80 || candles.length === 0) {
      return null;
    }

    let priceScaleW = 68;
    try {
      const w = chart.priceScale('right').width();
      if (typeof w === 'number' && Number.isFinite(w) && w > 24 && w < 160) {
        priceScaleW = w;
      }
    } catch {
      // fallback
    }

    const plotRight = Math.max(40, width - priceScaleW);
    const plotBottom = Math.max(40, height - 26);
    const ts = chart.timeScale();

    const range = ts.getVisibleLogicalRange();
    const visibleBarCount =
      range && range.to > range.from ? Math.max(1, range.to - range.from) : 80;
    const barSpacingPx = plotRight / visibleBarCount;

    const toX = (t: number): number | null => {
      const c = ts.timeToCoordinate(t as Time);
      return c !== null && Number.isFinite(Number(c)) ? Number(c) : null;
    };
    const toY = (p: number): number | null => {
      const c = series.priceToCoordinate(p);
      return c !== null && Number.isFinite(Number(c)) ? Number(c) : null;
    };

    return {
      plotRight,
      plotBottom,
      barSpacingPx,
      range,
      toX,
      toY,
    };
  }, [isNeeded, chart, series, width, height, candles.length, syncVersion, coordTick]);

  if (!isNeeded || !geometry) return null;

  const { plotRight, plotBottom, barSpacingPx, range, toX, toY } = geometry;
  const clipId = `chart-style-clip-${chartType}-${width}-${height}`;

  const fromIdx = range
    ? Math.max(0, Math.floor(range.from) - 2)
    : Math.max(0, candles.length - 120);
  const toIdx = range
    ? Math.min(candles.length - 1, Math.ceil(range.to) + 2)
    : candles.length - 1;
  const visibleCandles = candles.slice(fromIdx, toIdx + 1);

  return (
    <svg
      width={width}
      height={height}
      className="pointer-events-none absolute inset-0 z-[4] overflow-hidden"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={0} y={0} width={plotRight} height={plotBottom} />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {/* 1. VOLUME CANDLES — Width proportional to relative candle volume */}
        {chartType === 'volume_candles' && (() => {
          const avgVol =
            visibleCandles.reduce((s, c) => s + Math.max(1, c.volume), 0) /
            Math.max(1, visibleCandles.length);

          return visibleCandles.map((c) => {
            const x = toX(c.time);
            const yO = toY(c.open);
            const yC = toY(c.close);
            const yH = toY(c.high);
            const yL = toY(c.low);
            if (x === null || yO === null || yC === null || yH === null || yL === null) {
              return null;
            }
            const isUp = c.close >= c.open;
            const color = isUp ? settings.upColor : settings.downColor;
            const wickColor = isUp ? settings.wickUpColor : settings.wickDownColor;
            const volRatio = Math.sqrt(Math.max(0.15, c.volume / Math.max(1, avgVol)));
            const bodyW = Math.max(
              2,
              Math.min(barSpacingPx * 1.45, Math.max(2, barSpacingPx * 0.65 * volRatio))
            );
            const top = Math.min(yO, yC);
            const bodyH = Math.max(1.5, Math.abs(yC - yO));

            return (
              <g key={c.time}>
                <line
                  x1={x}
                  y1={yH}
                  x2={x}
                  y2={yL}
                  stroke={wickColor}
                  strokeWidth={1.1}
                />
                <rect
                  x={x - bodyW / 2}
                  y={top}
                  width={bodyW}
                  height={bodyH}
                  fill={color}
                  fillOpacity={Math.min(0.95, 0.55 + volRatio * 0.25)}
                  stroke={color}
                  strokeWidth={0.75}
                  rx={0.5}
                />
              </g>
            );
          });
        })()}

        {/* 2. HLC AREA — High-to-Close green band + Close-to-Low red band */}
        {chartType === 'hlc_area' && (() => {
          const pts: { x: number; yH: number; yC: number; yL: number }[] = [];
          for (const c of visibleCandles) {
            const x = toX(c.time);
            const yH = toY(c.high);
            const yC = toY(c.close);
            const yL = toY(c.low);
            if (x !== null && yH !== null && yC !== null && yL !== null) {
              pts.push({ x, yH, yC, yL });
            }
          }
          if (pts.length < 2) return null;

          const highLine = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yH.toFixed(1)}`).join(' ');
          const closeLine = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yC.toFixed(1)}`).join(' ');
          const lowLine = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yL.toFixed(1)}`).join(' ');

          const closeBack = [...pts]
            .reverse()
            .map((p) => `L ${p.x.toFixed(1)} ${p.yC.toFixed(1)}`)
            .join(' ');
          const lowBack = [...pts]
            .reverse()
            .map((p) => `L ${p.x.toFixed(1)} ${p.yL.toFixed(1)}`)
            .join(' ');

          const upperPoly = `${highLine} ${closeBack} Z`;
          const lowerPoly = `${closeLine} ${lowBack} Z`;

          return (
            <g>
              <path d={upperPoly} fill={settings.upColor} fillOpacity={0.24} />
              <path d={lowerPoly} fill={settings.downColor} fillOpacity={0.24} />
              <path d={highLine} fill="none" stroke={settings.upColor} strokeWidth={1.15} opacity={0.85} />
              <path d={lowLine} fill="none" stroke={settings.downColor} strokeWidth={1.15} opacity={0.85} />
              <path d={closeLine} fill="none" stroke="#94a3b8" strokeWidth={1.5} />
            </g>
          );
        })()}

        {/* 3. VOLUME FOOTPRINT — Per-bar Bid x Ask Order Flow Clusters + Bar POC */}
        {chartType === 'volume_footprint' && (() => {
          const maxRenderBars = 70;
          const step = Math.max(1, Math.ceil(visibleCandles.length / maxRenderBars));
          const bars = visibleCandles.filter((_, idx) => idx % step === 0);
          const showNumbers = barSpacingPx >= 42;
          const cellW = Math.max(6, Math.min(barSpacingPx * 0.88, 72));
          const halfW = cellW / 2;

          return bars.map((c) => {
            const x = toX(c.time);
            const yH = toY(c.high);
            const yL = toY(c.low);
            const yO = toY(c.open);
            const yC = toY(c.close);
            if (x === null || yH === null || yL === null || yO === null || yC === null) {
              return null;
            }
            const spanPx = Math.max(10, Math.abs(yL - yH));
            const levels = Math.max(3, Math.min(8, Math.floor(spanPx / (showNumbers ? 13 : 7))));
            const rowH = spanPx / levels;
            const isUp = c.close >= c.open;
            const rangeP = Math.max(1e-9, c.high - c.low);

            // Deterministic realistic Bid/Ask volume distribution across price levels
            const clusters: { yTop: number; bid: number; ask: number; total: number }[] = [];
            let maxTotal = 1;
            let pocIdx = 0;

            for (let k = 0; k < levels; k++) {
              const frac = (k + 0.5) / levels; // 0 = high, 1 = low
              const priceAtRow = c.high - frac * rangeP;
              const bodyDist = Math.abs(priceAtRow - (c.open + c.close) / 2) / rangeP;
              const weight = Math.exp(-bodyDist * 3.2) + 0.25;
              const rowVol = (c.volume / levels) * weight;
              // Buy aggression heavier on bullish bars and upper price tests
              const seed = Math.sin(c.time * 0.013 + k * 2.17) * 0.5 + 0.5;
              const buyShare = Math.max(
                0.15,
                Math.min(0.85, (isUp ? 0.56 : 0.42) + (0.5 - frac) * 0.22 + (seed - 0.5) * 0.3)
              );
              const ask = Math.round(rowVol * buyShare);
              const bid = Math.round(rowVol * (1 - buyShare));
              const total = ask + bid;
              if (total > maxTotal) {
                maxTotal = total;
                pocIdx = k;
              }
              clusters.push({ yTop: Math.min(yH, yL) + k * rowH, bid, ask, total });
            }

            return (
              <g key={c.time}>
                {/* Slim vertical OHLC candle spine on left of footprint */}
                <line
                  x1={x - halfW - 2}
                  y1={yH}
                  x2={x - halfW - 2}
                  y2={yL}
                  stroke={isUp ? settings.upColor : settings.downColor}
                  strokeWidth={1.2}
                />
                <rect
                  x={x - halfW - 4}
                  y={Math.min(yO, yC)}
                  width={3.5}
                  height={Math.max(2, Math.abs(yC - yO))}
                  fill={isUp ? settings.upColor : settings.downColor}
                />

                {clusters.map((cl, idx) => {
                  const delta = cl.ask - cl.bid;
                  const intensity = Math.max(0.18, Math.min(0.75, cl.total / maxTotal));
                  const fill = delta >= 0 ? settings.upColor : settings.downColor;
                  const isPoc = idx === pocIdx;
                  return (
                    <g key={idx}>
                      <rect
                        x={x - halfW + 1}
                        y={cl.yTop + 0.5}
                        width={Math.max(4, cellW - 2)}
                        height={Math.max(2, rowH - 1)}
                        rx={1}
                        fill={fill}
                        fillOpacity={intensity * 0.55}
                        stroke={isPoc ? '#F59E0B' : fill}
                        strokeWidth={isPoc ? 1.1 : 0.35}
                        strokeOpacity={isPoc ? 0.95 : 0.45}
                      />
                      {showNumbers && rowH >= 11 && (
                        <text
                          x={x}
                          y={cl.yTop + rowH * 0.72}
                          textAnchor="middle"
                          fill="#e2e8f0"
                          fontSize={8.5}
                          fontWeight={isPoc ? 700 : 500}
                        >
                          {formatVolume(cl.bid)}×{formatVolume(cl.ask)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          });
        })()}

        {/* 4. TIME PRICE OPPORTUNITY (TPO / Market Profile) */}
        {chartType === 'tpo' && (() => {
          if (visibleCandles.length < 4) return null;
          // Partition visible bars into 3–6 clean Market Profile sessions
          const targetSessions = Math.max(
            2,
            Math.min(6, Math.round(plotRight / 170))
          );
          const sessionSize = Math.max(4, Math.ceil(visibleCandles.length / targetSessions));
          const sessions: Candle[][] = [];
          for (let i = 0; i < visibleCandles.length; i += sessionSize) {
            const slice = visibleCandles.slice(i, i + sessionSize);
            if (slice.length >= 2) sessions.push(slice);
          }

          return sessions.map((sess, sIdx) => {
            const xStart = toX(sess[0].time);
            const xEnd = toX(sess[sess.length - 1].time);
            if (xStart === null || xEnd === null) return null;
            const sessWidth = Math.max(36, Math.abs(xEnd - xStart));

            let minP = Infinity;
            let maxP = -Infinity;
            for (const c of sess) {
              if (c.low < minP) minP = c.low;
              if (c.high > maxP) maxP = c.high;
            }
            const yTop = toY(maxP);
            const yBot = toY(minP);
            if (yTop === null || yBot === null) return null;
            const heightPx = Math.max(24, Math.abs(yBot - yTop));
            const rows = Math.max(8, Math.min(28, Math.floor(heightPx / 11)));
            const rowPriceStep = (maxP - minP) / rows;
            if (rowPriceStep <= 0) return null;
            const rowPx = heightPx / rows;

            // Build TPO letter stacks per row
            const grid: { letter: string; color: string }[][] = Array.from(
              { length: rows },
              () => []
            );
            let totalTpos = 0;

            sess.forEach((c, pIdx) => {
              const letter = TPO_LETTERS[pIdx % TPO_LETTERS.length];
              const color = TPO_COLORS[pIdx % TPO_COLORS.length];
              const lowRow = Math.max(0, Math.floor((c.low - minP) / rowPriceStep));
              const highRow = Math.min(rows - 1, Math.floor((c.high - minP) / rowPriceStep));
              for (let r = lowRow; r <= highRow; r++) {
                grid[r].push({ letter, color });
                totalTpos++;
              }
            });

            // Find POC (widest TPO row) & 70% Value Area
            let pocRow = 0;
            let maxCols = 1;
            grid.forEach((rowArr, r) => {
              if (rowArr.length > maxCols) {
                maxCols = rowArr.length;
                pocRow = r;
              }
            });

            const vaTarget = totalTpos * 0.7;
            let vaAccum = grid[pocRow].length;
            let valRow = pocRow;
            let vahRow = pocRow;
            while (vaAccum < vaTarget && (valRow > 0 || vahRow < rows - 1)) {
              const upCount = vahRow + 1 < rows ? grid[vahRow + 1].length : -1;
              const dnCount = valRow - 1 >= 0 ? grid[valRow - 1].length : -1;
              if (upCount >= dnCount && vahRow + 1 < rows) {
                vahRow++;
                vaAccum += grid[vahRow].length;
              } else if (valRow - 1 >= 0) {
                valRow--;
                vaAccum += grid[valRow].length;
              } else {
                break;
              }
            }

            const tileW = Math.max(4, Math.min(11, (sessWidth * 0.88) / Math.max(4, maxCols)));
            const showLetters = tileW >= 8 && rowPx >= 10;
            const leftX = Math.min(xStart, xEnd);

            // Initial Balance (first 2 periods) vertical bar
            const ibHigh = Math.max(sess[0].high, sess[1]?.high ?? sess[0].high);
            const ibLow = Math.min(sess[0].low, sess[1]?.low ?? sess[0].low);
            const yIbTop = toY(ibHigh);
            const yIbBot = toY(ibLow);
            const yPoc = toY(minP + (pocRow + 0.5) * rowPriceStep);

            return (
              <g key={`tpo-${sIdx}`}>
                {/* Session vertical separator */}
                <line
                  x1={leftX}
                  y1={0}
                  x2={leftX}
                  y2={plotBottom}
                  stroke="#787B86"
                  strokeWidth={0.7}
                  strokeDasharray="2 3"
                  opacity={0.35}
                />

                {/* Initial Balance (IB) vertical marker */}
                {yIbTop !== null && yIbBot !== null && (
                  <line
                    x1={leftX + 2}
                    y1={yIbTop}
                    x2={leftX + 2}
                    y2={yIbBot}
                    stroke="#2962FF"
                    strokeWidth={2.5}
                    opacity={0.85}
                  />
                )}

                {/* TPO Tiles per price row */}
                {grid.map((rowArr, r) => {
                  const priceMid = minP + (r + 0.5) * rowPriceStep;
                  const yRow = toY(priceMid);
                  if (yRow === null) return null;
                  const isPoc = r === pocRow;
                  const inVa = r >= valRow && r <= vahRow;

                  return (
                    <g key={r}>
                      {rowArr.map((tile, colIdx) => (
                        <g key={colIdx}>
                          <rect
                            x={leftX + 5 + colIdx * (tileW + 0.8)}
                            y={yRow - rowPx / 2 + 0.5}
                            width={tileW}
                            height={Math.max(2, rowPx - 1)}
                            rx={1}
                            fill={isPoc ? '#F59E0B' : tile.color}
                            fillOpacity={isPoc ? 0.85 : inVa ? 0.52 : 0.25}
                          />
                          {showLetters && (
                            <text
                              x={leftX + 5 + colIdx * (tileW + 0.8) + tileW / 2}
                              y={yRow + 3}
                              textAnchor="middle"
                              fill={isPoc ? '#000' : '#f1f5f9'}
                              fontSize={8}
                              fontWeight={isPoc ? 700 : 500}
                            >
                              {tile.letter}
                            </text>
                          )}
                        </g>
                      ))}
                    </g>
                  );
                })}

                {/* Session TPO POC Line */}
                {yPoc !== null && (
                  <line
                    x1={leftX + 4}
                    y1={yPoc}
                    x2={leftX + sessWidth}
                    y2={yPoc}
                    stroke="#F59E0B"
                    strokeWidth={1.2}
                    strokeDasharray="3 2"
                    opacity={0.85}
                  />
                )}
              </g>
            );
          });
        })()}

        {/* 5. SESSION VOLUME PROFILE — Per-Session Horizontal Volume Histograms + POC */}
        {chartType === 'session_volume_profile' && (() => {
          if (visibleCandles.length < 4) return null;
          const targetSessions = Math.max(
            2,
            Math.min(6, Math.round(plotRight / 170))
          );
          const sessionSize = Math.max(4, Math.ceil(visibleCandles.length / targetSessions));
          const sessions: Candle[][] = [];
          for (let i = 0; i < visibleCandles.length; i += sessionSize) {
            const slice = visibleCandles.slice(i, i + sessionSize);
            if (slice.length >= 2) sessions.push(slice);
          }

          return sessions.map((sess, sIdx) => {
            const xStart = toX(sess[0].time);
            const xEnd = toX(sess[sess.length - 1].time);
            if (xStart === null || xEnd === null) return null;
            const leftX = Math.min(xStart, xEnd);
            const sessWidth = Math.max(36, Math.abs(xEnd - xStart));
            const maxHistW = sessWidth * 0.48;

            let minP = Infinity;
            let maxP = -Infinity;
            for (const c of sess) {
              if (c.low < minP) minP = c.low;
              if (c.high > maxP) maxP = c.high;
            }
            const rows = 20;
            const step = (maxP - minP) / rows;
            if (step <= 0) return null;

            const buckets = Array.from({ length: rows }, (_, idx) => ({
              priceLow: minP + idx * step,
              priceHigh: minP + (idx + 1) * step,
              up: 0,
              down: 0,
              total: 0,
            }));

            for (const c of sess) {
              const lo = Math.max(0, Math.floor((c.low - minP) / step));
              const hi = Math.min(rows - 1, Math.floor((c.high - minP) / step));
              const perRow = c.volume / Math.max(1, hi - lo + 1);
              for (let r = lo; r <= hi; r++) {
                if (c.close >= c.open) buckets[r].up += perRow;
                else buckets[r].down += perRow;
                buckets[r].total += perRow;
              }
            }

            let pocIdx = 0;
            let maxVol = 1;
            buckets.forEach((b, i) => {
              if (b.total > maxVol) {
                maxVol = b.total;
                pocIdx = i;
              }
            });

            const pocMid = (buckets[pocIdx].priceLow + buckets[pocIdx].priceHigh) / 2;
            const yPoc = toY(pocMid);

            return (
              <g key={`svp-${sIdx}`}>
                <line
                  x1={leftX}
                  y1={0}
                  x2={leftX}
                  y2={plotBottom}
                  stroke="#787B86"
                  strokeWidth={0.75}
                  strokeDasharray="2 3"
                  opacity={0.35}
                />

                {buckets.map((b, r) => {
                  const y1 = toY(b.priceHigh);
                  const y2 = toY(b.priceLow);
                  if (y1 === null || y2 === null || b.total <= 0) return null;
                  const top = Math.min(y1, y2);
                  const barH = Math.max(2, Math.abs(y2 - y1) - 1);
                  const totalW = (b.total / maxVol) * maxHistW;
                  const upW = (b.up / b.total) * totalW;
                  const downW = totalW - upW;
                  const isPoc = r === pocIdx;

                  return (
                    <g key={r}>
                      <rect
                        x={leftX + 1}
                        y={top}
                        width={upW}
                        height={barH}
                        fill={isPoc ? '#F59E0B' : settings.upColor}
                        fillOpacity={isPoc ? 0.72 : 0.34}
                      />
                      <rect
                        x={leftX + 1 + upW}
                        y={top}
                        width={downW}
                        height={barH}
                        fill={isPoc ? '#F59E0B' : settings.downColor}
                        fillOpacity={isPoc ? 0.55 : 0.34}
                      />
                    </g>
                  );
                })}

                {yPoc !== null && (
                  <line
                    x1={leftX}
                    y1={yPoc}
                    x2={leftX + sessWidth}
                    y2={yPoc}
                    stroke="#F59E0B"
                    strokeWidth={1.3}
                    strokeDasharray="4 2"
                    opacity={0.85}
                  />
                )}
              </g>
            );
          });
        })()}

        {/* 6. KAGI CHART — Thick Yang (bullish) & Thin Yin (bearish) stepped vertical path */}
        {chartType === 'kagi' && kagiSegments && kagiSegments.length > 0 && (() => {
          const plotted: {
            x: number;
            yOpen: number;
            yClose: number;
            yInf: number | null;
            yang: boolean;
            prevYang: boolean;
          }[] = [];

          for (let i = 0; i < kagiSegments.length; i++) {
            const seg = kagiSegments[i];
            const x = toX(seg.time);
            const yOpen = toY(seg.open);
            const yClose = toY(seg.close);
            if (x === null || yOpen === null || yClose === null) continue;
            const yInf = seg.inflectionPrice !== null ? toY(seg.inflectionPrice) : null;
            const prevYang = i > 0 ? kagiSegments[i - 1].yang : seg.yang;
            plotted.push({ x, yOpen, yClose, yInf, yang: seg.yang, prevYang });
          }

          return plotted.map((p, idx) => {
            const prev = idx > 0 ? plotted[idx - 1] : null;
            const yangStroke = settings.upColor;
            const yinStroke = settings.downColor;
            const curColor = p.yang ? yangStroke : yinStroke;
            const curWidth = p.yang ? 3.2 : 1.5;

            return (
              <g key={idx}>
                {/* Horizontal connector from previous Kagi column */}
                {prev && (
                  <line
                    x1={prev.x}
                    y1={prev.yClose}
                    x2={p.x}
                    y2={p.yOpen}
                    stroke={prev.yang ? yangStroke : yinStroke}
                    strokeWidth={prev.yang ? 2.6 : 1.5}
                    strokeLinecap="square"
                  />
                )}

                {/* Vertical Kagi stroke (split at shoulder/waist inflection if polarity flipped!) */}
                {p.yInf !== null && p.yang !== p.prevYang ? (
                  <>
                    <line
                      x1={p.x}
                      y1={p.yOpen}
                      x2={p.x}
                      y2={p.yInf}
                      stroke={p.prevYang ? yangStroke : yinStroke}
                      strokeWidth={p.prevYang ? 3.2 : 1.5}
                      strokeLinecap="round"
                    />
                    <line
                      x1={p.x}
                      y1={p.yInf}
                      x2={p.x}
                      y2={p.yClose}
                      stroke={curColor}
                      strokeWidth={curWidth}
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <line
                    x1={p.x}
                    y1={p.yOpen}
                    x2={p.x}
                    y2={p.yClose}
                    stroke={curColor}
                    strokeWidth={curWidth}
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          });
        })()}

        {/* 7. POINT & FIGURE — Rising X columns (green) & Falling O columns (red) */}
        {chartType === 'point_and_figure' && pnfColumns && pnfColumns.length > 0 && (() => {
          return pnfColumns.map((col, idx) => {
            const x = toX(col.time);
            const yHigh = toY(col.high);
            const yLow = toY(col.low);
            if (x === null || yHigh === null || yLow === null) return null;

            const topY = Math.min(yHigh, yLow);
            const spanY = Math.max(8, Math.abs(yLow - yHigh));
            const count = Math.max(1, Math.min(40, col.boxes));
            const boxH = spanY / count;
            const r = Math.max(2.2, Math.min(barSpacingPx * 0.36, boxH * 0.42, 7.5));
            const color = col.dir === 'X' ? settings.upColor : settings.downColor;

            return (
              <g key={idx}>
                {Array.from({ length: count }, (_, bIdx) => {
                  const cy = topY + (bIdx + 0.5) * boxH;
                  if (col.dir === 'X') {
                    return (
                      <g key={bIdx} stroke={color} strokeWidth={1.6} strokeLinecap="round">
                        <line x1={x - r} y1={cy - r} x2={x + r} y2={cy + r} />
                        <line x1={x + r} y1={cy - r} x2={x - r} y2={cy + r} />
                      </g>
                    );
                  }
                  return (
                    <circle
                      key={bIdx}
                      cx={x}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke={color}
                      strokeWidth={1.55}
                    />
                  );
                })}
              </g>
            );
          });
        })()}
      </g>
    </svg>
  );
}
