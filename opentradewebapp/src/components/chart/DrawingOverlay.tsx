'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { IChartApi, ISeriesApi, Time } from 'lightweight-charts';
import { Candle, DrawingObject, DrawingPoint, DrawingToolType, Timeframe } from '@/types/trading';
import { useTrading } from '@/lib/store';
import { formatPrice, SYMBOL_MAP } from '@/lib/symbols';
import { getTimeframeSeconds } from '@/lib/marketData';
import { Copy, Lock, Trash2, Unlock } from 'lucide-react';

interface DrawingOverlayProps {
  chart: IChartApi | null;
  series: ISeriesApi<'Candlestick' | 'Bar' | 'Line' | 'Area' | 'Baseline' | 'Histogram'> | null;
  candles: Candle[];
  width: number;
  height: number;
  symbol: string;
  paneId: string;
  paneTimeframe: Timeframe;
  isActive: boolean;
}

const FIB_LEVELS = [
  { ratio: 0, color: '#787B86', bg: 'rgba(120, 123, 134, 0.08)' },
  { ratio: 0.236, color: '#F23645', bg: 'rgba(242, 54, 69, 0.08)' },
  { ratio: 0.382, color: '#FF9800', bg: 'rgba(255, 152, 0, 0.08)' },
  { ratio: 0.5, color: '#089981', bg: 'rgba(8, 153, 129, 0.09)' },
  { ratio: 0.618, color: '#00BCD4', bg: 'rgba(0, 188, 212, 0.09)' },
  { ratio: 0.786, color: '#2962FF', bg: 'rgba(41, 98, 255, 0.08)' },
  { ratio: 1, color: '#787B86', bg: 'rgba(120, 123, 134, 0.06)' },
];

const DRAWING_COLORS = [
  '#2962FF',
  '#089981',
  '#F23645',
  '#FF9800',
  '#9C27B0',
  '#00BCD4',
  '#E91E63',
  '#D1D4DC',
  '#FFEB3B',
];

function strokeDashArray(style: 'solid' | 'dashed' | 'dotted'): string | undefined {
  if (style === 'dashed') return '6 4';
  if (style === 'dotted') return '2 3';
  return undefined;
}

export function DrawingOverlay({
  chart,
  series,
  candles,
  width,
  height,
  symbol,
  paneId,
  paneTimeframe,
  isActive,
}: DrawingOverlayProps) {
  const {
    activeTool,
    setActiveTool,
    activeSticker,
    drawings,
    selectedDrawingId,
    setSelectedDrawingId,
    addDrawing,
    updateDrawing,
    deleteDrawing,
    drawingColor,
    setDrawingColor,
    drawingLineWidth,
    setDrawingLineWidth,
    drawingLineStyle,
    setDrawingLineStyle,
    settings,
    syncDrawings,
  } = useTrading();

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [, setTick] = useState(0);

  // Active in-progress drawing state
  const [draftPoints, setDraftPoints] = useState<DrawingPoint[]>([]);
  const [hoverPoint, setHoverPoint] = useState<DrawingPoint | null>(null);
  const [isBrushDown, setIsBrushDown] = useState(false);

  // Dragging existing drawing or anchor handle
  const [dragState, setDragState] = useState<{
    drawingId: string;
    mode: 'move' | 'handle';
    handleIndex?: number;
    startPointer: DrawingPoint;
    origPoints: DrawingPoint[];
  } | null>(null);

  // Inline text prompt modal
  const [textInputPos, setTextInputPos] = useState<{
    x: number;
    y: number;
    point: DrawingPoint;
    tool: DrawingToolType;
  } | null>(null);
  const [textValue, setTextValue] = useState('');

  const decimals = SYMBOL_MAP[symbol]?.decimals ?? 2;
  const stepSec = getTimeframeSeconds(paneTimeframe);

  // Re-render SVG whenever chart zooms, pans, or resizes
  useEffect(() => {
    if (!chart) return;
    const ts = chart.timeScale();
    const forceUpdate = () => setTick((t) => (t + 1) % 100000);
    ts.subscribeVisibleLogicalRangeChange(forceUpdate);
    ts.subscribeSizeChange(forceUpdate);
    return () => {
      ts.unsubscribeVisibleLogicalRangeChange(forceUpdate);
      ts.unsubscribeSizeChange(forceUpdate);
    };
  }, [chart]);

  // Keyboard shortcuts: Escape cancels tool/selection, Delete removes selected drawing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if (e.key === 'Escape') {
        setDraftPoints([]);
        setHoverPoint(null);
        setTextInputPos(null);
        setSelectedDrawingId(null);
        setActiveTool('cursor');
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawingId) {
        e.preventDefault();
        deleteDrawing(selectedDrawingId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDrawingId, deleteDrawing, setSelectedDrawingId, setActiveTool]);

  // Convert (time, price) -> (x, y) pixel coords with extrapolation beyond candle range
  const toXY = useCallback(
    (pt: DrawingPoint): { x: number; y: number } | null => {
      if (!chart || !series || candles.length < 2) return null;
      const y = series.priceToCoordinate(pt.price);
      if (y === null || !Number.isFinite(y)) return null;

      const ts = chart.timeScale();
      let x = ts.timeToCoordinate(pt.time as Time);
      if (x === null) {
        // Extrapolate via logical index relative to last candle
        const last = candles[candles.length - 1];
        const first = candles[0];
        const barOffset = (pt.time - last.time) / stepSec;
        const lastIdx = candles.length - 1;
        const approxLogical = lastIdx + barOffset;
        x = ts.logicalToCoordinate(approxLogical as unknown as never);
        if (x === null && pt.time < first.time) {
          const offsetFromFirst = (pt.time - first.time) / stepSec;
          x = ts.logicalToCoordinate(offsetFromFirst as unknown as never);
        }
      }
      if (x === null || !Number.isFinite(x)) return null;
      return { x: Number(x), y: Number(y) };
    },
    [chart, series, candles, stepSec]
  );

  // Convert (x, y) pixel coords -> (time, price) with optional OHLC magnet snapping
  const fromXY = useCallback(
    (x: number, y: number): DrawingPoint | null => {
      if (!chart || !series || candles.length < 2) return null;
      const rawPrice = series.coordinateToPrice(y);
      if (rawPrice === null || !Number.isFinite(rawPrice)) return null;

      const ts = chart.timeScale();
      const rawTime = ts.coordinateToTime(x);
      let time: number;
      if (rawTime !== null) {
        time = Number(rawTime);
      } else {
        const logical = ts.coordinateToLogical(x);
        if (logical === null) return null;
        const last = candles[candles.length - 1];
        const barDiff = Number(logical) - (candles.length - 1);
        time = Math.round(last.time + barDiff * stepSec);
      }

      let price = Number(rawPrice);

      // Magnet mode: Weak snaps within 26px of OHLC; Strong always snaps to nearest candle OHLC
      if (settings.magnetMode) {
        const isStrong = settings.magnetStrength === 'strong';
        const maxSnapPx = isStrong ? 9999 : 26;
        let nearest: Candle | null = null;
        let minDiff = Infinity;
        for (const c of candles) {
          const d = Math.abs(c.time - time);
          if (d < minDiff) {
            minDiff = d;
            nearest = c;
          }
        }
        if (nearest && (isStrong || minDiff <= stepSec * 1.8)) {
          const candidates = [nearest.open, nearest.high, nearest.low, nearest.close];
          let closest = price;
          let bestDist = Infinity;
          for (const cp of candidates) {
            const cy = series.priceToCoordinate(cp);
            if (cy !== null && Math.abs(Number(cy) - y) < bestDist && Math.abs(Number(cy) - y) < maxSnapPx) {
              bestDist = Math.abs(Number(cy) - y);
              closest = cp;
            }
          }
          price = closest;
          time = nearest.time;
        }
      }

      return { time, price };
    },
    [chart, series, candles, stepSec, settings.magnetMode, settings.magnetStrength]
  );

  // Drawing Sync ON -> show all drawings for this symbol across every pane; OFF -> scope strictly to this paneId
  const symbolDrawings = useMemo(
    () =>
      drawings.filter(
        (d) =>
          d.symbol === symbol &&
          d.visible &&
          (syncDrawings || !d.paneId || d.paneId === paneId)
      ),
    [drawings, symbol, syncDrawings, paneId]
  );

  const selectedDrawing = useMemo(
    () => symbolDrawings.find((d) => d.id === selectedDrawingId) ?? null,
    [symbolDrawings, selectedDrawingId]
  );

  const isDrawingMode =
    activeTool !== 'cursor' &&
    activeTool !== 'dot' &&
    activeTool !== 'arrow_cursor' &&
    activeTool !== 'eraser';

  const plotWidth = Math.max(0, width - 68);
  const plotHeight = Math.max(0, height - 26);

  const finishDrawing = useCallback(
    (type: DrawingToolType, pts: DrawingPoint[], extra?: Partial<DrawingObject>) => {
      addDrawing({
        symbol,
        paneId,
        type,
        points: pts,
        color: drawingColor,
        lineWidth: drawingLineWidth,
        lineStyle: drawingLineStyle,
        locked: settings.lockAllDrawings,
        visible: true,
        ...extra,
      });
      setDraftPoints([]);
      setHoverPoint(null);
      if (!settings.stayInDrawingMode && type !== 'measure') {
        setActiveTool('cursor');
      }
    },
    [
      addDrawing,
      symbol,
      paneId,
      drawingColor,
      drawingLineWidth,
      drawingLineStyle,
      settings.lockAllDrawings,
      settings.stayInDrawingMode,
      setActiveTool,
    ]
  );

  const getLocalCoords = (e: React.PointerEvent | React.MouseEvent) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const { x, y } = getLocalCoords(e);
    if (x > plotWidth || y > plotHeight) return;
    const pt = fromXY(x, y);
    if (!pt) return;

    if (!isDrawingMode) {
      // Clicked/tapped empty canvas -> deselect
      if (e.target === svgRef.current) {
        setSelectedDrawingId(null);
      }
      return;
    }

    e.stopPropagation();

    // 1-click tools
    if (
      activeTool === 'horizontal_line' ||
      activeTool === 'horizontal_ray' ||
      activeTool === 'vertical_line' ||
      activeTool === 'cross_line' ||
      activeTool === 'price_label' ||
      activeTool === 'arrow_up' ||
      activeTool === 'arrow_down' ||
      activeTool === 'flag_mark'
    ) {
      finishDrawing(activeTool, [pt]);
      return;
    }

    if (activeTool === 'sticker') {
      finishDrawing('sticker', [pt], { text: activeSticker || '🚀' });
      return;
    }

    if (activeTool === 'text' || activeTool === 'callout') {
      setTextInputPos({ x, y, point: pt, tool: activeTool });
      setTextValue('');
      return;
    }

    if (activeTool === 'long_position' || activeTool === 'short_position') {
      const pct = 0.025;
      const dir = activeTool === 'long_position' ? 1 : -1;
      const targetPt: DrawingPoint = {
        time: pt.time + stepSec * 18,
        price: pt.price * (1 + dir * pct * 2),
      };
      const stopPt: DrawingPoint = {
        time: pt.time + stepSec * 18,
        price: pt.price * (1 - dir * pct),
      };
      finishDrawing(activeTool, [pt, targetPt, stopPt]);
      return;
    }

    if (activeTool === 'brush' || activeTool === 'highlighter') {
      try {
        svgRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setIsBrushDown(true);
      setDraftPoints([pt]);
      return;
    }

    // Zoom-in box drag tool
    if (activeTool === 'zoom_in') {
      try {
        svgRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setIsBrushDown(true);
      setDraftPoints([pt]);
      setHoverPoint(pt);
      return;
    }

    // 5-click pattern tools: XABCD, Head & Shoulders, Elliott Wave (1-2-3-4-5)
    if (
      activeTool === 'xabcd' ||
      activeTool === 'head_and_shoulders' ||
      activeTool === 'elliott_wave'
    ) {
      if (draftPoints.length < 4) {
        setDraftPoints([...draftPoints, pt]);
      } else {
        finishDrawing(activeTool, [...draftPoints, pt]);
      }
      return;
    }

    // 3-click tools: triangle, parallel_channel, fib_extension, pitchfork
    if (
      activeTool === 'triangle' ||
      activeTool === 'parallel_channel' ||
      activeTool === 'fib_extension' ||
      activeTool === 'pitchfork'
    ) {
      if (draftPoints.length < 2) {
        setDraftPoints([...draftPoints, pt]);
      } else {
        finishDrawing(activeTool, [...draftPoints, pt]);
      }
      return;
    }

    // 2-click tools: trendline, ray, info_line, extended_line, fib_retracement, rectangle, ellipse,
    // arrow_line, forecast, price_range, date_range, date_price_range, measure
    if (draftPoints.length === 0) {
      setDraftPoints([pt]);
    } else {
      finishDrawing(activeTool, [draftPoints[0], pt]);
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!e.isPrimary) return;
    const { x, y } = getLocalCoords(e);
    const pt = fromXY(x, y);
    if (!pt) return;

    if (dragState) {
      e.stopPropagation();
      if (dragState.mode === 'handle' && dragState.handleIndex !== undefined) {
        const nextPts = [...dragState.origPoints];
        nextPts[dragState.handleIndex] = pt;
        updateDrawing(dragState.drawingId, { points: nextPts });
      } else if (dragState.mode === 'move') {
        const dt = pt.time - dragState.startPointer.time;
        const dp = pt.price - dragState.startPointer.price;
        const nextPts = dragState.origPoints.map((op) => ({
          time: op.time + dt,
          price: op.price + dp,
        }));
        updateDrawing(dragState.drawingId, { points: nextPts });
      }
      return;
    }

    if (isBrushDown && (activeTool === 'brush' || activeTool === 'highlighter')) {
      setDraftPoints((prev) => [...prev, pt]);
      return;
    }

    if (isDrawingMode) {
      setHoverPoint(pt);
    }
  };

  const handleSvgPointerUp = (e?: React.PointerEvent<SVGSVGElement>) => {
    if (e) {
      try {
        if (svgRef.current?.hasPointerCapture(e.pointerId)) {
          svgRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
    if (dragState) {
      setDragState(null);
      return;
    }
    if (isBrushDown && (activeTool === 'brush' || activeTool === 'highlighter')) {
      setIsBrushDown(false);
      if (draftPoints.length >= 2) {
        finishDrawing(activeTool, draftPoints);
      } else {
        setDraftPoints([]);
      }
      return;
    }
    if (isBrushDown && activeTool === 'zoom_in') {
      setIsBrushDown(false);
      if (draftPoints.length >= 1 && hoverPoint && chart && candles.length > 2) {
        const tMin = Math.min(draftPoints[0].time, hoverPoint.time);
        const tMax = Math.max(draftPoints[0].time, hoverPoint.time);
        if (tMax - tMin >= stepSec) {
          let fromIdx = 0;
          let toIdx = candles.length - 1;
          for (let i = 0; i < candles.length; i++) {
            if (candles[i].time <= tMin) fromIdx = i;
            if (candles[i].time <= tMax) toIdx = i;
          }
          if (toIdx - fromIdx >= 2) {
            try {
              chart.timeScale().setVisibleLogicalRange({
                from: fromIdx - 0.5,
                to: toIdx + 0.5,
              });
            } catch {
              // ignore
            }
          }
        }
      }
      setDraftPoints([]);
      setHoverPoint(null);
      if (!settings.stayInDrawingMode) {
        setActiveTool('cursor');
      }
    }
  };

  const startDragDrawing = (
    e: React.PointerEvent,
    drawing: DrawingObject,
    mode: 'move' | 'handle',
    handleIndex?: number
  ) => {
    if (!e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    if (activeTool === 'eraser') {
      deleteDrawing(drawing.id);
      return;
    }
    setSelectedDrawingId(drawing.id);
    if (drawing.locked || settings.lockAllDrawings) return;

    const { x, y } = getLocalCoords(e);
    const pt = fromXY(x, y);
    if (!pt) return;
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setDragState({
      drawingId: drawing.id,
      mode,
      handleIndex,
      startPointer: pt,
      origPoints: drawing.points.map((p) => ({ ...p })),
    });
  };

  const renderDrawing = (d: DrawingObject, isDraft = false) => {
    const coords = d.points.map((p) => toXY(p));
    if (coords.some((c) => c === null)) return null;
    const pts = coords as { x: number; y: number }[];
    const isSelected = !isDraft && d.id === selectedDrawingId;
    const dash = strokeDashArray(d.lineStyle);
    const interactiveProps = isDraft
      ? { pointerEvents: 'none' as const }
      : {
          className: activeTool === 'eraser' ? 'cursor-pointer' : 'cursor-move',
          pointerEvents: 'stroke' as const,
          onPointerDown: (e: React.PointerEvent) => startDragDrawing(e, d, 'move'),
        };

    const renderHandles = () =>
      isSelected &&
      !d.locked &&
      pts.map((p, idx) => (
        <g
          key={idx}
          className="cursor-grab"
          pointerEvents="all"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => startDragDrawing(e, d, 'handle', idx)}
        >
          {/* Generous invisible hit circle for fingertips & Apple Pencil */}
          <circle cx={p.x} cy={p.y} r={18} fill="transparent" />
          <circle
            cx={p.x}
            cy={p.y}
            r={5.5}
            fill="#FFFFFF"
            stroke="#2962FF"
            strokeWidth={2}
          />
        </g>
      ));

    // 1. Horizontal Line / Horizontal Ray
    if (d.type === 'horizontal_line' || d.type === 'horizontal_ray') {
      const p0 = pts[0];
      const x1 = d.type === 'horizontal_ray' ? p0.x : 0;
      const x2 = plotWidth;
      return (
        <g key={d.id}>
          <line
            x1={x1}
            y1={p0.y}
            x2={x2}
            y2={p0.y}
            stroke="transparent"
            strokeWidth={20}
            {...interactiveProps}
          />
          <line
            x1={x1}
            y1={p0.y}
            x2={x2}
            y2={p0.y}
            stroke={d.color}
            strokeWidth={d.lineWidth}
            strokeDasharray={dash}
            pointerEvents="none"
          />
          {/* Right price axis label */}
          <rect
            x={plotWidth}
            y={p0.y - 10}
            width={66}
            height={20}
            rx={2}
            fill={d.color}
            pointerEvents="none"
          />
          <text
            x={plotWidth + 5}
            y={p0.y + 4}
            fill="#FFFFFF"
            fontSize={11}
            fontWeight={600}
            className="tabular-nums"
            pointerEvents="none"
          >
            {formatPrice(d.points[0].price, decimals)}
          </text>
          {renderHandles()}
        </g>
      );
    }

    // 2. Vertical Line
    if (d.type === 'vertical_line') {
      const p0 = pts[0];
      return (
        <g key={d.id}>
          <line
            x1={p0.x}
            y1={0}
            x2={p0.x}
            y2={plotHeight}
            stroke="transparent"
            strokeWidth={20}
            {...interactiveProps}
          />
          <line
            x1={p0.x}
            y1={0}
            x2={p0.x}
            y2={plotHeight}
            stroke={d.color}
            strokeWidth={d.lineWidth}
            strokeDasharray={dash}
            pointerEvents="none"
          />
          {renderHandles()}
        </g>
      );
    }

    // 3. Trend Line / Ray / Extended Line
    if (
      (d.type === 'trendline' || d.type === 'ray' || d.type === 'extended_line') &&
      pts.length >= 2
    ) {
      const [a, b] = pts;
      let x1 = a.x;
      let y1 = a.y;
      let x2 = b.x;
      let y2 = b.y;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (Math.hypot(dx, dy) > 1) {
        if (d.type === 'ray' || d.type === 'extended_line') {
          x2 = a.x + dx * 20;
          y2 = a.y + dy * 20;
        }
        if (d.type === 'extended_line') {
          x1 = a.x - dx * 20;
          y1 = a.y - dy * 20;
        }
      }
      return (
        <g key={d.id}>
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="transparent"
            strokeWidth={20}
            {...interactiveProps}
          />
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={d.color}
            strokeWidth={d.lineWidth}
            strokeDasharray={dash}
            pointerEvents="none"
          />
          {renderHandles()}
        </g>
      );
    }

    // 4. Parallel Channel
    if (d.type === 'parallel_channel' && pts.length >= 2) {
      const [a, b] = pts;
      const c = pts[2] ?? { x: b.x, y: b.y + 45 };
      const dyOff = c.y - b.y;
      const dxOff = c.x - b.x;
      // Project offset perpendicular-ish (vertical shift like TradingView)
      const shiftY = dyOff;
      const shiftX = dxOff * 0.15;
      const a2 = { x: a.x + shiftX, y: a.y + shiftY };
      const b2 = { x: b.x + shiftX, y: b.y + shiftY };
      const poly = `${a.x},${a.y} ${b.x},${b.y} ${b2.x},${b2.y} ${a2.x},${a2.y}`;
      return (
        <g key={d.id}>
          <polygon
            points={poly}
            fill={d.color}
            fillOpacity={0.12}
            pointerEvents={isDraft ? 'none' : 'all'}
            className="cursor-move"
            onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
          />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={d.color} strokeWidth={d.lineWidth} />
          <line x1={a2.x} y1={a2.y} x2={b2.x} y2={b2.y} stroke={d.color} strokeWidth={d.lineWidth} />
          <line
            x1={(a.x + a2.x) / 2}
            y1={(a.y + a2.y) / 2}
            x2={(b.x + b2.x) / 2}
            y2={(b.y + b2.y) / 2}
            stroke={d.color}
            strokeWidth={1}
            strokeDasharray="4 4"
            opacity={0.75}
          />
          {renderHandles()}
        </g>
      );
    }

    // 5. Fibonacci Retracement
    if (d.type === 'fib_retracement' && pts.length >= 2) {
      const [a, b] = pts;
      const leftX = Math.min(a.x, b.x);
      const rightX = Math.max(a.x, b.x, leftX + 120);
      const pStart = d.points[0].price;
      const pEnd = d.points[1].price;
      return (
        <g key={d.id}>
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="#787B86"
            strokeWidth={1}
            strokeDasharray="4 4"
            pointerEvents="none"
          />
          {FIB_LEVELS.map((lvl, idx) => {
            const y = a.y + (b.y - a.y) * lvl.ratio;
            const lvlPrice = pStart + (pEnd - pStart) * lvl.ratio;
            const nextLvl = FIB_LEVELS[idx + 1];
            const nextY = nextLvl ? a.y + (b.y - a.y) * nextLvl.ratio : y;
            return (
              <g key={lvl.ratio}>
                {nextLvl && (
                  <rect
                    x={leftX}
                    y={Math.min(y, nextY)}
                    width={rightX - leftX}
                    height={Math.abs(nextY - y)}
                    fill={lvl.bg}
                    pointerEvents={isDraft ? 'none' : 'all'}
                    className="cursor-move"
                    onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
                  />
                )}
                <line
                  x1={leftX}
                  y1={y}
                  x2={rightX}
                  y2={y}
                  stroke={lvl.color}
                  strokeWidth={1.25}
                  pointerEvents="none"
                />
                <text
                  x={leftX + 5}
                  y={y - 3}
                  fill={lvl.color}
                  fontSize={10.5}
                  fontWeight={600}
                  className="tabular-nums"
                  pointerEvents="none"
                >
                  {lvl.ratio} ({formatPrice(lvlPrice, decimals)})
                </text>
              </g>
            );
          })}
          {renderHandles()}
        </g>
      );
    }

    // 6. Rectangle
    if (d.type === 'rectangle' && pts.length >= 2) {
      const [a, b] = pts;
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(b.y - a.y);
      return (
        <g key={d.id}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={d.color}
            fillOpacity={0.14}
            stroke={d.color}
            strokeWidth={d.lineWidth}
            strokeDasharray={dash}
            pointerEvents={isDraft ? 'none' : 'all'}
            className="cursor-move"
            onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
          />
          {renderHandles()}
        </g>
      );
    }

    // 7. Ellipse
    if (d.type === 'ellipse' && pts.length >= 2) {
      const [a, b] = pts;
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const rx = Math.max(2, Math.abs(b.x - a.x) / 2);
      const ry = Math.max(2, Math.abs(b.y - a.y) / 2);
      return (
        <g key={d.id}>
          <ellipse
            cx={cx}
            cy={cy}
            rx={rx}
            ry={ry}
            fill={d.color}
            fillOpacity={0.14}
            stroke={d.color}
            strokeWidth={d.lineWidth}
            strokeDasharray={dash}
            pointerEvents={isDraft ? 'none' : 'all'}
            className="cursor-move"
            onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
          />
          {renderHandles()}
        </g>
      );
    }

    // 8. Triangle
    if (d.type === 'triangle' && pts.length >= 2) {
      const pointsAttr = pts.map((p) => `${p.x},${p.y}`).join(' ');
      return (
        <g key={d.id}>
          <polygon
            points={pointsAttr}
            fill={d.color}
            fillOpacity={0.14}
            stroke={d.color}
            strokeWidth={d.lineWidth}
            strokeDasharray={dash}
            pointerEvents={isDraft ? 'none' : 'all'}
            className="cursor-move"
            onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
          />
          {renderHandles()}
        </g>
      );
    }

    // 9. Brush & Highlighter
    if ((d.type === 'brush' || d.type === 'highlighter') && pts.length >= 2) {
      const pointsAttr = pts.map((p) => `${p.x},${p.y}`).join(' ');
      const isHighlighter = d.type === 'highlighter';
      return (
        <g key={d.id}>
          <polyline
            points={pointsAttr}
            fill="none"
            stroke="transparent"
            strokeWidth={isHighlighter ? 20 : 12}
            {...interactiveProps}
          />
          <polyline
            points={pointsAttr}
            fill="none"
            stroke={d.color}
            strokeWidth={isHighlighter ? Math.max(12, d.lineWidth * 6) : d.lineWidth}
            strokeOpacity={isHighlighter ? 0.34 : 1}
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
        </g>
      );
    }

    // 10. Text / Callout / Price Label
    if (d.type === 'text' || d.type === 'callout' || d.type === 'price_label') {
      const p0 = pts[0];
      const label =
        d.type === 'price_label'
          ? formatPrice(d.points[0].price, decimals)
          : d.text || 'Note';
      const boxW = Math.max(54, label.length * 7.5 + 16);
      return (
        <g
          key={d.id}
          pointerEvents={isDraft ? 'none' : 'all'}
          className="cursor-move"
          onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
        >
          {d.type !== 'text' && (
            <rect
              x={p0.x}
              y={p0.y - 13}
              width={boxW}
              height={24}
              rx={4}
              fill={d.type === 'price_label' ? d.color : '#1E222D'}
              stroke={d.color}
              strokeWidth={1.25}
            />
          )}
          <text
            x={p0.x + (d.type === 'text' ? 0 : 8)}
            y={p0.y + 3}
            fill={d.type === 'price_label' ? '#FFFFFF' : d.color}
            fontSize={12}
            fontWeight={600}
            className="tabular-nums"
          >
            {label}
          </text>
          {renderHandles()}
        </g>
      );
    }

    // 11. Long Position / Short Position (TradingView Risk/Reward Box)
    if ((d.type === 'long_position' || d.type === 'short_position') && pts.length >= 3) {
      const [entry, target, stop] = pts;
      const boxW = Math.max(120, Math.abs(target.x - entry.x));
      const leftX = entry.x;

      const entryP = d.points[0].price;
      const targetP = d.points[1].price;
      const stopP = d.points[2].price;
      const reward = Math.abs(targetP - entryP);
      const risk = Math.max(1e-9, Math.abs(entryP - stopP));
      const rr = reward / risk;
      const targetPct = ((targetP - entryP) / entryP) * 100;
      const stopPct = ((stopP - entryP) / entryP) * 100;

      const profitTop = Math.min(entry.y, target.y);
      const profitH = Math.abs(target.y - entry.y);
      const lossTop = Math.min(entry.y, stop.y);
      const lossH = Math.abs(stop.y - entry.y);

      return (
        <g key={d.id}>
          {/* Profit zone */}
          <rect
            x={leftX}
            y={profitTop}
            width={boxW}
            height={profitH}
            fill="rgba(8, 153, 129, 0.22)"
            stroke="#089981"
            strokeWidth={1}
            pointerEvents={isDraft ? 'none' : 'all'}
            className="cursor-move"
            onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
          />
          {/* Loss zone */}
          <rect
            x={leftX}
            y={lossTop}
            width={boxW}
            height={lossH}
            fill="rgba(242, 54, 69, 0.22)"
            stroke="#F23645"
            strokeWidth={1}
            pointerEvents={isDraft ? 'none' : 'all'}
            className="cursor-move"
            onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
          />
          {/* Entry midline */}
          <line
            x1={leftX}
            y1={entry.y}
            x2={leftX + boxW}
            y2={entry.y}
            stroke="#787B86"
            strokeWidth={1.25}
          />
          {/* Target label */}
          <rect x={leftX + 4} y={target.y - 16} width={118} height={15} rx={2} fill="#089981" />
          <text x={leftX + 8} y={target.y - 5} fill="#FFF" fontSize={10} fontWeight={600} className="tabular-nums">
            Target: {formatPrice(targetP, decimals)} ({targetPct >= 0 ? '+' : ''}
            {targetPct.toFixed(2)}%)
          </text>
          {/* Risk/Reward badge */}
          <rect x={leftX + 4} y={entry.y - 9} width={110} height={18} rx={3} fill="#1E222D" stroke="#2A2E39" />
          <text x={leftX + 10} y={entry.y + 4} fill="#D1D4DC" fontSize={10.5} fontWeight={600} className="tabular-nums">
            Risk/Reward: {rr.toFixed(2)}
          </text>
          {/* Stop label */}
          <rect x={leftX + 4} y={stop.y + 2} width={118} height={15} rx={2} fill="#F23645" />
          <text x={leftX + 8} y={stop.y + 13} fill="#FFF" fontSize={10} fontWeight={600} className="tabular-nums">
            Stop: {formatPrice(stopP, decimals)} ({stopPct >= 0 ? '+' : ''}
            {stopPct.toFixed(2)}%)
          </text>
          {renderHandles()}
        </g>
      );
    }

    // 12. Measure / Price Range
    if ((d.type === 'measure' || d.type === 'price_range') && pts.length >= 2) {
      const [a, b] = pts;
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(b.y - a.y);
      const diff = d.points[1].price - d.points[0].price;
      const pct = (diff / Math.max(1e-9, d.points[0].price)) * 100;
      const bars = Math.max(1, Math.round(Math.abs(d.points[1].time - d.points[0].time) / stepSec));
      const isUp = diff >= 0;
      const boxColor = isUp ? '#2962FF' : '#F23645';
      const labelY = isUp ? y - 34 : y + h + 6;
      return (
        <g key={d.id}>
          <rect
            x={x}
            y={y}
            width={Math.max(4, w)}
            height={Math.max(4, h)}
            fill={boxColor}
            fillOpacity={0.18}
            stroke={boxColor}
            strokeWidth={1}
            pointerEvents={isDraft ? 'none' : 'all'}
            className="cursor-move"
            onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
          />
          {/* Cross axes inside measure box */}
          <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} stroke={boxColor} strokeDasharray="3 3" opacity={0.6} />
          <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke={boxColor} strokeDasharray="3 3" opacity={0.6} />
          {/* Info pill */}
          <rect x={x + w / 2 - 76} y={Math.max(6, labelY)} width={152} height={30} rx={4} fill={boxColor} />
          <text
            x={x + w / 2}
            y={Math.max(6, labelY) + 13}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={10.5}
            fontWeight={600}
            className="tabular-nums"
          >
            {diff >= 0 ? '+' : ''}
            {formatPrice(diff, decimals)} ({pct >= 0 ? '+' : ''}
            {pct.toFixed(2)}%)
          </text>
          <text
            x={x + w / 2}
            y={Math.max(6, labelY) + 25}
            textAnchor="middle"
            fill="rgba(255,255,255,0.85)"
            fontSize={9.5}
            className="tabular-nums"
          >
            {bars} bars
          </text>
          {renderHandles()}
        </g>
      );
    }

    // 13. Cross Line (Simultaneous Horizontal + Vertical)
    if (d.type === 'cross_line' && pts.length >= 1) {
      const p0 = pts[0];
      return (
        <g key={d.id}>
          <line x1={0} y1={p0.y} x2={plotWidth} y2={p0.y} stroke="transparent" strokeWidth={10} {...interactiveProps} />
          <line x1={p0.x} y1={0} x2={p0.x} y2={plotHeight} stroke="transparent" strokeWidth={10} {...interactiveProps} />
          <line x1={0} y1={p0.y} x2={plotWidth} y2={p0.y} stroke={d.color} strokeWidth={d.lineWidth} strokeDasharray={dash} pointerEvents="none" />
          <line x1={p0.x} y1={0} x2={p0.x} y2={plotHeight} stroke={d.color} strokeWidth={d.lineWidth} strokeDasharray={dash} pointerEvents="none" />
          <rect x={plotWidth + 1} y={p0.y - 10} width={66} height={20} rx={2} fill={d.color} pointerEvents="none" />
          <text x={plotWidth + 34} y={p0.y + 3.5} textAnchor="middle" fill="#FFFFFF" fontSize={10} fontWeight={600} className="tabular-nums" pointerEvents="none">
            {formatPrice(d.points[0].price, decimals)}
          </text>
          {renderHandles()}
        </g>
      );
    }

    // 14. Info Line (Trend Line with live ΔPrice, %, Bars & Angle Pill)
    if (d.type === 'info_line' && pts.length >= 2) {
      const [a, b] = pts;
      const diff = d.points[1].price - d.points[0].price;
      const pct = d.points[0].price !== 0 ? (diff / d.points[0].price) * 100 : 0;
      const bars = Math.max(1, Math.round(Math.abs(d.points[1].time - d.points[0].time) / stepSec));
      const angle = Math.round((-Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      return (
        <g key={d.id}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={12} {...interactiveProps} />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={d.color} strokeWidth={d.lineWidth} strokeDasharray={dash} pointerEvents="none" />
          <rect x={midX - 78} y={midY - 28} width={156} height={22} rx={4} fill="#1E222D" stroke={d.color} strokeWidth={1} pointerEvents="none" />
          <text x={midX} y={midY - 14} textAnchor="middle" fill="#D1D4DC" fontSize={10} fontWeight={600} className="tabular-nums" pointerEvents="none">
            {diff >= 0 ? '+' : ''}{formatPrice(diff, decimals)} ({pct >= 0 ? '+' : ''}{pct.toFixed(2)}%) · {bars}b · {angle}°
          </text>
          {renderHandles()}
        </g>
      );
    }

    // 15. Arrow Line & Forecast Projection
    if ((d.type === 'arrow_line' || d.type === 'forecast') && pts.length >= 2) {
      const [a, b] = pts;
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const headLen = 11;
      const h1x = b.x - headLen * Math.cos(angle - Math.PI / 6);
      const h1y = b.y - headLen * Math.sin(angle - Math.PI / 6);
      const h2x = b.x - headLen * Math.cos(angle + Math.PI / 6);
      const h2y = b.y - headLen * Math.sin(angle + Math.PI / 6);
      const diff = d.points[1].price - d.points[0].price;
      const pct = d.points[0].price !== 0 ? (diff / d.points[0].price) * 100 : 0;
      const col = d.type === 'forecast' ? (diff >= 0 ? '#089981' : '#F23645') : d.color;
      return (
        <g key={d.id}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={12} {...interactiveProps} />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={col} strokeWidth={d.lineWidth} strokeDasharray={d.type === 'forecast' ? '5 3' : dash} pointerEvents="none" />
          <polygon points={`${b.x},${b.y} ${h1x},${h1y} ${h2x},${h2y}`} fill={col} pointerEvents="none" />
          {d.type === 'forecast' && (
            <>
              <rect x={b.x - 58} y={b.y - 26} width={116} height={20} rx={4} fill={col} pointerEvents="none" />
              <text x={b.x} y={b.y - 12.5} textAnchor="middle" fill="#FFFFFF" fontSize={10} fontWeight={700} className="tabular-nums" pointerEvents="none">
                Target {formatPrice(d.points[1].price, decimals)} ({pct >= 0 ? '+' : ''}{pct.toFixed(1)}%)
              </text>
            </>
          )}
          {renderHandles()}
        </g>
      );
    }

    // 16. 1-Click Stamps: Arrow Up, Arrow Down, Flag Mark, Sticker / Emoji
    if (
      d.type === 'arrow_up' ||
      d.type === 'arrow_down' ||
      d.type === 'flag_mark' ||
      d.type === 'sticker'
    ) {
      const p0 = pts[0];
      return (
        <g
          key={d.id}
          pointerEvents={isDraft ? 'none' : 'all'}
          className="cursor-move"
          onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
        >
          {d.type === 'arrow_up' && (
            <path
              d={`M ${p0.x} ${p0.y - 12} L ${p0.x + 9} ${p0.y} L ${p0.x + 3.5} ${p0.y} L ${p0.x + 3.5} ${p0.y + 12} L ${p0.x - 3.5} ${p0.y + 12} L ${p0.x - 3.5} ${p0.y} L ${p0.x - 9} ${p0.y} Z`}
              fill="#089981"
              stroke="#064e3b"
              strokeWidth={1}
            />
          )}
          {d.type === 'arrow_down' && (
            <path
              d={`M ${p0.x} ${p0.y + 12} L ${p0.x + 9} ${p0.y} L ${p0.x + 3.5} ${p0.y} L ${p0.x + 3.5} ${p0.y - 12} L ${p0.x - 3.5} ${p0.y - 12} L ${p0.x - 3.5} ${p0.y} L ${p0.x - 9} ${p0.y} Z`}
              fill="#F23645"
              stroke="#7f1d1d"
              strokeWidth={1}
            />
          )}
          {d.type === 'flag_mark' && (
            <g>
              <line x1={p0.x} y1={p0.y + 10} x2={p0.x} y2={p0.y - 16} stroke={d.color} strokeWidth={2} />
              <path d={`M ${p0.x} ${p0.y - 16} L ${p0.x + 15} ${p0.y - 11} L ${p0.x} ${p0.y - 5} Z`} fill={d.color} />
            </g>
          )}
          {d.type === 'sticker' && (
            <text
              x={p0.x}
              y={p0.y + 8}
              textAnchor="middle"
              fontSize={22}
              style={{ userSelect: 'none' }}
            >
              {d.text || '🚀'}
            </text>
          )}
          {renderHandles()}
        </g>
      );
    }

    // 17. Trend-Based Fib Extension (3-point)
    if (d.type === 'fib_extension' && pts.length >= 2) {
      const a = pts[0];
      const b = pts[1];
      const c = pts[2] ?? pts[1];
      const p0 = d.points[0].price;
      const p1 = d.points[1].price;
      const p2 = d.points[2]?.price ?? p1;
      const wave = p1 - p0;
      const extRatios = [0, 0.382, 0.618, 1, 1.272, 1.618, 2.618];
      const leftX = Math.min(c.x, b.x);
      const rightX = Math.max(c.x + 160, plotWidth - 20);
      return (
        <g key={d.id}>
          <polyline
            points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="#787B86"
            strokeWidth={1.2}
            strokeDasharray="4 3"
            {...interactiveProps}
          />
          {extRatios.map((r, idx) => {
            const lvlP = p2 + wave * r;
            const yCoord = series?.priceToCoordinate(lvlP);
            if (yCoord === null || yCoord === undefined) return null;
            const y = Number(yCoord);
            const col = FIB_LEVELS[idx % FIB_LEVELS.length].color;
            return (
              <g key={r}>
                <line x1={leftX} y1={y} x2={rightX} y2={y} stroke={col} strokeWidth={1.15} pointerEvents="none" />
                <text x={leftX + 5} y={y - 3} fill={col} fontSize={10} fontWeight={600} className="tabular-nums" pointerEvents="none">
                  {r} ({formatPrice(lvlP, decimals)})
                </text>
              </g>
            );
          })}
          {renderHandles()}
        </g>
      );
    }

    // 18. Andrews' Pitchfork (3-point)
    if (d.type === 'pitchfork' && pts.length >= 2) {
      const a = pts[0];
      const b = pts[1];
      const c = pts[2] ?? { x: b.x, y: a.y };
      const midX = (b.x + c.x) / 2;
      const midY = (b.y + c.y) / 2;
      const dx = midX - a.x;
      const dy = midY - a.y;
      const scale = Math.hypot(dx, dy) > 1 ? 2600 / Math.hypot(dx, dy) : 1;
      const mEndX = a.x + dx * scale;
      const mEndY = a.y + dy * scale;
      const bEndX = b.x + dx * scale;
      const bEndY = b.y + dy * scale;
      const cEndX = c.x + dx * scale;
      const cEndY = c.y + dy * scale;
      return (
        <g key={d.id}>
          <polygon points={`${b.x},${b.y} ${bEndX},${bEndY} ${cEndX},${cEndY} ${c.x},${c.y}`} fill={d.color} fillOpacity={0.09} pointerEvents="none" />
          <line x1={b.x} y1={b.y} x2={c.x} y2={c.y} stroke={d.color} strokeWidth={1} strokeDasharray="3 3" {...interactiveProps} />
          <line x1={a.x} y1={a.y} x2={mEndX} y2={mEndY} stroke={d.color} strokeWidth={d.lineWidth} {...interactiveProps} />
          <line x1={b.x} y1={b.y} x2={bEndX} y2={bEndY} stroke={d.color} strokeWidth={d.lineWidth} opacity={0.85} pointerEvents="none" />
          <line x1={c.x} y1={c.y} x2={cEndX} y2={cEndY} stroke={d.color} strokeWidth={d.lineWidth} opacity={0.85} pointerEvents="none" />
          {renderHandles()}
        </g>
      );
    }

    // 19. Patterns: XABCD Harmonic, Head & Shoulders, Elliott Impulse Wave (12345)
    if (
      (d.type === 'xabcd' || d.type === 'head_and_shoulders' || d.type === 'elliott_wave') &&
      pts.length >= 2
    ) {
      const labels =
        d.type === 'xabcd'
          ? ['X', 'A', 'B', 'C', 'D']
          : d.type === 'head_and_shoulders'
          ? ['LS', 'N1', 'H', 'N2', 'RS']
          : ['1', '2', '3', '4', '5'];
      return (
        <g key={d.id}>
          {d.type === 'xabcd' && pts.length >= 3 && (
            <polygon
              points={`${pts[0].x},${pts[0].y} ${pts[1].x},${pts[1].y} ${pts[2].x},${pts[2].y}`}
              fill={d.color}
              fillOpacity={0.14}
              pointerEvents="none"
            />
          )}
          {d.type === 'xabcd' && pts.length >= 5 && (
            <polygon
              points={`${pts[2].x},${pts[2].y} ${pts[3].x},${pts[3].y} ${pts[4].x},${pts[4].y}`}
              fill={d.color}
              fillOpacity={0.18}
              pointerEvents="none"
            />
          )}
          {d.type === 'head_and_shoulders' && pts.length >= 4 && (
            <line
              x1={pts[1].x - 30}
              y1={pts[1].y}
              x2={pts[3].x + 60}
              y2={pts[3].y}
              stroke="#F59E0B"
              strokeWidth={1.3}
              strokeDasharray="5 3"
              pointerEvents="none"
            />
          )}
          <polyline
            points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="transparent"
            strokeWidth={20}
            {...interactiveProps}
          />
          <polyline
            points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={d.color}
            strokeWidth={d.lineWidth}
            strokeLinejoin="round"
            pointerEvents="none"
          />
          {pts.map((p, idx) => (
            <g key={idx} pointerEvents="none">
              <circle cx={p.x} cy={p.y} r={9} fill="#131722" stroke={d.color} strokeWidth={1.3} />
              <text x={p.x} y={p.y + 3.5} textAnchor="middle" fill={d.color} fontSize={9.5} fontWeight={700}>
                {labels[idx] ?? idx + 1}
              </text>
            </g>
          ))}
          {renderHandles()}
        </g>
      );
    }

    // 20. Date Range & Date+Price Range & Zoom-In Drag Box
    if ((d.type === 'date_range' || d.type === 'date_price_range' || d.type === 'zoom_in') && pts.length >= 2) {
      const [a, b] = pts;
      const x = Math.min(a.x, b.x);
      const w = Math.max(4, Math.abs(b.x - a.x));
      const y = d.type === 'date_range' ? 0 : Math.min(a.y, b.y);
      const h = d.type === 'date_range' ? plotHeight : Math.max(4, Math.abs(b.y - a.y));
      const bars = Math.max(1, Math.round(Math.abs(d.points[1].time - d.points[0].time) / stepSec));
      const diff = d.points[1].price - d.points[0].price;
      const pct = d.points[0].price !== 0 ? (diff / d.points[0].price) * 100 : 0;
      const col = d.type === 'zoom_in' ? '#2962FF' : d.color;
      return (
        <g key={d.id}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={col}
            fillOpacity={d.type === 'zoom_in' ? 0.18 : 0.14}
            stroke={col}
            strokeWidth={1.2}
            strokeDasharray={d.type === 'zoom_in' ? '4 2' : undefined}
            pointerEvents={isDraft ? 'none' : 'all'}
            className="cursor-move"
            onPointerDown={(e) => !isDraft && startDragDrawing(e, d, 'move')}
          />
          {d.type !== 'zoom_in' && (
            <>
              <rect x={x + w / 2 - 70} y={Math.max(8, Math.min(plotHeight - 36, y + h / 2 - 14))} width={140} height={24} rx={4} fill={col} pointerEvents="none" />
              <text
                x={x + w / 2}
                y={Math.max(8, Math.min(plotHeight - 36, y + h / 2 - 14)) + 15.5}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={10}
                fontWeight={600}
                className="tabular-nums"
                pointerEvents="none"
              >
                {d.type === 'date_range'
                  ? `${bars} bars`
                  : `${bars}b · ${diff >= 0 ? '+' : ''}${pct.toFixed(2)}%`}
              </text>
            </>
          )}
          {renderHandles()}
        </g>
      );
    }

    return null;
  };

  // Draft preview object
  const draftDrawing: DrawingObject | null = useMemo(() => {
    if (!isDrawingMode || draftPoints.length === 0) return null;
    const pts =
      activeTool === 'brush' || activeTool === 'highlighter'
        ? draftPoints
        : hoverPoint
        ? [...draftPoints, hoverPoint]
        : draftPoints;
    return {
      id: '__draft__',
      symbol,
      type: activeTool,
      points: pts,
      color: drawingColor,
      lineWidth: drawingLineWidth,
      lineStyle: drawingLineStyle,
      locked: false,
      visible: true,
      createdAt: 0,
    };
  }, [
    isDrawingMode,
    draftPoints,
    hoverPoint,
    activeTool,
    symbol,
    drawingColor,
    drawingLineWidth,
    drawingLineStyle,
  ]);

  if (settings.hideAllDrawings) return null;

  return (
    <>
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className={`absolute inset-0 z-10 ${
          isDrawingMode ? 'cursor-crosshair' : activeTool === 'eraser' ? 'cursor-pointer' : ''
        }`}
        style={{
          pointerEvents: isDrawingMode || dragState ? 'all' : 'none',
          touchAction: isDrawingMode || dragState ? 'none' : undefined,
        }}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerCancel={handleSvgPointerUp}
      >
        <defs>
          <clipPath id={`clip-plot-${paneId}-${symbol}`}>
            <rect x={0} y={0} width={plotWidth} height={plotHeight} />
          </clipPath>
        </defs>
        <g clipPath={`url(#clip-plot-${paneId}-${symbol})`}>
          {symbolDrawings
            .filter((d) => d.type !== 'horizontal_line' && d.type !== 'horizontal_ray' && d.type !== 'cross_line')
            .map((d) => renderDrawing(d))}
          {draftDrawing && renderDrawing(draftDrawing, true)}
        </g>
        {/* Horizontal & Cross lines render unclipped on the right axis so their price tags sit cleanly on the price scale */}
        <g>
          {symbolDrawings
            .filter((d) => d.type === 'horizontal_line' || d.type === 'horizontal_ray' || d.type === 'cross_line')
            .map((d) => renderDrawing(d))}
        </g>
      </svg>

      {/* Inline text input popover for Text & Callout tools */}
      {textInputPos && (
        <div
          className="tv-popover absolute z-30 flex items-center gap-1.5 rounded p-1.5"
          style={{ left: Math.min(textInputPos.x, width - 220), top: Math.max(8, textInputPos.y - 20) }}
        >
          <input
            autoFocus
            value={textValue}
            onChange={(e) => setTextValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && textValue.trim()) {
                finishDrawing(textInputPos.tool, [textInputPos.point], {
                  text: textValue.trim(),
                });
                setTextInputPos(null);
              } else if (e.key === 'Escape') {
                setTextInputPos(null);
              }
            }}
            placeholder="Enter annotation..."
            className="w-40 rounded border border-tv-border bg-tv-bg px-2 py-1 text-xs text-tv-text outline-none focus:border-tv-blue"
          />
          <button
            onClick={() => {
              if (textValue.trim()) {
                finishDrawing(textInputPos.tool, [textInputPos.point], {
                  text: textValue.trim(),
                });
              }
              setTextInputPos(null);
            }}
            className="rounded bg-tv-blue px-2 py-1 text-xs font-medium text-white hover:bg-tv-blueHover"
          >
            Add
          </button>
        </div>
      )}

      {/* TradingView Floating Drawing Properties Toolbar (Active Pane Only) */}
      {isActive && (selectedDrawing || isDrawingMode) && (
        <div className="tv-popover no-scrollbar absolute left-1/2 top-2 z-20 flex max-w-[calc(100%-16px)] -translate-x-1/2 items-center gap-1.5 overflow-x-auto rounded-md px-2 py-1.5 text-xs">
          {/* Color Swatches */}
          <div className="flex items-center gap-1 border-r border-tv-border pr-2">
            {DRAWING_COLORS.map((c) => {
              const active = (selectedDrawing ? selectedDrawing.color : drawingColor) === c;
              return (
                <button
                  key={c}
                  title={`Color ${c}`}
                  onClick={() => {
                    setDrawingColor(c);
                    if (selectedDrawing) updateDrawing(selectedDrawing.id, { color: c });
                  }}
                  className={`h-4 w-4 rounded-sm transition-transform hover:scale-110 ${
                    active ? 'ring-2 ring-white ring-offset-1 ring-offset-tv-bg' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              );
            })}
          </div>

          {/* Line Width */}
          <div className="flex items-center gap-0.5 border-r border-tv-border pr-2">
            {[1, 2, 3, 4].map((w) => {
              const active = (selectedDrawing ? selectedDrawing.lineWidth : drawingLineWidth) === w;
              return (
                <button
                  key={w}
                  onClick={() => {
                    setDrawingLineWidth(w);
                    if (selectedDrawing) updateDrawing(selectedDrawing.id, { lineWidth: w });
                  }}
                  className={`rounded px-1.5 py-0.5 text-[11px] ${
                    active ? 'bg-tv-blue text-white' : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                  }`}
                >
                  {w}px
                </button>
              );
            })}
          </div>

          {/* Line Style */}
          <div className="flex items-center gap-0.5 border-r border-tv-border pr-2">
            {(['solid', 'dashed', 'dotted'] as const).map((s) => {
              const active = (selectedDrawing ? selectedDrawing.lineStyle : drawingLineStyle) === s;
              return (
                <button
                  key={s}
                  onClick={() => {
                    setDrawingLineStyle(s);
                    if (selectedDrawing) updateDrawing(selectedDrawing.id, { lineStyle: s });
                  }}
                  className={`rounded px-1.5 py-0.5 capitalize text-[11px] ${
                    active ? 'bg-tv-blue text-white' : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>

          {/* Selected drawing actions */}
          {selectedDrawing && (
            <div className="flex items-center gap-0.5">
              <button
                title="Clone drawing"
                onClick={() => {
                  addDrawing({
                    ...selectedDrawing,
                    points: selectedDrawing.points.map((p) => ({
                      time: p.time + stepSec * 4,
                      price: p.price * 1.005,
                    })),
                  });
                }}
                className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                title={selectedDrawing.locked ? 'Unlock' : 'Lock'}
                onClick={() =>
                  updateDrawing(selectedDrawing.id, { locked: !selectedDrawing.locked })
                }
                className={`rounded p-1 hover:bg-tv-hover ${
                  selectedDrawing.locked ? 'text-tv-blue' : 'text-tv-muted hover:text-tv-text'
                }`}
              >
                {selectedDrawing.locked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                title="Delete drawing (Del)"
                onClick={() => deleteDrawing(selectedDrawing.id)}
                className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-red"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
