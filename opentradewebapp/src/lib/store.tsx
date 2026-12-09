'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertCondition,
  BacktestResult,
  BottomPanelTab,
  Candle,
  ChartPaneConfig,
  ChartSettings,
  ChartType,
  ClosedTrade,
  CrosshairData,
  DrawingObject,
  DrawingToolType,
  IndicatorConfig,
  IndicatorType,
  JournalNote,
  LayoutMode,
  OiProfileSettings,
  Order,
  Position,
  PriceAlert,
  PriceScaleMode,
  RightPanelTab,
  SavedLayout,
  SavedPineScript,
  ThemeMode,
  TickerQuote,
  Timeframe,
  ToastNotification,
} from '@/types/trading';
import { DEFAULT_WATCHLIST_SYMBOLS, getSymbolInfo, registerCustomSymbol, SYMBOL_MAP, SYMBOLS } from './symbols';
import {
  fetchLiveQuotesBatch,
  fetchMarketCandles,
  getCachedCandles,
  getTimeframeSeconds,
  LiveFeedSource,
} from './marketData';
import {
  DEFAULT_FAVORITE_TIMEFRAMES,
  isBuiltInTimeframe,
  parseTimeframe,
  sortTimeframes,
} from './timeframes';
import { connectBinanceStream, connectFinnhubStream, getBinanceWsInterval } from './liveStream';
import {
  runBacktest,
  STRATEGY_PRESETS,
  StrategyPresetId,
} from './indicators';
import { generateIndicatorPineSource } from './indicatorScripts';
import {
  executePineScript,
  inspectPineScript,
  PINE_TEMPLATES,
  PineExecutionResult,
} from './pinescript';
import {
  DEFAULT_FAVORITE_TIMEZONES,
  formatDateTimeInTimezone,
  getBrowserTimezone,
  getTimezoneDisplayLabel,
  getTimezoneOffsetLabel,
  resolveTimezone,
} from './timezone';
import { useAuth } from './auth';
import type {
  CloudSyncStatus,
  WorkspaceCloudPayload,
  WorkspaceGetResponse,
  WorkspacePutResponse,
} from '@/types/database';

export const DEFAULT_INDICATORS: IndicatorConfig[] = [
  {
    id: 'ind-volume',
    type: 'VOLUME',
    name: 'Vol',
    pane: 'main',
    visible: true,
    color: '#089981',
    secondaryColor: '#F23645',
    params: { heightPct: 16 },
  },
  {
    id: 'ind-ema-20',
    type: 'EMA',
    name: 'EMA 20',
    pane: 'main',
    visible: true,
    color: '#2962FF',
    params: { period: 20 },
  },
  {
    id: 'ind-ema-50',
    type: 'EMA',
    name: 'EMA 50',
    pane: 'main',
    visible: true,
    color: '#FF6D00',
    params: { period: 50 },
  },
  {
    id: 'ind-rsi-14',
    type: 'RSI',
    name: 'RSI 14',
    pane: 'sub',
    visible: true,
    color: '#7E57C2',
    params: { period: 14 },
  },
];

export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  upColor: '#089981',
  downColor: '#F23645',
  wickUpColor: '#089981',
  wickDownColor: '#F23645',
  showGrid: true,
  showWatermark: true,
  showVolume: true,
  showCountdown: true,
  showBuySellButtons: true,
  showCrosshair: true,
  showOHLC: true,
  showPositionsOnChart: true,
  showAlertsOnChart: true,
  magnetMode: false,
  magnetStrength: 'weak',
  stayInDrawingMode: false,
  lockAllDrawings: false,
  hideAllDrawings: false,
  hideAllIndicators: false,
};

export interface IndicatorCatalogItem {
  type: IndicatorType;
  title: string;
  shortName: string;
  category: 'Moving Averages' | 'Trend & Channels' | 'Oscillators' | 'Volume & Volatility';
  pane: 'main' | 'sub';
  defaultColor: string;
  secondaryColor?: string;
  defaultParams: Record<string, number>;
  description: string;
}

export const INDICATOR_CATALOG: IndicatorCatalogItem[] = [
  {
    type: 'SMA',
    title: 'Moving Average Simple',
    shortName: 'SMA',
    category: 'Moving Averages',
    pane: 'main',
    defaultColor: '#2962FF',
    defaultParams: { period: 20 },
    description: 'Simple arithmetic average of closing prices over N periods.',
  },
  {
    type: 'EMA',
    title: 'Moving Average Exponential',
    shortName: 'EMA',
    category: 'Moving Averages',
    pane: 'main',
    defaultColor: '#FF6D00',
    defaultParams: { period: 21 },
    description: 'Exponentially weighted moving average giving more weight to recent prices.',
  },
  {
    type: 'BB',
    title: 'Bollinger Bands',
    shortName: 'BB',
    category: 'Trend & Channels',
    pane: 'main',
    defaultColor: '#2962FF',
    secondaryColor: '#F23645',
    defaultParams: { period: 20, mult: 2 },
    description: 'Volatility bands placed above and below a moving average.',
  },
  {
    type: 'VOLUME',
    title: 'Volume',
    shortName: 'Vol',
    category: 'Volume & Volatility',
    pane: 'main',
    defaultColor: '#089981',
    secondaryColor: '#F23645',
    defaultParams: { heightPct: 16 },
    description: 'Trading volume histogram with adjustable height %, non-overlapping margin, and separate-pane mode.',
  },
  {
    type: 'VWAP',
    title: 'Volume Weighted Average Price',
    shortName: 'VWAP',
    category: 'Volume & Volatility',
    pane: 'main',
    defaultColor: '#E91E63',
    defaultParams: {},
    description: 'Average price weighted by volume across the session.',
  },
  {
    type: 'SUPERTREND',
    title: 'SuperTrend',
    shortName: 'SuperTrend',
    category: 'Trend & Channels',
    pane: 'main',
    defaultColor: '#089981',
    secondaryColor: '#F23645',
    defaultParams: { period: 10, mult: 3 },
    description: 'ATR-based trailing trend-following overlay.',
  },
  {
    type: 'ICHIMOKU',
    title: 'Ichimoku Cloud',
    shortName: 'Ichimoku',
    category: 'Trend & Channels',
    pane: 'main',
    defaultColor: '#2962FF',
    secondaryColor: '#F23645',
    defaultParams: { tenkan: 9, kijun: 26, senkouB: 52 },
    description: 'Multi-line equilibrium cloud (Tenkan, Kijun, Senkou Span A & B).',
  },
  {
    type: 'PSAR',
    title: 'Parabolic SAR',
    shortName: 'PSAR',
    category: 'Trend & Channels',
    pane: 'main',
    defaultColor: '#2962FF',
    secondaryColor: '#F23645',
    defaultParams: { step: 0.02, max: 0.2 },
    description: 'Stop-and-reverse trailing dots indicating trend direction & flips.',
  },
  {
    type: 'PIVOTS',
    title: 'Pivot Points Standard',
    shortName: 'Pivots',
    category: 'Trend & Channels',
    pane: 'main',
    defaultColor: '#F59E0B',
    defaultParams: {},
    description: 'Classic PP, R1/R2/R3 resistance & S1/S2/S3 support price levels.',
  },
  {
    type: 'DONCHIAN',
    title: 'Donchian Channels',
    shortName: 'DC',
    category: 'Trend & Channels',
    pane: 'main',
    defaultColor: '#00BCD4',
    secondaryColor: '#FF9800',
    defaultParams: { period: 20 },
    description: 'Highest high & lowest low N-bar breakout channel.',
  },
  {
    type: 'KELTNER',
    title: 'Keltner Channels',
    shortName: 'KC',
    category: 'Trend & Channels',
    pane: 'main',
    defaultColor: '#9C27B0',
    secondaryColor: '#E91E63',
    defaultParams: { period: 20, mult: 2 },
    description: 'EMA centerline with ATR-based volatility bands.',
  },
  {
    type: 'VPVR',
    title: 'Volume Profile Visible Range (VPVR)',
    shortName: 'VPVR',
    category: 'Volume & Volatility',
    pane: 'main',
    defaultColor: '#2962FF',
    secondaryColor: '#F59E0B',
    defaultParams: { rows: 24 },
    description: 'Horizontal volume-by-price distribution histogram with Point of Control (POC).',
  },
  {
    type: 'AUTO_PATTERNS',
    title: 'Auto Candlestick Patterns (All)',
    shortName: 'Patterns',
    category: 'Trend & Channels',
    pane: 'main',
    defaultColor: '#089981',
    secondaryColor: '#F23645',
    defaultParams: {},
    description: 'Auto-detects Engulfing, Hammer, Shooting Star, Morning/Evening Star.',
  },
  {
    type: 'AUTO_SR',
    title: 'Auto Support & Resistance Zones',
    shortName: 'Auto S&R',
    category: 'Trend & Channels',
    pane: 'main',
    defaultColor: '#2962FF',
    secondaryColor: '#F23645',
    defaultParams: { lookback: 8 },
    description: 'Automatically maps institutional swing resistance & support levels.',
  },
  {
    type: 'RSI',
    title: 'Relative Strength Index',
    shortName: 'RSI',
    category: 'Oscillators',
    pane: 'sub',
    defaultColor: '#7E57C2',
    defaultParams: { period: 14 },
    description: 'Momentum oscillator measuring speed and change of price movements (0–100).',
  },
  {
    type: 'MACD',
    title: 'Moving Average Convergence Divergence',
    shortName: 'MACD',
    category: 'Oscillators',
    pane: 'sub',
    defaultColor: '#2962FF',
    secondaryColor: '#FF6D00',
    defaultParams: { fast: 12, slow: 26, signal: 9 },
    description: 'Trend-following momentum indicator showing relationship between two EMAs.',
  },
  {
    type: 'STOCH',
    title: 'Stochastic Oscillator',
    shortName: 'Stoch',
    category: 'Oscillators',
    pane: 'sub',
    defaultColor: '#2962FF',
    secondaryColor: '#FF6D00',
    defaultParams: { k: 14, d: 3 },
    description: 'Compares closing price to a range of prices over a given period.',
  },
  {
    type: 'ADX',
    title: 'Average Directional Index (ADX)',
    shortName: 'ADX',
    category: 'Oscillators',
    pane: 'sub',
    defaultColor: '#F23645',
    secondaryColor: '#089981',
    defaultParams: { period: 14 },
    description: 'Measures trend strength (+DI, -DI, and ADX line).',
  },
  {
    type: 'CCI',
    title: 'Commodity Channel Index (CCI)',
    shortName: 'CCI',
    category: 'Oscillators',
    pane: 'sub',
    defaultColor: '#2962FF',
    defaultParams: { period: 20 },
    description: 'Cyclical momentum oscillator highlighting +100 / -100 extremes.',
  },
  {
    type: 'WILLR',
    title: 'Williams %R',
    shortName: 'Will %R',
    category: 'Oscillators',
    pane: 'sub',
    defaultColor: '#00BCD4',
    defaultParams: { period: 14 },
    description: 'Fast momentum oscillator oscillating between 0 and -100.',
  },
  {
    type: 'OBV',
    title: 'On-Balance Volume (OBV)',
    shortName: 'OBV',
    category: 'Volume & Volatility',
    pane: 'sub',
    defaultColor: '#2962FF',
    defaultParams: {},
    description: 'Cumulative volume flow confirming institutional accumulation/distribution.',
  },
  {
    type: 'ATR',
    title: 'Average True Range',
    shortName: 'ATR',
    category: 'Volume & Volatility',
    pane: 'sub',
    defaultColor: '#B71C1C',
    defaultParams: { period: 14 },
    description: 'Measures market volatility by decomposing the full price range.',
  },
];

export interface IndicatorTemplate {
  id: string;
  name: string;
  description: string;
  indicators: Omit<IndicatorConfig, 'id'>[];
}

export const INDICATOR_TEMPLATES: IndicatorTemplate[] = [
  {
    id: 'day_trader',
    name: 'Day Trader Pro',
    description: 'EMA 9/21 + VWAP + VPVR + RSI 14',
    indicators: [
      { type: 'EMA', name: 'EMA 9', pane: 'main', visible: true, color: '#2962FF', params: { period: 9 } },
      { type: 'EMA', name: 'EMA 21', pane: 'main', visible: true, color: '#FF6D00', params: { period: 21 } },
      { type: 'VWAP', name: 'VWAP', pane: 'main', visible: true, color: '#E91E63', params: {} },
      { type: 'VPVR', name: 'VPVR 24', pane: 'main', visible: true, color: '#2962FF', secondaryColor: '#F59E0B', params: { rows: 24 } },
      { type: 'RSI', name: 'RSI 14', pane: 'sub', visible: true, color: '#7E57C2', params: { period: 14 } },
    ],
  },
  {
    id: 'swing_pro',
    name: 'Swing Trader',
    description: 'SMA 50/200 + Bollinger Bands + MACD',
    indicators: [
      { type: 'SMA', name: 'SMA 50', pane: 'main', visible: true, color: '#2962FF', params: { period: 50 } },
      { type: 'SMA', name: 'SMA 200', pane: 'main', visible: true, color: '#F59E0B', params: { period: 200 } },
      { type: 'BB', name: 'BB 20 2', pane: 'main', visible: true, color: '#00BCD4', secondaryColor: '#F23645', params: { period: 20, mult: 2 } },
      { type: 'MACD', name: 'MACD 12 26 9', pane: 'sub', visible: true, color: '#2962FF', secondaryColor: '#FF6D00', params: { fast: 12, slow: 26, signal: 9 } },
    ],
  },
  {
    id: 'ichimoku_pro',
    name: 'Ichimoku + ADX',
    description: 'Ichimoku Cloud + Pivot Points + ADX 14',
    indicators: [
      { type: 'ICHIMOKU', name: 'Ichimoku 9 26 52', pane: 'main', visible: true, color: '#2962FF', secondaryColor: '#F23645', params: { tenkan: 9, kijun: 26, senkouB: 52 } },
      { type: 'PIVOTS', name: 'Pivots', pane: 'main', visible: true, color: '#F59E0B', params: {} },
      { type: 'ADX', name: 'ADX 14', pane: 'sub', visible: true, color: '#F23645', secondaryColor: '#089981', params: { period: 14 } },
    ],
  },
  {
    id: 'scalper_supertrend',
    name: 'Momentum Scalper',
    description: 'SuperTrend + Parabolic SAR + Stochastic',
    indicators: [
      { type: 'SUPERTREND', name: 'SuperTrend 10 3', pane: 'main', visible: true, color: '#089981', secondaryColor: '#F23645', params: { period: 10, mult: 3 } },
      { type: 'PSAR', name: 'PSAR 0.02 0.2', pane: 'main', visible: true, color: '#2962FF', secondaryColor: '#F23645', params: { step: 0.02, max: 0.2 } },
      { type: 'STOCH', name: 'Stoch 14 3', pane: 'sub', visible: true, color: '#2962FF', secondaryColor: '#FF6D00', params: { k: 14, d: 3 } },
    ],
  },
  {
    id: 'clean_price_action',
    name: 'Clean Price Action',
    description: 'Naked candles with Pivot Points only',
    indicators: [
      { type: 'PIVOTS', name: 'Pivots', pane: 'main', visible: true, color: '#F59E0B', params: {} },
    ],
  },
];

interface TradingContextValue {
  // Theme & Layout
  theme: ThemeMode;
  toggleTheme: () => void;
  timezone: string;
  resolvedTimezone: string;
  setTimezone: (tz: string) => void;
  favoriteTimezones: string[];
  toggleFavoriteTimezone: (tzId: string) => void;
  layoutMode: LayoutMode;
  setLayoutMode: (m: LayoutMode) => void;
  panes: ChartPaneConfig[];
  activePaneId: string;
  setActivePaneId: (id: string) => void;
  updateActivePane: (patch: Partial<ChartPaneConfig>) => void;

  // Active chart convenience getters
  symbol: string;
  setSymbol: (sym: string) => void;
  timeframe: Timeframe;
  setTimeframe: (tf: Timeframe) => void;
  favoriteTimeframes: Timeframe[];
  toggleFavoriteTimeframe: (tf: Timeframe) => void;
  customTimeframes: Timeframe[];
  addCustomTimeframe: (raw: string, alsoFavorite?: boolean) => Timeframe | null;
  removeCustomTimeframe: (tf: Timeframe) => void;
  chartType: ChartType;
  setChartType: (ct: ChartType) => void;
  favoriteChartTypes: ChartType[];
  toggleFavoriteChartType: (ct: ChartType) => void;
  priceScaleMode: PriceScaleMode;
  setPriceScaleMode: (m: PriceScaleMode) => void;
  compareSymbol: string | null;
  setCompareSymbol: (sym: string | null) => void;
  dataSource: LiveFeedSource;
  loadingCandles: boolean;
  wsConnected: boolean;
  finnhubWsConnected: boolean;
  marketState: string;
  lastFeedTime: string | null;
  liveQuoteCount: number;
  finnhubApiKey: string;
  setFinnhubApiKey: (key: string) => void;

  // Candles & Live Quotes
  candles: Candle[];
  visibleCandles: Candle[]; // Respects Bar Replay mode
  quotes: Record<string, TickerQuote>;
  watchlist: string[];
  addToWatchlist: (sym: string) => void;
  removeFromWatchlist: (sym: string) => void;
  watchlistFlags: Record<string, string>;
  toggleWatchlistFlag: (sym: string) => void;

  // Crosshair live data
  crosshair: CrosshairData;
  setCrosshair: (data: CrosshairData) => void;

  // Indicators (supports both Synced across all panes & Independent per-pane!)
  indicators: IndicatorConfig[];
  getIndicatorsForPane: (paneId: string) => IndicatorConfig[];
  addIndicator: (type: IndicatorType, customParams?: Record<string, number>, color?: string) => void;
  removeIndicator: (id: string, paneId?: string) => void;
  toggleIndicatorVisibility: (id: string, paneId?: string) => void;
  updateIndicator: (id: string, patch: Partial<IndicatorConfig>, paneId?: string) => void;
  clearAllIndicators: () => void;
  applyIndicatorTemplate: (templateId: string) => void;
  editingIndicatorId: string | null;
  setEditingIndicatorId: (id: string | null) => void;
  aboutIndicator: IndicatorConfig | null;
  setAboutIndicator: (ind: IndicatorConfig | null) => void;
  favoriteIndicators: IndicatorType[];
  toggleFavoriteIndicator: (type: IndicatorType) => void;
  addIndicatorToEntireLayout: (ind: IndicatorConfig) => void;
  reorderIndicator: (
    id: string,
    action: 'front' | 'back' | 'forward' | 'backward',
    paneId?: string
  ) => void;
  moveIndicatorPane: (
    id: string,
    target: 'main' | 'sub' | 'up' | 'down',
    paneId?: string
  ) => void;
  duplicateIndicator: (id: string, paneId?: string) => void;
  openIndicatorSourceCode: (ind: IndicatorConfig) => void;
  openObjectTree: () => void;

  // Favorite Drawings & Saved Layouts & ALL Sync in Layout Options & Journal
  favoriteTools: DrawingToolType[];
  toggleFavoriteTool: (tool: DrawingToolType) => void;
  syncSymbol: boolean;
  setSyncSymbol: (sync: boolean) => void;
  syncInterval: boolean;
  setSyncInterval: (sync: boolean) => void;
  syncCrosshair: boolean;
  setSyncCrosshair: (sync: boolean) => void;
  syncTime: boolean;
  setSyncTime: (sync: boolean) => void;
  syncDateRange: boolean;
  setSyncDateRange: (sync: boolean) => void;
  syncDrawings: boolean;
  setSyncDrawings: (sync: boolean) => void;
  syncIndicators: boolean;
  setSyncIndicators: (sync: boolean) => void;
  syncChartType: boolean;
  setSyncChartType: (sync: boolean) => void;
  oiProfile: OiProfileSettings;
  updateOiProfile: (patch: Partial<OiProfileSettings>) => void;
  toggleOiProfile: (paneId?: string) => void;
  isOiProfileEnabledForPane: (paneId: string) => boolean;
  savedLayouts: SavedLayout[];
  activeLayoutName: string;
  saveCurrentLayout: (name: string) => void;
  loadSavedLayout: (id: string) => void;
  deleteSavedLayout: (id: string) => void;
  journalNotes: JournalNote[];
  addJournalNote: (note: Omit<JournalNote, 'id' | 'createdAt'>) => void;
  deleteJournalNote: (id: string) => void;
  goToDateModalOpen: boolean;
  setGoToDateModalOpen: (open: boolean) => void;
  goToDateRequest: { timestamp: number; seq: number } | null;
  requestGoToDate: (timestamp: number) => void;
  shortcutsModalOpen: boolean;
  setShortcutsModalOpen: (open: boolean) => void;

  // Drawings & Undo/Redo
  activeTool: DrawingToolType;
  setActiveTool: (tool: DrawingToolType) => void;
  activeSticker: string;
  setActiveSticker: (emoji: string) => void;
  drawings: DrawingObject[];
  selectedDrawingId: string | null;
  setSelectedDrawingId: (id: string | null) => void;
  addDrawing: (drawing: Omit<DrawingObject, 'id' | 'createdAt'>) => string;
  updateDrawing: (id: string, patch: Partial<DrawingObject>) => void;
  deleteDrawing: (id: string) => void;
  clearDrawingsForSymbol: (sym?: string) => void;
  undoDrawing: () => void;
  redoDrawing: () => void;
  canUndo: boolean;
  canRedo: boolean;
  drawingColor: string;
  setDrawingColor: (c: string) => void;
  drawingLineWidth: number;
  setDrawingLineWidth: (w: number) => void;
  drawingLineStyle: 'solid' | 'dashed' | 'dotted';
  setDrawingLineStyle: (s: 'solid' | 'dashed' | 'dotted') => void;

  // Chart Settings
  settings: ChartSettings;
  updateSettings: (patch: Partial<ChartSettings>) => void;
  resetWorkspace: () => void;

  // Synchronized Multi-Chart Bar Replay
  replayActive: boolean;
  replayPickMode: boolean;
  replayPlaying: boolean;
  replayTimestamp: number | null;
  replayHoverTimestamp: number | null;
  replaySyncAllCharts: boolean;
  replaySpeed: number;
  replayBounds: { minTime: number; maxTime: number };
  startReplay: (timestamp?: number) => void;
  enterReplayPickMode: () => void;
  selectReplayTimestamp: (timestamp: number) => void;
  setReplayHoverTimestamp: (timestamp: number | null) => void;
  setReplaySyncAllCharts: (sync: boolean) => void;
  stopReplay: () => void;
  toggleReplayPlay: () => void;
  stepReplayForward: () => void;
  stepReplayBackward: () => void;
  setReplaySpeed: (s: number) => void;
  setReplayTimestamp: (ts: number) => void;

  // Alerts
  alerts: PriceAlert[];
  addAlert: (alert: {
    symbol: string;
    condition: AlertCondition;
    price: number;
    name: string;
    message: string;
    webhookUrl?: string;
    playSound?: boolean;
  }) => void;
  exportChartCsv: () => void;
  deleteAlert: (id: string) => void;
  toggleAlertActive: (id: string) => void;

  // Paper Trading
  cashBalance: number;
  positions: Position[];
  orders: Order[];
  closedTrades: ClosedTrade[];
  placeOrder: (order: {
    symbol: string;
    side: 'buy' | 'sell';
    type: 'market' | 'limit' | 'stop';
    qty: number;
    price?: number;
    stopLoss?: number;
    takeProfit?: number;
  }) => void;
  closePosition: (positionId: string) => void;
  cancelOrder: (orderId: string) => void;
  resetPaperAccount: () => void;

  // Strategy & Pine Editor
  activeStrategyId: StrategyPresetId;
  setActiveStrategyId: (id: StrategyPresetId) => void;
  pineCode: string;
  setPineCode: (code: string) => void;
  activeScriptId: string | null;
  setActiveScriptId: (id: string | null) => void;
  savedScripts: SavedPineScript[];
  pineCompileResult: PineExecutionResult;
  savePineScript: (code?: string, customName?: string, existingId?: string | null) => SavedPineScript | null;
  deletePineScript: (id: string) => void;
  loadPineScriptIntoEditor: (script: SavedPineScript) => void;
  addPineIndicatorFromCode: (code: string, scriptId?: string, replaceIndicatorId?: string) => boolean;
  applyPineScriptToChart: () => void;
  backtestResult: BacktestResult | null;
  showStrategyMarkers: boolean;
  setShowStrategyMarkers: (show: boolean) => void;
  runActiveStrategy: () => void;

  // Panels & Modals
  rightPanelOpen: boolean;
  setRightPanelOpen: (open: boolean) => void;
  rightPanelTab: RightPanelTab;
  setRightPanelTab: (tab: RightPanelTab) => void;
  bottomPanelOpen: boolean;
  setBottomPanelOpen: (open: boolean) => void;
  bottomPanelMaximized: boolean;
  setBottomPanelMaximized: (max: boolean) => void;
  bottomPanelTab: BottomPanelTab;
  setBottomPanelTab: (tab: BottomPanelTab) => void;

  symbolModalOpen: boolean;
  setSymbolModalOpen: (open: boolean) => void;
  quickSearchModalOpen: boolean;
  setQuickSearchModalOpen: (open: boolean) => void;
  compareModalOpen: boolean;
  setCompareModalOpen: (open: boolean) => void;
  indicatorsModalOpen: boolean;
  setIndicatorsModalOpen: (open: boolean) => void;
  alertModalOpen: boolean;
  setAlertModalOpen: (open: boolean) => void;
  alertPrefillPrice: number | null;
  openAlertModalAtPrice: (price?: number) => void;
  settingsModalOpen: boolean;
  setSettingsModalOpen: (open: boolean) => void;

  // Range jump trigger
  rangeRequest: { range: string; seq: number } | null;
  requestRange: (range: string) => void;

  // Snapshot trigger
  snapshotSeq: number;
  triggerSnapshot: () => void;

  // Toasts
  toasts: ToastNotification[];
  pushToast: (title: string, message: string, type?: ToastNotification['type']) => void;
  dismissToast: (id: string) => void;

  // Cloud Database Sync (Supabase)
  cloudSyncStatus: CloudSyncStatus;
  cloudSyncError: string | null;
  lastSyncedAt: number | null;
  syncNow: () => Promise<void>;
  uploadLocalToCloud: () => Promise<void>;
}

const TradingContext = createContext<TradingContextValue | null>(null);

const STORAGE_KEY = 'opentrade_state_v1';

function buildInitialQuotes(): Record<string, TickerQuote> {
  // Start clean without fake/synthetic candles — immediately hydrated by real /api/quotes + Binance WebSocket
  return {};
}

export function TradingProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('guest');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const cloudReadyRef = useRef(false);
  const suppressNextCloudSaveRef = useRef(false);
  const lastSyncedUserIdRef = useRef<string | null>(null);
  const cloudSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [timezone, setTimezoneState] = useState<string>('local');
  const [systemTimezone, setSystemTimezone] = useState<string>(() => getBrowserTimezone());
  useEffect(() => {
    setSystemTimezone(getBrowserTimezone());
  }, []);
  const resolvedTimezone = useMemo(
    () => (timezone === 'local' ? systemTimezone : resolveTimezone(timezone)),
    [timezone, systemTimezone]
  );
  const [favoriteTimezones, setFavoriteTimezones] = useState<string[]>(DEFAULT_FAVORITE_TIMEZONES);
  const [favoriteTimeframes, setFavoriteTimeframes] = useState<Timeframe[]>(
    DEFAULT_FAVORITE_TIMEFRAMES
  );
  const [customTimeframes, setCustomTimeframes] = useState<Timeframe[]>([]);
  const lastSubKlineRef = useRef<{ key: string; time: number; volume: number } | null>(null);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('1');
  const [panes, setPanes] = useState<ChartPaneConfig[]>([
    { id: 'pane-1', symbol: 'BTCUSD', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-2', symbol: 'ETHUSD', timeframe: '4h', chartType: 'candles' },
    { id: 'pane-3', symbol: 'NVDA', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-4', symbol: 'AAPL', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-5', symbol: 'RELIANCE.NS', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-6', symbol: 'NIFTY', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-7', symbol: 'SPX', timeframe: '1D', chartType: 'area' },
    { id: 'pane-8', symbol: 'XAUUSD', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-9', symbol: 'SOLUSD', timeframe: '1h', chartType: 'candles' },
    { id: 'pane-10', symbol: 'TSLA', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-11', symbol: 'MSFT', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-12', symbol: 'TCS.NS', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-13', symbol: 'HDFCBANK.NS', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-14', symbol: 'BANKNIFTY', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-15', symbol: 'EURUSD', timeframe: '1D', chartType: 'candles' },
    { id: 'pane-16', symbol: 'USOIL', timeframe: '1D', chartType: 'candles' },
  ]);
  const [activePaneId, setActivePaneId] = useState<string>('pane-1');
  const [priceScaleMode, setPriceScaleMode] = useState<PriceScaleMode>('normal');
  const [compareSymbol, setCompareSymbol] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<LiveFeedSource>('binance');
  const [loadingCandles, setLoadingCandles] = useState<boolean>(true);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [finnhubWsConnected, setFinnhubWsConnected] = useState<boolean>(false);
  const [marketState, setMarketState] = useState<string>('OPEN');
  const [lastFeedTime, setLastFeedTime] = useState<string | null>(null);
  const [finnhubApiKey, setFinnhubApiKeyState] = useState<string>(
    () => process.env.NEXT_PUBLIC_FINNHUB_API_KEY || ''
  );
  const [liveQuotedSymbols, setLiveQuotedSymbols] = useState<Set<string>>(() => new Set());
  const liveQuotedRef = useRef<Set<string>>(new Set());
  liveQuotedRef.current = liveQuotedSymbols;

  const activePane = useMemo(
    () => panes.find((p) => p.id === activePaneId) ?? panes[0],
    [panes, activePaneId]
  );

  const symbol = activePane.symbol;
  const timeframe = activePane.timeframe;
  const chartType = activePane.chartType;

  const [candles, setCandles] = useState<Candle[]>([]);
  const [quotes, setQuotes] = useState<Record<string, TickerQuote>>(() =>
    buildInitialQuotes()
  );
  const [watchlist, setWatchlist] = useState<string[]>(DEFAULT_WATCHLIST_SYMBOLS);
  const [watchlistFlags, setWatchlistFlags] = useState<Record<string, string>>({
    BTCUSD: '#F23645',
    NVDA: '#089981',
    AAPL: '#2962FF',
  });

  const [crosshair, setCrosshair] = useState<CrosshairData>({
    time: null,
    candle: null,
    price: null,
    indicatorValues: {},
  });

  const [indicators, setIndicators] = useState<IndicatorConfig[]>(DEFAULT_INDICATORS);
  const [paneIndicators, setPaneIndicators] = useState<Record<string, IndicatorConfig[]>>({});

  // Drawings + Undo/Redo stack
  const [activeTool, setActiveTool] = useState<DrawingToolType>('cursor');
  const [activeSticker, setActiveSticker] = useState<string>('🚀');
  const [drawings, setDrawings] = useState<DrawingObject[]>([]);
  const [undoStack, setUndoStack] = useState<DrawingObject[][]>([]);
  const [redoStack, setRedoStack] = useState<DrawingObject[][]>([]);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [drawingColor, setDrawingColor] = useState<string>('#2962FF');
  const [drawingLineWidth, setDrawingLineWidth] = useState<number>(2);
  const [drawingLineStyle, setDrawingLineStyle] = useState<'solid' | 'dashed' | 'dotted'>('solid');

  const [settings, setSettings] = useState<ChartSettings>(DEFAULT_CHART_SETTINGS);

  // Synchronized Multi-Chart Bar Replay
  const [replayActive, setReplayActive] = useState(false);
  const [replayPickMode, setReplayPickMode] = useState(false);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replayTimestamp, setReplayTimestampState] = useState<number | null>(null);
  const [replayHoverTimestamp, setReplayHoverTimestamp] = useState<number | null>(null);
  const [replaySyncAllCharts, setReplaySyncAllCharts] = useState(true);
  const [replaySpeed, setReplaySpeed] = useState(2);

  // Alerts
  const [alerts, setAlerts] = useState<PriceAlert[]>([
    {
      id: 'alert-init-1',
      symbol: 'BTCUSD',
      condition: 'crossing_up',
      price: 98500,
      name: 'BTC Breakout 98.5K',
      message: 'BTCUSD crossed above 98,500 resistance',
      active: true,
      triggered: false,
      createdAt: Date.now() - 3600000,
    },
    {
      id: 'alert-init-2',
      symbol: 'NVDA',
      condition: 'crossing_down',
      price: 138.0,
      name: 'NVDA Support Test',
      message: 'NVDA dropped to 138.00 demand zone',
      active: true,
      triggered: false,
      createdAt: Date.now() - 7200000,
    },
  ]);

  // Paper Trading
  const [cashBalance, setCashBalance] = useState<number>(100000);
  const [positions, setPositions] = useState<Position[]>([
    {
      id: 'pos-demo-1',
      symbol: 'BTCUSD',
      side: 'long',
      qty: 0.25,
      entryPrice: 94150.0,
      stopLoss: 91200.0,
      takeProfit: 99800.0,
      openedAt: Date.now() - 86400000 * 2,
    },
  ]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [closedTrades, setClosedTrades] = useState<ClosedTrade[]>([
    {
      id: 'trade-demo-1',
      symbol: 'NVDA',
      side: 'long',
      qty: 50,
      entryPrice: 136.4,
      exitPrice: 141.9,
      pnl: 275.0,
      pnlPercent: 4.03,
      openedAt: Date.now() - 86400000 * 5,
      closedAt: Date.now() - 86400000 * 3,
    },
  ]);

  // Strategy & Pine Editor
  const [activeStrategyId, setActiveStrategyIdState] = useState<StrategyPresetId>('ema_cross');
  const [pineCode, setPineCode] = useState<string>(PINE_TEMPLATES.dual_ema_signals);
  const [activeScriptId, setActiveScriptId] = useState<string | null>('script-dual-ema');
  const [editingPineIndicatorId, setEditingPineIndicatorId] = useState<string | null>(null);
  const [savedScripts, setSavedScripts] = useState<SavedPineScript[]>(() => [
    {
      id: 'script-dual-ema',
      name: 'Dual EMA Trend + Signals',
      code: PINE_TEMPLATES.dual_ema_signals,
      kind: 'indicator',
      overlay: true,
      version: 6,
      updatedAt: 1700000001000,
    },
    {
      id: 'script-rsi-plus',
      name: 'RSI Momentum + Smoothed MA',
      code: PINE_TEMPLATES.rsi_momentum_pane,
      kind: 'indicator',
      overlay: false,
      version: 6,
      updatedAt: 1700000002000,
    },
    {
      id: 'script-st-v6',
      name: 'SuperTrend v6 Custom',
      code: PINE_TEMPLATES.supertrend_v6,
      kind: 'indicator',
      overlay: true,
      version: 6,
      updatedAt: 1700000003000,
    },
  ]);
  const [backtestResult, setBacktestResult] = useState<BacktestResult | null>(null);
  const [showStrategyMarkers, setShowStrategyMarkers] = useState<boolean>(false);

  // Panels & Modals (start with right sidebar collapsed on narrow/tablet screens so the chart gets full width)
  const [rightPanelOpen, setRightPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('watchlist');
  const [bottomPanelOpen, setBottomPanelOpen] = useState(false);
  const [bottomPanelMaximized, setBottomPanelMaximized] = useState(false);
  const [bottomPanelTab, setBottomPanelTab] = useState<BottomPanelTab>('trading_panel');

  const [symbolModalOpen, setSymbolModalOpen] = useState(false);
  const [quickSearchModalOpen, setQuickSearchModalOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [indicatorsModalOpen, setIndicatorsModalOpen] = useState(false);
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [alertPrefillPrice, setAlertPrefillPrice] = useState<number | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [editingIndicatorId, setEditingIndicatorId] = useState<string | null>(null);
  const [aboutIndicator, setAboutIndicator] = useState<IndicatorConfig | null>(null);
  const [favoriteIndicators, setFavoriteIndicators] = useState<IndicatorType[]>([
    'EMA',
    'RSI',
    'MACD',
    'BB',
  ]);
  const [goToDateModalOpen, setGoToDateModalOpen] = useState(false);
  const [goToDateRequest, setGoToDateRequest] = useState<{ timestamp: number; seq: number } | null>(null);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);

  const [favoriteTools, setFavoriteTools] = useState<DrawingToolType[]>([
    'trendline',
    'horizontal_line',
    'fib_retracement',
    'rectangle',
    'long_position',
    'measure',
  ]);
  const [favoriteChartTypes, setFavoriteChartTypes] = useState<ChartType[]>([
    'candles',
    'line',
    'heikin_ashi',
    'renko',
    'tpo',
  ]);
  const [syncSymbol, setSyncSymbolState] = useState(false);
  const [syncInterval, setSyncIntervalState] = useState(false);
  const [syncCrosshair, setSyncCrosshair] = useState(true);
  const [syncTime, setSyncTime] = useState(false);
  const [syncDateRange, setSyncDateRange] = useState(false);
  const [syncDrawings, setSyncDrawings] = useState(true);
  const [syncIndicators, setSyncIndicatorsState] = useState(true);
  const [syncChartType, setSyncChartTypeState] = useState(false);
  const [oiProfile, setOiProfile] = useState<OiProfileSettings>({
    enabled: false,
    syncAcrossCharts: true,
    metric: 'oi',
    selectedExpiry: '',
    strikeRange: 0, // auto-fit visible price scale
    barLengthCandles: 20, // bar length in candle bar counts
    callColor: '#d95863',
    putColor: '#2ea688',
    showKeyLevels: true,
    showLabels: true,
    opacity: 0.65,
  });
  const [paneOiEnabled, setPaneOiEnabled] = useState<Record<string, boolean>>({});
  const [savedLayouts, setSavedLayouts] = useState<SavedLayout[]>([]);
  const [activeLayoutName, setActiveLayoutName] = useState<string>('OpenTrade');
  const [journalNotes, setJournalNotes] = useState<JournalNote[]>([
    {
      id: 'note-init-1',
      symbol: 'BTCUSD',
      timeframe: '1D',
      price: 59190,
      title: 'Key daily structure watchlist',
      body: 'Watching EMA 20/50 alignment and VPVR Point of Control for breakout confirmation.',
      bias: 'bullish',
      createdAt: Date.now() - 3600000,
    },
  ]);

  const [rangeRequest, setRangeRequest] = useState<{ range: string; seq: number } | null>(null);
  const [snapshotSeq, setSnapshotSeq] = useState(0);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  const pushToast = useCallback(
    (title: string, message: string, type: ToastNotification['type'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type, createdAt: Date.now() }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const applyPersistedWorkspace = useCallback(
    (parsed: Partial<WorkspaceCloudPayload> & { volumeIndicatorMigrated?: boolean }) => {
      if (parsed.theme === 'light' || parsed.theme === 'dark') setTheme(parsed.theme);
      if (typeof parsed.timezone === 'string' && parsed.timezone) setTimezoneState(parsed.timezone);
      if (typeof parsed.layoutMode === 'string' && parsed.layoutMode) setLayoutMode(parsed.layoutMode);
      if (typeof parsed.activeLayoutName === 'string' && parsed.activeLayoutName) {
        setActiveLayoutName(parsed.activeLayoutName);
      }
      if (Array.isArray(parsed.panes) && parsed.panes.length > 0) {
        setPanes(parsed.panes);
      }
      if (Array.isArray(parsed.favoriteTimezones)) {
        setFavoriteTimezones(
          parsed.favoriteTimezones.filter((t: unknown): t is string => typeof t === 'string')
        );
      }
      if (Array.isArray(parsed.customTimeframes)) {
        const validCustom = parsed.customTimeframes
          .map((t: unknown) => (typeof t === 'string' ? parseTimeframe(t)?.value : null))
          .filter(
            (t: Timeframe | null | undefined): t is Timeframe =>
              Boolean(t) && !isBuiltInTimeframe(t as Timeframe)
          );
        setCustomTimeframes(sortTimeframes(Array.from(new Set(validCustom))));
      }
      if (Array.isArray(parsed.favoriteTimeframes)) {
        const validFavs = parsed.favoriteTimeframes
          .map((t: unknown) => (typeof t === 'string' ? parseTimeframe(t)?.value : null))
          .filter((t: Timeframe | null | undefined): t is Timeframe => Boolean(t));
        if (validFavs.length > 0) {
          setFavoriteTimeframes(sortTimeframes(Array.from(new Set(validFavs))));
        }
      }
      if (Array.isArray(parsed.watchlist) && parsed.watchlist.length > 0) {
        setWatchlist(parsed.watchlist);
      }
      if (parsed.watchlistFlags && typeof parsed.watchlistFlags === 'object') {
        setWatchlistFlags(parsed.watchlistFlags);
      }
      if (Array.isArray(parsed.drawings)) setDrawings(parsed.drawings);
      if (Array.isArray(parsed.alerts)) setAlerts(parsed.alerts);
      if (Array.isArray(parsed.indicators)) {
        let loadedInds = parsed.indicators as IndicatorConfig[];
        if (
          !parsed.volumeIndicatorMigrated &&
          parsed.settings?.showVolume !== false &&
          !loadedInds.some((i) => i.type === 'VOLUME')
        ) {
          loadedInds = [
            {
              id: 'ind-volume',
              type: 'VOLUME',
              name: 'Vol',
              pane: 'main',
              visible: true,
              color: '#089981',
              secondaryColor: '#F23645',
              params: {},
            },
            ...loadedInds,
          ];
        }
        setIndicators(loadedInds);
      }
      if (parsed.settings) setSettings((s) => ({ ...s, ...parsed.settings }));
      if (typeof parsed.cashBalance === 'number') setCashBalance(parsed.cashBalance);
      if (Array.isArray(parsed.positions)) setPositions(parsed.positions);
      if (Array.isArray(parsed.orders)) setOrders(parsed.orders);
      if (Array.isArray(parsed.closedTrades)) setClosedTrades(parsed.closedTrades);
      if (typeof parsed.finnhubApiKey === 'string' && parsed.finnhubApiKey) {
        setFinnhubApiKeyState(parsed.finnhubApiKey);
      }
      if (Array.isArray(parsed.favoriteTools)) setFavoriteTools(parsed.favoriteTools);
      if (Array.isArray(parsed.favoriteChartTypes) && parsed.favoriteChartTypes.length > 0) {
        setFavoriteChartTypes(parsed.favoriteChartTypes);
      }
      if (Array.isArray(parsed.favoriteIndicators)) setFavoriteIndicators(parsed.favoriteIndicators);
      if (Array.isArray(parsed.savedLayouts)) setSavedLayouts(parsed.savedLayouts);
      if (Array.isArray(parsed.savedScripts) && parsed.savedScripts.length > 0) {
        setSavedScripts(parsed.savedScripts);
      }
      if (Array.isArray(parsed.journalNotes)) setJournalNotes(parsed.journalNotes);
      if (parsed.syncPrefs) {
        if (typeof parsed.syncPrefs.syncSymbol === 'boolean') setSyncSymbolState(parsed.syncPrefs.syncSymbol);
        if (typeof parsed.syncPrefs.syncInterval === 'boolean') setSyncIntervalState(parsed.syncPrefs.syncInterval);
        if (typeof parsed.syncPrefs.syncCrosshair === 'boolean') setSyncCrosshair(parsed.syncPrefs.syncCrosshair);
        if (typeof parsed.syncPrefs.syncTime === 'boolean') setSyncTime(parsed.syncPrefs.syncTime);
        if (typeof parsed.syncPrefs.syncDateRange === 'boolean') setSyncDateRange(parsed.syncPrefs.syncDateRange);
        if (typeof parsed.syncPrefs.syncDrawings === 'boolean') setSyncDrawings(parsed.syncPrefs.syncDrawings);
        if (typeof parsed.syncPrefs.syncIndicators === 'boolean') setSyncIndicatorsState(parsed.syncPrefs.syncIndicators);
        if (typeof parsed.syncPrefs.syncChartType === 'boolean') setSyncChartTypeState(parsed.syncPrefs.syncChartType);
      }
      if (parsed.oiProfile && typeof parsed.oiProfile === 'object') {
        setOiProfile((curr) => ({ ...curr, ...parsed.oiProfile }));
      }
    },
    []
  );

  // Hydrate persisted state from localStorage once on mount
  const hydratedRef = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        applyPersistedWorkspace(parsed);
      }
    } catch {
      // Ignore storage read errors
    }
    hydratedRef.current = true;
  }, [applyPersistedWorkspace]);

  // Apply dark/light class to documentElement and sync PWA status bar theme-color
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }
    const color = theme === 'dark' ? '#131722' : '#ffffff';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = color;
  }, [theme]);

  // Build unified snapshot for both localStorage and Supabase cloud persistence
  const workspaceSnapshot = useMemo<WorkspaceCloudPayload>(
    () => ({
      theme,
      timezone,
      layoutMode,
      activeLayoutName,
      panes,
      watchlist,
      watchlistFlags,
      indicators,
      settings,
      syncPrefs: {
        syncSymbol,
        syncInterval,
        syncCrosshair,
        syncTime,
        syncDateRange,
        syncDrawings,
        syncIndicators,
        syncChartType,
      },
      oiProfile,
      favoriteTimeframes,
      customTimeframes,
      favoriteTimezones,
      favoriteTools,
      favoriteChartTypes,
      favoriteIndicators,
      finnhubApiKey,
      savedLayouts,
      drawings,
      alerts,
      savedScripts,
      journalNotes,
      cashBalance,
      positions,
      orders,
      closedTrades,
    }),
    [
      theme,
      timezone,
      layoutMode,
      activeLayoutName,
      panes,
      watchlist,
      watchlistFlags,
      indicators,
      settings,
      syncSymbol,
      syncInterval,
      syncCrosshair,
      syncTime,
      syncDateRange,
      syncDrawings,
      syncIndicators,
      syncChartType,
      oiProfile,
      favoriteTimeframes,
      customTimeframes,
      favoriteTimezones,
      favoriteTools,
      favoriteChartTypes,
      favoriteIndicators,
      finnhubApiKey,
      savedLayouts,
      drawings,
      alerts,
      savedScripts,
      journalNotes,
      cashBalance,
      positions,
      orders,
      closedTrades,
    ]
  );

  const workspaceSnapshotRef = useRef<WorkspaceCloudPayload>(workspaceSnapshot);
  workspaceSnapshotRef.current = workspaceSnapshot;

  // Persist key workspace state to localStorage (guest & offline cache)
  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ...workspaceSnapshot,
          volumeIndicatorMigrated: true,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [workspaceSnapshot]);

  const pushWorkspaceToCloud = useCallback(
    async (payload: WorkspaceCloudPayload, notifyOnSuccess = false) => {
      if (!user) return;
      setCloudSyncStatus('syncing');
      setCloudSyncError(null);
      try {
        const res = await fetch('/api/workspace', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as WorkspacePutResponse;
        if (!json.schemaReady) {
          setCloudSyncStatus('schema_missing');
          setCloudSyncError(json.error ?? 'Database tables not initialized.');
          return;
        }
        if (!res.ok || !json.ok) {
          setCloudSyncStatus('error');
          setCloudSyncError(json.error ?? 'Cloud sync failed.');
          return;
        }
        setCloudSyncStatus('synced');
        setLastSyncedAt(json.syncedAt ?? Date.now());
        if (notifyOnSuccess) {
          pushToast('Cloud Synced', 'Your workspace is saved to Supabase.', 'success');
        }
      } catch {
        setCloudSyncStatus('error');
        setCloudSyncError('Network error syncing workspace.');
      }
    },
    [user, pushToast]
  );

  // Hydrate cloud workspace whenever the authenticated user changes
  useEffect(() => {
    if (!user) {
      cloudReadyRef.current = false;
      lastSyncedUserIdRef.current = null;
      if (cloudSaveTimerRef.current) {
        clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }
      setCloudSyncStatus('guest');
      setCloudSyncError(null);
      setLastSyncedAt(null);
      return;
    }

    if (lastSyncedUserIdRef.current === user.id) return;
    lastSyncedUserIdRef.current = user.id;

    let cancelled = false;
    setCloudSyncStatus('loading');
    setCloudSyncError(null);

    (async () => {
      try {
        const res = await fetch('/api/workspace', { cache: 'no-store' });
        if (cancelled) return;
        const json = (await res.json()) as WorkspaceGetResponse;
        if (cancelled) return;

        if (!json.schemaReady) {
          setCloudSyncStatus('schema_missing');
          setCloudSyncError(
            json.error ?? 'Run opentradewebapp/supabase/schema.sql in Supabase SQL Editor.'
          );
          pushToast(
            'Database Setup Needed',
            'Run supabase/schema.sql in your Supabase SQL Editor to enable cloud sync.',
            'warning'
          );
          return;
        }

        if (!res.ok || !json.ok) {
          setCloudSyncStatus('error');
          setCloudSyncError(json.error ?? 'Could not load cloud workspace.');
          return;
        }

        if (json.hasCloudData && json.workspace) {
          suppressNextCloudSaveRef.current = true;
          applyPersistedWorkspace({
            ...json.workspace,
            volumeIndicatorMigrated: true,
          });
          cloudReadyRef.current = true;
          setCloudSyncStatus('synced');
          setLastSyncedAt(json.updatedAt ? Date.parse(json.updatedAt) || Date.now() : Date.now());
          pushToast(
            'Workspace Restored',
            'Loaded your watchlists, drawings, alerts, scripts, and paper account from the cloud.',
            'success'
          );
        } else {
          // Brand-new account: seed cloud database with current local workspace
          cloudReadyRef.current = true;
          await pushWorkspaceToCloud(workspaceSnapshotRef.current, false);
          if (!cancelled) {
            pushToast(
              'Cloud Sync Enabled',
              'Your current workspace has been backed up to your account.',
              'success'
            );
          }
        }
      } catch {
        if (!cancelled) {
          setCloudSyncStatus('error');
          setCloudSyncError('Unable to reach cloud workspace API.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, applyPersistedWorkspace, pushWorkspaceToCloud, pushToast]);

  // Debounced auto-save to Supabase whenever workspace state changes while signed in
  useEffect(() => {
    if (!user || !cloudReadyRef.current) return;

    if (suppressNextCloudSaveRef.current) {
      suppressNextCloudSaveRef.current = false;
      return;
    }

    if (cloudSaveTimerRef.current) {
      clearTimeout(cloudSaveTimerRef.current);
    }

    cloudSaveTimerRef.current = setTimeout(() => {
      pushWorkspaceToCloud(workspaceSnapshotRef.current, false);
    }, 1200);

    return () => {
      if (cloudSaveTimerRef.current) {
        clearTimeout(cloudSaveTimerRef.current);
      }
    };
  }, [user, workspaceSnapshot, pushWorkspaceToCloud]);

  const syncNow = useCallback(async () => {
    if (!user) return;
    if (cloudSaveTimerRef.current) {
      clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }
    cloudReadyRef.current = true;
    await pushWorkspaceToCloud(workspaceSnapshotRef.current, true);
  }, [user, pushWorkspaceToCloud]);

  const uploadLocalToCloud = useCallback(async () => {
    if (!user) return;
    cloudReadyRef.current = true;
    await pushWorkspaceToCloud(workspaceSnapshotRef.current, true);
  }, [user, pushWorkspaceToCloud]);

  const toggleFavoriteChartType = useCallback((ct: ChartType) => {
    setFavoriteChartTypes((prev) =>
      prev.includes(ct) ? prev.filter((item) => item !== ct) : [...prev, ct]
    );
  }, []);

  const updateOiProfile = useCallback((patch: Partial<OiProfileSettings>) => {
    setOiProfile((curr) => ({ ...curr, ...patch }));
  }, []);

  const isOiProfileEnabledForPane = useCallback(
    (paneId: string) => {
      if (oiProfile.syncAcrossCharts) return oiProfile.enabled;
      return paneOiEnabled[paneId] ?? oiProfile.enabled;
    },
    [oiProfile.syncAcrossCharts, oiProfile.enabled, paneOiEnabled]
  );

  const toggleOiProfile = useCallback(
    (paneId?: string) => {
      const targetPane = paneId ?? activePaneId;
      if (oiProfile.syncAcrossCharts) {
        const next = !oiProfile.enabled;
        setOiProfile((curr) => ({ ...curr, enabled: next }));
        pushToast(
          'OI Profile',
          next
            ? 'On-chart OI Profile enabled & synced across charts'
            : 'On-chart OI Profile hidden',
          'info'
        );
      } else {
        const currentPaneVal = paneOiEnabled[targetPane] ?? oiProfile.enabled;
        const next = !currentPaneVal;
        setPaneOiEnabled((prev) => ({ ...prev, [targetPane]: next }));
        setOiProfile((curr) => ({ ...curr, enabled: next }));
        pushToast(
          'OI Profile',
          next ? 'OI Profile enabled on active chart' : 'OI Profile hidden on active chart',
          'info'
        );
      }
    },
    [oiProfile.syncAcrossCharts, oiProfile.enabled, paneOiEnabled, activePaneId, pushToast]
  );

  const setFinnhubApiKey = useCallback(
    (key: string) => {
      const cleaned = key.trim();
      setFinnhubApiKeyState(cleaned);
      pushToast(
        'Data Feed Updated',
        cleaned
          ? 'Connecting Finnhub real-time stock WebSocket...'
          : 'Finnhub WebSocket disabled (using built-in live market feed)',
        'info'
      );
    },
    [pushToast]
  );

  // Refs for alert & working order execution driven strictly by REAL live ticks
  const alertsRef = useRef(alerts);
  alertsRef.current = alerts;
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const symbolRef = useRef(symbol);
  symbolRef.current = symbol;
  const timeframeRef = useRef(timeframe);
  timeframeRef.current = timeframe;
  const replayActiveRef = useRef(replayActive);
  replayActiveRef.current = replayActive;
  const watchlistRef = useRef(watchlist);
  watchlistRef.current = watchlist;

  // Evaluates real live ticks against active price alerts and working limit/stop orders
  const evaluateTriggers = useCallback(
    (sym: string, prevPrice: number, newPrice: number) => {
      const triggeredAlerts: PriceAlert[] = [];
      for (const al of alertsRef.current) {
        if (!al.active || al.triggered || al.symbol !== sym) continue;
        let hit = false;
        if (al.condition === 'crossing') {
          hit =
            (prevPrice < al.price && newPrice >= al.price) ||
            (prevPrice > al.price && newPrice <= al.price);
        } else if (al.condition === 'crossing_up') {
          hit = prevPrice < al.price && newPrice >= al.price;
        } else if (al.condition === 'crossing_down') {
          hit = prevPrice > al.price && newPrice <= al.price;
        } else if (al.condition === 'greater_than') {
          hit = newPrice > al.price;
        } else if (al.condition === 'less_than') {
          hit = newPrice < al.price;
        }
        if (hit) triggeredAlerts.push(al);
      }

      if (triggeredAlerts.length > 0) {
        setAlerts((prev) =>
          prev.map((a) =>
            triggeredAlerts.some((t) => t.id === a.id)
              ? { ...a, triggered: true, active: false, triggeredAt: Date.now() }
              : a
          )
        );
        triggeredAlerts.forEach((al) => {
          pushToast(
            `Alert Triggered: ${al.symbol}`,
            al.message || `${al.name} @ ${al.price}`,
            'warning'
          );
          // TradingView Premium: Web Audio Alert Chime
          if (al.playSound !== false && typeof window !== 'undefined') {
            try {
              const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
              const ctx = new Ctx();
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = 'sine';
              osc.frequency.setValueAtTime(880, ctx.currentTime);
              osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.14);
              gain.gain.setValueAtTime(0.14, ctx.currentTime);
              gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.36);
            } catch {
              // Audio blocked until user gesture
            }
          }
          // TradingView Premium: Fire Webhook JSON Payload if configured
          if (al.webhookUrl) {
            fetch(al.webhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              mode: 'no-cors',
              body: JSON.stringify({
                symbol: al.symbol,
                price: newPrice,
                condition: al.condition,
                alertName: al.name,
                message: al.message,
                timestamp: new Date().toISOString(),
              }),
            }).catch(() => {});
          }
        });
      }

      const filledOrders: { order: Order; fillPrice: number }[] = [];
      for (const ord of ordersRef.current) {
        if (ord.status !== 'working' || ord.symbol !== sym) continue;
        if (ord.type === 'limit') {
          if (ord.side === 'buy' && newPrice <= ord.price) {
            filledOrders.push({ order: ord, fillPrice: ord.price });
          } else if (ord.side === 'sell' && newPrice >= ord.price) {
            filledOrders.push({ order: ord, fillPrice: ord.price });
          }
        } else if (ord.type === 'stop') {
          if (ord.side === 'buy' && newPrice >= ord.price) {
            filledOrders.push({ order: ord, fillPrice: newPrice });
          } else if (ord.side === 'sell' && newPrice <= ord.price) {
            filledOrders.push({ order: ord, fillPrice: newPrice });
          }
        }
      }

      if (filledOrders.length > 0) {
        const filledIds = new Set(filledOrders.map((f) => f.order.id));
        setOrders((prev) =>
          prev.map((o) => (filledIds.has(o.id) ? { ...o, status: 'filled' } : o))
        );
        filledOrders.forEach(({ order, fillPrice }) => {
          setPositions((prev) => [
            ...prev,
            {
              id: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              symbol: order.symbol,
              side: order.side === 'buy' ? 'long' : 'short',
              qty: order.qty,
              entryPrice: fillPrice,
              stopLoss: order.stopLoss,
              takeProfit: order.takeProfit,
              openedAt: Date.now(),
            },
          ]);
          pushToast(
            'Order Filled',
            `${order.side.toUpperCase()} ${order.qty} ${order.symbol} @ ${fillPrice}`,
            'success'
          );
        });
      }
    },
    [pushToast]
  );

  // 1. Fetch 100% REAL live candles for ANY symbol (Binance for crypto, CNBC/Nasdaq for ALL stocks/indices/forex/commodities)
  useEffect(() => {
    let cancelled = false;
    setReplayPlaying(false);

    const cached = getCachedCandles(symbol, timeframe);
    if (cached && cached.candles.length >= 5) {
      setCandles(cached.candles);
      setDataSource(cached.source);
      setLoadingCandles(false);
    } else {
      setLoadingCandles(true);
    }

    const applyFetched = (
      fetched: Candle[],
      source: LiveFeedSource,
      meta?: {
        price: number;
        prevClose: number;
        open: number;
        high: number;
        low: number;
        volume: number;
        shortName?: string;
        exchangeName?: string;
        marketState?: string;
        lastTime?: string;
      }
    ) => {
      if (cancelled) return;
      setLoadingCandles(false);
      if (source === 'unavailable' || fetched.length < 5) {
        setDataSource('unavailable');
        return;
      }
      setCandles(fetched);
      setDataSource(source);
      setMarketState(meta?.marketState || 'OPEN');
      setLastFeedTime(meta?.lastTime || new Date().toLocaleTimeString());

      const info = getSymbolInfo(symbol);
      if (meta?.shortName && info.name === info.symbol) {
        registerCustomSymbol({
          ...info,
          name: meta.shortName,
          exchange: meta.exchangeName || info.exchange,
        });
      }

      const last = fetched[fetched.length - 1];
      const prev = fetched[fetched.length - 2] ?? last;
      const price = meta?.price ?? last.close;
      const prevClose = meta?.prevClose ?? prev.close;
      const spread = Math.max(Math.pow(10, -info.decimals), price * 0.00018);

      setLiveQuotedSymbols((s) => {
        const next = new Set(s);
        next.add(symbol);
        return next;
      });

      setQuotes((q) => {
        const prevP = q[symbol]?.price ?? prevClose;
        if (prevP !== price) evaluateTriggers(symbol, prevP, price);
        return {
          ...q,
          [symbol]: {
            symbol,
            price,
            open: meta?.open ?? last.open,
            high: meta?.high ?? last.high,
            low: meta?.low ?? last.low,
            prevClose,
            change: price - prevClose,
            changePercent: prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0,
            volume: meta?.volume ?? last.volume,
            bid: Number((price - spread / 2).toFixed(info.decimals)),
            ask: Number((price + spread / 2).toFixed(info.decimals)),
            direction: price >= prevClose ? 'up' : 'down',
            updatedAt: Date.now(),
          },
        };
      });
    };

    fetchMarketCandles(symbol, timeframe, 420).then(({ candles: fetched, source, meta }) => {
      applyFetched(fetched, source, meta);
    });

    // For non-crypto (stocks/indices/forex/commodities), refresh real candles every 6 seconds
    const isCrypto = Boolean(getSymbolInfo(symbol).binanceSymbol);
    const pollMs = isCrypto ? 30000 : 6000;
    const pollTimer = setInterval(() => {
      if (replayActiveRef.current) return;
      fetchMarketCandles(symbol, timeframe, 420).then(({ candles: fetched, source, meta }) => {
        applyFetched(fetched, source, meta);
      });
    }, pollMs);

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
    };
  }, [symbol, timeframe, evaluateTriggers]);

  // 2. TRUE SUB-SECOND BINANCE WEBSOCKET STREAM (24/7 live crypto ticks + live active candlestick updates!)
  useEffect(() => {
    const cryptoMap = new Map<string, string>(); // BTCUSDT -> BTCUSD
    const tickerSymbols: string[] = [];
    for (const s of SYMBOLS) {
      if (s.binanceSymbol) {
        cryptoMap.set(s.binanceSymbol, s.symbol);
        tickerSymbols.push(s.binanceSymbol);
      }
    }
    const activeInfo = getSymbolInfo(symbol);

    const disconnect = connectBinanceStream({
      tickerSymbols,
      activeKlineSymbol: activeInfo.binanceSymbol,
      timeframe,
      onStatusChange: (connected) => setWsConnected(connected),
      onMiniTicker: (tick) => {
        const internalSym = cryptoMap.get(tick.binanceSymbol);
        if (!internalSym) return;
        const info = getSymbolInfo(internalSym);
        const spread = Math.max(Math.pow(10, -info.decimals), tick.price * 0.00015);
        const change = tick.price - tick.open;
        const changePercent = tick.open > 0 ? (change / tick.open) * 100 : 0;

        setQuotes((prev) => {
          const prevPrice = prev[internalSym]?.price ?? tick.open;
          if (prevPrice !== tick.price) {
            evaluateTriggers(internalSym, prevPrice, tick.price);
          }
          return {
            ...prev,
            [internalSym]: {
              symbol: internalSym,
              price: tick.price,
              open: tick.open,
              high: tick.high,
              low: tick.low,
              prevClose: tick.open,
              change,
              changePercent,
              volume: tick.volume,
              bid: Number((tick.price - spread / 2).toFixed(info.decimals)),
              ask: Number((tick.price + spread / 2).toFixed(info.decimals)),
              direction:
                tick.price > prevPrice
                  ? 'up'
                  : tick.price < prevPrice
                  ? 'down'
                  : prev[internalSym]?.direction ?? 'neutral',
              updatedAt: Date.now(),
            },
          };
        });
      },
      onKline: ({ binanceSymbol, candle }) => {
        if (replayActiveRef.current) return;
        const currentInfo = getSymbolInfo(symbolRef.current);
        if (currentInfo.binanceSymbol !== binanceSymbol) return;
        setDataSource('binance');
        setMarketState('OPEN');
        setLastFeedTime(new Date().toLocaleTimeString());
        const tfNow = timeframeRef.current;
        const { stepSec, isResampled } = getBinanceWsInterval(tfNow);
        const bucketTime = isResampled
          ? Math.floor(candle.time / stepSec) * stepSec
          : candle.time;

        // Track cumulative sub-candle volume delta so resampled intervals (e.g. 7m from 1m) don't double-count volume
        let volDelta = candle.volume;
        if (isResampled) {
          const subKey = `${binanceSymbol}:${tfNow}`;
          const prevSub = lastSubKlineRef.current;
          if (prevSub && prevSub.key === subKey && prevSub.time === candle.time) {
            volDelta = Math.max(0, candle.volume - prevSub.volume);
          }
          lastSubKlineRef.current = { key: subKey, time: candle.time, volume: candle.volume };
        }

        setCandles((prev) => {
          if (prev.length === 0) return [{ ...candle, time: bucketTime }];
          const last = prev[prev.length - 1];
          if (bucketTime === last.time) {
            const copy = prev.slice(0, -1);
            copy.push(
              isResampled
                ? {
                    time: bucketTime,
                    open: last.open,
                    high: Math.max(last.high, candle.high),
                    low: Math.min(last.low, candle.low),
                    close: candle.close,
                    volume: last.volume + volDelta,
                  }
                : candle
            );
            return copy;
          } else if (bucketTime > last.time) {
            return [...prev.slice(-419), { ...candle, time: bucketTime }];
          }
          return prev;
        });
      },
    });

    return disconnect;
  }, [symbol, timeframe, evaluateTriggers]);

  // 3. OPTIONAL REAL-TIME FINNHUB STOCK WEBSOCKET (Sub-second NYSE/NASDAQ live trades!)
  useEffect(() => {
    if (!finnhubApiKey) {
      setFinnhubWsConnected(false);
      return;
    }
    const stockSyms = SYMBOLS.filter((s) => s.category === 'stocks').map((s) => s.symbol);
    const activeInfo = getSymbolInfo(symbol);
    if (activeInfo.category === 'stocks' && !stockSyms.includes(activeInfo.symbol)) {
      stockSyms.push(activeInfo.symbol);
    }

    const disconnect = connectFinnhubStream({
      apiKey: finnhubApiKey,
      symbols: stockSyms,
      onStatusChange: (connected) => setFinnhubWsConnected(connected),
      onTrade: (sym, price, volume, tsMs) => {
        const info = getSymbolInfo(sym);
        const spread = Math.max(Math.pow(10, -info.decimals), price * 0.00015);
        setQuotes((prev) => {
          const curr = prev[sym];
          const prevClose = curr?.prevClose ?? price;
          const prevPrice = curr?.price ?? prevClose;
          if (prevPrice !== price) evaluateTriggers(sym, prevPrice, price);
          return {
            ...prev,
            [sym]: {
              symbol: sym,
              price,
              open: curr?.open ?? prevClose,
              high: Math.max(curr?.high ?? price, price),
              low: Math.min(curr?.low ?? price, price),
              prevClose,
              change: price - prevClose,
              changePercent: prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0,
              volume: (curr?.volume ?? 0) + volume,
              bid: Number((price - spread / 2).toFixed(info.decimals)),
              ask: Number((price + spread / 2).toFixed(info.decimals)),
              direction: price > prevPrice ? 'up' : price < prevPrice ? 'down' : curr?.direction ?? 'neutral',
              updatedAt: tsMs,
            },
          };
        });

        // Stream directly into active stock candlestick!
        if (!replayActiveRef.current && symbolRef.current === sym) {
          const stepSec = getTimeframeSeconds(timeframeRef.current);
          const barTime = Math.floor(Math.floor(tsMs / 1000) / stepSec) * stepSec;
          setLastFeedTime(new Date(tsMs).toLocaleTimeString());
          setCandles((prev) => {
            if (prev.length === 0) return prev;
            const last = prev[prev.length - 1];
            if (barTime <= last.time) {
              const copy = prev.slice(0, -1);
              copy.push({
                ...last,
                close: price,
                high: Math.max(last.high, price),
                low: Math.min(last.low, price),
                volume: last.volume + volume,
              });
              return copy;
            }
            return [
              ...prev,
              { time: barTime, open: price, high: price, low: price, close: price, volume },
            ];
          });
        }
      },
    });

    return disconnect;
  }, [finnhubApiKey, symbol, evaluateTriggers]);

  // 4. FAST LIVE BATCH QUOTES (Every 4s via TradingView Global Scanner + Binance for ALL stocks, indices, forex, commodities, crypto)
  useEffect(() => {
    let cancelled = false;

    const refreshAllQuotes = async () => {
      const allSyms = Array.from(
        new Set([symbolRef.current, ...watchlistRef.current, ...SYMBOLS.map((s) => s.symbol)])
      );
      const batch = await fetchLiveQuotesBatch(allSyms);
      if (cancelled) return;
      const receivedKeys = Object.keys(batch);
      if (receivedKeys.length === 0) return;

      setLiveQuotedSymbols((prev) => {
        const next = new Set(prev);
        receivedKeys.forEach((k) => next.add(k));
        return next;
      });

      setQuotes((prevQuotes) => {
        const nextQuotes = { ...prevQuotes };
        for (const sym of receivedKeys) {
          const live = batch[sym];
          const info = getSymbolInfo(sym);
          const prevPrice = prevQuotes[sym]?.price ?? live.prevClose;
          if (prevPrice !== live.price) {
            evaluateTriggers(sym, prevPrice, live.price);
          }
          const spread = Math.max(Math.pow(10, -info.decimals), live.price * 0.00018);
          nextQuotes[sym] = {
            symbol: sym,
            price: live.price,
            open: live.open,
            high: live.high,
            low: live.low,
            prevClose: live.prevClose,
            change: live.change,
            changePercent: live.changePercent,
            volume: live.volume,
            bid: Number((live.price - spread / 2).toFixed(info.decimals)),
            ask: Number((live.price + spread / 2).toFixed(info.decimals)),
            direction:
              live.price > prevPrice
                ? 'up'
                : live.price < prevPrice
                ? 'down'
                : live.change >= 0
                ? 'up'
                : 'down',
            updatedAt: Date.now(),
          };
        }
        return nextQuotes;
      });

      // Stream live quote ticks directly into the active chart candlestick (for NSE/BSE Indian stocks, US stocks, FX, Gold!)
      const activeSym = symbolRef.current;
      const activeLive = batch[activeSym];
      if (activeLive && !replayActiveRef.current && activeLive.source !== 'binance') {
        const livePrice = activeLive.price;
        if (Number.isFinite(livePrice) && livePrice > 0) {
          setLastFeedTime(new Date().toLocaleTimeString());
          setCandles((prev) => {
            if (prev.length === 0) return prev;
            const last = prev[prev.length - 1];
            const copy = prev.slice(0, -1);
            copy.push({
              ...last,
              close: livePrice,
              high: Math.max(last.high, livePrice),
              low: Math.min(last.low, livePrice),
            });
            return copy;
          });
        }
      }
    };

    refreshAllQuotes();
    const timer = setInterval(refreshAllQuotes, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [evaluateTriggers]);

  // Compute replay timeline bounds from active chart candles
  const replayBounds = useMemo(() => {
    if (candles.length < 2) {
      const now = Math.floor(Date.now() / 1000);
      return { minTime: now - 86400 * 30, maxTime: now };
    }
    const minIdx = Math.min(candles.length - 1, 15);
    return {
      minTime: candles[minIdx].time,
      maxTime: candles[candles.length - 1].time,
    };
  }, [candles]);

  // Synchronized Bar Replay playback timer (steps chronologically across ALL synced charts!)
  useEffect(() => {
    if (!replayActive || !replayPlaying || replayPickMode || candles.length < 2) return;
    const ms = Math.max(50, Math.round(1000 / replaySpeed));
    const timer = setInterval(() => {
      setReplayTimestampState((currTs) => {
        const current = currTs ?? candles[Math.max(0, Math.floor(candles.length * 0.65))].time;
        // Find next candle strictly after current timestamp
        const nextCandle = candles.find((c) => c.time > current);
        if (!nextCandle) {
          setReplayPlaying(false);
          return candles[candles.length - 1].time;
        }
        return nextCandle.time;
      });
    }, ms);
    return () => clearInterval(timer);
  }, [replayActive, replayPlaying, replayPickMode, replaySpeed, candles]);

  const visibleCandles = useMemo(() => {
    if (!replayActive || replayPickMode || replayTimestamp === null) return candles;
    const sliced = candles.filter((c) => c.time <= replayTimestamp);
    return sliced.length > 0 ? sliced : candles.slice(0, 1);
  }, [candles, replayActive, replayPickMode, replayTimestamp]);

  // Keep active symbol quote synced to replayed candle close so Paper Trading works inside Replay!
  useEffect(() => {
    if (!replayActive || replayPickMode || visibleCandles.length === 0) return;
    const last = visibleCandles[visibleCandles.length - 1];
    const prev = visibleCandles[visibleCandles.length - 2] ?? last;
    const info = getSymbolInfo(symbol);
    const spread = Math.max(Math.pow(10, -info.decimals), last.close * 0.00018);
    setQuotes((q) => ({
      ...q,
      [symbol]: {
        symbol,
        price: last.close,
        open: last.open,
        high: last.high,
        low: last.low,
        prevClose: prev.close,
        change: last.close - prev.close,
        changePercent: prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : 0,
        volume: last.volume,
        bid: Number((last.close - spread / 2).toFixed(info.decimals)),
        ask: Number((last.close + spread / 2).toFixed(info.decimals)),
        direction: last.close >= prev.close ? 'up' : 'down',
        updatedAt: last.time * 1000,
      },
    }));
  }, [replayActive, replayPickMode, visibleCandles, symbol]);

  // Recompute backtest whenever strategy, candles, or edited Pine code changes
  useEffect(() => {
    if (visibleCandles.length >= 60) {
      setBacktestResult(runBacktest(visibleCandles, activeStrategyId, 100000, pineCode));
    }
  }, [visibleCandles, activeStrategyId, pineCode]);

  const setSyncSymbol = useCallback(
    (sync: boolean) => {
      setSyncSymbolState(sync);
      if (sync) {
        setPanes((prev) => {
          const active = prev.find((p) => p.id === activePaneId) ?? prev[0];
          return prev.map((p) => ({ ...p, symbol: active.symbol }));
        });
      }
    },
    [activePaneId]
  );

  const setSyncInterval = useCallback(
    (sync: boolean) => {
      setSyncIntervalState(sync);
      if (sync) {
        setPanes((prev) => {
          const active = prev.find((p) => p.id === activePaneId) ?? prev[0];
          return prev.map((p) => ({ ...p, timeframe: active.timeframe }));
        });
      }
    },
    [activePaneId]
  );

  const setSyncChartType = useCallback(
    (sync: boolean) => {
      setSyncChartTypeState(sync);
      if (sync) {
        setPanes((prev) => {
          const active = prev.find((p) => p.id === activePaneId) ?? prev[0];
          return prev.map((p) => ({ ...p, chartType: active.chartType }));
        });
      }
    },
    [activePaneId]
  );

  const setSyncIndicators = useCallback(
    (sync: boolean) => {
      setSyncIndicatorsState(sync);
      if (!sync) {
        // Snapshot current shared indicators into every pane so disabling sync keeps each chart intact
        setPaneIndicators((prev) => {
          const next = { ...prev };
          for (const p of panes) {
            if (!next[p.id]) {
              next[p.id] = indicators.map((ind, idx) => ({
                ...ind,
                id: `${ind.id}-${p.id}-${idx}`,
                params: { ...ind.params },
              }));
            }
          }
          return next;
        });
      } else {
        // When re-enabling Indicator Sync, adopt the active pane's indicators across all charts
        const activeList = paneIndicators[activePaneId];
        if (activeList) setIndicators(activeList);
      }
    },
    [panes, indicators, paneIndicators, activePaneId]
  );

  const updateActivePane = useCallback(
    (patch: Partial<ChartPaneConfig>) => {
      setPanes((prev) =>
        prev.map((p) => {
          if (p.id === activePaneId) return { ...p, ...patch };
          const synced: Partial<ChartPaneConfig> = {};
          if (syncSymbol && patch.symbol) synced.symbol = patch.symbol;
          if (syncInterval && patch.timeframe) synced.timeframe = patch.timeframe;
          if (syncChartType && patch.chartType) synced.chartType = patch.chartType;
          return Object.keys(synced).length > 0 ? { ...p, ...synced } : p;
        })
      );
    },
    [activePaneId, syncSymbol, syncInterval, syncChartType]
  );

  const setSymbol = useCallback(
    (sym: string) => updateActivePane({ symbol: sym }),
    [updateActivePane]
  );
  const setTimeframe = useCallback(
    (tf: Timeframe) => {
      const parsed = parseTimeframe(tf);
      const canonical = parsed ? parsed.value : tf;
      if (parsed && !isBuiltInTimeframe(canonical)) {
        setCustomTimeframes((prev) =>
          prev.includes(canonical) ? prev : sortTimeframes([...prev, canonical])
        );
      }
      updateActivePane({ timeframe: canonical });
    },
    [updateActivePane]
  );

  const toggleFavoriteTimeframe = useCallback((tf: Timeframe) => {
    const canonical = parseTimeframe(tf)?.value ?? tf;
    setFavoriteTimeframes((prev) =>
      prev.includes(canonical)
        ? prev.filter((item) => item !== canonical)
        : sortTimeframes([...prev, canonical])
    );
  }, []);

  const addCustomTimeframe = useCallback(
    (raw: string, alsoFavorite = false): Timeframe | null => {
      const parsed = parseTimeframe(raw);
      if (!parsed) return null;
      const canonical = parsed.value;
      if (!isBuiltInTimeframe(canonical)) {
        setCustomTimeframes((prev) =>
          prev.includes(canonical) ? prev : sortTimeframes([...prev, canonical])
        );
      }
      if (alsoFavorite) {
        setFavoriteTimeframes((prev) =>
          prev.includes(canonical) ? prev : sortTimeframes([...prev, canonical])
        );
      }
      updateActivePane({ timeframe: canonical });
      pushToast('Interval Applied', `Switched chart to ${parsed.label} (${canonical})`, 'info');
      return canonical;
    },
    [updateActivePane, pushToast]
  );

  const removeCustomTimeframe = useCallback((tf: Timeframe) => {
    const canonical = parseTimeframe(tf)?.value ?? tf;
    setCustomTimeframes((prev) => prev.filter((item) => item !== canonical));
    setFavoriteTimeframes((prev) => prev.filter((item) => item !== canonical));
  }, []);

  const toggleFavoriteTimezone = useCallback(
    (tzId: string) => {
      setFavoriteTimezones((prev) => {
        const exists = prev.includes(tzId);
        const next = exists ? prev.filter((item) => item !== tzId) : [...prev, tzId];
        const label = getTimezoneDisplayLabel(tzId, systemTimezone);
        pushToast(
          exists ? 'Timezone Unfavorited' : 'Timezone Favorited',
          exists ? `Removed ${label} from favorites` : `Pinned ${label} to favorite timezones`,
          'info'
        );
        return next;
      });
    },
    [pushToast, systemTimezone]
  );
  const setChartType = useCallback(
    (ct: ChartType) => updateActivePane({ chartType: ct }),
    [updateActivePane]
  );

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  const addToWatchlist = useCallback(
    (sym: string) => {
      setWatchlist((prev) => (prev.includes(sym) ? prev : [...prev, sym]));
      pushToast('Watchlist', `Added ${sym} to watchlist`, 'info');
    },
    [pushToast]
  );

  const removeFromWatchlist = useCallback((sym: string) => {
    setWatchlist((prev) => prev.filter((s) => s !== sym));
  }, []);

  const toggleWatchlistFlag = useCallback((sym: string) => {
    const colors = ['', '#F23645', '#2962FF', '#089981', '#F59E0B', '#A855F7'];
    setWatchlistFlags((prev) => {
      const curr = prev[sym] || '';
      const next = colors[(colors.indexOf(curr) + 1) % colors.length];
      const copy = { ...prev };
      if (!next) delete copy[sym];
      else copy[sym] = next;
      return copy;
    });
  }, []);

  // Active pane's indicators (shared when syncIndicators=true, independent per-pane when false)
  const activeIndicators = useMemo(() => {
    if (syncIndicators) return indicators;
    return paneIndicators[activePaneId] ?? indicators;
  }, [syncIndicators, indicators, paneIndicators, activePaneId]);

  const getIndicatorsForPane = useCallback(
    (paneId: string): IndicatorConfig[] => {
      if (syncIndicators) return indicators;
      return paneIndicators[paneId] ?? indicators;
    },
    [syncIndicators, indicators, paneIndicators]
  );

  // Indicator actions (synced globally OR scoped to target pane!)
  const addIndicator = useCallback(
    (type: IndicatorType, customParams?: Record<string, number>, color?: string) => {
      const catalog = INDICATOR_CATALOG.find((c) => c.type === type);
      if (!catalog) return;
      const params = { ...catalog.defaultParams, ...customParams };
      const paramStr = type === 'VOLUME' ? '' : Object.values(params).join(' ');
      const newInd: IndicatorConfig = {
        id: `ind-${type.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        type,
        name: paramStr ? `${catalog.shortName} ${paramStr}` : catalog.shortName,
        pane: catalog.pane,
        visible: true,
        color: color ?? catalog.defaultColor,
        secondaryColor: catalog.secondaryColor,
        params,
      };
      if (syncIndicators) {
        setIndicators((prev) => [...prev, newInd]);
      } else {
        setPaneIndicators((prev) => ({
          ...prev,
          [activePaneId]: [...(prev[activePaneId] ?? indicators), newInd],
        }));
      }
      pushToast(
        'Indicator Added',
        syncIndicators ? `${newInd.name} synced across layout` : `${newInd.name} applied to active chart`,
        'info'
      );
    },
    [syncIndicators, activePaneId, indicators, pushToast]
  );

  const removeIndicator = useCallback(
    (id: string, paneId?: string) => {
      if (syncIndicators) {
        setIndicators((prev) => prev.filter((i) => i.id !== id));
      } else {
        const target = paneId ?? activePaneId;
        setPaneIndicators((prev) => ({
          ...prev,
          [target]: (prev[target] ?? indicators).filter((i) => i.id !== id),
        }));
      }
    },
    [syncIndicators, activePaneId, indicators]
  );

  const toggleIndicatorVisibility = useCallback(
    (id: string, paneId?: string) => {
      if (syncIndicators) {
        setIndicators((prev) =>
          prev.map((i) => (i.id === id ? { ...i, visible: !i.visible } : i))
        );
      } else {
        const target = paneId ?? activePaneId;
        setPaneIndicators((prev) => ({
          ...prev,
          [target]: (prev[target] ?? indicators).map((i) =>
            i.id === id ? { ...i, visible: !i.visible } : i
          ),
        }));
      }
    },
    [syncIndicators, activePaneId, indicators]
  );

  const updateIndicator = useCallback(
    (id: string, patch: Partial<IndicatorConfig>, paneId?: string) => {
      if (syncIndicators) {
        setIndicators((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
      } else {
        const target = paneId ?? activePaneId;
        setPaneIndicators((prev) => ({
          ...prev,
          [target]: (prev[target] ?? indicators).map((i) =>
            i.id === id ? { ...i, ...patch } : i
          ),
        }));
      }
    },
    [syncIndicators, activePaneId, indicators]
  );

  const clearAllIndicators = useCallback(() => {
    if (syncIndicators) {
      setIndicators([]);
    } else {
      setPaneIndicators((prev) => ({ ...prev, [activePaneId]: [] }));
    }
  }, [syncIndicators, activePaneId]);

  const applyIndicatorTemplate = useCallback(
    (templateId: string) => {
      const tpl = INDICATOR_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;
      const stamped: IndicatorConfig[] = tpl.indicators.map((ind, idx) => ({
        ...ind,
        id: `ind-tpl-${Date.now()}-${idx}`,
      }));
      if (syncIndicators) {
        setIndicators(stamped);
      } else {
        setPaneIndicators((prev) => ({ ...prev, [activePaneId]: stamped }));
      }
      pushToast('Template Applied', `${tpl.name} (${tpl.description})`, 'success');
    },
    [syncIndicators, activePaneId, pushToast]
  );

  const toggleFavoriteIndicator = useCallback(
    (type: IndicatorType) => {
      const cat = INDICATOR_CATALOG.find((c) => c.type === type);
      const label = cat?.shortName ?? type;
      setFavoriteIndicators((prev) => {
        const exists = prev.includes(type);
        pushToast(
          exists ? 'Removed from Favorites' : 'Added to Favorites',
          exists
            ? `${label} removed from favorite indicators`
            : `${label} starred in Indicators favorites`,
          'info'
        );
        return exists ? prev.filter((t) => t !== type) : [...prev, type];
      });
    },
    [pushToast]
  );

  const addIndicatorToEntireLayout = useCallback(
    (ind: IndicatorConfig) => {
      if (syncIndicators) {
        setIndicators((prev) =>
          prev.some((i) => i.id === ind.id) ? prev : [...prev, { ...ind, params: { ...ind.params } }]
        );
      } else {
        setPaneIndicators((prev) => {
          const next = { ...prev };
          for (const p of panes) {
            const list = next[p.id] ?? indicators;
            const already = list.some(
              (x) =>
                x.id === ind.id ||
                (x.type === ind.type && JSON.stringify(x.params) === JSON.stringify(ind.params))
            );
            if (!already) {
              next[p.id] = [
                ...list,
                {
                  ...ind,
                  id: `ind-lay-${Date.now()}-${p.id}-${Math.random().toString(36).slice(2, 5)}`,
                  params: { ...ind.params },
                },
              ];
            }
          }
          return next;
        });
      }
      pushToast('Applied to Entire Layout', `${ind.name} added to all charts in layout`, 'success');
    },
    [syncIndicators, panes, indicators, pushToast]
  );

  const reorderIndicator = useCallback(
    (
      id: string,
      action: 'front' | 'back' | 'forward' | 'backward',
      paneId?: string
    ) => {
      const reorderList = (list: IndicatorConfig[]): IndicatorConfig[] => {
        const idx = list.findIndex((i) => i.id === id);
        if (idx === -1) return list;
        const next = [...list];
        const [item] = next.splice(idx, 1);
        if (action === 'front') next.push(item);
        else if (action === 'back') next.unshift(item);
        else if (action === 'forward') next.splice(Math.min(next.length, idx + 1), 0, item);
        else next.splice(Math.max(0, idx - 1), 0, item);
        return next;
      };
      if (syncIndicators) {
        setIndicators(reorderList);
      } else {
        const target = paneId ?? activePaneId;
        setPaneIndicators((prev) => ({
          ...prev,
          [target]: reorderList(prev[target] ?? indicators),
        }));
      }
    },
    [syncIndicators, activePaneId, indicators]
  );

  const moveIndicatorPane = useCallback(
    (id: string, target: 'main' | 'sub' | 'up' | 'down', paneId?: string) => {
      const mutateList = (list: IndicatorConfig[]): IndicatorConfig[] => {
        const idx = list.findIndex((i) => i.id === id);
        if (idx === -1) return list;
        const item = list[idx];
        if (target === 'main' || target === 'sub') {
          return list.map((i) => (i.id === id ? { ...i, pane: target } : i));
        }
        // Move sub-pane order up/down relative to other sub-indicators
        const subIndices = list
          .map((x, k) => (x.pane === item.pane ? k : -1))
          .filter((k) => k >= 0);
        const pos = subIndices.indexOf(idx);
        const swapWith = target === 'up' ? subIndices[pos - 1] : subIndices[pos + 1];
        if (swapWith === undefined) return list;
        const copy = [...list];
        [copy[idx], copy[swapWith]] = [copy[swapWith], copy[idx]];
        return copy;
      };
      if (syncIndicators) {
        setIndicators(mutateList);
      } else {
        const tPane = paneId ?? activePaneId;
        setPaneIndicators((prev) => ({
          ...prev,
          [tPane]: mutateList(prev[tPane] ?? indicators),
        }));
      }
      pushToast(
        'Indicator Moved',
        target === 'main'
          ? 'Moved indicator to main price pane'
          : target === 'sub'
          ? 'Moved indicator to separate pane below'
          : target === 'up'
          ? 'Moved pane up'
          : 'Moved pane down',
        'info'
      );
    },
    [syncIndicators, activePaneId, indicators, pushToast]
  );

  const duplicateIndicator = useCallback(
    (id: string, paneId?: string) => {
      const list = syncIndicators ? indicators : paneIndicators[paneId ?? activePaneId] ?? indicators;
      const src = list.find((i) => i.id === id);
      if (!src) return;
      const clone: IndicatorConfig = {
        ...src,
        id: `ind-copy-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        params: { ...src.params },
      };
      if (syncIndicators) {
        setIndicators((prev) => [...prev, clone]);
      } else {
        const target = paneId ?? activePaneId;
        setPaneIndicators((prev) => ({
          ...prev,
          [target]: [...(prev[target] ?? indicators), clone],
        }));
      }
      pushToast('Indicator Copied', `Duplicated ${src.name}`, 'info');
    },
    [syncIndicators, indicators, paneIndicators, activePaneId, pushToast]
  );

  const openIndicatorSourceCode = useCallback(
    (ind: IndicatorConfig) => {
      const code = generateIndicatorPineSource(ind);
      setPineCode(code);
      setActiveScriptId(ind.scriptId ?? null);
      setEditingPineIndicatorId(ind.type === 'PINE_SCRIPT' ? ind.id : null);
      setBottomPanelOpen(true);
      setBottomPanelTab('pine_editor');
      pushToast(
        'Source Code',
        `Loaded ${ind.name} (${ind.pineVersion === 5 ? 'Pine v5' : 'Pine v6'}) into Pine Editor`,
        'info'
      );
    },
    [pushToast]
  );

  const openObjectTree = useCallback(() => {
    setRightPanelOpen(true);
    setRightPanelTab('object_tree');
  }, []);

  const toggleFavoriteTool = useCallback((tool: DrawingToolType) => {
    setFavoriteTools((prev) =>
      prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool]
    );
  }, []);

  const saveCurrentLayout = useCallback(
    (name: string) => {
      const clean = name.trim() || `Layout ${savedLayouts.length + 1}`;
      const newLayout: SavedLayout = {
        id: `lay-${Date.now()}`,
        name: clean,
        layoutMode,
        panes,
        indicators,
        savedAt: Date.now(),
      };
      setSavedLayouts((prev) => [newLayout, ...prev.filter((l) => l.name !== clean)]);
      setActiveLayoutName(clean);
      pushToast('Layout Saved', `Saved "${clean}"`, 'success');
    },
    [layoutMode, panes, indicators, savedLayouts.length, pushToast]
  );

  const loadSavedLayout = useCallback(
    (id: string) => {
      const found = savedLayouts.find((l) => l.id === id);
      if (!found) return;
      setLayoutMode(found.layoutMode);
      setPanes(found.panes);
      setIndicators(found.indicators);
      setActiveLayoutName(found.name);
      pushToast('Layout Loaded', `Switched to "${found.name}"`, 'info');
    },
    [savedLayouts, pushToast]
  );

  const deleteSavedLayout = useCallback((id: string) => {
    setSavedLayouts((prev) => prev.filter((l) => l.id !== id));
  }, []);

  const addJournalNote = useCallback(
    (note: Omit<JournalNote, 'id' | 'createdAt'>) => {
      const full: JournalNote = {
        ...note,
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        createdAt: Date.now(),
      };
      setJournalNotes((prev) => [full, ...prev]);
      pushToast('Journal Saved', `Logged note for ${note.symbol}`, 'success');
    },
    [pushToast]
  );

  const deleteJournalNote = useCallback((id: string) => {
    setJournalNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const requestGoToDate = useCallback((timestamp: number) => {
    setGoToDateRequest((prev) => ({ timestamp, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  // Drawing actions with Undo/Redo
  const commitDrawings = useCallback((updater: (prev: DrawingObject[]) => DrawingObject[]) => {
    setDrawings((prev) => {
      setUndoStack((u) => [...u.slice(-25), prev]);
      setRedoStack([]);
      return updater(prev);
    });
  }, []);

  const addDrawing = useCallback(
    (drawing: Omit<DrawingObject, 'id' | 'createdAt'>): string => {
      const id = `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const full: DrawingObject = { ...drawing, id, createdAt: Date.now() };
      commitDrawings((prev) => [...prev, full]);
      setSelectedDrawingId(id);
      return id;
    },
    [commitDrawings]
  );

  const updateDrawing = useCallback((id: string, patch: Partial<DrawingObject>) => {
    setDrawings((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }, []);

  const deleteDrawing = useCallback(
    (id: string) => {
      commitDrawings((prev) => prev.filter((d) => d.id !== id));
      setSelectedDrawingId((curr) => (curr === id ? null : curr));
    },
    [commitDrawings]
  );

  const clearDrawingsForSymbol = useCallback(
    (sym?: string) => {
      commitDrawings((prev) => (sym ? prev.filter((d) => d.symbol !== sym) : []));
      setSelectedDrawingId(null);
    },
    [commitDrawings]
  );

  const undoDrawing = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setDrawings((curr) => {
        setRedoStack((r) => [...r, curr]);
        return previous;
      });
      return u.slice(0, -1);
    });
  }, []);

  const redoDrawing = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setDrawings((curr) => {
        setUndoStack((u) => [...u, curr]);
        return next;
      });
      return r.slice(0, -1);
    });
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<ChartSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      // Keep Settings -> Show Volume toggle synchronized with the VOLUME indicator
      if (typeof patch.showVolume === 'boolean') {
        const wantVol = patch.showVolume;
        const applyVol = (list: IndicatorConfig[]) => {
          const existing = list.find((i) => i.type === 'VOLUME');
          if (wantVol) {
            if (existing) {
              return list.map((i) => (i.type === 'VOLUME' ? { ...i, visible: true } : i));
            }
            return [
              {
                id: `ind-volume-${Date.now()}`,
                type: 'VOLUME' as const,
                name: 'Vol',
                pane: 'main' as const,
                visible: true,
                color: '#089981',
                secondaryColor: '#F23645',
                params: {},
              },
              ...list,
            ];
          }
          return list.map((i) => (i.type === 'VOLUME' ? { ...i, visible: false } : i));
        };
        if (syncIndicators) {
          setIndicators((prev) => applyVol(prev));
        } else {
          setPaneIndicators((prev) => ({
            ...prev,
            [activePaneId]: applyVol(prev[activePaneId] ?? indicators),
          }));
        }
      }
    },
    [syncIndicators, activePaneId, indicators]
  );

  const resetWorkspace = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setTheme('dark');
    setTimezoneState('local');
    setFavoriteTimezones(DEFAULT_FAVORITE_TIMEZONES);
    setFavoriteTimeframes(DEFAULT_FAVORITE_TIMEFRAMES);
    setCustomTimeframes([]);
    setIndicators(DEFAULT_INDICATORS);
    setSettings(DEFAULT_CHART_SETTINGS);
    setDrawings([]);
    setWatchlist(DEFAULT_WATCHLIST_SYMBOLS);
    setCompareSymbol(null);
    setLayoutMode('1');
    pushToast('Workspace Reset', 'Restored default OpenTrade workspace', 'info');
  }, [pushToast]);

  // Synchronized Multi-Chart Bar Replay actions (TradingView-style Cut-Line & Synced Timeline)
  const startReplay = useCallback(
    (timestamp?: number) => {
      setReplayActive(true);
      setReplayPlaying(false);
      if (typeof timestamp === 'number') {
        setReplayTimestampState(timestamp);
        setReplayPickMode(false);
        setReplayHoverTimestamp(null);
      } else {
        // Just like TradingView: clicking Replay enters Cut-Line Pick Mode so you can click any bar on any chart!
        setReplayPickMode(true);
        setReplayHoverTimestamp(null);
        pushToast(
          'Synchronized Bar Replay',
          'Click any bar on any chart to jump all charts to that exact time',
          'info'
        );
      }
    },
    [pushToast]
  );

  const enterReplayPickMode = useCallback(() => {
    setReplayActive(true);
    setReplayPlaying(false);
    setReplayPickMode(true);
    setReplayHoverTimestamp(null);
  }, []);

  const setTimezone = useCallback(
    (tz: string) => {
      setTimezoneState(tz);
      const resolved = resolveTimezone(tz);
      const offset = getTimezoneOffsetLabel(resolved);
      pushToast(
        'Chart Timezone Updated',
        tz === 'local'
          ? `Converted to your local timezone: ${resolved} (${offset})`
          : `Switched chart timezone to ${resolved} (${offset})`,
        'info'
      );
    },
    [pushToast]
  );

  const selectReplayTimestamp = useCallback(
    (timestamp: number) => {
      setReplayActive(true);
      setReplayPickMode(false);
      setReplayPlaying(false);
      setReplayHoverTimestamp(null);
      setReplayTimestampState(timestamp);
      pushToast(
        'Synced Replay Active',
        `All charts cut to ${formatDateTimeInTimezone(timestamp, resolvedTimezone)} (${getTimezoneOffsetLabel(resolvedTimezone)})`,
        'success'
      );
    },
    [pushToast, resolvedTimezone]
  );

  const setReplayTimestamp = useCallback((ts: number) => {
    setReplayPickMode(false);
    setReplayTimestampState(ts);
  }, []);

  const stopReplay = useCallback(() => {
    setReplayActive(false);
    setReplayPickMode(false);
    setReplayPlaying(false);
    setReplayHoverTimestamp(null);
    setReplayTimestampState(null);
  }, []);

  const toggleReplayPlay = useCallback(() => {
    if (replayPickMode) {
      // If user hits Play directly without picking a bar, start from 65% of history
      if (candles.length > 20) {
        const target = candles[Math.floor(candles.length * 0.65)].time;
        setReplayTimestampState(target);
      }
      setReplayPickMode(false);
      setReplayPlaying(true);
      return;
    }
    setReplayPlaying((p) => !p);
  }, [replayPickMode, candles]);

  const stepReplayForward = useCallback(() => {
    if (candles.length < 2) return;
    setReplayPlaying(false);
    setReplayPickMode(false);
    setReplayTimestampState((currTs) => {
      const current = currTs ?? candles[Math.floor(candles.length * 0.65)].time;
      const next = candles.find((c) => c.time > current);
      return next ? next.time : candles[candles.length - 1].time;
    });
  }, [candles]);

  const stepReplayBackward = useCallback(() => {
    if (candles.length < 2) return;
    setReplayPlaying(false);
    setReplayPickMode(false);
    setReplayTimestampState((currTs) => {
      const current = currTs ?? candles[candles.length - 1].time;
      let prevTime = candles[Math.min(15, candles.length - 1)].time;
      for (let i = candles.length - 1; i >= 0; i--) {
        if (candles[i].time < current) {
          prevTime = candles[i].time;
          break;
        }
      }
      return Math.max(replayBounds.minTime, prevTime);
    });
  }, [candles, replayBounds.minTime]);

  // Alerts
  const addAlert = useCallback(
    (alert: {
      symbol: string;
      condition: AlertCondition;
      price: number;
      name: string;
      message: string;
      webhookUrl?: string;
      playSound?: boolean;
    }) => {
      const newAlert: PriceAlert = {
        ...alert,
        id: `al-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        active: true,
        triggered: false,
        createdAt: Date.now(),
      };
      setAlerts((prev) => [newAlert, ...prev]);
      pushToast('Alert Created', `${alert.symbol} ${alert.condition.replace('_', ' ')} ${alert.price}`, 'success');
    },
    [pushToast]
  );

  // TradingView Premium: Export Chart OHLCV Data to CSV
  const exportChartCsv = useCallback(() => {
    if (visibleCandles.length === 0) {
      pushToast('Export CSV', 'No chart candles loaded yet', 'warning');
      return;
    }
    const tzOffset = getTimezoneOffsetLabel(resolvedTimezone);
    const header = `time,local_time_${tzOffset.replace(/[^a-zA-Z0-9+-]/g, '')},utc_iso,open,high,low,close,volume`;
    const lines = visibleCandles.map(
      (c) =>
        `${c.time},"${formatDateTimeInTimezone(c.time, resolvedTimezone, true)}",${new Date(c.time * 1000).toISOString()},${c.open},${c.high},${c.low},${c.close},${c.volume}`
    );
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OpenTrade_${symbol.replace('/', '_')}_${timeframe}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('CSV Exported', `Downloaded ${visibleCandles.length} bars for ${symbol} (${tzOffset})`, 'success');
  }, [visibleCandles, symbol, timeframe, resolvedTimezone, pushToast]);

  const deleteAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const toggleAlertActive = useCallback((id: string) => {
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, active: !a.active, triggered: false } : a
      )
    );
  }, []);

  const openAlertModalAtPrice = useCallback((price?: number) => {
    setAlertPrefillPrice(price ?? null);
    setAlertModalOpen(true);
  }, []);

  // Paper Trading
  const placeOrder = useCallback(
    (input: {
      symbol: string;
      side: 'buy' | 'sell';
      type: 'market' | 'limit' | 'stop';
      qty: number;
      price?: number;
      stopLoss?: number;
      takeProfit?: number;
    }) => {
      const q = quotes[input.symbol];
      const marketPrice = q
        ? input.side === 'buy'
          ? q.ask
          : q.bid
        : SYMBOL_MAP[input.symbol]?.basePrice ?? 100;
      const execPrice = input.type === 'market' ? marketPrice : input.price ?? marketPrice;

      if (input.qty <= 0) return;

      if (input.type === 'market') {
        const side: 'long' | 'short' = input.side === 'buy' ? 'long' : 'short';
        setPositions((prev) => [
          ...prev,
          {
            id: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            symbol: input.symbol,
            side,
            qty: input.qty,
            entryPrice: execPrice,
            stopLoss: input.stopLoss,
            takeProfit: input.takeProfit,
            openedAt: Date.now(),
          },
        ]);
        pushToast(
          `Paper Trade Executed`,
          `${side.toUpperCase()} ${input.qty} ${input.symbol} @ ${execPrice}`,
          'success'
        );
      } else {
        setOrders((prev) => [
          {
            id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            symbol: input.symbol,
            side: input.side,
            type: input.type,
            qty: input.qty,
            price: execPrice,
            stopLoss: input.stopLoss,
            takeProfit: input.takeProfit,
            status: 'working',
            createdAt: Date.now(),
          },
          ...prev,
        ]);
        pushToast(
          `Order Placed`,
          `${input.type.toUpperCase()} ${input.side.toUpperCase()} ${input.qty} ${input.symbol} @ ${execPrice}`,
          'info'
        );
      }
    },
    [quotes, pushToast]
  );

  const closePosition = useCallback(
    (positionId: string) => {
      setPositions((prev) => {
        const target = prev.find((p) => p.id === positionId);
        if (!target) return prev;
        const q = quotes[target.symbol];
        const exitPrice = q
          ? target.side === 'long'
            ? q.bid
            : q.ask
          : target.entryPrice;
        const rawDiff =
          target.side === 'long'
            ? exitPrice - target.entryPrice
            : target.entryPrice - exitPrice;
        const pnl = rawDiff * target.qty;
        const pnlPercent = (rawDiff / target.entryPrice) * 100;

        setCashBalance((b) => b + pnl);
        setClosedTrades((trades) => [
          {
            id: `ct-${Date.now()}`,
            symbol: target.symbol,
            side: target.side,
            qty: target.qty,
            entryPrice: target.entryPrice,
            exitPrice,
            pnl,
            pnlPercent,
            openedAt: target.openedAt,
            closedAt: Date.now(),
          },
          ...trades,
        ]);
        pushToast(
          'Position Closed',
          `${target.symbol} ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`,
          pnl >= 0 ? 'success' : 'error'
        );
        return prev.filter((p) => p.id !== positionId);
      });
    },
    [quotes, pushToast]
  );

  const cancelOrder = useCallback(
    (orderId: string) => {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' } : o))
      );
      pushToast('Order Cancelled', 'Pending paper order cancelled', 'info');
    },
    [pushToast]
  );

  const resetPaperAccount = useCallback(() => {
    setCashBalance(100000);
    setPositions([]);
    setOrders([]);
    setClosedTrades([]);
    pushToast('Paper Account Reset', 'Account balance restored to $100,000.00', 'info');
  }, [pushToast]);

  const setActiveStrategyId = useCallback((id: StrategyPresetId) => {
    setActiveStrategyIdState(id);
    setActiveScriptId(null);
    setEditingPineIndicatorId(null);
    setPineCode(STRATEGY_PRESETS[id].code);
  }, []);

  // Live syntax & metadata check for whatever is currently in the Pine Editor
  const pineCompileResult = useMemo(
    () => inspectPineScript(pineCode, visibleCandles),
    [pineCode, visibleCandles]
  );

  const savePineScript = useCallback(
    (codeArg?: string, customName?: string, existingId?: string | null): SavedPineScript | null => {
      const src = codeArg ?? pineCode;
      const check = inspectPineScript(src, visibleCandles);
      if (!check.ok) {
        pushToast(
          'Compile Error',
          `Line ${check.error?.line ?? 1}: ${check.error?.message ?? 'Invalid Pine Script'}`,
          'error'
        );
        return null;
      }
      const targetId = existingId !== undefined ? existingId : activeScriptId;
      const scriptName = (customName?.trim() || check.meta.title || 'Custom Pine Script');
      const now = Date.now();
      let saved: SavedPineScript;

      if (targetId && savedScripts.some((s) => s.id === targetId)) {
        saved = {
          id: targetId,
          name: scriptName,
          code: src,
          kind: check.meta.kind,
          overlay: check.meta.overlay,
          version: check.meta.version,
          updatedAt: now,
        };
        setSavedScripts((prev) => prev.map((s) => (s.id === targetId ? saved : s)));
      } else {
        saved = {
          id: `script-${now}-${Math.random().toString(36).slice(2, 5)}`,
          name: scriptName,
          code: src,
          kind: check.meta.kind,
          overlay: check.meta.overlay,
          version: check.meta.version,
          updatedAt: now,
        };
        setSavedScripts((prev) => [saved, ...prev]);
        setActiveScriptId(saved.id);
      }

      // Sync updated code to any chart indicators linked to this scriptId
      const syncUpdatedCode = (list: IndicatorConfig[]) =>
        list.map((ind) =>
          ind.type === 'PINE_SCRIPT' && ind.scriptId === saved.id
            ? {
                ...ind,
                name: check.meta.shortTitle || saved.name,
                pineCode: src,
                pineVersion: check.meta.version,
                pane: check.meta.overlay ? ('main' as const) : ('sub' as const),
              }
            : ind
        );
      setIndicators(syncUpdatedCode);
      setPaneIndicators((prev) => {
        const next: Record<string, IndicatorConfig[]> = {};
        for (const [k, v] of Object.entries(prev)) next[k] = syncUpdatedCode(v);
        return next;
      });

      pushToast(
        'Script Saved',
        `Saved "${saved.name}" (Pine v${saved.version}) to My Scripts`,
        'success'
      );
      return saved;
    },
    [pineCode, visibleCandles, activeScriptId, savedScripts, pushToast]
  );

  const deletePineScript = useCallback(
    (id: string) => {
      setSavedScripts((prev) => prev.filter((s) => s.id !== id));
      if (activeScriptId === id) setActiveScriptId(null);
      pushToast('Script Deleted', 'Removed script from My Scripts', 'info');
    },
    [activeScriptId, pushToast]
  );

  const loadPineScriptIntoEditor = useCallback((script: SavedPineScript) => {
    setPineCode(script.code);
    setActiveScriptId(script.id);
    setEditingPineIndicatorId(null);
    setBottomPanelOpen(true);
    setBottomPanelTab('pine_editor');
  }, []);

  const addPineIndicatorFromCode = useCallback(
    (code: string, scriptId?: string, replaceIndicatorId?: string): boolean => {
      const check = inspectPineScript(code, visibleCandles);
      if (!check.ok) {
        pushToast(
          'Pine Compile Error',
          `Line ${check.error?.line ?? 1}: ${check.error?.message ?? 'Compile failed'}`,
          'error'
        );
        return false;
      }

      const defaultInputs: Record<string, number | boolean | string> = {};
      const numericParams: Record<string, number> = {};
      for (const inp of check.meta.inputs) {
        defaultInputs[inp.id] = inp.defval;
        if (typeof inp.defval === 'number') numericParams[inp.id] = inp.defval;
      }

      const primaryColor = check.plots[0]?.color || '#2962FF';
      const secondaryColor = check.plots[1]?.color;
      const targetPane: 'main' | 'sub' = check.meta.overlay ? 'main' : 'sub';
      const displayName = check.meta.shortTitle || check.meta.title || 'Pine Script';

      const applyToList = (list: IndicatorConfig[]): IndicatorConfig[] => {
        // Update existing indicator if editing or matching scriptId
        const existingIdx = list.findIndex(
          (i) =>
            i.type === 'PINE_SCRIPT' &&
            ((replaceIndicatorId && i.id === replaceIndicatorId) ||
              (scriptId && i.scriptId === scriptId))
        );
        if (existingIdx >= 0) {
          return list.map((i, idx) =>
            idx === existingIdx
              ? {
                  ...i,
                  name: displayName,
                  pane: targetPane,
                  color: primaryColor,
                  secondaryColor,
                  params: numericParams,
                  pineCode: code,
                  pineInputs: { ...defaultInputs, ...(i.pineInputs ?? {}) },
                  pineVersion: check.meta.version,
                  scriptId: scriptId ?? i.scriptId,
                }
              : i
          );
        }
        const newInd: IndicatorConfig = {
          id: `ind-pine-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          type: 'PINE_SCRIPT',
          name: displayName,
          pane: targetPane,
          visible: true,
          color: primaryColor,
          secondaryColor,
          params: numericParams,
          pineCode: code,
          pineInputs: defaultInputs,
          pineVersion: check.meta.version,
          scriptId,
        };
        return [...list, newInd];
      };

      if (syncIndicators) {
        setIndicators(applyToList);
      } else {
        setPaneIndicators((prev) => ({
          ...prev,
          [activePaneId]: applyToList(prev[activePaneId] ?? indicators),
        }));
      }

      pushToast(
        'Pine Script Applied',
        `${displayName} (v${check.meta.version}) added to ${
          targetPane === 'main' ? 'Main Chart' : 'Sub-Pane'
        }`,
        'success'
      );
      return true;
    },
    [visibleCandles, syncIndicators, activePaneId, indicators, pushToast]
  );

  const runActiveStrategy = useCallback(() => {
    const res = runBacktest(visibleCandles, activeStrategyId, 100000, pineCode);
    setBacktestResult(res);
    setShowStrategyMarkers(true);
    setBottomPanelOpen(true);
    setBottomPanelTab('strategy_tester');
    pushToast(
      'Strategy Applied',
      `${res.strategyName}: ${res.totalTrades} trades, Net ${res.netProfit >= 0 ? '+' : ''}$${res.netProfit.toFixed(0)}`,
      res.netProfit >= 0 ? 'success' : 'warning'
    );
  }, [visibleCandles, activeStrategyId, pineCode, pushToast]);

  const applyPineScriptToChart = useCallback(() => {
    const compiled = executePineScript(pineCode, visibleCandles);
    if (!compiled.ok) {
      pushToast(
        'Pine Compile Error',
        `Line ${compiled.error?.line ?? 1}: ${compiled.error?.message ?? 'Failed to compile'}`,
        'error'
      );
      return;
    }

    if (compiled.meta.kind === 'strategy' && compiled.backtest) {
      setBacktestResult(compiled.backtest);
      setShowStrategyMarkers(true);
      // If strategy also has plot() calls, plot them on the chart too!
      if (compiled.plots.length > 0) {
        addPineIndicatorFromCode(
          pineCode,
          activeScriptId ?? `strat-${compiled.meta.title}`,
          editingPineIndicatorId ?? undefined
        );
      }
      setBottomPanelOpen(true);
      setBottomPanelTab('strategy_tester');
      pushToast(
        'Strategy Backtested',
        `${compiled.backtest.strategyName} (v${compiled.meta.version}): ${compiled.backtest.totalTrades} trades, Net ${
          compiled.backtest.netProfit >= 0 ? '+' : ''
        }$${compiled.backtest.netProfit.toFixed(0)}`,
        compiled.backtest.netProfit >= 0 ? 'success' : 'warning'
      );
      return;
    }

    addPineIndicatorFromCode(
      pineCode,
      activeScriptId ?? undefined,
      editingPineIndicatorId ?? undefined
    );
  }, [
    pineCode,
    visibleCandles,
    activeScriptId,
    editingPineIndicatorId,
    addPineIndicatorFromCode,
    pushToast,
  ]);

  const requestRange = useCallback((range: string) => {
    setRangeRequest((prev) => ({ range, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const triggerSnapshot = useCallback(() => {
    setSnapshotSeq((s) => s + 1);
  }, []);

  const value: TradingContextValue = {
    theme,
    toggleTheme,
    timezone,
    resolvedTimezone,
    setTimezone,
    favoriteTimezones,
    toggleFavoriteTimezone,
    layoutMode,
    setLayoutMode,
    panes,
    activePaneId,
    setActivePaneId,
    updateActivePane,
    symbol,
    setSymbol,
    timeframe,
    setTimeframe,
    favoriteTimeframes,
    toggleFavoriteTimeframe,
    customTimeframes,
    addCustomTimeframe,
    removeCustomTimeframe,
    chartType,
    setChartType,
    favoriteChartTypes,
    toggleFavoriteChartType,
    priceScaleMode,
    setPriceScaleMode,
    compareSymbol,
    setCompareSymbol,
    dataSource,
    loadingCandles,
    wsConnected,
    finnhubWsConnected,
    marketState,
    lastFeedTime,
    liveQuoteCount: liveQuotedSymbols.size,
    finnhubApiKey,
    setFinnhubApiKey,
    candles,
    visibleCandles,
    quotes,
    watchlist,
    addToWatchlist,
    removeFromWatchlist,
    watchlistFlags,
    toggleWatchlistFlag,
    crosshair,
    setCrosshair,
    indicators: activeIndicators,
    getIndicatorsForPane,
    addIndicator,
    removeIndicator,
    toggleIndicatorVisibility,
    updateIndicator,
    clearAllIndicators,
    applyIndicatorTemplate,
    editingIndicatorId,
    setEditingIndicatorId,
    aboutIndicator,
    setAboutIndicator,
    favoriteIndicators,
    toggleFavoriteIndicator,
    addIndicatorToEntireLayout,
    reorderIndicator,
    moveIndicatorPane,
    duplicateIndicator,
    openIndicatorSourceCode,
    openObjectTree,
    favoriteTools,
    toggleFavoriteTool,
    syncSymbol,
    setSyncSymbol,
    syncInterval,
    setSyncInterval,
    syncCrosshair,
    setSyncCrosshair,
    syncTime,
    setSyncTime,
    syncDateRange,
    setSyncDateRange,
    syncDrawings,
    setSyncDrawings,
    syncIndicators,
    setSyncIndicators,
    syncChartType,
    setSyncChartType,
    oiProfile,
    updateOiProfile,
    toggleOiProfile,
    isOiProfileEnabledForPane,
    savedLayouts,
    activeLayoutName,
    saveCurrentLayout,
    loadSavedLayout,
    deleteSavedLayout,
    journalNotes,
    addJournalNote,
    deleteJournalNote,
    goToDateModalOpen,
    setGoToDateModalOpen,
    goToDateRequest,
    requestGoToDate,
    shortcutsModalOpen,
    setShortcutsModalOpen,
    activeTool,
    setActiveTool,
    activeSticker,
    setActiveSticker,
    drawings,
    selectedDrawingId,
    setSelectedDrawingId,
    addDrawing,
    updateDrawing,
    deleteDrawing,
    clearDrawingsForSymbol,
    undoDrawing,
    redoDrawing,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    drawingColor,
    setDrawingColor,
    drawingLineWidth,
    setDrawingLineWidth,
    drawingLineStyle,
    setDrawingLineStyle,
    settings,
    updateSettings,
    resetWorkspace,
    replayActive,
    replayPickMode,
    replayPlaying,
    replayTimestamp,
    replayHoverTimestamp,
    replaySyncAllCharts,
    replaySpeed,
    replayBounds,
    startReplay,
    enterReplayPickMode,
    selectReplayTimestamp,
    setReplayHoverTimestamp,
    setReplaySyncAllCharts,
    stopReplay,
    toggleReplayPlay,
    stepReplayForward,
    stepReplayBackward,
    setReplaySpeed,
    setReplayTimestamp,
    alerts,
    addAlert,
    exportChartCsv,
    deleteAlert,
    toggleAlertActive,
    cashBalance,
    positions,
    orders,
    closedTrades,
    placeOrder,
    closePosition,
    cancelOrder,
    resetPaperAccount,
    activeStrategyId,
    setActiveStrategyId,
    pineCode,
    setPineCode,
    activeScriptId,
    setActiveScriptId,
    savedScripts,
    pineCompileResult,
    savePineScript,
    deletePineScript,
    loadPineScriptIntoEditor,
    addPineIndicatorFromCode,
    applyPineScriptToChart,
    backtestResult,
    showStrategyMarkers,
    setShowStrategyMarkers,
    runActiveStrategy,
    rightPanelOpen,
    setRightPanelOpen,
    rightPanelTab,
    setRightPanelTab,
    bottomPanelOpen,
    setBottomPanelOpen,
    bottomPanelMaximized,
    setBottomPanelMaximized,
    bottomPanelTab,
    setBottomPanelTab,
    symbolModalOpen,
    setSymbolModalOpen,
    quickSearchModalOpen,
    setQuickSearchModalOpen,
    compareModalOpen,
    setCompareModalOpen,
    indicatorsModalOpen,
    setIndicatorsModalOpen,
    alertModalOpen,
    setAlertModalOpen,
    alertPrefillPrice,
    openAlertModalAtPrice,
    settingsModalOpen,
    setSettingsModalOpen,
    rangeRequest,
    requestRange,
    snapshotSeq,
    triggerSnapshot,
    toasts,
    pushToast,
    dismissToast,
    cloudSyncStatus,
    cloudSyncError,
    lastSyncedAt,
    syncNow,
    uploadLocalToCloud,
  };

  return <TradingContext.Provider value={value}>{children}</TradingContext.Provider>;
}

export function useTrading() {
  const ctx = useContext(TradingContext);
  if (!ctx) throw new Error('useTrading must be used inside TradingProvider');
  return ctx;
}
