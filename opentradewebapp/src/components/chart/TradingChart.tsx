'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ColorType,
  createChart,
  CrosshairMode,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  LineStyle,
  LineType,
  PriceScaleMode as LWPriceScaleMode,
  SeriesMarker,
  TickMarkType,
  Time,
} from 'lightweight-charts';
import { Candle, ChartPaneConfig, IndicatorConfig, Timeframe } from '@/types/trading';
import { useTrading } from '@/lib/store';
import { formatPrice, formatVolume, getSymbolInfo } from '@/lib/symbols';
import {
  formatCrosshairTime,
  formatDateOnlyInTimezone,
  formatDateTimeInTimezone,
  formatTickMark,
  isDailyOrHigherTimeframe,
  isSecondTimeframe,
} from '@/lib/timezone';
import {
  fetchMarketCandles,
  KagiSegment,
  LiveFeedSource,
  PnFColumn,
  toHeikinAshi,
  toKagi,
  toLineBreak,
  toPointAndFigure,
  toRangeBars,
  toRenko,
} from '@/lib/marketData';
import {
  calcADX,
  calcATR,
  calcBollingerBands,
  calcCCI,
  calcDonchian,
  calcEMA,
  calcIchimoku,
  calcKeltner,
  calcMACD,
  calcOBV,
  calcPivotPoints,
  calcPSAR,
  calcRSI,
  calcSMA,
  calcStochastic,
  calcSuperTrend,
  calcVolumeProfile,
  calcVWAP,
  calcWilliamsR,
  detectAutoSR,
  detectCandlestickPatterns,
} from '@/lib/indicators';
import { getTimeframeSeconds } from '@/lib/marketData';
import { layoutSyncBus } from '@/lib/layoutSyncBus';
import { isIndicatorVisibleOnTimeframe } from '@/lib/indicatorScripts';
import { executePineScript, PineExecutionResult, PinePlotOutput } from '@/lib/pinescript';
import { DrawingOverlay } from './DrawingOverlay';
import { OiProfileOverlay } from './OiProfileOverlay';
import { ChartStyleOverlay, OVERLAY_CHART_TYPES } from './ChartStyleOverlay';
import { IndicatorLegendActions } from './IndicatorMoreMenu';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsRight,
  Clock,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Scissors,
  Settings,
  X,
} from 'lucide-react';

interface TradingChartProps {
  pane: ChartPaneConfig;
  isActive: boolean;
  isPrimary: boolean;
  onSelectPane: () => void;
  showMaximizeBtn?: boolean;
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
}

export function TradingChart({
  pane,
  isActive,
  isPrimary,
  onSelectPane,
  showMaximizeBtn,
  isMaximized,
  onToggleMaximize,
}: TradingChartProps) {
  const {
    theme,
    resolvedTimezone,
    visibleCandles,
    quotes,
    getIndicatorsForPane,
    toggleIndicatorVisibility,
    removeIndicator,
    updateIndicator,
    setEditingIndicatorId,
    syncCrosshair,
    syncTime,
    syncDateRange,
    syncIndicators,
    settings,
    priceScaleMode,
    compareSymbol,
    setCompareSymbol,
    setCrosshair,
    positions,
    orders,
    alerts,
    placeOrder,
    closePosition,
    openAlertModalAtPrice,
    setSettingsModalOpen,
    clearDrawingsForSymbol,
    addDrawing,
    drawingColor,
    rangeRequest,
    goToDateRequest,
    snapshotSeq,
    replayActive,
    replayPickMode,
    replayTimestamp,
    replayHoverTimestamp,
    replaySyncAllCharts,
    setReplayHoverTimestamp,
    selectReplayTimestamp,
    backtestResult,
    showStrategyMarkers,
    dataSource,
    loadingCandles,
    wsConnected,
    finnhubWsConnected,
    marketState,
    lastFeedTime,
    pushToast,
  } = useTrading();

  // Secondary panes in multi-chart mode also fetch 100% REAL live candles AND participate in Synchronized Bar Replay!
  const [secondaryAllCandles, setSecondaryAllCandles] = useState<Candle[]>([]);
  const [secondarySource, setSecondarySource] = useState<LiveFeedSource>('cnbc');
  const [secondaryLoading, setSecondaryLoading] = useState<boolean>(!isPrimary);

  useEffect(() => {
    if (isPrimary) return;
    let cancelled = false;
    setSecondaryLoading(true);
    const load = () => {
      fetchMarketCandles(pane.symbol, pane.timeframe, 420).then(({ candles: fetched, source }) => {
        if (cancelled) return;
        setSecondaryLoading(false);
        if (source !== 'unavailable' && fetched.length >= 5) {
          setSecondaryAllCandles(fetched);
          setSecondarySource(source);
        }
      });
    };
    load();
    const timer = setInterval(load, 6000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isPrimary, pane.symbol, pane.timeframe]);

  // Synchronized Timeline Slice: ALL panes slice to the exact same replayTimestamp!
  const isPaneReplaying =
    replayActive && !replayPickMode && replayTimestamp !== null && (isPrimary || replaySyncAllCharts);

  const secondaryCandles = useMemo(() => {
    if (isPrimary) return [];
    if (!isPaneReplaying || replayTimestamp === null) return secondaryAllCandles;
    return secondaryAllCandles.filter((c) => c.time <= replayTimestamp);
  }, [isPrimary, isPaneReplaying, replayTimestamp, secondaryAllCandles]);

  const waitingForReplayTime =
    !isPrimary &&
    isPaneReplaying &&
    secondaryAllCandles.length > 0 &&
    secondaryCandles.length === 0;

  const paneCandles: Candle[] = isPrimary
    ? visibleCandles
    : waitingForReplayTime
    ? secondaryAllCandles.slice(0, 1)
    : secondaryCandles;
  const activeDataSource = isPrimary ? dataSource : secondarySource;
  const isChartLoading = isPrimary ? loadingCandles : secondaryLoading;

  const symbolInfo = getSymbolInfo(pane.symbol);
  const quote = quotes[pane.symbol];
  const decimals = symbolInfo.decimals;

  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<
    'Candlestick' | 'Bar' | 'Line' | 'Area' | 'Baseline' | 'Histogram'
  > | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const volumeMaSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const overlaySeriesRef = useRef<ISeriesApi<'Line' | 'Histogram' | 'Area'>[]>([]);
  const compareSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);

  const [chartReady, setChartReady] = useState(false);
  const [dims, setDims] = useState({ width: 0, height: 0 });
  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);
  const [hoverIndValues, setHoverIndValues] = useState<Record<string, string>>({});
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    price: number;
  } | null>(null);
  const [countdownText, setCountdownText] = useState<string>('');
  const [vpvrVersion, setVpvrVersion] = useState<number>(0);
  const [legendExpanded, setLegendExpanded] = useState<boolean>(true);
  const [scrolledBack, setScrolledBack] = useState<boolean>(false);
  const [axisPlus, setAxisPlus] = useState<{ y: number; price: number } | null>(null);
  const [axisMenu, setAxisMenu] = useState<{ y: number; price: number } | null>(null);
  const [syncedCrosshairTime, setSyncedCrosshairTime] = useState<number | null>(null);
  const isReceivingRangeSyncRef = useRef<boolean>(false);

  // Live Bar Countdown Timer (exact TradingView ticking countdown to candle close)
  useEffect(() => {
    const stepSec = getTimeframeSeconds(pane.timeframe);
    const update = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = stepSec - (nowSec % stepSec);
      const days = Math.floor(rem / 86400);
      const hrs = Math.floor((rem % 86400) / 3600);
      const mins = Math.floor((rem % 3600) / 60);
      const secs = rem % 60;
      if (days > 0) {
        setCountdownText(`${days}d ${String(hrs).padStart(2, '0')}h`);
      } else if (hrs > 0) {
        setCountdownText(
          `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        );
      } else {
        setCountdownText(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
      }
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [pane.timeframe]);

  const paneIndicators = getIndicatorsForPane(pane.id);

  const subIndicators = useMemo(
    () =>
      settings.hideAllIndicators
        ? []
        : paneIndicators.filter(
            (i) => i.pane === 'sub' && isIndicatorVisibleOnTimeframe(i, pane.timeframe)
          ),
    [paneIndicators, pane.timeframe, settings.hideAllIndicators]
  );

  const mainIndicators = useMemo(
    () =>
      settings.hideAllIndicators
        ? []
        : paneIndicators.filter(
            (i) => i.pane === 'main' && isIndicatorVisibleOnTimeframe(i, pane.timeframe)
          ),
    [paneIndicators, pane.timeframe, settings.hideAllIndicators]
  );

  // Execute custom Pine Script v5/v6 main-pane indicators once per candle/indicator update
  const mainPineResults = useMemo(() => {
    const map = new Map<string, PineExecutionResult>();
    if (paneCandles.length < 2) return map;
    for (const ind of mainIndicators) {
      if (ind.type === 'PINE_SCRIPT' && ind.visible && ind.pineCode) {
        map.set(ind.id, executePineScript(ind.pineCode, paneCandles, ind.pineInputs ?? {}));
      }
    }
    return map;
  }, [mainIndicators, paneCandles]);

  // Listen for Left Sidebar Zoom Out & Smart Auto-Fib actions on active pane
  useEffect(() => {
    if (!isActive) return;
    const onZoomOut = () => {
      const ts = chartRef.current?.timeScale();
      const range = ts?.getVisibleLogicalRange();
      if (!ts || !range) return;
      const center = (range.from + range.to) / 2;
      const half = ((range.to - range.from) / 2) * 1.45;
      ts.setVisibleLogicalRange({ from: center - half, to: center + half });
    };
    const onAutoFib = () => {
      if (paneCandles.length < 10) return;
      const range = chartRef.current?.timeScale().getVisibleLogicalRange();
      const fromIdx = range ? Math.max(0, Math.floor(range.from)) : Math.max(0, paneCandles.length - 100);
      const toIdx = range ? Math.min(paneCandles.length - 1, Math.ceil(range.to)) : paneCandles.length - 1;
      const slice = paneCandles.slice(fromIdx, toIdx + 1);
      if (slice.length < 5) return;
      let hi = slice[0];
      let lo = slice[0];
      for (const c of slice) {
        if (c.high > hi.high) hi = c;
        if (c.low < lo.low) lo = c;
      }
      const p1 = hi.time <= lo.time ? { time: hi.time, price: hi.high } : { time: lo.time, price: lo.low };
      const p2 = hi.time <= lo.time ? { time: lo.time, price: lo.low } : { time: hi.time, price: hi.high };
      addDrawing({
        symbol: pane.symbol,
        paneId: pane.id,
        type: 'fib_retracement',
        points: [p1, p2],
        color: '#2962FF',
        lineWidth: 1.5,
        lineStyle: 'solid',
        locked: false,
        visible: true,
      });
      pushToast('Auto Fib Retracement', `Plotted Fib levels on visible ${pane.symbol} swing`, 'success');
    };
    window.addEventListener('opentrade:zoom-out', onZoomOut);
    window.addEventListener('opentrade:auto-fib', onAutoFib);
    return () => {
      window.removeEventListener('opentrade:zoom-out', onZoomOut);
      window.removeEventListener('opentrade:auto-fib', onAutoFib);
    };
  }, [isActive, paneCandles, pane.symbol, pane.id, addDrawing, pushToast]);

  // Sub-chart refs for time scale sync
  const subChartsRef = useRef<Map<string, IChartApi>>(new Map());
  const isSyncingRef = useRef(false);

  const isDark = theme === 'dark';

  // Build / rebuild main chart when theme, chartType, or grid settings change
  useEffect(() => {
    const container = mainContainerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#131722' : '#FFFFFF' },
        textColor: isDark ? '#787B86' : '#6A6D78',
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: {
          visible: settings.showGrid,
          color: isDark ? 'rgba(42, 46, 57, 0.45)' : 'rgba(224, 227, 235, 0.7)',
        },
        horzLines: {
          visible: settings.showGrid,
          color: isDark ? 'rgba(42, 46, 57, 0.45)' : 'rgba(224, 227, 235, 0.7)',
        },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          visible: settings.showCrosshair,
          color: isDark ? '#758696' : '#9598A1',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#2A2E39' : '#131722',
        },
        horzLine: {
          visible: settings.showCrosshair,
          color: isDark ? '#758696' : '#9598A1',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#2A2E39' : '#131722',
        },
      },
      rightPriceScale: {
        borderColor: isDark ? '#2A2E39' : '#E0E3EB',
        scaleMargins: {
          top: 0.08,
          bottom: 0.12,
        },
      },
      localization: {
        timeFormatter: (time: Time) => formatCrosshairTime(time, resolvedTimezone, pane.timeframe),
      },
      timeScale: {
        borderColor: isDark ? '#2A2E39' : '#E0E3EB',
        timeVisible: !isDailyOrHigherTimeframe(pane.timeframe),
        secondsVisible: isSecondTimeframe(pane.timeframe),
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          formatTickMark(time, tickMarkType, resolvedTimezone, pane.timeframe),
        rightOffset: 10,
        barSpacing: 8,
        minBarSpacing: 2,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
      kineticScroll: {
        touch: true,
        mouse: false,
      },
    });

    // Create primary series according to chartType (all 21 TradingView chart styles!)
    let mainSeries: ISeriesApi<
      'Candlestick' | 'Bar' | 'Line' | 'Area' | 'Baseline' | 'Histogram'
    >;
    const priceFormat = {
      type: 'price' as const,
      precision: decimals,
      minMove: Math.pow(10, -decimals),
    };

    if (
      pane.chartType === 'candles' ||
      pane.chartType === 'heikin_ashi' ||
      pane.chartType === 'renko' ||
      pane.chartType === 'session_volume_profile' ||
      pane.chartType === 'range'
    ) {
      mainSeries = chart.addCandlestickSeries({
        upColor: settings.upColor,
        downColor: settings.downColor,
        borderUpColor: settings.upColor,
        borderDownColor: settings.downColor,
        wickUpColor: settings.wickUpColor,
        wickDownColor: settings.wickDownColor,
        priceFormat,
      });
    } else if (pane.chartType === 'line_break' || pane.chartType === 'high_low') {
      mainSeries = chart.addCandlestickSeries({
        upColor: settings.upColor,
        downColor: settings.downColor,
        borderUpColor: settings.upColor,
        borderDownColor: settings.downColor,
        wickVisible: false,
        priceFormat,
      });
    } else if (pane.chartType === 'hollow_candles') {
      mainSeries = chart.addCandlestickSeries({
        upColor: 'rgba(0, 0, 0, 0)',
        downColor: settings.downColor,
        borderUpColor: settings.upColor,
        borderDownColor: settings.downColor,
        wickUpColor: settings.wickUpColor,
        wickDownColor: settings.wickDownColor,
        priceFormat,
      });
    } else if (
      pane.chartType === 'volume_candles' ||
      pane.chartType === 'hlc_area' ||
      pane.chartType === 'volume_footprint' ||
      pane.chartType === 'tpo' ||
      pane.chartType === 'kagi' ||
      pane.chartType === 'point_and_figure'
    ) {
      // Transparent OHLC host series preserves exact Y-axis auto-scale, crosshair & indicators
      // while ChartStyleOverlay renders the custom TradingView visual at 60fps!
      mainSeries = chart.addCandlestickSeries({
        upColor: 'rgba(0, 0, 0, 0)',
        downColor: 'rgba(0, 0, 0, 0)',
        borderUpColor: 'rgba(0, 0, 0, 0)',
        borderDownColor: 'rgba(0, 0, 0, 0)',
        wickUpColor: 'rgba(0, 0, 0, 0)',
        wickDownColor: 'rgba(0, 0, 0, 0)',
        priceFormat,
      });
    } else if (pane.chartType === 'bars') {
      mainSeries = chart.addBarSeries({
        upColor: settings.upColor,
        downColor: settings.downColor,
        thinBars: false,
        priceFormat,
      });
    } else if (pane.chartType === 'line') {
      mainSeries = chart.addLineSeries({
        color: '#2962FF',
        lineWidth: 2,
        priceFormat,
      });
    } else if (pane.chartType === 'line_with_markers') {
      mainSeries = chart.addLineSeries({
        color: '#2962FF',
        lineWidth: 2,
        pointMarkersVisible: true,
        pointMarkersRadius: 3,
        priceFormat,
      });
    } else if (pane.chartType === 'step_line') {
      mainSeries = chart.addLineSeries({
        color: '#2962FF',
        lineWidth: 2,
        lineType: LineType.WithSteps,
        priceFormat,
      });
    } else if (pane.chartType === 'area') {
      mainSeries = chart.addAreaSeries({
        lineColor: '#2962FF',
        topColor: 'rgba(41, 98, 255, 0.32)',
        bottomColor: 'rgba(41, 98, 255, 0.01)',
        lineWidth: 2,
        priceFormat,
      });
    } else if (pane.chartType === 'columns') {
      mainSeries = chart.addHistogramSeries({
        color: settings.upColor,
        priceFormat,
      });
    } else {
      mainSeries = chart.addBaselineSeries({
        topLineColor: settings.upColor,
        topFillColor1: 'rgba(8, 153, 129, 0.28)',
        topFillColor2: 'rgba(8, 153, 129, 0.02)',
        bottomLineColor: settings.downColor,
        bottomFillColor1: 'rgba(242, 54, 69, 0.02)',
        bottomFillColor2: 'rgba(242, 54, 69, 0.28)',
        lineWidth: 2,
        priceFormat,
      });
    }

    // Volume histogram host series (visibility & colors driven dynamically by the VOLUME indicator!)
    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      lastValueVisible: false,
      priceLineVisible: false,
      visible: false,
    });
    const volumeMaSeries = chart.addLineSeries({
      color: '#F5C731',
      lineWidth: 1,
      priceScaleId: 'volume',
      lastValueVisible: false,
      priceLineVisible: false,
      visible: false,
    });
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    chartRef.current = chart;
    mainSeriesRef.current = mainSeries;
    volumeSeriesRef.current = volumeSeries;
    volumeMaSeriesRef.current = volumeMaSeries;
    overlaySeriesRef.current = [];
    compareSeriesRef.current = null;
    priceLinesRef.current = [];
    setDims({ width: container.clientWidth, height: container.clientHeight });
    setChartReady(true);

    // Sync logical range to any sub-panes
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (!range || isSyncingRef.current) return;
      isSyncingRef.current = true;
      subChartsRef.current.forEach((subChart) => {
        try {
          subChart.timeScale().setVisibleLogicalRange(range);
        } catch {
          // Ignore sync errors during disposal
        }
      });
      isSyncingRef.current = false;
    });

    // ResizeObserver for crisp layout transitions
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.floor(entry.contentRect.width);
      const h = Math.floor(entry.contentRect.height);
      if (w > 0 && h > 0) {
        chart.applyOptions({ width: w, height: h });
        setDims({ width: w, height: h });
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      setChartReady(false);
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      volumeSeriesRef.current = null;
      volumeMaSeriesRef.current = null;
      overlaySeriesRef.current = [];
      compareSeriesRef.current = null;
      priceLinesRef.current = [];
    };
  }, [
    isDark,
    pane.chartType,
    decimals,
    settings.upColor,
    settings.downColor,
    settings.wickUpColor,
    settings.wickDownColor,
    settings.showGrid,
    settings.showCrosshair,
  ]);

  // Apply price scale mode (normal / log / percentage)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const mode =
      priceScaleMode === 'log'
        ? LWPriceScaleMode.Logarithmic
        : priceScaleMode === 'percentage'
        ? LWPriceScaleMode.Percentage
        : LWPriceScaleMode.Normal;
    chart.priceScale('right').applyOptions({ mode });
  }, [priceScaleMode, chartReady]);

  // Apply user's selected / local timezone to both X-axis tick marks & crosshair badge without rebuilding chart
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.applyOptions({
      localization: {
        timeFormatter: (time: Time) => formatCrosshairTime(time, resolvedTimezone, pane.timeframe),
      },
      timeScale: {
        timeVisible: !isDailyOrHigherTimeframe(pane.timeframe),
        secondsVisible: isSecondTimeframe(pane.timeframe),
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          formatTickMark(time, tickMarkType, resolvedTimezone, pane.timeframe),
      },
    });
  }, [resolvedTimezone, pane.timeframe, chartReady]);

  // Memoize transformed Kagi / P&F series so both host series and ChartStyleOverlay share exact timestamps
  const kagiSegments: KagiSegment[] = useMemo(
    () => (pane.chartType === 'kagi' ? toKagi(paneCandles, decimals) : []),
    [pane.chartType, paneCandles, decimals]
  );
  const pnfColumns: PnFColumn[] = useMemo(
    () => (pane.chartType === 'point_and_figure' ? toPointAndFigure(paneCandles, decimals) : []),
    [pane.chartType, paneCandles, decimals]
  );

  // Populate main candle + volume data + strategy markers
  useEffect(() => {
    const mainSeries = mainSeriesRef.current;
    if (!mainSeries || paneCandles.length === 0) return;

    const source =
      pane.chartType === 'heikin_ashi'
        ? toHeikinAshi(paneCandles, decimals)
        : pane.chartType === 'renko'
        ? toRenko(paneCandles, decimals)
        : pane.chartType === 'line_break'
        ? toLineBreak(paneCandles, decimals)
        : pane.chartType === 'kagi'
        ? kagiSegments
        : pane.chartType === 'point_and_figure'
        ? pnfColumns
        : pane.chartType === 'range'
        ? toRangeBars(paneCandles, decimals)
        : paneCandles;

    if (
      pane.chartType === 'line' ||
      pane.chartType === 'line_with_markers' ||
      pane.chartType === 'step_line' ||
      pane.chartType === 'area' ||
      pane.chartType === 'baseline'
    ) {
      if (pane.chartType === 'baseline') {
        const mid =
          source.reduce((a, c) => a + c.close, 0) / Math.max(1, source.length);
        (mainSeries as ISeriesApi<'Baseline'>).applyOptions({
          baseValue: { type: 'price', price: mid },
        });
      }
      mainSeries.setData(
        source.map((c) => ({ time: c.time as Time, value: c.close })) as never
      );
    } else if (pane.chartType === 'columns') {
      mainSeries.setData(
        source.map((c, idx) => {
          const prevClose = idx > 0 ? source[idx - 1].close : c.open;
          const isUp = c.close >= prevClose;
          return {
            time: c.time as Time,
            value: c.close,
            color: isUp ? settings.upColor : settings.downColor,
          };
        }) as never
      );
    } else if (pane.chartType === 'high_low') {
      mainSeries.setData(
        source.map((c) => {
          const isUp = c.close >= c.open;
          return {
            time: c.time as Time,
            open: isUp ? c.low : c.high,
            high: c.high,
            low: c.low,
            close: isUp ? c.high : c.low,
          };
        }) as never
      );
    } else {
      mainSeries.setData(
        source.map((c) => ({
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        })) as never
      );
    }

    // Main-pane Volume indicator (can be hidden, removed, recolored, or moved to its own sub-pane just like TradingView!)
    const activeMainVolInd = mainIndicators.find((i) => i.type === 'VOLUME' && i.visible);
    if (volumeSeriesRef.current) {
      if (activeMainVolInd) {
        const toRgba = (hex: string, alpha: number) => {
          const clean = hex.replace('#', '');
          if (clean.length === 6) {
            const r = parseInt(clean.slice(0, 2), 16);
            const g = parseInt(clean.slice(2, 4), 16);
            const b = parseInt(clean.slice(4, 6), 16);
            if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
              return `rgba(${r}, ${g}, ${b}, ${alpha})`;
            }
          }
          return hex;
        };
        const volHeightPct = Math.max(8, Math.min(38, activeMainVolInd.params.heightPct ?? 16));
        const volFrac = volHeightPct / 100;
        const gapFrac = 0.06; // 6% clean breathing space so candles never intersect volume bars
        const upCol = toRgba(activeMainVolInd.color || '#089981', 0.42);
        const dnCol = toRgba(activeMainVolInd.secondaryColor || '#F23645', 0.42);
        volumeSeriesRef.current.applyOptions({ visible: true });
        volumeSeriesRef.current.setData(
          paneCandles.map((c) => ({
            time: c.time as Time,
            value: c.volume,
            color: c.close >= c.open ? upCol : dnCol,
          }))
        );
        chartRef.current?.priceScale('volume').applyOptions({
          scaleMargins: { top: 1 - volFrac, bottom: 0 },
        });
        chartRef.current?.priceScale('right').applyOptions({
          scaleMargins: { top: 0.08, bottom: Math.min(0.55, volFrac + gapFrac) },
        });

        // Optional Volume Moving Average overlay when added via "... -> Add indicator/MA"
        if (volumeMaSeriesRef.current) {
          const maLen = activeMainVolInd.maOverlayPeriod;
          if (maLen && maLen >= 2 && paneCandles.length >= maLen) {
            const volPts = paneCandles.map((c) => ({ time: c.time, value: c.volume }));
            const maData: { time: Time; value: number }[] = [];
            let sum = 0;
            for (let i = 0; i < volPts.length; i++) {
              sum += volPts[i].value;
              if (i >= maLen) sum -= volPts[i - maLen].value;
              if (i >= maLen - 1) {
                maData.push({ time: volPts[i].time as Time, value: sum / maLen });
              }
            }
            volumeMaSeriesRef.current.applyOptions({ visible: true });
            volumeMaSeriesRef.current.setData(maData);
          } else {
            volumeMaSeriesRef.current.applyOptions({ visible: false });
          }
        }
      } else {
        volumeSeriesRef.current.applyOptions({ visible: false });
        volumeMaSeriesRef.current?.applyOptions({ visible: false });
        chartRef.current?.priceScale('right').applyOptions({
          scaleMargins: { top: 0.08, bottom: 0.08 },
        });
      }
    }

    // Combine Strategy Backtest Markers + TradingView Premium Auto Candlestick Patterns
    const combinedMarkers: SeriesMarker<Time>[] = [];
    if (isPrimary && showStrategyMarkers && backtestResult) {
      for (const m of backtestResult.markers) {
        combinedMarkers.push({
          time: m.time as Time,
          position: m.position,
          color: m.color,
          shape: m.shape,
          text: m.text,
        });
      }
    }
    const isNonTimeBased =
      pane.chartType === 'renko' ||
      pane.chartType === 'line_break' ||
      pane.chartType === 'kagi' ||
      pane.chartType === 'point_and_figure' ||
      pane.chartType === 'range';
    const autoPatActive = mainIndicators.some((i) => i.type === 'AUTO_PATTERNS' && i.visible);
    if (autoPatActive && !isNonTimeBased) {
      const pats = detectCandlestickPatterns(paneCandles);
      for (const pm of pats) {
        combinedMarkers.push({
          time: pm.time as Time,
          position: pm.position,
          color: pm.color,
          shape: pm.shape,
          text: pm.text,
        });
      }
    }
    // Merge custom Pine Script v5/v6 plotshape() / plotchar() markers
    if (!isNonTimeBased) {
      mainPineResults.forEach((res) => {
        if (!res.ok) return;
        for (const pm of res.markers) {
          combinedMarkers.push({
            time: pm.time as Time,
            position: pm.position,
            color: pm.color,
            shape: pm.shape,
            text: pm.text,
          });
        }
      });
    }
    combinedMarkers.sort((a, b) => Number(a.time) - Number(b.time));
    mainSeries.setMarkers(combinedMarkers);
    // Keep all synced charts smoothly advancing on the right edge as replay steps forward
    if (isPaneReplaying && chartRef.current) {
      try {
        chartRef.current.timeScale().scrollToRealTime();
      } catch {
        // ignore
      }
    }
  }, [paneCandles, pane.chartType, decimals, chartReady, isPrimary, isPaneReplaying, showStrategyMarkers, backtestResult, mainIndicators, mainPineResults, kagiSegments, pnfColumns, settings.upColor, settings.downColor]);

  // Main-pane Overlay Indicators (SMA, EMA, BB, VWAP, SuperTrend)
  const overlayLookupRef = useRef<Map<string, Map<number, number>>>(new Map());

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;

    // Clean up old overlay series
    overlaySeriesRef.current.forEach((s) => {
      try {
        chart.removeSeries(s);
      } catch {
        // ignore
      }
    });
    overlaySeriesRef.current = [];
    overlayLookupRef.current = new Map();

    if (paneCandles.length < 5) return;

    // Show left price scale on main chart whenever any overlay indicator is pinned to left
    const hasLeftScale = mainIndicators.some((i) => i.visible && i.scale === 'left');
    chart.applyOptions({
      leftPriceScale: {
        visible: hasLeftScale,
        borderColor: isDark ? '#2A2E39' : '#E0E3EB',
      },
    });

    for (const ind of mainIndicators) {
      if (!ind.visible) continue;
      const scaleId =
        ind.scale === 'left' ? 'left' : ind.scale === 'none' ? '' : 'right';

      if (ind.type === 'SMA') {
        const pts = calcSMA(paneCandles, ind.params.period ?? 20);
        const s = chart.addLineSeries({
          color: ind.color,
          lineWidth: 2,
          priceScaleId: scaleId,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(pts.map((p) => ({ time: p.time as Time, value: p.value })));
        overlaySeriesRef.current.push(s);
        overlayLookupRef.current.set(ind.id, new Map(pts.map((p) => [p.time, p.value])));
      } else if (ind.type === 'EMA') {
        const pts = calcEMA(paneCandles, ind.params.period ?? 20);
        const s = chart.addLineSeries({
          color: ind.color,
          lineWidth: 2,
          priceScaleId: scaleId,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(pts.map((p) => ({ time: p.time as Time, value: p.value })));
        overlaySeriesRef.current.push(s);
        overlayLookupRef.current.set(ind.id, new Map(pts.map((p) => [p.time, p.value])));
      } else if (ind.type === 'VWAP') {
        const pts = calcVWAP(paneCandles);
        const s = chart.addLineSeries({
          color: ind.color,
          lineWidth: 2,
          priceScaleId: scaleId,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(pts.map((p) => ({ time: p.time as Time, value: p.value })));
        overlaySeriesRef.current.push(s);
        overlayLookupRef.current.set(ind.id, new Map(pts.map((p) => [p.time, p.value])));
      } else if (ind.type === 'BB') {
        const bb = calcBollingerBands(
          paneCandles,
          ind.params.period ?? 20,
          ind.params.mult ?? 2
        );
        const upperS = chart.addLineSeries({
          color: ind.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        const midS = chart.addLineSeries({
          color: ind.secondaryColor ?? '#F23645',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        const lowerS = chart.addLineSeries({
          color: ind.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        upperS.setData(bb.upper.map((p) => ({ time: p.time as Time, value: p.value })));
        midS.setData(bb.middle.map((p) => ({ time: p.time as Time, value: p.value })));
        lowerS.setData(bb.lower.map((p) => ({ time: p.time as Time, value: p.value })));
        overlaySeriesRef.current.push(upperS, midS, lowerS);
        overlayLookupRef.current.set(
          ind.id,
          new Map(bb.middle.map((p) => [p.time, p.value]))
        );
      } else if (ind.type === 'SUPERTREND') {
        const st = calcSuperTrend(
          paneCandles,
          ind.params.period ?? 10,
          ind.params.mult ?? 3
        );
        const s = chart.addLineSeries({
          color: ind.color,
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(
          st.map((p) => ({
            time: p.time as Time,
            value: p.value,
            color: p.trend === 1 ? '#089981' : '#F23645',
          }))
        );
        overlaySeriesRef.current.push(s);
        overlayLookupRef.current.set(ind.id, new Map(st.map((p) => [p.time, p.value])));
      } else if (ind.type === 'ICHIMOKU') {
        const ich = calcIchimoku(
          paneCandles,
          ind.params.tenkan ?? 9,
          ind.params.kijun ?? 26,
          ind.params.senkouB ?? 52
        );
        const tS = chart.addLineSeries({
          color: ind.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        const kS = chart.addLineSeries({
          color: ind.secondaryColor ?? '#F23645',
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        const aS = chart.addLineSeries({
          color: 'rgba(8, 153, 129, 0.7)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        const bS = chart.addLineSeries({
          color: 'rgba(242, 54, 69, 0.7)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        tS.setData(ich.tenkan.map((p) => ({ time: p.time as Time, value: p.value })));
        kS.setData(ich.kijun.map((p) => ({ time: p.time as Time, value: p.value })));
        aS.setData(ich.spanA.map((p) => ({ time: p.time as Time, value: p.value })));
        bS.setData(ich.spanB.map((p) => ({ time: p.time as Time, value: p.value })));
        overlaySeriesRef.current.push(tS, kS, aS, bS);
        overlayLookupRef.current.set(ind.id, new Map(ich.tenkan.map((p) => [p.time, p.value])));
      } else if (ind.type === 'PSAR') {
        const psar = calcPSAR(
          paneCandles,
          ind.params.step ?? 0.02,
          ind.params.max ?? 0.2
        );
        const s = chart.addLineSeries({
          color: ind.color,
          lineWidth: 2,
          lineStyle: LineStyle.SparseDotted,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(
          psar.map((p) => ({
            time: p.time as Time,
            value: p.value,
            color: p.bull ? ind.color : ind.secondaryColor ?? '#F23645',
          }))
        );
        overlaySeriesRef.current.push(s);
        overlayLookupRef.current.set(ind.id, new Map(psar.map((p) => [p.time, p.value])));
      } else if (ind.type === 'DONCHIAN' || ind.type === 'KELTNER') {
        const ch =
          ind.type === 'DONCHIAN'
            ? calcDonchian(paneCandles, ind.params.period ?? 20)
            : calcKeltner(paneCandles, ind.params.period ?? 20, ind.params.mult ?? 2);
        const uS = chart.addLineSeries({
          color: ind.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        const mS = chart.addLineSeries({
          color: ind.secondaryColor ?? '#FF9800',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        const lS = chart.addLineSeries({
          color: ind.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        uS.setData(ch.upper.map((p) => ({ time: p.time as Time, value: p.value })));
        mS.setData(ch.middle.map((p) => ({ time: p.time as Time, value: p.value })));
        lS.setData(ch.lower.map((p) => ({ time: p.time as Time, value: p.value })));
        overlaySeriesRef.current.push(uS, mS, lS);
        overlayLookupRef.current.set(ind.id, new Map(ch.middle.map((p) => [p.time, p.value])));
      } else if (
        ind.type === 'RSI' ||
        ind.type === 'ATR' ||
        ind.type === 'CCI' ||
        ind.type === 'OBV' ||
        ind.type === 'WILLR'
      ) {
        // Oscillator moved to main chart pane via "Move to -> Existing pane above (Main)"
        const oscScaleId = ind.scale === 'left' ? 'left' : `osc-${ind.id}`;
        const pts =
          ind.type === 'RSI'
            ? calcRSI(paneCandles, ind.params.period ?? 14)
            : ind.type === 'ATR'
            ? calcATR(paneCandles, ind.params.period ?? 14)
            : ind.type === 'CCI'
            ? calcCCI(paneCandles, ind.params.period ?? 20)
            : ind.type === 'OBV'
            ? calcOBV(paneCandles)
            : calcWilliamsR(paneCandles, ind.params.period ?? 14);
        const s = chart.addLineSeries({
          color: ind.color,
          lineWidth: 2,
          priceScaleId: oscScaleId,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(pts.map((p) => ({ time: p.time as Time, value: p.value })));
        overlaySeriesRef.current.push(s);
        overlayLookupRef.current.set(ind.id, new Map(pts.map((p) => [p.time, p.value])));
      } else if (ind.type === 'PINE_SCRIPT' && ind.pineCode) {
        const pineRes = mainPineResults.get(ind.id);
        if (pineRes && pineRes.ok) {
          const added = renderPineResultOnChart(chart, pineRes, scaleId, false);
          overlaySeriesRef.current.push(...added.series);
          if (added.primaryPoints.length > 0) {
            overlayLookupRef.current.set(
              ind.id,
              new Map(added.primaryPoints.map((p) => [p.time, p.value]))
            );
          }
        }
      }
    }
  }, [mainIndicators, mainPineResults, paneCandles, chartReady, isPrimary, isDark]);

  // Compare Symbol Overlay (fetches live candles for compared stock/crypto too!)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    if (compareSeriesRef.current) {
      try {
        chart.removeSeries(compareSeriesRef.current);
      } catch {
        // ignore
      }
      compareSeriesRef.current = null;
    }
    if (!isPrimary || !compareSymbol || paneCandles.length < 10) return;

    let cancelled = false;
    const cs = chart.addLineSeries({
      color: '#F59E0B',
      lineWidth: 2,
      priceLineVisible: false,
      title: compareSymbol,
    });
    compareSeriesRef.current = cs;

    const plotCompared = (compCandles: Candle[]) => {
      if (cancelled || compCandles.length < 5) return;
      const baseMain = paneCandles[0].close;
      const compMap = new Map(compCandles.map((c) => [c.time, c.close]));
      // Find first overlapping or fallback index-aligned point
      const aligned: { time: Time; value: number }[] = [];
      let baseComp = 0;
      for (let idx = 0; idx < paneCandles.length; idx++) {
        const c = paneCandles[idx];
        const exact = compMap.get(c.time);
        const fallback = compCandles[Math.min(idx, compCandles.length - 1)]?.close;
        const val = exact ?? fallback;
        if (val && Number.isFinite(val)) {
          if (!baseComp) baseComp = val;
          aligned.push({ time: c.time as Time, value: (val / baseComp) * baseMain });
        }
      }
      if (aligned.length > 0) {
        try {
          cs.setData(aligned);
        } catch {
          // ignore if chart unmounted
        }
      }
    };

    fetchMarketCandles(compareSymbol, pane.timeframe, paneCandles.length).then(({ candles: liveComp }) => {
      if (liveComp.length >= 5) plotCompared(liveComp);
    });

    return () => {
      cancelled = true;
    };
  }, [compareSymbol, paneCandles, pane.timeframe, chartReady, isPrimary]);

  // Render Positions, Working Orders, and Alerts as TradingView Chart Price Lines
  useEffect(() => {
    const mainSeries = mainSeriesRef.current;
    if (!mainSeries || !chartReady) return;

    priceLinesRef.current.forEach((pl) => {
      try {
        mainSeries.removePriceLine(pl);
      } catch {
        // ignore
      }
    });
    priceLinesRef.current = [];

    if (!isPrimary) return;

    if (settings.showPositionsOnChart) {
      const symPos = positions.filter((p) => p.symbol === pane.symbol);
      for (const pos of symPos) {
        const curPrice = quote?.price ?? pos.entryPrice;
        const pnl =
          (pos.side === 'long' ? curPrice - pos.entryPrice : pos.entryPrice - curPrice) *
          pos.qty;
        const pl = mainSeries.createPriceLine({
          price: pos.entryPrice,
          color: pos.side === 'long' ? '#089981' : '#F23645',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: `${pos.side.toUpperCase()} ${pos.qty} (${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)})`,
        });
        priceLinesRef.current.push(pl);

        if (pos.takeProfit) {
          priceLinesRef.current.push(
            mainSeries.createPriceLine({
              price: pos.takeProfit,
              color: '#089981',
              lineWidth: 1,
              lineStyle: LineStyle.Dotted,
              axisLabelVisible: true,
              title: 'TP',
            })
          );
        }
        if (pos.stopLoss) {
          priceLinesRef.current.push(
            mainSeries.createPriceLine({
              price: pos.stopLoss,
              color: '#F23645',
              lineWidth: 1,
              lineStyle: LineStyle.Dotted,
              axisLabelVisible: true,
              title: 'SL',
            })
          );
        }
      }

      const symOrders = orders.filter(
        (o) => o.symbol === pane.symbol && o.status === 'working'
      );
      for (const ord of symOrders) {
        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: ord.price,
            color: '#2962FF',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: `${ord.type.toUpperCase()} ${ord.side.toUpperCase()} ${ord.qty}`,
          })
        );
      }
    }

    if (settings.showAlertsOnChart) {
      const symAlerts = alerts.filter((a) => a.symbol === pane.symbol && a.active);
      for (const al of symAlerts) {
        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: al.price,
            color: '#F59E0B',
            lineWidth: 1,
            lineStyle: LineStyle.LargeDashed,
            axisLabelVisible: true,
            title: `🔔 ${al.name || 'Alert'}`,
          })
        );
      }
    }

    // Standard Pivot Points horizontal levels (PP, R1, R2, R3, S1, S2, S3)
    const activePivotInd = mainIndicators.find((i) => i.type === 'PIVOTS' && i.visible);
    if (activePivotInd) {
      const piv = calcPivotPoints(paneCandles);
      if (piv) {
        const levels: { label: string; price: number; color: string }[] = [
          { label: 'R3', price: piv.r3, color: 'rgba(242, 54, 69, 0.55)' },
          { label: 'R2', price: piv.r2, color: 'rgba(242, 54, 69, 0.7)' },
          { label: 'R1', price: piv.r1, color: '#F23645' },
          { label: 'P', price: piv.pp, color: activePivotInd.color || '#F59E0B' },
          { label: 'S1', price: piv.s1, color: '#089981' },
          { label: 'S2', price: piv.s2, color: 'rgba(8, 153, 129, 0.7)' },
          { label: 'S3', price: piv.s3, color: 'rgba(8, 153, 129, 0.55)' },
        ];
        for (const lvl of levels) {
          priceLinesRef.current.push(
            mainSeries.createPriceLine({
              price: lvl.price,
              color: lvl.color,
              lineWidth: 1,
              lineStyle: lvl.label === 'P' ? LineStyle.Solid : LineStyle.Dotted,
              axisLabelVisible: true,
              title: lvl.label,
            })
          );
        }
      }
    }

    // TradingView Premium: Auto Support & Resistance Zones
    const activeAutoSr = mainIndicators.find((i) => i.type === 'AUTO_SR' && i.visible);
    if (activeAutoSr) {
      const zones = detectAutoSR(paneCandles, activeAutoSr.params.lookback ?? 8);
      for (const z of zones) {
        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: z.price,
            color: z.type === 'resistance' ? '#F23645' : '#089981',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: `${z.type === 'resistance' ? 'RES' : 'SUP'} (${z.touches}x)`,
          })
        );
      }
    }
  }, [
    positions,
    orders,
    alerts,
    mainIndicators,
    paneCandles,
    pane.symbol,
    quote?.price,
    settings.showPositionsOnChart,
    settings.showAlertsOnChart,
    chartReady,
    isPrimary,
  ]);

  // Crosshair subscription -> updates top-left OHLC legend + Data Window + broadcasts Synced Crosshair!
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;

    const candleMap = new Map(paneCandles.map((c) => [c.time, c]));
    const handler = (param: { time?: Time; point?: { x: number; y: number } }) => {
      if (!param.time) {
        setHoveredCandle(null);
        setHoverIndValues({});
        if (syncCrosshair) {
          layoutSyncBus.emitCrosshair({ sourcePaneId: pane.id, time: null, price: null });
        }
        if (isPrimary) {
          setCrosshair({
            time: null,
            candle: paneCandles[paneCandles.length - 1] ?? null,
            price: null,
            indicatorValues: {},
          });
        }
        return;
      }

      const t = Number(param.time);
      const c = candleMap.get(t) ?? null;
      setHoveredCandle(c);
      setSyncedCrosshairTime(null);

      if (syncCrosshair) {
        layoutSyncBus.emitCrosshair({
          sourcePaneId: pane.id,
          time: t,
          price: c?.close ?? null,
        });
      }

      const vals: Record<string, string> = {};
      const numVals: Record<string, Record<string, number | null>> = {};
      overlayLookupRef.current.forEach((map, id) => {
        const v = map.get(t);
        if (v !== undefined) {
          vals[id] = formatPrice(v, decimals);
          numVals[id] = { value: v };
        }
      });
      setHoverIndValues(vals);

      if (isPrimary) {
        setCrosshair({
          time: t,
          candle: c,
          price: c?.close ?? null,
          indicatorValues: numVals,
        });
      }
    };

    chart.subscribeCrosshairMove(handler);
    return () => {
      chart.unsubscribeCrosshairMove(handler);
    };
  }, [paneCandles, decimals, chartReady, isPrimary, setCrosshair, syncCrosshair, pane.id]);

  // Receive 60fps Synchronized Crosshair from OTHER panes in the layout!
  useEffect(() => {
    if (!syncCrosshair) {
      setSyncedCrosshairTime(null);
      return;
    }
    return layoutSyncBus.subscribeCrosshair((evt) => {
      if (evt.sourcePaneId === pane.id) return;
      setSyncedCrosshairTime(evt.time);
      if (evt.time === null) {
        setHoveredCandle(null);
      } else if (paneCandles.length > 0) {
        // Find closest candle at or before synced timestamp for OHLC legend
        let best = paneCandles[0];
        let bestDiff = Infinity;
        for (let i = 0; i < paneCandles.length; i++) {
          const d = Math.abs(paneCandles[i].time - evt.time);
          if (d < bestDiff) {
            bestDiff = d;
            best = paneCandles[i];
          }
        }
        setHoveredCandle(best);
      }
    });
  }, [syncCrosshair, pane.id, paneCandles]);

  // Receive 60fps Synchronized Date Range & Time scrolling from OTHER panes!
  useEffect(() => {
    if ((!syncDateRange && !syncTime) || !chartReady || paneCandles.length < 5) return;

    const findNearestIdx = (targetTime: number) => {
      let lo = 0;
      let hi = paneCandles.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (paneCandles[mid].time < targetTime) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };

    return layoutSyncBus.subscribeRange((evt) => {
      if (evt.sourcePaneId === pane.id || !chartRef.current) return;
      const ts = chartRef.current.timeScale();
      isReceivingRangeSyncRef.current = true;
      try {
        if (syncDateRange) {
          const fromIdx = findNearestIdx(evt.fromTime);
          const toIdx = findNearestIdx(evt.toTime);
          if (toIdx > fromIdx + 2) {
            ts.setVisibleLogicalRange({ from: fromIdx, to: toIdx });
          }
        } else if (syncTime) {
          const curr = ts.getVisibleLogicalRange();
          const span = curr ? Math.max(15, curr.to - curr.from) : 80;
          const rightIdx = findNearestIdx(evt.rightTime);
          ts.setVisibleLogicalRange({ from: rightIdx - span, to: rightIdx });
        }
      } catch {
        // ignore
      } finally {
        requestAnimationFrame(() => {
          isReceivingRangeSyncRef.current = false;
        });
      }
    });
  }, [syncDateRange, syncTime, chartReady, pane.id, paneCandles]);

  // Quick range jump (1D, 5D, 1M, 3M, 6M, YTD, 1Y, 5Y, All)
  useEffect(() => {
    if (!isPrimary || !rangeRequest || !chartRef.current || paneCandles.length === 0) return;
    const ts = chartRef.current.timeScale();
    const total = paneCandles.length;
    const countMap: Record<string, number> = {
      '1D': 24,
      '5D': 48,
      '1M': 65,
      '3M': 110,
      '6M': 180,
      YTD: 220,
      '1Y': 280,
      '5Y': 380,
      All: total,
    };
    if (rangeRequest.range === 'All') {
      ts.fitContent();
    } else {
      const bars = Math.min(total, countMap[rangeRequest.range] ?? 120);
      ts.setVisibleLogicalRange({ from: Math.max(0, total - bars), to: total + 6 });
    }
  }, [rangeRequest, isPrimary, paneCandles.length]);

  // Go-To-Date navigation jump
  useEffect(() => {
    if (!isPrimary || !goToDateRequest || !chartRef.current || paneCandles.length === 0) return;
    const targetSec = goToDateRequest.timestamp;
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < paneCandles.length; i++) {
      const d = Math.abs(paneCandles[i].time - targetSec);
      if (d < bestDiff) {
        bestDiff = d;
        bestIdx = i;
      }
    }
    const halfSpan = 45;
    chartRef.current.timeScale().setVisibleLogicalRange({
      from: Math.max(0, bestIdx - halfSpan),
      to: Math.min(paneCandles.length + 5, bestIdx + halfSpan),
    });
  }, [goToDateRequest, isPrimary, paneCandles]);

  // Keep VPVR synchronized, detect scrolledBack, AND emit Time / Date Range sync to other panes!
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    const onRange = (range: { from: number; to: number } | null) => {
      setVpvrVersion((v) => (v + 1) % 100000);
      if (range && paneCandles.length > 20) {
        setScrolledBack(range.to < paneCandles.length - 8);
      } else {
        setScrolledBack(false);
      }
      if (
        range &&
        !isReceivingRangeSyncRef.current &&
        (syncDateRange || syncTime) &&
        paneCandles.length > 5
      ) {
        const fromIdx = Math.max(0, Math.min(paneCandles.length - 1, Math.floor(range.from)));
        const toIdx = Math.max(0, Math.min(paneCandles.length - 1, Math.ceil(range.to)));
        layoutSyncBus.emitRange({
          sourcePaneId: pane.id,
          fromTime: paneCandles[fromIdx].time,
          toTime: paneCandles[toIdx].time,
          rightTime: paneCandles[toIdx].time,
        });
      }
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange);
    return () => {
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange);
    };
  }, [chartReady, paneCandles, syncDateRange, syncTime, pane.id]);

  // Chart Navigation Controls (+ / - / left / right / reset)
  const zoomChart = (factor: number) => {
    const ts = chartRef.current?.timeScale();
    const range = ts?.getVisibleLogicalRange();
    if (!ts || !range) return;
    const center = (range.from + range.to) / 2;
    const half = ((range.to - range.from) / 2) * factor;
    ts.setVisibleLogicalRange({ from: center - half, to: center + half });
  };

  const panChart = (bars: number) => {
    const ts = chartRef.current?.timeScale();
    const range = ts?.getVisibleLogicalRange();
    if (!ts || !range) return;
    ts.setVisibleLogicalRange({ from: range.from + bars, to: range.to + bars });
  };

  // Compute local X pixel for Synchronized Crosshair line coming from another pane
  const syncedCrosshairX = useMemo(() => {
    if (
      !syncCrosshair ||
      syncedCrosshairTime === null ||
      !chartRef.current ||
      !chartReady ||
      paneCandles.length === 0
    ) {
      return null;
    }
    const ts = chartRef.current.timeScale();
    const direct = ts.timeToCoordinate(syncedCrosshairTime as Time);
    if (direct !== null && Number.isFinite(Number(direct))) return Number(direct);
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < paneCandles.length; i++) {
      const d = Math.abs(paneCandles[i].time - syncedCrosshairTime);
      if (d < bestDiff) {
        bestDiff = d;
        bestIdx = i;
      }
    }
    const approx = ts.timeToCoordinate(paneCandles[bestIdx].time as Time);
    return approx !== null && Number.isFinite(Number(approx)) ? Number(approx) : null;
  }, [syncCrosshair, syncedCrosshairTime, chartReady, paneCandles]);

  // VPVR (Volume Profile Visible Range) calculation for visible candles
  const activeVpvr = mainIndicators.find((i) => i.type === 'VPVR' && i.visible);
  const vpvrData = useMemo(() => {
    if (!activeVpvr || !chartReady || paneCandles.length < 10) return null;
    void vpvrVersion;
    const range = chartRef.current?.timeScale().getVisibleLogicalRange();
    const fromIdx = range ? Math.max(0, Math.floor(range.from)) : Math.max(0, paneCandles.length - 120);
    const toIdx = range ? Math.min(paneCandles.length - 1, Math.ceil(range.to)) : paneCandles.length - 1;
    const visible = paneCandles.slice(fromIdx, toIdx + 1);
    return calcVolumeProfile(visible.length > 5 ? visible : paneCandles, activeVpvr.params.rows ?? 24);
  }, [isPrimary, activeVpvr, chartReady, paneCandles, vpvrVersion]);

  // Camera snapshot PNG export
  useEffect(() => {
    if (!isPrimary || snapshotSeq === 0 || !chartRef.current) return;
    try {
      const canvas = chartRef.current.takeScreenshot();
      const link = document.createElement('a');
      link.download = `OpenTrade_${pane.symbol}_${pane.timeframe}_${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      pushToast('Snapshot Saved', `Downloaded ${pane.symbol} chart PNG`, 'success');
    } catch {
      pushToast('Snapshot Error', 'Unable to capture chart image', 'error');
    }
  }, [snapshotSeq, isPrimary, pane.symbol, pane.timeframe, pushToast]);

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);

  const openContextMenuAt = (clientX: number, clientY: number) => {
    const rect = mainContainerRef.current?.getBoundingClientRect();
    if (!rect || !mainSeriesRef.current) return;
    const y = clientY - rect.top;
    const price = mainSeriesRef.current.coordinateToPrice(y);
    setContextMenu({
      x: Math.max(8, Math.min(clientX - rect.left, rect.width - 210)),
      y: Math.max(8, Math.min(clientY - rect.top, rect.height - 220)),
      price: price !== null ? Number(Number(price).toFixed(decimals)) : quote?.price ?? 0,
    });
  };

  // Right-click context menu handler
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    openContextMenuAt(e.clientX, e.clientY);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  useEffect(() => cancelLongPress, []);

  // Close context & price-axis menus on outside tap/click
  useEffect(() => {
    if (!contextMenu && !axisMenu) return;
    const close = () => {
      setContextMenu(null);
      setAxisMenu(null);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [contextMenu, axisMenu]);

  // Resolve timestamp from local X coordinate (used by mouse hover & touch tap in Replay Pick Mode)
  const resolveReplayTimestampAtX = (x: number, rectWidth: number): number | null => {
    if (!chartRef.current || paneCandles.length === 0) return null;
    const plotW = Math.max(10, rectWidth - 68);
    if (x < 0 || x > plotW) return null;
    const rawT = chartRef.current.timeScale().coordinateToTime(x);
    if (rawT !== null) return Number(rawT);
    const logical = chartRef.current.timeScale().coordinateToLogical(x);
    if (logical !== null) {
      const idx = Math.max(0, Math.min(paneCandles.length - 1, Math.round(Number(logical))));
      return paneCandles[idx].time;
    }
    return null;
  };

  // Track cursor Y for '+' price-axis button AND cursor X timestamp for Synchronized Replay Cut-Line!
  const handlePlotPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (longPressStartRef.current) {
      const dx = e.clientX - longPressStartRef.current.x;
      const dy = e.clientY - longPressStartRef.current.y;
      if (Math.hypot(dx, dy) > 10) {
        cancelLongPress();
      }
    }

    if (!mainContainerRef.current || !chartRef.current) return;
    const rect = mainContainerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Broadcast hovered timestamp across ALL charts when in TradingView Replay Pick Mode
    if (replayPickMode && paneCandles.length > 0) {
      const ts = resolveReplayTimestampAtX(x, rect.width);
      if (ts !== null) setReplayHoverTimestamp(ts);
      return;
    }

    if (!isPrimary || !mainSeriesRef.current) return;
    if (y < 28 || y > rect.height - 32) {
      setAxisPlus(null);
      return;
    }
    const p = mainSeriesRef.current.coordinateToPrice(y);
    if (p !== null && Number.isFinite(Number(p))) {
      setAxisPlus({ y, price: Number(Number(p).toFixed(decimals)) });
    }
  };

  const handlePlotPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (replayPickMode && mainContainerRef.current) {
      const rect = mainContainerRef.current.getBoundingClientRect();
      const ts = resolveReplayTimestampAtX(e.clientX - rect.left, rect.width);
      if (ts !== null) {
        e.stopPropagation();
        setReplayHoverTimestamp(ts);
        selectReplayTimestamp(ts);
        return;
      }
    }

    // Touch long-press (500ms stationary hold) opens chart context menu on tablets/touchscreens
    if (e.pointerType === 'touch' && e.isPrimary) {
      cancelLongPress();
      const cx = e.clientX;
      const cy = e.clientY;
      longPressStartRef.current = { x: cx, y: cy };
      longPressTimerRef.current = setTimeout(() => {
        openContextMenuAt(cx, cy);
        longPressTimerRef.current = null;
        longPressStartRef.current = null;
      }, 500);
    }
  };

  // Compute local X pixel for the synchronized red Replay Cut-Line on THIS pane
  const replayCutX = useMemo(() => {
    if (!replayPickMode || replayHoverTimestamp === null || !chartRef.current || !chartReady || paneCandles.length === 0) {
      return null;
    }
    const ts = chartRef.current.timeScale();
    const direct = ts.timeToCoordinate(replayHoverTimestamp as Time);
    if (direct !== null && Number.isFinite(Number(direct))) {
      return Number(direct);
    }
    // Nearest bar timestamp on this pane's timeframe
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < paneCandles.length; i++) {
      const d = Math.abs(paneCandles[i].time - replayHoverTimestamp);
      if (d < bestDiff) {
        bestDiff = d;
        bestIdx = i;
      }
    }
    const approx = ts.timeToCoordinate(paneCandles[bestIdx].time as Time);
    return approx !== null && Number.isFinite(Number(approx)) ? Number(approx) : null;
  }, [replayPickMode, replayHoverTimestamp, chartReady, paneCandles]);

  const activeCandle = hoveredCandle ?? paneCandles[paneCandles.length - 1];
  const prevCandle =
    paneCandles.length >= 2 ? paneCandles[paneCandles.length - 2] : activeCandle;
  const ohlcChange = activeCandle ? activeCandle.close - activeCandle.open : 0;
  const ohlcPct =
    activeCandle && activeCandle.open > 0
      ? (ohlcChange / activeCandle.open) * 100
      : 0;
  const isCandleUp = ohlcChange >= 0;

  const activeSymPositions = useMemo(
    () => (isPrimary ? positions.filter((p) => p.symbol === pane.symbol) : []),
    [isPrimary, positions, pane.symbol]
  );

  return (
    <div
      onClick={onSelectPane}
      className={`relative flex h-full w-full flex-col overflow-hidden bg-tv-bg ${
        isActive ? 'ring-1 ring-inset ring-tv-blue/60' : 'ring-1 ring-inset ring-tv-border'
      }`}
    >
      {/* Main Chart Container */}
      <div
        className={`relative flex-1 min-h-0 w-full overflow-hidden ${
          replayPickMode ? 'cursor-crosshair' : ''
        }`}
        onContextMenu={handleContextMenu}
        onPointerDown={handlePlotPointerDown}
        onPointerMove={handlePlotPointerMove}
        onPointerUp={cancelLongPress}
        onPointerCancel={cancelLongPress}
        onPointerLeave={() => {
          cancelLongPress();
          setAxisPlus(null);
        }}
        onClick={(e) => {
          if (replayPickMode && replayHoverTimestamp !== null) {
            e.stopPropagation();
            selectReplayTimestamp(replayHoverTimestamp);
          }
        }}
        onDoubleClick={() => {
          if (!replayPickMode) chartRef.current?.timeScale().fitContent();
        }}
      >
        <div ref={mainContainerRef} className="h-full w-full touch-none" />

        {/* Clean Live Data Loading Overlay (never shows fake candles) */}
        {isChartLoading && paneCandles.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-tv-bg/80">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-tv-blue border-t-transparent" />
            <span className="text-xs text-tv-muted">
              Loading live {pane.symbol} ({pane.timeframe}) market data...
            </span>
          </div>
        )}

        {/* TradingView Background Watermark */}
        {settings.showWatermark && (
          <div className="pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-center">
            <span className="text-5xl font-bold tracking-wider text-tv-text opacity-[0.045] sm:text-7xl">
              {pane.symbol} · {pane.timeframe}
            </span>
            <span className="mt-1 text-lg font-medium tracking-wide text-tv-text opacity-[0.035]">
              {symbolInfo.name}
            </span>
          </div>
        )}

        {/* Advanced TradingView Chart Style Overlay (Volume Candles, HLC Area, Footprint, TPO, SVP, Kagi, P&F) */}
        {chartReady &&
          OVERLAY_CHART_TYPES.has(pane.chartType) &&
          mainSeriesRef.current &&
          dims.width > 100 &&
          dims.height > 80 && (
            <ChartStyleOverlay
              chartType={pane.chartType}
              chart={chartRef.current}
              series={mainSeriesRef.current}
              containerRef={mainContainerRef}
              width={dims.width}
              height={dims.height}
              candles={paneCandles}
              kagiSegments={kagiSegments}
              pnfColumns={pnfColumns}
              settings={settings}
              syncVersion={vpvrVersion}
            />
          )}

        {/* Volume Profile Visible Range (VPVR) SVG Overlay */}
        {vpvrData && mainSeriesRef.current && dims.width > 120 && dims.height > 100 && (
          <svg
            width={dims.width}
            height={dims.height}
            className="pointer-events-none absolute inset-0 z-[5]"
          >
            {(() => {
              const plotRight = dims.width - 70;
              const maxBarW = Math.min(130, dims.width * 0.22);
              const pocY = mainSeriesRef.current?.priceToCoordinate(vpvrData.pocPrice);
              return (
                <>
                  {vpvrData.buckets.map((b, idx) => {
                    const y1 = mainSeriesRef.current?.priceToCoordinate(b.priceHigh);
                    const y2 = mainSeriesRef.current?.priceToCoordinate(b.priceLow);
                    if (y1 === null || y1 === undefined || y2 === null || y2 === undefined) return null;
                    const top = Math.min(Number(y1), Number(y2));
                    const barH = Math.max(2, Math.abs(Number(y2) - Number(y1)) - 1);
                    const totalW = vpvrData.maxVol > 0 ? (b.total / vpvrData.maxVol) * maxBarW : 0;
                    const upW = b.total > 0 ? (b.upVol / b.total) * totalW : 0;
                    const downW = totalW - upW;
                    const isPoc = Math.abs(b.priceMid - vpvrData.pocPrice) < 1e-6;
                    return (
                      <g key={idx}>
                        <rect
                          x={plotRight - totalW}
                          y={top}
                          width={upW}
                          height={barH}
                          fill={isPoc ? 'rgba(245, 158, 11, 0.55)' : 'rgba(8, 153, 129, 0.28)'}
                        />
                        <rect
                          x={plotRight - downW}
                          y={top}
                          width={downW}
                          height={barH}
                          fill={isPoc ? 'rgba(245, 158, 11, 0.72)' : 'rgba(242, 54, 69, 0.28)'}
                        />
                      </g>
                    );
                  })}
                  {pocY !== null && pocY !== undefined && Number.isFinite(Number(pocY)) && (
                    <g>
                      <line
                        x1={0}
                        y1={Number(pocY)}
                        x2={plotRight}
                        y2={Number(pocY)}
                        stroke="#F59E0B"
                        strokeWidth={1.25}
                        strokeDasharray="4 3"
                        opacity={0.85}
                      />
                      <rect
                        x={plotRight - 42}
                        y={Number(pocY) - 14}
                        width={40}
                        height={13}
                        rx={2}
                        fill="#F59E0B"
                      />
                      <text
                        x={plotRight - 22}
                        y={Number(pocY) - 4}
                        textAnchor="middle"
                        fill="#000"
                        fontSize={9}
                        fontWeight={700}
                      >
                        POC
                      </text>
                    </g>
                  )}
                </>
              );
            })()}
          </svg>
        )}

        {/* Subtle Draggable Volume Zone Top Divider (Adjusts Volume Height % directly on chart!) */}
        {(() => {
          const activeMainVol = mainIndicators.find((i) => i.type === 'VOLUME' && i.visible);
          if (!activeMainVol || !chartReady || dims.height < 140) return null;
          const hPct = Math.max(8, Math.min(38, activeMainVol.params.heightPct ?? 16));
          const plotH = Math.max(80, dims.height - 26);
          const dividerY = Math.round(plotH * (1 - hPct / 100));

          const startVolResize = (e: React.PointerEvent) => {
            e.preventDefault();
            e.stopPropagation();
            const startY = e.clientY;
            const startPct = hPct;
            const onMove = (ev: PointerEvent) => {
              const deltaPx = startY - ev.clientY;
              const deltaPct = (deltaPx / plotH) * 100;
              const nextPct = Math.max(8, Math.min(38, Math.round(startPct + deltaPct)));
              updateIndicator(activeMainVol.id, {
                params: { ...activeMainVol.params, heightPct: nextPct },
              });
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

          return (
            <div
              onPointerDown={startVolResize}
              style={{ top: dividerY - 6, right: 68 }}
              title={`Drag to resize Volume height (${hPct}%) · Or use Settings -> Separate Pane`}
              className="group/volsep absolute left-0 z-[8] flex h-[13px] cursor-row-resize touch-none items-center"
            >
              <div className="h-px w-full bg-tv-border/45 transition-colors group-hover/volsep:h-[2px] group-hover/volsep:bg-tv-blue/80" />
              <span className="pointer-events-none absolute right-2 -top-3.5 hidden rounded bg-tv-surface2/95 px-1.5 py-0.5 text-[9.5px] font-semibold text-tv-blue shadow group-hover/volsep:inline-block tabular-nums">
                Vol {hPct}%
              </span>
            </div>
          );
        })()}

        {/* Upstox-style On-Chart OI Profile Overlay (Synced across Multi-Chart Layout!) */}
        {chartReady && mainSeriesRef.current && dims.width > 140 && dims.height > 100 && (
          <OiProfileOverlay
            chart={chartRef.current}
            series={mainSeriesRef.current}
            containerRef={mainContainerRef}
            width={dims.width}
            height={dims.height}
            symbol={pane.symbol}
            paneId={pane.id}
            candlesLen={paneCandles.length}
            syncVersion={vpvrVersion}
          />
        )}

        {/* Synchronized Crosshair Line from another chart in the layout (when Sync Crosshair is ON) */}
        {syncedCrosshairX !== null && syncedCrosshairTime !== null && dims.width > 80 && (
          <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden">
            <div
              style={{ left: syncedCrosshairX, top: 0, bottom: 24 }}
              className="absolute w-px border-l border-dashed border-[#758696]"
            />
            <div
              style={{
                left: Math.max(4, Math.min(dims.width - 140, syncedCrosshairX - 44)),
                bottom: 2,
              }}
              className="absolute rounded bg-[#2A2E39] px-1.5 py-0.5 text-[10px] font-medium text-[#D1D4DC] tabular-nums"
            >
              {formatCrosshairTime(syncedCrosshairTime as Time, resolvedTimezone, pane.timeframe)}
            </div>
          </div>
        )}

        {/* Interactive Drawing Overlay (Mounted on ALL panes for real Drawing Sync ON/OFF!) */}
        {chartReady && (
          <DrawingOverlay
            chart={chartRef.current}
            series={mainSeriesRef.current}
            candles={paneCandles}
            width={dims.width}
            height={dims.height}
            symbol={pane.symbol}
            paneId={pane.id}
            paneTimeframe={pane.timeframe}
            isActive={isActive}
          />
        )}

        {/* Top-Left TradingView Status Line & Indicator Legend */}
        <div className="pointer-events-none absolute left-3 top-2 z-20 flex max-w-[82%] flex-col gap-1">
          {/* Ticker + OHLCV Row */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
            <div className="flex items-center gap-1.5 font-semibold text-tv-text">
              <span
                className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
                style={{ backgroundColor: symbolInfo.color }}
              >
                {pane.symbol.slice(0, 1)}
              </span>
              <span className="text-[13px] font-bold tracking-tight">{pane.symbol}</span>
              <span className="text-tv-muted">·</span>
              <span className="text-tv-muted">{pane.timeframe}</span>
              <span className="text-tv-muted">·</span>
              <span className="text-[11px] font-medium text-tv-muted">
                {symbolInfo.exchange}
              </span>
              <span
                title={
                  activeDataSource === 'binance'
                    ? wsConnected
                      ? 'Real-time Binance WebSocket stream (sub-second ticks)'
                      : 'Live Binance market feed'
                    : activeDataSource === 'nse'
                    ? `Live real-time Indian NSE/BSE feed${lastFeedTime ? ` · Last: ${lastFeedTime}` : ''}`
                    : finnhubWsConnected && symbolInfo.category === 'stocks'
                    ? 'Real-time Finnhub NYSE/NASDAQ WebSocket stream'
                    : activeDataSource === 'cnbc'
                    ? `Live CNBC/Exchange feed${lastFeedTime ? ` · Last: ${lastFeedTime}` : ''}`
                    : activeDataSource === 'nasdaq'
                    ? 'Live Nasdaq official feed'
                    : 'Feed reconnecting...'
                }
                className={`ml-0.5 inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-medium ${
                  isPaneReplaying
                    ? 'bg-tv-blue/15 text-tv-blue'
                    : activeDataSource === 'unavailable'
                    ? 'text-tv-red'
                    : marketState === 'CLOSED' || marketState === 'POST_MKT'
                    ? 'text-amber-400'
                    : 'text-tv-green'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isPaneReplaying
                      ? 'bg-tv-blue'
                      : activeDataSource === 'unavailable'
                      ? 'bg-tv-red'
                      : marketState === 'CLOSED' || marketState === 'POST_MKT'
                      ? 'bg-amber-400'
                      : (activeDataSource === 'binance' && wsConnected) ||
                        activeDataSource === 'nse' ||
                        (finnhubWsConnected && symbolInfo.category === 'stocks')
                      ? 'animate-pulse bg-tv-green'
                      : 'bg-tv-green'
                  }`}
                />
                {isPaneReplaying
                  ? replaySyncAllCharts
                    ? 'REPLAY · SYNCED'
                    : 'REPLAY'
                  : activeDataSource === 'binance'
                  ? wsConnected
                    ? 'WS LIVE · BINANCE'
                    : 'LIVE · BINANCE'
                  : activeDataSource === 'nse'
                  ? 'LIVE · NSE REAL-TIME'
                  : finnhubWsConnected && symbolInfo.category === 'stocks'
                  ? 'WS LIVE · FINNHUB'
                  : activeDataSource === 'cnbc'
                  ? marketState === 'CLOSED'
                    ? 'LIVE · MKT CLOSED'
                    : 'LIVE · REAL-TIME'
                  : activeDataSource === 'nasdaq'
                  ? 'LIVE · NASDAQ'
                  : 'RECONNECTING'}
              </span>
            </div>

            {settings.showOHLC && activeCandle && (
              <div className="flex items-center gap-2 text-[11.5px] tabular-nums">
                <span>
                  <span className="text-tv-muted">O</span>{' '}
                  <span className={isCandleUp ? 'text-tv-green' : 'text-tv-red'}>
                    {formatPrice(activeCandle.open, decimals)}
                  </span>
                </span>
                <span>
                  <span className="text-tv-muted">H</span>{' '}
                  <span className={isCandleUp ? 'text-tv-green' : 'text-tv-red'}>
                    {formatPrice(activeCandle.high, decimals)}
                  </span>
                </span>
                <span>
                  <span className="text-tv-muted">L</span>{' '}
                  <span className={isCandleUp ? 'text-tv-green' : 'text-tv-red'}>
                    {formatPrice(activeCandle.low, decimals)}
                  </span>
                </span>
                <span>
                  <span className="text-tv-muted">C</span>{' '}
                  <span className={isCandleUp ? 'text-tv-green' : 'text-tv-red'}>
                    {formatPrice(activeCandle.close, decimals)}
                  </span>
                </span>
                <span className={isCandleUp ? 'text-tv-green' : 'text-tv-red'}>
                  {ohlcChange >= 0 ? '+' : ''}
                  {formatPrice(ohlcChange, decimals)} ({ohlcPct >= 0 ? '+' : ''}
                  {ohlcPct.toFixed(2)}%)
                </span>
              </div>
            )}
          </div>

          {/* Instant TradingView Buy/Sell Bid-Ask Pills */}
          {isPrimary && settings.showBuySellButtons && quote && (
            <div className="pointer-events-auto mt-0.5 flex items-center gap-1.5">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  placeOrder({
                    symbol: pane.symbol,
                    side: 'sell',
                    type: 'market',
                    qty: symbolInfo.category === 'crypto' && quote.price > 1000 ? 0.1 : 10,
                  });
                }}
                title="Instant Market Sell (Paper)"
                className="group flex flex-col items-start rounded border border-tv-red/70 bg-tv-red/15 px-2 py-0.5 transition-colors hover:bg-tv-red hover:text-white"
              >
                <span className="text-[11px] font-bold leading-tight text-tv-red tabular-nums group-hover:text-white">
                  {formatPrice(quote.bid, decimals)}
                </span>
                <span className="text-[9px] font-semibold uppercase tracking-wide text-tv-red/90 group-hover:text-white/90">
                  SELL
                </span>
              </button>

              <span className="text-[10px] text-tv-muted tabular-nums">
                {(quote.ask - quote.bid).toFixed(decimals)}
              </span>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  placeOrder({
                    symbol: pane.symbol,
                    side: 'buy',
                    type: 'market',
                    qty: symbolInfo.category === 'crypto' && quote.price > 1000 ? 0.1 : 10,
                  });
                }}
                title="Instant Market Buy (Paper)"
                className="group flex flex-col items-start rounded border border-tv-blue/80 bg-tv-blue/15 px-2 py-0.5 transition-colors hover:bg-tv-blue hover:text-white"
              >
                <span className="text-[11px] font-bold leading-tight text-tv-blue tabular-nums group-hover:text-white">
                  {formatPrice(quote.ask, decimals)}
                </span>
                <span className="text-[9px] font-semibold uppercase tracking-wide text-tv-blue/90 group-hover:text-white/90">
                  BUY
                </span>
              </button>

              {/* Inline quick position P&L badge */}
              {activeSymPositions.map((pos) => {
                const pnl =
                  (pos.side === 'long'
                    ? quote.price - pos.entryPrice
                    : pos.entryPrice - quote.price) * pos.qty;
                return (
                  <div
                    key={pos.id}
                    className="ml-2 flex items-center gap-1.5 rounded border border-tv-border bg-tv-surface2/90 px-2 py-0.5 text-[11px] tabular-nums"
                  >
                    <span
                      className={`font-semibold uppercase ${
                        pos.side === 'long' ? 'text-tv-green' : 'text-tv-red'
                      }`}
                    >
                      {pos.side} {pos.qty}
                    </span>
                    <span className={pnl >= 0 ? 'text-tv-green' : 'text-tv-red'}>
                      {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                    </span>
                    <button
                      title="Close position"
                      onClick={(e) => {
                        e.stopPropagation();
                        closePosition(pos.id);
                      }}
                      className="rounded p-0.5 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Active Main Indicators Legend (including Volume as a first-class toggleable/removable indicator!) */}
          <div className="flex flex-col gap-0.5 text-[11px]">
            {isPrimary && compareSymbol && (
              <div className="pointer-events-auto flex w-fit items-center gap-1.5 rounded px-1 py-0.5 hover:bg-tv-hover/70">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                <span className="font-medium text-amber-400">
                  Compare: {compareSymbol}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setCompareSymbol(null);
                  }}
                  className="text-tv-muted hover:text-tv-text"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            {mainIndicators.length > 0 && (
              <div className="flex flex-col gap-0.5">
                {legendExpanded &&
                  mainIndicators.map((ind) => {
                    const isVolInd = ind.type === 'VOLUME';
                    const parsedHoverVal = isVolInd
                      ? activeCandle?.volume ?? null
                      : hoverIndValues[ind.id]
                      ? parseFloat(hoverIndValues[ind.id].replace(/,/g, ''))
                      : null;
                    const volValueColor = isCandleUp
                      ? ind.color
                      : ind.secondaryColor ?? '#F23645';
                    return (
                      <div
                        key={ind.id}
                        className="pointer-events-auto group flex w-fit items-center gap-1.5 rounded border border-transparent px-1.5 py-0.5 transition-colors hover:border-tv-blue/70 hover:bg-tv-surface2/95"
                      >
                        <span
                          className="font-medium"
                          style={{
                            color: ind.visible
                              ? isVolInd
                                ? undefined
                                : ind.color
                              : '#5D606B',
                          }}
                        >
                          {ind.name}
                        </span>
                        {ind.visible && isVolInd && activeCandle && (
                          <span
                            className="tabular-nums font-medium"
                            style={{ color: volValueColor }}
                          >
                            {formatVolume(activeCandle.volume)}
                          </span>
                        )}
                        {ind.visible && !isVolInd && hoverIndValues[ind.id] && (
                          <span className="tabular-nums" style={{ color: ind.color }}>
                            {hoverIndValues[ind.id]}
                          </span>
                        )}
                        <IndicatorLegendActions
                          indicator={ind}
                          paneId={pane.id}
                          timeframe={pane.timeframe}
                          latestValue={parsedHoverVal}
                          onSelectPane={onSelectPane}
                        />
                      </div>
                    );
                  })}

                {/* Collapsible Indicator Legend Pill */}
                <button
                  title={
                    legendExpanded
                      ? 'Collapse indicator legend'
                      : `Expand ${mainIndicators.length} indicators (${syncIndicators ? 'Synced' : 'Pane Only'})`
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    setLegendExpanded((v) => !v);
                  }}
                  className="pointer-events-auto mt-0.5 flex w-fit items-center gap-1 rounded border border-tv-border/70 bg-tv-surface2/80 px-1.5 py-0.5 text-[10px] text-tv-muted hover:bg-tv-hover hover:text-tv-text"
                >
                  {legendExpanded ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <>
                      <ChevronDown className="h-3 w-3" />
                      <span>{mainIndicators.length}</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Multi-Chart Pane Maximize / Restore Button */}
        {showMaximizeBtn && onToggleMaximize && (
          <button
            title={isMaximized ? 'Restore Multi-Chart Grid' : 'Maximize This Chart'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMaximize();
            }}
            className="absolute right-[74px] top-8 z-20 rounded border border-tv-border bg-tv-surface2/90 p-1 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
          >
            {isMaximized ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        {/* Signature TradingView Floating '+' Quick Action Button on the Right Price Axis */}
        {isPrimary && axisPlus && !axisMenu && (
          <button
            title={`Quick actions at ${formatPrice(axisPlus.price, decimals)}`}
            onClick={(e) => {
              e.stopPropagation();
              setAxisMenu(axisPlus);
            }}
            style={{ top: axisPlus.y - 10, right: 69 }}
            className="absolute z-20 flex h-5 w-5 items-center justify-center rounded-full border border-tv-border bg-tv-surface2 text-tv-text shadow transition-transform hover:scale-110 hover:border-tv-blue hover:bg-tv-blue hover:text-white"
          >
            <Plus className="h-3 w-3" />
          </button>
        )}

        {/* Quick Action Popover for Price-Axis '+' Button */}
        {axisMenu && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              top: Math.max(12, Math.min(dims.height - 165, axisMenu.y - 20)),
              right: 92,
            }}
            className="tv-popover absolute z-40 w-56 rounded-md py-1 text-xs"
          >
            <div className="border-b border-tv-border px-3 py-1 text-[10.5px] font-semibold text-tv-muted tabular-nums">
              Price: {formatPrice(axisMenu.price, decimals)}
            </div>
            <button
              onClick={() => {
                openAlertModalAtPrice(axisMenu.price);
                setAxisMenu(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-tv-text hover:bg-tv-hover"
            >
              <Bell className="h-3.5 w-3.5 text-amber-400" />
              Add Alert at {formatPrice(axisMenu.price, decimals)}
            </button>
            <button
              onClick={() => {
                placeOrder({
                  symbol: pane.symbol,
                  side: 'buy',
                  type: 'limit',
                  qty: symbolInfo.category === 'crypto' && axisMenu.price > 1000 ? 0.1 : 10,
                  price: axisMenu.price,
                });
                setAxisMenu(null);
              }}
              className="flex w-full items-center px-3 py-1.5 text-left text-tv-blue hover:bg-tv-hover"
            >
              Buy Limit @ {formatPrice(axisMenu.price, decimals)}
            </button>
            <button
              onClick={() => {
                placeOrder({
                  symbol: pane.symbol,
                  side: 'sell',
                  type: 'limit',
                  qty: symbolInfo.category === 'crypto' && axisMenu.price > 1000 ? 0.1 : 10,
                  price: axisMenu.price,
                });
                setAxisMenu(null);
              }}
              className="flex w-full items-center px-3 py-1.5 text-left text-tv-red hover:bg-tv-hover"
            >
              Sell Limit @ {formatPrice(axisMenu.price, decimals)}
            </button>
            <button
              onClick={() => {
                const lastTime =
                  paneCandles[paneCandles.length - 1]?.time ?? Math.floor(Date.now() / 1000);
                addDrawing({
                  symbol: pane.symbol,
                  type: 'horizontal_line',
                  points: [{ time: lastTime, price: axisMenu.price }],
                  color: drawingColor,
                  lineWidth: 2,
                  lineStyle: 'solid',
                  locked: false,
                  visible: true,
                });
                setAxisMenu(null);
              }}
              className="flex w-full items-center px-3 py-1.5 text-left text-tv-text hover:bg-tv-hover"
            >
              Draw Horizontal Line
            </button>
          </div>
        )}

        {/* Signature TradingView '>>' Scroll-to-Realtime Jump Button */}
        {scrolledBack && !replayActive && (
          <button
            title="Scroll to Most Recent Bar"
            onClick={(e) => {
              e.stopPropagation();
              chartRef.current?.timeScale().scrollToRealTime();
              setScrolledBack(false);
            }}
            className="tv-popover absolute bottom-8 right-[82px] z-20 flex h-8 w-8 items-center justify-center rounded-full text-tv-text transition-transform hover:scale-110 hover:border-tv-blue hover:text-tv-blue"
          >
            <ChevronsRight className="h-4 w-4" />
          </button>
        )}

        {/* Live Candle Close Countdown Pill (TradingView right-edge style) */}
        {countdownText && !replayActive && settings.showCountdown !== false && (
          <div
            title="Time remaining until current bar closes"
            className="pointer-events-none absolute right-[74px] top-2 z-20 flex items-center gap-1 rounded border border-tv-border bg-tv-surface2/90 px-1.5 py-0.5 text-[10.5px] font-medium text-tv-muted tabular-nums"
          >
            <Clock className="h-3 w-3 text-tv-blue" />
            <span>{countdownText}</span>
          </div>
        )}

        {/* Signature TradingView Floating Bottom-Center Chart Navigation Controls */}
        {isPrimary && !replayActive && (
          <div className="absolute bottom-8 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-md border border-tv-border bg-tv-surface2/90 p-0.5 opacity-25 shadow-lg transition-opacity hover:opacity-100">
            <button
              title="Zoom Out"
              onClick={(e) => {
                e.stopPropagation();
                zoomChart(1.3);
              }}
              className="rounded p-1 text-tv-text hover:bg-tv-hover"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              title="Zoom In"
              onClick={(e) => {
                e.stopPropagation();
                zoomChart(0.75);
              }}
              className="rounded p-1 text-tv-text hover:bg-tv-hover"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-3.5 w-px bg-tv-border" />
            <button
              title="Scroll Left"
              onClick={(e) => {
                e.stopPropagation();
                panChart(-25);
              }}
              className="rounded p-1 text-tv-text hover:bg-tv-hover"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              title="Scroll Right"
              onClick={(e) => {
                e.stopPropagation();
                panChart(25);
              }}
              className="rounded p-1 text-tv-text hover:bg-tv-hover"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-3.5 w-px bg-tv-border" />
            <button
              title="Reset Chart View (Alt+R)"
              onClick={(e) => {
                e.stopPropagation();
                chartRef.current?.timeScale().fitContent();
              }}
              className="rounded p-1 text-tv-text hover:bg-tv-hover"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Synchronized TradingView Red Scissors Cut-Line & Future Curtain (rendered across ALL panes!) */}
        {replayPickMode && replayCutX !== null && dims.width > 80 && (
          <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
            {/* Future hidden mask to the right of the cut line */}
            <div
              style={{
                left: Math.max(0, replayCutX),
                right: 68,
                top: 0,
                bottom: 24,
              }}
              className="absolute bg-[#131722]/60 backdrop-blur-[0.5px]"
            />
            {/* Signature TradingView Vertical Red Cut Line */}
            <div
              style={{
                left: Math.max(0, replayCutX),
                top: 0,
                bottom: 24,
              }}
              className="absolute w-[2px] border-l-2 border-dashed border-tv-red"
            />
            {/* Floating Scissors Date Pill */}
            {replayHoverTimestamp && (
              <div
                style={{
                  left: Math.max(8, Math.min(dims.width - 210, replayCutX - 68)),
                  top: 10,
                }}
                className="absolute flex items-center gap-1 rounded bg-tv-red px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-lg tabular-nums"
              >
                <Scissors className="h-3 w-3" />
                <span>
                  {formatDateTimeInTimezone(replayHoverTimestamp, resolvedTimezone)}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Waiting indicator if a higher/lower timeframe pane's history begins after the current replay timestamp */}
        {waitingForReplayTime && replayTimestamp && (
          <div className="pointer-events-none absolute bottom-10 left-3 z-20 rounded border border-tv-blue/40 bg-tv-surface2/90 px-2 py-1 text-[10.5px] text-tv-muted">
            Synced at {formatDateOnlyInTimezone(replayTimestamp, resolvedTimezone)} — waiting for{' '}
            {pane.timeframe} bar…
          </div>
        )}

        {/* Right-Click / Long-Press TradingView Context Menu */}
        {contextMenu && (
          <div
            className="tv-popover absolute z-40 w-52 rounded-md py-1 text-xs"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => {
                chartRef.current?.timeScale().fitContent();
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-tv-text hover:bg-tv-hover"
            >
              <RotateCcw className="h-3.5 w-3.5 text-tv-muted" />
              Reset Chart View
            </button>
            <div className="my-1 h-px bg-tv-border" />
            <button
              onClick={() => {
                openAlertModalAtPrice(contextMenu.price);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-tv-text hover:bg-tv-hover"
            >
              <Bell className="h-3.5 w-3.5 text-amber-400" />
              Add Alert at {formatPrice(contextMenu.price, decimals)}
            </button>
            <button
              onClick={() => {
                placeOrder({
                  symbol: pane.symbol,
                  side: 'buy',
                  type: 'limit',
                  qty: symbolInfo.category === 'crypto' && contextMenu.price > 1000 ? 0.1 : 10,
                  price: contextMenu.price,
                });
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left text-tv-blue hover:bg-tv-hover"
            >
              <span>Buy Limit @ {formatPrice(contextMenu.price, decimals)}</span>
            </button>
            <button
              onClick={() => {
                placeOrder({
                  symbol: pane.symbol,
                  side: 'sell',
                  type: 'limit',
                  qty: symbolInfo.category === 'crypto' && contextMenu.price > 1000 ? 0.1 : 10,
                  price: contextMenu.price,
                });
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left text-tv-red hover:bg-tv-hover"
            >
              <span>Sell Limit @ {formatPrice(contextMenu.price, decimals)}</span>
            </button>
            <div className="my-1 h-px bg-tv-border" />
            <button
              onClick={() => {
                navigator.clipboard?.writeText(String(contextMenu.price));
                pushToast('Copied', `Price ${contextMenu.price} copied`, 'info');
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-tv-text hover:bg-tv-hover"
            >
              Copy Price {formatPrice(contextMenu.price, decimals)}
            </button>
            <button
              onClick={() => {
                clearDrawingsForSymbol(pane.symbol);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-tv-muted hover:bg-tv-hover hover:text-tv-red"
            >
              Remove Drawings
            </button>
            <button
              onClick={() => {
                setSettingsModalOpen(true);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-tv-text hover:bg-tv-hover"
            >
              <Settings className="h-3.5 w-3.5 text-tv-muted" />
              Chart Settings...
            </button>
          </div>
        )}
      </div>

      {/* Synchronized Sub-Indicator Panes (RSI, MACD, Stochastic, ATR, etc.) */}
      {subIndicators.map((ind, idx) => (
        <SubIndicatorPane
          key={ind.id}
          indicator={ind}
          paneId={pane.id}
          candles={paneCandles}
          isDark={isDark}
          showGrid={settings.showGrid}
          timezone={resolvedTimezone}
          timeframe={pane.timeframe}
          canMoveUp={idx > 0}
          canMoveDown={idx < subIndicators.length - 1}
          onSelectPane={onSelectPane}
          onRegisterChart={(id, chart) => {
            if (chart) {
              subChartsRef.current.set(id, chart);
              const range = chartRef.current?.timeScale().getVisibleLogicalRange();
              if (range) {
                try {
                  chart.timeScale().setVisibleLogicalRange(range);
                } catch {
                  // ignore
                }
              }
            } else {
              subChartsRef.current.delete(id);
            }
          }}
        />
      ))}
    </div>
  );
}

function renderPineResultOnChart(
  chart: IChartApi,
  res: PineExecutionResult,
  priceScaleId: string,
  showLastValue: boolean
): {
  series: ISeriesApi<'Line' | 'Histogram' | 'Area'>[];
  primaryPoints: { time: number; value: number }[];
} {
  const created: ISeriesApi<'Line' | 'Histogram' | 'Area'>[] = [];
  let primaryPoints: { time: number; value: number }[] = [];

  res.plots.forEach((plot: PinePlotOutput, idx: number) => {
    const lw = Math.max(1, Math.min(4, plot.linewidth || 2)) as 1 | 2 | 3 | 4;
    const validPts = plot.points
      .filter((p): p is { time: number; value: number; color?: string } => p.value !== null && Number.isFinite(p.value));

    if (idx === 0) {
      primaryPoints = validPts.map((p) => ({ time: p.time, value: p.value }));
    }

    if (plot.style === 'histogram' || plot.style === 'columns') {
      const hs = chart.addHistogramSeries({
        color: plot.color,
        priceScaleId,
        priceLineVisible: false,
        lastValueVisible: showLastValue && idx === 0,
      });
      hs.setData(
        validPts.map((p) => ({
          time: p.time as Time,
          value: p.value,
          color: p.color ?? plot.color,
        }))
      );
      created.push(hs);
    } else if (plot.style === 'area') {
      const as = chart.addAreaSeries({
        lineColor: plot.color,
        topColor: plot.color.startsWith('#') ? `${plot.color}44` : plot.color,
        bottomColor: 'rgba(0,0,0,0)',
        lineWidth: lw,
        priceScaleId,
        priceLineVisible: false,
        lastValueVisible: showLastValue && idx === 0,
      });
      as.setData(
        plot.points.map((p) =>
          p.value !== null && Number.isFinite(p.value)
            ? { time: p.time as Time, value: p.value }
            : { time: p.time as Time }
        ) as never
      );
      created.push(as);
    } else {
      const isDots = plot.style === 'circles' || plot.style === 'cross';
      const ls = chart.addLineSeries({
        color: plot.color,
        lineWidth: lw,
        lineType: plot.style === 'stepline' ? LineType.WithSteps : LineType.Simple,
        lineVisible: !isDots,
        pointMarkersVisible: isDots,
        pointMarkersRadius: isDots ? Math.max(2, lw) : undefined,
        priceScaleId,
        priceLineVisible: false,
        lastValueVisible: showLastValue && idx === 0,
        crosshairMarkerVisible: showLastValue,
      });
      ls.setData(
        plot.points.map((p) =>
          p.value !== null && Number.isFinite(p.value)
            ? {
                time: p.time as Time,
                value: p.value,
                ...(p.color ? { color: p.color } : {}),
              }
            : { time: p.time as Time }
        ) as never
      );
      created.push(ls);
    }
  });

  // Render hline() horizontal reference levels on the first series
  if (res.hlines.length > 0 && created.length > 0) {
    const host = created[0];
    for (const hl of res.hlines) {
      host.createPriceLine({
        price: hl.price,
        color: hl.color,
        lineWidth: Math.max(1, Math.min(3, hl.linewidth)) as 1 | 2 | 3,
        lineStyle:
          hl.linestyle === 'solid'
            ? LineStyle.Solid
            : hl.linestyle === 'dotted'
            ? LineStyle.Dotted
            : LineStyle.Dashed,
        axisLabelVisible: false,
        title: hl.title,
      });
    }
  }

  return { series: created, primaryPoints };
}

function calcSeriesSMA(
  pts: { time: number; value: number }[],
  period: number
): { time: number; value: number }[] {
  const out: { time: number; value: number }[] = [];
  if (period < 2 || pts.length < period) return out;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    sum += pts[i].value;
    if (i >= period) sum -= pts[i - period].value;
    if (i >= period - 1) {
      out.push({ time: pts[i].time, value: sum / period });
    }
  }
  return out;
}

interface SubIndicatorPaneProps {
  indicator: IndicatorConfig;
  paneId: string;
  candles: Candle[];
  isDark: boolean;
  showGrid: boolean;
  timezone: string;
  timeframe: Timeframe;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSelectPane: () => void;
  onRegisterChart: (id: string, chart: IChartApi | null) => void;
}

function SubIndicatorPane({
  indicator,
  paneId,
  candles,
  isDark,
  showGrid,
  timezone,
  timeframe,
  canMoveUp,
  canMoveDown,
  onSelectPane,
  onRegisterChart,
}: SubIndicatorPaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [lastVal, setLastVal] = useState<string>('');
  const [lastNumVal, setLastNumVal] = useState<number | null>(null);
  const [paneHeight, setPaneHeight] = useState<number>(128);
  const [collapsed, setCollapsed] = useState<boolean>(false);

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = paneHeight;
    const onMove = (ev: PointerEvent) => {
      setPaneHeight(Math.max(76, Math.min(340, startH + (startY - ev.clientY))));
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

  useEffect(() => {
    const container = containerRef.current;
    if (!container || candles.length < 15) return;

    const scaleMode = indicator.scale ?? 'right';
    const seriesScaleId = scaleMode === 'left' ? 'left' : scaleMode === 'none' ? '' : 'right';

    const chart = createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#131722' : '#FFFFFF' },
        textColor: isDark ? '#787B86' : '#6A6D78',
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        fontSize: 10,
        attributionLogo: false,
      },
      grid: {
        vertLines: {
          visible: showGrid,
          color: isDark ? 'rgba(42, 46, 57, 0.35)' : 'rgba(224, 227, 235, 0.6)',
        },
        horzLines: {
          visible: showGrid,
          color: isDark ? 'rgba(42, 46, 57, 0.35)' : 'rgba(224, 227, 235, 0.6)',
        },
      },
      rightPriceScale: {
        visible: scaleMode === 'right',
        borderColor: isDark ? '#2A2E39' : '#E0E3EB',
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      leftPriceScale: {
        visible: scaleMode === 'left',
        borderColor: isDark ? '#2A2E39' : '#E0E3EB',
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      localization: {
        timeFormatter: (time: Time) => formatCrosshairTime(time, timezone, timeframe),
      },
      timeScale: {
        visible: false,
        rightOffset: 10,
        barSpacing: 8,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: isDark ? '#758696' : '#9598A1', style: LineStyle.Dashed },
        horzLine: { color: isDark ? '#758696' : '#9598A1', style: LineStyle.Dashed },
      },
    });

    const plotMaOverlay = (pts: { time: number; value: number }[]) => {
      if (!indicator.maOverlayPeriod || indicator.maOverlayPeriod < 2) return;
      const maPts = calcSeriesSMA(pts, indicator.maOverlayPeriod);
      if (maPts.length < 2) return;
      const maS = chart.addLineSeries({
        color: '#F5C731',
        lineWidth: 1,
        priceScaleId: seriesScaleId,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      maS.setData(maPts.map((p) => ({ time: p.time as Time, value: p.value })));
    };

    if (indicator.visible) {
      if (indicator.type === 'RSI') {
        const data = calcRSI(candles, indicator.params.period ?? 14);
        const s = chart.addLineSeries({
          color: indicator.color,
          lineWidth: 2,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        s.setData(data.map((p) => ({ time: p.time as Time, value: p.value })));
        s.createPriceLine({
          price: 70,
          color: 'rgba(126, 87, 194, 0.45)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
        });
        s.createPriceLine({
          price: 30,
          color: 'rgba(126, 87, 194, 0.45)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
        });
        plotMaOverlay(data);
        if (data.length > 0) {
          const v = data[data.length - 1].value;
          setLastVal(v.toFixed(2));
          setLastNumVal(v);
        }
      } else if (indicator.type === 'MACD') {
        const macd = calcMACD(
          candles,
          indicator.params.fast ?? 12,
          indicator.params.slow ?? 26,
          indicator.params.signal ?? 9
        );
        const histS = chart.addHistogramSeries({
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        histS.setData(
          macd.histogram.map((p) => ({
            time: p.time as Time,
            value: p.value,
            color: p.color,
          }))
        );
        const macdS = chart.addLineSeries({
          color: indicator.color,
          lineWidth: 1,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        macdS.setData(macd.macd.map((p) => ({ time: p.time as Time, value: p.value })));
        const sigS = chart.addLineSeries({
          color: indicator.secondaryColor ?? '#FF6D00',
          lineWidth: 1,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        sigS.setData(macd.signal.map((p) => ({ time: p.time as Time, value: p.value })));
        plotMaOverlay(macd.macd);
        if (macd.macd.length > 0) {
          const v = macd.macd[macd.macd.length - 1].value;
          setLastVal(v.toFixed(2));
          setLastNumVal(v);
        }
      } else if (indicator.type === 'STOCH') {
        const st = calcStochastic(
          candles,
          indicator.params.k ?? 14,
          indicator.params.d ?? 3
        );
        const kS = chart.addLineSeries({
          color: indicator.color,
          lineWidth: 1,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        kS.setData(st.k.map((p) => ({ time: p.time as Time, value: p.value })));
        kS.createPriceLine({
          price: 80,
          color: 'rgba(120, 123, 134, 0.45)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
        });
        kS.createPriceLine({
          price: 20,
          color: 'rgba(120, 123, 134, 0.45)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
        });
        const dS = chart.addLineSeries({
          color: indicator.secondaryColor ?? '#FF6D00',
          lineWidth: 1,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        dS.setData(st.d.map((p) => ({ time: p.time as Time, value: p.value })));
        plotMaOverlay(st.k);
        if (st.k.length > 0) {
          const v = st.k[st.k.length - 1].value;
          setLastVal(v.toFixed(2));
          setLastNumVal(v);
        }
      } else if (indicator.type === 'ATR') {
        const atr = calcATR(candles, indicator.params.period ?? 14);
        const s = chart.addLineSeries({
          color: indicator.color,
          lineWidth: 2,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        s.setData(atr.map((p) => ({ time: p.time as Time, value: p.value })));
        plotMaOverlay(atr);
        if (atr.length > 0) {
          const v = atr[atr.length - 1].value;
          setLastVal(v.toFixed(2));
          setLastNumVal(v);
        }
      } else if (indicator.type === 'ADX') {
        const res = calcADX(candles, indicator.params.period ?? 14);
        const adxS = chart.addLineSeries({
          color: indicator.color,
          lineWidth: 2,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        const pS = chart.addLineSeries({
          color: '#089981',
          lineWidth: 1,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        const mS = chart.addLineSeries({
          color: '#F23645',
          lineWidth: 1,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        adxS.setData(res.adx.map((p) => ({ time: p.time as Time, value: p.value })));
        pS.setData(res.plusDI.map((p) => ({ time: p.time as Time, value: p.value })));
        mS.setData(res.minusDI.map((p) => ({ time: p.time as Time, value: p.value })));
        adxS.createPriceLine({
          price: 25,
          color: 'rgba(120, 123, 134, 0.45)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
        });
        plotMaOverlay(res.adx);
        if (res.adx.length > 0) {
          const v = res.adx[res.adx.length - 1].value;
          setLastVal(v.toFixed(2));
          setLastNumVal(v);
        }
      } else if (indicator.type === 'CCI') {
        const cci = calcCCI(candles, indicator.params.period ?? 20);
        const s = chart.addLineSeries({
          color: indicator.color,
          lineWidth: 2,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        s.setData(cci.map((p) => ({ time: p.time as Time, value: p.value })));
        s.createPriceLine({ price: 100, color: 'rgba(242,54,69,0.45)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false });
        s.createPriceLine({ price: -100, color: 'rgba(8,153,129,0.45)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false });
        plotMaOverlay(cci);
        if (cci.length > 0) {
          const v = cci[cci.length - 1].value;
          setLastVal(v.toFixed(1));
          setLastNumVal(v);
        }
      } else if (indicator.type === 'VOLUME') {
        const volSeries = chart.addHistogramSeries({
          priceFormat: { type: 'volume' },
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        const upCol = indicator.color || '#089981';
        const dnCol = indicator.secondaryColor || '#F23645';
        volSeries.setData(
          candles.map((c) => ({
            time: c.time as Time,
            value: c.volume,
            color: c.close >= c.open ? upCol : dnCol,
          }))
        );
        plotMaOverlay(candles.map((c) => ({ time: c.time, value: c.volume })));
        if (candles.length > 0) {
          const v = candles[candles.length - 1].volume;
          setLastVal(formatVolume(v));
          setLastNumVal(v);
        }
      } else if (indicator.type === 'OBV') {
        const obv = calcOBV(candles);
        const s = chart.addLineSeries({
          color: indicator.color,
          lineWidth: 2,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        s.setData(obv.map((p) => ({ time: p.time as Time, value: p.value })));
        plotMaOverlay(obv);
        if (obv.length > 0) {
          const v = obv[obv.length - 1].value;
          setLastVal(formatVolume(v));
          setLastNumVal(v);
        }
      } else if (indicator.type === 'WILLR') {
        const wr = calcWilliamsR(candles, indicator.params.period ?? 14);
        const s = chart.addLineSeries({
          color: indicator.color,
          lineWidth: 2,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        s.setData(wr.map((p) => ({ time: p.time as Time, value: p.value })));
        s.createPriceLine({ price: -20, color: 'rgba(242,54,69,0.45)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false });
        s.createPriceLine({ price: -80, color: 'rgba(8,153,129,0.45)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false });
        plotMaOverlay(wr);
        if (wr.length > 0) {
          const v = wr[wr.length - 1].value;
          setLastVal(v.toFixed(2));
          setLastNumVal(v);
        }
      } else if (
        indicator.type === 'EMA' ||
        indicator.type === 'SMA' ||
        indicator.type === 'VWAP'
      ) {
        // Overlay indicator moved to a separate pane via "Move to -> New pane below"
        const pts =
          indicator.type === 'EMA'
            ? calcEMA(candles, indicator.params.period ?? 20)
            : indicator.type === 'SMA'
            ? calcSMA(candles, indicator.params.period ?? 20)
            : calcVWAP(candles);
        const s = chart.addLineSeries({
          color: indicator.color,
          lineWidth: 2,
          priceScaleId: seriesScaleId,
          priceLineVisible: false,
        });
        s.setData(pts.map((p) => ({ time: p.time as Time, value: p.value })));
        plotMaOverlay(pts);
        if (pts.length > 0) {
          const v = pts[pts.length - 1].value;
          setLastVal(v.toFixed(2));
          setLastNumVal(v);
        }
      } else if (indicator.type === 'PINE_SCRIPT' && indicator.pineCode) {
        const res = executePineScript(indicator.pineCode, candles, indicator.pineInputs ?? {});
        if (res.ok) {
          const added = renderPineResultOnChart(chart, res, seriesScaleId, true);
          if (added.primaryPoints.length > 0) {
            plotMaOverlay(added.primaryPoints);
            const v = added.primaryPoints[added.primaryPoints.length - 1].value;
            setLastVal(Math.abs(v) >= 1000 ? formatVolume(v) : v.toFixed(2));
            setLastNumVal(v);
          } else {
            setLastVal('');
            setLastNumVal(null);
          }
        } else {
          setLastVal('ERR');
          setLastNumVal(null);
        }
      }
    }

    onRegisterChart(indicator.id, chart);

    const ro = new ResizeObserver((entries) => {
      const e = entries[0];
      if (!e) return;
      const w = Math.floor(e.contentRect.width);
      const h = Math.floor(e.contentRect.height);
      if (w > 0 && h > 0) chart.applyOptions({ width: w, height: h });
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      onRegisterChart(indicator.id, null);
      chart.remove();
    };
  }, [indicator, candles, isDark, showGrid, timezone, timeframe, onRegisterChart]);

  const effectiveCollapsed = collapsed || !indicator.visible;

  return (
    <div
      style={{ height: effectiveCollapsed ? 30 : paneHeight }}
      className="relative w-full shrink-0 border-t border-tv-border bg-tv-bg"
    >
      {/* Drag Resize Handle for Sub-Indicator Pane */}
      {!effectiveCollapsed && (
        <div
          onPointerDown={startResize}
          title="Drag to resize indicator pane"
          className="absolute -top-1.5 left-0 right-0 z-20 flex h-3 cursor-row-resize touch-none items-center"
        >
          <div className="h-[2px] w-full bg-transparent transition-colors hover:bg-tv-blue" />
        </div>
      )}
      <div ref={containerRef} className={effectiveCollapsed ? 'hidden' : 'h-full w-full touch-none'} />
      <div className="pointer-events-auto group absolute left-2.5 top-1 z-10 flex items-center gap-1.5 rounded border border-transparent px-1.5 py-0.5 text-[11px] transition-colors hover:border-tv-blue/80 hover:bg-tv-surface2/95">
        <span
          className="font-semibold"
          style={{ color: indicator.visible ? indicator.color : '#5D606B' }}
        >
          {indicator.name}
        </span>
        {indicator.maOverlayPeriod && indicator.visible && (
          <span className="text-[10px] font-medium text-[#F5C731]">
            SMA {indicator.maOverlayPeriod}
          </span>
        )}
        {indicator.visible && (
          <span className="tabular-nums text-tv-text">{lastVal}</span>
        )}
        <IndicatorLegendActions
          indicator={indicator}
          paneId={paneId}
          timeframe={timeframe}
          latestValue={lastNumVal}
          onSelectPane={onSelectPane}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          alwaysVisible
        />
        <button
          title={collapsed ? 'Expand pane' : 'Collapse pane'}
          onClick={() => setCollapsed((c) => !c)}
          className="rounded p-0.5 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
        >
          {collapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>
    </div>
  );
}
