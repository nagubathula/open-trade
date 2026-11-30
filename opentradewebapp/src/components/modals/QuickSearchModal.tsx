'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CHART_SETTINGS,
  INDICATOR_CATALOG,
  INDICATOR_TEMPLATES,
  useTrading,
} from '@/lib/store';
import { CHART_STYLE_CATALOG } from '@/components/layout/ChartStylePicker';
import { LAYOUT_DEFINITIONS } from '@/lib/layouts';
import { getAllTimeframeEntries } from '@/lib/timeframes';
import { DrawingToolType } from '@/types/trading';
import {
  Activity,
  AlarmClock,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calendar,
  Camera,
  Check,
  Circle,
  Clock,
  Cloud,
  Code2,
  Compass,
  Download,
  Eraser,
  FastForward,
  Flag,
  Flame,
  GitCompare,
  Grid,
  Highlighter,
  Keyboard,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  LineChart,
  List,
  ListOrdered,
  Lock,
  Maximize2,
  MessageSquare,
  Minus,
  MousePointer2,
  PenTool,
  Plus,
  Radar,
  Redo2,
  RefreshCw,
  RotateCcw,
  Ruler,
  Save,
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  Smile,
  Square,
  TableProperties,
  Tag,
  Terminal,
  Trash2,
  TrendingDown,
  TrendingUp,
  Triangle,
  Undo2,
  X,
  ZoomIn,
} from 'lucide-react';

type QuickCategoryId =
  | 'all'
  | 'settings'
  | 'actions'
  | 'panels'
  | 'drawing'
  | 'indicators'
  | 'chart_types'
  | 'intervals'
  | 'layouts';

interface QuickFunctionItem {
  id: string;
  label: string;
  section: string;
  category: Exclude<QuickCategoryId, 'all'>;
  kind: 'toggle' | 'action';
  checked?: boolean;
  active?: boolean;
  shortcut?: string;
  keywords: string;
  icon: React.ReactNode;
  run: () => void;
}

const CATEGORY_TABS: { id: QuickCategoryId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'settings', label: 'Settings' },
  { id: 'actions', label: 'Actions' },
  { id: 'panels', label: 'Panels' },
  { id: 'drawing', label: 'Drawing' },
  { id: 'indicators', label: 'Indicators' },
  { id: 'chart_types', label: 'Chart Types' },
  { id: 'intervals', label: 'Intervals' },
  { id: 'layouts', label: 'Layouts' },
];

const RECENT_STORAGE_KEY = 'opentrade_quick_search_recent_v1';
const DEFAULT_RECENT_IDS = ['toggle:countdown', 'toggle:dark-theme', 'panel:screener'];

const DRAWING_TOOL_ENTRIES: {
  id: DrawingToolType;
  label: string;
  shortcut?: string;
  keywords: string;
  icon: React.ReactNode;
}[] = [
  { id: 'cursor', label: 'Cross Cursor', keywords: 'crosshair pointer cursor default', icon: <Plus className="h-4 w-4" /> },
  { id: 'dot', label: 'Dot Cursor', keywords: 'dot pointer cursor', icon: <Circle className="h-3.5 w-3.5" /> },
  { id: 'arrow_cursor', label: 'Arrow Cursor', keywords: 'arrow pointer mouse cursor', icon: <MousePointer2 className="h-4 w-4" /> },
  { id: 'eraser', label: 'Eraser', keywords: 'delete remove drawing erase', icon: <Eraser className="h-4 w-4" /> },
  { id: 'trendline', label: 'Trend Line', shortcut: 'Alt+T', keywords: 'trendline line slope support resistance', icon: <TrendingUp className="h-4 w-4" /> },
  { id: 'ray', label: 'Ray', keywords: 'ray line vector', icon: <ArrowUpRight className="h-4 w-4" /> },
  { id: 'info_line', label: 'Info Line', keywords: 'info line angle bars distance', icon: <TrendingUp className="h-4 w-4" /> },
  { id: 'extended_line', label: 'Extended Line', keywords: 'extended line infinite', icon: <Minus className="h-4 w-4 -rotate-45" /> },
  { id: 'horizontal_line', label: 'Horizontal Line', shortcut: 'Alt+H', keywords: 'horizontal line level support resistance hline', icon: <Minus className="h-4 w-4" /> },
  { id: 'horizontal_ray', label: 'Horizontal Ray', shortcut: 'Alt+J', keywords: 'horizontal ray level', icon: <Minus className="h-4 w-4" /> },
  { id: 'vertical_line', label: 'Vertical Line', shortcut: 'Alt+V', keywords: 'vertical line date time vline', icon: <Minus className="h-4 w-4 rotate-90" /> },
  { id: 'cross_line', label: 'Cross Line', shortcut: 'Alt+C', keywords: 'cross line intersection', icon: <Plus className="h-4 w-4" /> },
  { id: 'parallel_channel', label: 'Parallel Channel', keywords: 'parallel channel trend channel', icon: <SlidersHorizontal className="h-4 w-4" /> },
  { id: 'fib_retracement', label: 'Fib Retracement', shortcut: 'Alt+F', keywords: 'fibonacci retracement golden ratio 0.618 fib', icon: <SlidersHorizontal className="h-4 w-4" /> },
  { id: 'fib_extension', label: 'Trend-Based Fib Extension', keywords: 'fibonacci extension target projection fib', icon: <SlidersHorizontal className="h-4 w-4" /> },
  { id: 'pitchfork', label: 'Pitchfork', keywords: 'andrews pitchfork median line channel', icon: <TrendingUp className="h-4 w-4" /> },
  { id: 'xabcd', label: 'XABCD Pattern', keywords: 'harmonic xabcd gartley butterfly bat crab pattern', icon: <Activity className="h-4 w-4" /> },
  { id: 'head_and_shoulders', label: 'Head and Shoulders', keywords: 'head shoulders reversal pattern chart', icon: <Activity className="h-4 w-4" /> },
  { id: 'elliott_wave', label: 'Elliott Impulse Wave (12345)', keywords: 'elliott wave impulse 12345 pattern', icon: <Activity className="h-4 w-4" /> },
  { id: 'long_position', label: 'Long Position', keywords: 'long position buy risk reward rr target stop', icon: <TrendingUp className="h-4 w-4 text-tv-green" /> },
  { id: 'short_position', label: 'Short Position', keywords: 'short position sell risk reward rr target stop', icon: <TrendingDown className="h-4 w-4 text-tv-red" /> },
  { id: 'forecast', label: 'Forecast', keywords: 'forecast prediction target projection', icon: <ArrowUpRight className="h-4 w-4 text-tv-green" /> },
  { id: 'price_range', label: 'Price Range', keywords: 'price range measure percent delta', icon: <Ruler className="h-4 w-4" /> },
  { id: 'date_range', label: 'Date Range', keywords: 'date range bars time duration measure', icon: <Ruler className="h-4 w-4" /> },
  { id: 'date_price_range', label: 'Date and Price Range', keywords: 'date price range box measure', icon: <Ruler className="h-4 w-4" /> },
  { id: 'measure', label: 'Measure', keywords: 'measure ruler distance bars percent', icon: <Ruler className="h-4 w-4" /> },
  { id: 'zoom_in', label: 'Zoom In', keywords: 'zoom magnify area', icon: <ZoomIn className="h-4 w-4" /> },
  { id: 'brush', label: 'Brush', keywords: 'brush draw freehand pen', icon: <PenTool className="h-4 w-4" /> },
  { id: 'highlighter', label: 'Highlighter', keywords: 'highlighter marker draw', icon: <Highlighter className="h-4 w-4" /> },
  { id: 'arrow_line', label: 'Arrow Line', keywords: 'arrow line pointer draw', icon: <ArrowUpRight className="h-4 w-4" /> },
  { id: 'arrow_up', label: 'Arrow Mark Up', keywords: 'arrow up bullish mark', icon: <ArrowUp className="h-4 w-4 text-tv-green" /> },
  { id: 'arrow_down', label: 'Arrow Mark Down', keywords: 'arrow down bearish mark', icon: <ArrowDown className="h-4 w-4 text-tv-red" /> },
  { id: 'rectangle', label: 'Rectangle', keywords: 'rectangle box zone supply demand shape', icon: <Square className="h-4 w-4" /> },
  { id: 'ellipse', label: 'Ellipse', keywords: 'ellipse circle oval shape', icon: <Circle className="h-4 w-4" /> },
  { id: 'triangle', label: 'Triangle', keywords: 'triangle wedge shape', icon: <Triangle className="h-4 w-4" /> },
  { id: 'text', label: 'Text', keywords: 'text note annotation label', icon: <MessageSquare className="h-4 w-4" /> },
  { id: 'callout', label: 'Callout', keywords: 'callout speech bubble note annotation', icon: <MessageSquare className="h-4 w-4" /> },
  { id: 'price_label', label: 'Price Label', keywords: 'price label tag annotation', icon: <Tag className="h-4 w-4" /> },
  { id: 'flag_mark', label: 'Flag Mark', keywords: 'flag mark annotation', icon: <Flag className="h-4 w-4" /> },
  { id: 'sticker', label: 'Emoji / Sticker', keywords: 'sticker emoji icon annotation', icon: <Smile className="h-4 w-4" /> },
];

const DATE_RANGES = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '5Y', 'All'];

function highlightMatch(label: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return label;
  const tokens = q
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) return label;
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = label.split(regex);
  return parts.map((part, idx) =>
    tokens.some((t) => t.toLowerCase() === part.toLowerCase()) ? (
      <span key={idx} className="font-semibold text-[#2962FF]">
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function scoreItem(item: QuickFunctionItem, tokens: string[]): number {
  const labelLower = item.label.toLowerCase();
  const hay = `${labelLower} ${item.section.toLowerCase()} ${item.keywords.toLowerCase()} ${
    item.shortcut?.toLowerCase() || ''
  }`;
  for (const tok of tokens) {
    if (!hay.includes(tok)) return -1;
  }
  const full = tokens.join(' ');
  if (labelLower === full) return 1000;
  if (labelLower.startsWith(full)) return 800;
  if (labelLower.includes(full)) return 600;
  let score = 200;
  for (const tok of tokens) {
    if (labelLower.startsWith(tok)) score += 120;
    else if (labelLower.includes(tok)) score += 70;
    else score += 20;
  }
  return score;
}

export function QuickSearchModal({ onToggleZen }: { onToggleZen: () => void }) {
  const {
    quickSearchModalOpen,
    setQuickSearchModalOpen,
    theme,
    toggleTheme,
    settings,
    updateSettings,
    priceScaleMode,
    setPriceScaleMode,
    symbol,
    timeframe,
    setTimeframe,
    customTimeframes,
    chartType,
    setChartType,
    layoutMode,
    setLayoutMode,
    activeTool,
    setActiveTool,
    addIndicator,
    applyIndicatorTemplate,
    clearAllIndicators,
    clearDrawingsForSymbol,
    undoDrawing,
    redoDrawing,
    canUndo,
    canRedo,
    oiProfile,
    toggleOiProfile,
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
    replayActive,
    startReplay,
    enterReplayPickMode,
    stopReplay,
    showStrategyMarkers,
    setShowStrategyMarkers,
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
    setSymbolModalOpen,
    setCompareModalOpen,
    setIndicatorsModalOpen,
    openAlertModalAtPrice,
    setSettingsModalOpen,
    setGoToDateModalOpen,
    setShortcutsModalOpen,
    requestRange,
    triggerSnapshot,
    exportChartCsv,
    resetWorkspace,
    syncNow,
    pushToast,
  } = useTrading();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<QuickCategoryId>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(DEFAULT_RECENT_IDS);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecentIds(parsed.filter((x): x is string => typeof x === 'string').slice(0, 12));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const recordRecent = (id: string) => {
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 8);
      try {
        window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const openRightTab = (tab: typeof rightPanelTab) => {
    setRightPanelTab(tab);
    setRightPanelOpen(true);
  };

  const openBottomTab = (tab: typeof bottomPanelTab) => {
    setBottomPanelTab(tab);
    setBottomPanelOpen(true);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Complete catalog of ALL tools, functions, toggles, panels, indicators, chart types, timeframes & layouts
  const allItems: QuickFunctionItem[] = useMemo(() => {
    const items: QuickFunctionItem[] = [];

    // 1. SETTINGS & TOGGLES (live checkboxes)
    items.push(
      {
        id: 'toggle:countdown',
        label: 'Countdown to bar close',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.showCountdown !== false,
        keywords: 'countdown bar close candle timer remaining clock',
        icon: <Clock className="h-4 w-4" />,
        run: () => updateSettings({ showCountdown: !(settings.showCountdown !== false) }),
      },
      {
        id: 'toggle:dark-theme',
        label: 'Dark theme',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: theme === 'dark',
        keywords: 'dark light theme color mode appearance night',
        icon: <Settings className="h-4 w-4" />,
        run: () => toggleTheme(),
      },
      {
        id: 'toggle:grid',
        label: 'Grid lines',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.showGrid,
        keywords: 'grid lines background canvas vertical horizontal',
        icon: <Grid className="h-4 w-4" />,
        run: () => updateSettings({ showGrid: !settings.showGrid }),
      },
      {
        id: 'toggle:watermark',
        label: 'Symbol watermark',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.showWatermark,
        keywords: 'watermark background symbol name canvas',
        icon: <Layers className="h-4 w-4" />,
        run: () => updateSettings({ showWatermark: !settings.showWatermark }),
      },
      {
        id: 'toggle:crosshair',
        label: 'Crosshair lines',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.showCrosshair,
        keywords: 'crosshair lines cursor guide',
        icon: <Plus className="h-4 w-4" />,
        run: () => updateSettings({ showCrosshair: !settings.showCrosshair }),
      },
      {
        id: 'toggle:ohlc',
        label: 'OHLC values',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.showOHLC,
        keywords: 'ohlc status line legend open high low close',
        icon: <BarChart3 className="h-4 w-4" />,
        run: () => updateSettings({ showOHLC: !settings.showOHLC }),
      },
      {
        id: 'toggle:volume',
        label: 'Show volume histogram',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.showVolume,
        keywords: 'volume histogram bars show hide',
        icon: <BarChart3 className="h-4 w-4" />,
        run: () => updateSettings({ showVolume: !settings.showVolume }),
      },
      {
        id: 'toggle:buy-sell-buttons',
        label: 'Buy / Sell buttons',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.showBuySellButtons,
        keywords: 'buy sell instant order placement trading buttons bid ask',
        icon: <ArrowLeftRight className="h-4 w-4" />,
        run: () => updateSettings({ showBuySellButtons: !settings.showBuySellButtons }),
      },
      {
        id: 'toggle:positions-on-chart',
        label: 'Positions & orders on chart',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.showPositionsOnChart,
        keywords: 'positions orders lines trading show on chart',
        icon: <ArrowLeftRight className="h-4 w-4" />,
        run: () => updateSettings({ showPositionsOnChart: !settings.showPositionsOnChart }),
      },
      {
        id: 'toggle:alerts-on-chart',
        label: 'Alert lines on chart',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.showAlertsOnChart,
        keywords: 'alerts lines show on chart price',
        icon: <AlarmClock className="h-4 w-4" />,
        run: () => updateSettings({ showAlertsOnChart: !settings.showAlertsOnChart }),
      },
      {
        id: 'toggle:magnet',
        label: 'Magnet mode',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.magnetMode,
        keywords: 'magnet snap ohlc wick drawing weak strong',
        icon: <Compass className="h-4 w-4" />,
        run: () => updateSettings({ magnetMode: !settings.magnetMode }),
      },
      {
        id: 'toggle:stay-drawing',
        label: 'Stay in drawing mode',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.stayInDrawingMode,
        keywords: 'stay drawing mode continuous keep tool selected',
        icon: <PenTool className="h-4 w-4" />,
        run: () => updateSettings({ stayInDrawingMode: !settings.stayInDrawingMode }),
      },
      {
        id: 'toggle:lock-drawings',
        label: 'Lock all drawing tools',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.lockAllDrawings,
        keywords: 'lock drawings freeze prevent move',
        icon: <Lock className="h-4 w-4" />,
        run: () => updateSettings({ lockAllDrawings: !settings.lockAllDrawings }),
      },
      {
        id: 'toggle:hide-drawings',
        label: 'Hide all drawings',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: settings.hideAllDrawings,
        keywords: 'hide show drawings visibility toggle eye',
        icon: <Layers className="h-4 w-4" />,
        run: () => updateSettings({ hideAllDrawings: !settings.hideAllDrawings }),
      },
      {
        id: 'toggle:hide-indicators',
        label: 'Hide all indicators',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: Boolean(settings.hideAllIndicators),
        keywords: 'hide show indicators visibility fx eye',
        icon: <Activity className="h-4 w-4" />,
        run: () => updateSettings({ hideAllIndicators: !settings.hideAllIndicators }),
      },
      {
        id: 'toggle:log-scale',
        label: 'Logarithmic price scale',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: priceScaleMode === 'log',
        keywords: 'logarithmic log scale price axis',
        icon: <LineChart className="h-4 w-4" />,
        run: () => setPriceScaleMode(priceScaleMode === 'log' ? 'normal' : 'log'),
      },
      {
        id: 'toggle:percent-scale',
        label: 'Percentage price scale',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: priceScaleMode === 'percentage',
        keywords: 'percentage % scale price axis relative',
        icon: <LineChart className="h-4 w-4" />,
        run: () =>
          setPriceScaleMode(priceScaleMode === 'percentage' ? 'normal' : 'percentage'),
      },
      {
        id: 'toggle:oi-profile',
        label: 'OI Profile overlay',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: oiProfile.enabled,
        shortcut: 'Alt+I',
        keywords: 'open interest oi profile options call put resistance support overlay',
        icon: <BarChart3 className="h-4 w-4" />,
        run: () => toggleOiProfile(),
      },
      {
        id: 'toggle:strategy-markers',
        label: 'Strategy markers on chart',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: showStrategyMarkers,
        keywords: 'strategy backtest markers buy sell arrows',
        icon: <Activity className="h-4 w-4" />,
        run: () => setShowStrategyMarkers(!showStrategyMarkers),
      },
      {
        id: 'toggle:sync-symbol',
        label: 'Sync symbol across layout',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: syncSymbol,
        keywords: 'sync symbol multi chart layout',
        icon: <LayoutGrid className="h-4 w-4" />,
        run: () => setSyncSymbol(!syncSymbol),
      },
      {
        id: 'toggle:sync-interval',
        label: 'Sync interval across layout',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: syncInterval,
        keywords: 'sync interval timeframe multi chart layout',
        icon: <Clock className="h-4 w-4" />,
        run: () => setSyncInterval(!syncInterval),
      },
      {
        id: 'toggle:sync-crosshair',
        label: 'Sync crosshair across layout',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: syncCrosshair,
        keywords: 'sync crosshair multi chart layout',
        icon: <Plus className="h-4 w-4" />,
        run: () => setSyncCrosshair(!syncCrosshair),
      },
      {
        id: 'toggle:sync-time',
        label: 'Sync time across layout',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: syncTime,
        keywords: 'sync time scroll multi chart layout',
        icon: <Clock className="h-4 w-4" />,
        run: () => setSyncTime(!syncTime),
      },
      {
        id: 'toggle:sync-date-range',
        label: 'Sync date range across layout',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: syncDateRange,
        keywords: 'sync date range zoom multi chart layout',
        icon: <Calendar className="h-4 w-4" />,
        run: () => setSyncDateRange(!syncDateRange),
      },
      {
        id: 'toggle:sync-drawings',
        label: 'Sync drawings across layout',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: syncDrawings,
        keywords: 'sync drawings global multi chart layout',
        icon: <PenTool className="h-4 w-4" />,
        run: () => setSyncDrawings(!syncDrawings),
      },
      {
        id: 'toggle:sync-indicators',
        label: 'Sync indicators across layout',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: syncIndicators,
        keywords: 'sync indicators multi chart layout',
        icon: <Activity className="h-4 w-4" />,
        run: () => setSyncIndicators(!syncIndicators),
      },
      {
        id: 'toggle:sync-chart-type',
        label: 'Sync chart type across layout',
        section: 'Settings & Toggles',
        category: 'settings',
        kind: 'toggle',
        checked: syncChartType,
        keywords: 'sync chart style candles type multi chart layout',
        icon: <BarChart3 className="h-4 w-4" />,
        run: () => setSyncChartType(!syncChartType),
      }
    );

    // 2. PANELS & WINDOWS
    items.push(
      {
        id: 'panel:screener',
        label: 'Open Screener',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: bottomPanelOpen && bottomPanelTab === 'screener',
        keywords: 'screener stocks crypto etf india scanner filter market',
        icon: <Radar className="h-4 w-4" />,
        run: () => openBottomTab('screener'),
      },
      {
        id: 'panel:heatmap',
        label: 'Open Market Heatmap',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: bottomPanelOpen && bottomPanelTab === 'heatmap',
        keywords: 'heatmap treemap sectors stocks crypto performance',
        icon: <LayoutGrid className="h-4 w-4" />,
        run: () => openBottomTab('heatmap'),
      },
      {
        id: 'panel:pine-editor',
        label: 'Open Pine Editor',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: bottomPanelOpen && bottomPanelTab === 'pine_editor',
        keywords: 'pine script editor code custom indicator strategy v5 v6',
        icon: <Code2 className="h-4 w-4" />,
        run: () => openBottomTab('pine_editor'),
      },
      {
        id: 'panel:strategy-tester',
        label: 'Open Strategy Tester',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: bottomPanelOpen && bottomPanelTab === 'strategy_tester',
        keywords: 'strategy tester backtest performance equity curve trades',
        icon: <Activity className="h-4 w-4" />,
        run: () => openBottomTab('strategy_tester'),
      },
      {
        id: 'panel:trading-panel',
        label: 'Open Trading Panel (Paper Trading)',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: bottomPanelOpen && bottomPanelTab === 'trading_panel',
        keywords: 'trading panel broker paper positions orders history pnl',
        icon: <Terminal className="h-4 w-4" />,
        run: () => openBottomTab('trading_panel'),
      },
      {
        id: 'panel:toggle-bottom',
        label: bottomPanelOpen ? 'Close Bottom Panel' : 'Open Bottom Panel',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        keywords: 'toggle bottom dock panel hide show',
        icon: <Terminal className="h-4 w-4" />,
        run: () => setBottomPanelOpen(!bottomPanelOpen),
      },
      {
        id: 'panel:maximize-bottom',
        label: bottomPanelMaximized ? 'Restore Bottom Panel Size' : 'Maximize Bottom Panel',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        keywords: 'maximize expand restore bottom panel',
        icon: <Maximize2 className="h-4 w-4" />,
        run: () => {
          setBottomPanelOpen(true);
          setBottomPanelMaximized(!bottomPanelMaximized);
        },
      },
      {
        id: 'panel:watchlist',
        label: 'Open Watchlist, Details & News',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: rightPanelOpen && rightPanelTab === 'watchlist',
        keywords: 'watchlist details news technicals gauge symbols sidebar',
        icon: <List className="h-4 w-4" />,
        run: () => openRightTab('watchlist'),
      },
      {
        id: 'panel:options',
        label: 'Open Options Chain & Strategy Builder',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        shortcut: 'Alt+O',
        active: rightPanelOpen && rightPanelTab === 'options',
        keywords: 'options chain calls puts greeks iv payoff strategy builder',
        icon: <SlidersHorizontal className="h-4 w-4" />,
        run: () => openRightTab('options'),
      },
      {
        id: 'panel:alerts',
        label: 'Open Alerts Panel',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: rightPanelOpen && rightPanelTab === 'alerts',
        keywords: 'alerts manage notifications triggers log',
        icon: <AlarmClock className="h-4 w-4" />,
        run: () => openRightTab('alerts'),
      },
      {
        id: 'panel:data-window',
        label: 'Open Data Window',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: rightPanelOpen && rightPanelTab === 'data_window',
        keywords: 'data window ohlcv values indicator values crosshair',
        icon: <TableProperties className="h-4 w-4" />,
        run: () => openRightTab('data_window'),
      },
      {
        id: 'panel:hotlists',
        label: 'Open Hotlists',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: rightPanelOpen && rightPanelTab === 'hotlists',
        keywords: 'hotlists top gainers losers most active movers',
        icon: <Flame className="h-4 w-4" />,
        run: () => openRightTab('hotlists'),
      },
      {
        id: 'panel:calendar',
        label: 'Open Economic Calendar',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: rightPanelOpen && rightPanelTab === 'calendar',
        keywords: 'economic calendar macro events cpi fomc earnings gdp',
        icon: <Calendar className="h-4 w-4" />,
        run: () => openRightTab('calendar'),
      },
      {
        id: 'panel:dom',
        label: 'Open Depth of Market (DOM / Order Book)',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: rightPanelOpen && rightPanelTab === 'dom',
        keywords: 'dom depth of market order book ladder bids asks',
        icon: <ListOrdered className="h-4 w-4" />,
        run: () => openRightTab('dom'),
      },
      {
        id: 'panel:order-panel',
        label: 'Open Order Panel',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: rightPanelOpen && rightPanelTab === 'order_panel',
        keywords: 'order panel buy sell limit market stop loss take profit',
        icon: <ArrowLeftRight className="h-4 w-4" />,
        run: () => openRightTab('order_panel'),
      },
      {
        id: 'panel:journal',
        label: 'Open Ideas & Trading Journal',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: rightPanelOpen && rightPanelTab === 'journal',
        keywords: 'journal notes ideas trade log diary',
        icon: <BookOpen className="h-4 w-4" />,
        run: () => openRightTab('journal'),
      },
      {
        id: 'panel:object-tree',
        label: 'Open Object Tree',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        active: rightPanelOpen && rightPanelTab === 'object_tree',
        keywords: 'object tree drawings layers indicators manage',
        icon: <Layers className="h-4 w-4" />,
        run: () => openRightTab('object_tree'),
      },
      {
        id: 'panel:toggle-right',
        label: rightPanelOpen ? 'Hide Right Sidebar' : 'Show Right Sidebar',
        section: 'Panels & Windows',
        category: 'panels',
        kind: 'action',
        keywords: 'toggle right sidebar panel hide show',
        icon: <List className="h-4 w-4" />,
        run: () => setRightPanelOpen(!rightPanelOpen),
      }
    );

    // 3. CHART ACTIONS & COMMANDS
    items.push(
      {
        id: 'action:symbol-search',
        label: 'Symbol Search',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'symbol search ticker change market stock crypto forex gold',
        icon: <Search className="h-4 w-4" />,
        run: () => setSymbolModalOpen(true),
      },
      {
        id: 'action:compare-symbol',
        label: 'Compare or Add Symbol',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'compare overlay symbol correlation benchmark',
        icon: <GitCompare className="h-4 w-4" />,
        run: () => setCompareModalOpen(true),
      },
      {
        id: 'action:indicators-modal',
        label: 'Indicators, Metrics & Strategies',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        shortcut: '/',
        keywords: 'indicators metrics strategies technicals fx add',
        icon: <Activity className="h-4 w-4" />,
        run: () => setIndicatorsModalOpen(true),
      },
      {
        id: 'action:create-alert',
        label: 'Create Price Alert',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        shortcut: 'Alt+A',
        keywords: 'alert alarm notification crossing price trigger',
        icon: <AlarmClock className="h-4 w-4" />,
        run: () => openAlertModalAtPrice(),
      },
      {
        id: 'action:replay-toggle',
        label: replayActive ? 'Exit Bar Replay' : 'Start Bar Replay',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        active: replayActive,
        keywords: 'bar replay backtest playback rewind simulation',
        icon: <FastForward className="h-4 w-4" />,
        run: () => (replayActive ? stopReplay() : startReplay()),
      },
      {
        id: 'action:replay-pick',
        label: 'Bar Replay: Select Starting Bar on Chart',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'bar replay pick bar scissors select date start',
        icon: <FastForward className="h-4 w-4" />,
        run: () => enterReplayPickMode(),
      },
      {
        id: 'action:go-to-date',
        label: 'Go to Date...',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        shortcut: 'Alt+G',
        keywords: 'go to date jump timestamp history calendar',
        icon: <Calendar className="h-4 w-4" />,
        run: () => setGoToDateModalOpen(true),
      },
      {
        id: 'action:chart-settings',
        label: 'Chart Settings',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'settings preferences colors timezone canvas status trading feed',
        icon: <Settings className="h-4 w-4" />,
        run: () => setSettingsModalOpen(true),
      },
      {
        id: 'action:snapshot',
        label: 'Take a Snapshot (Download PNG)',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'snapshot screenshot camera image png capture',
        icon: <Camera className="h-4 w-4" />,
        run: () => triggerSnapshot(),
      },
      {
        id: 'action:export-csv',
        label: 'Export Chart Data (CSV)',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'export csv download ohlcv candles data',
        icon: <Download className="h-4 w-4" />,
        run: () => exportChartCsv(),
      },
      {
        id: 'action:share-link',
        label: 'Copy Chart Link / Publish Idea',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'publish share link copy url idea',
        icon: <Share2 className="h-4 w-4" />,
        run: () => {
          navigator.clipboard?.writeText(window.location.href).catch(() => {});
          pushToast('Idea Shared', `Copied ${symbol} ${timeframe} chart link`, 'success');
        },
      },
      {
        id: 'action:fullscreen',
        label: 'Fullscreen Mode',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'fullscreen maximize screen',
        icon: <Maximize2 className="h-4 w-4" />,
        run: () => toggleFullscreen(),
      },
      {
        id: 'action:zen-mode',
        label: 'Toggle Zen Mode (Distraction-Free Chart)',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        shortcut: 'Shift+F',
        keywords: 'zen mode distraction free clean hide toolbars',
        icon: <Maximize2 className="h-4 w-4" />,
        run: () => onToggleZen(),
      },
      {
        id: 'action:undo',
        label: 'Undo Drawing',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        shortcut: '⌘Z',
        keywords: 'undo drawing revert step back',
        icon: <Undo2 className="h-4 w-4" />,
        run: () => {
          if (canUndo) undoDrawing();
          else pushToast('Undo', 'Nothing to undo', 'info');
        },
      },
      {
        id: 'action:redo',
        label: 'Redo Drawing',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        shortcut: '⌘⇧Z',
        keywords: 'redo drawing forward',
        icon: <Redo2 className="h-4 w-4" />,
        run: () => {
          if (canRedo) redoDrawing();
          else pushToast('Redo', 'Nothing to redo', 'info');
        },
      },
      {
        id: 'action:remove-drawings',
        label: `Remove All Drawings (${symbol})`,
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'remove clear delete all drawings trash',
        icon: <Trash2 className="h-4 w-4 text-tv-red" />,
        run: () => clearDrawingsForSymbol(symbol),
      },
      {
        id: 'action:remove-indicators',
        label: 'Remove All Indicators',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'remove clear delete all indicators trash',
        icon: <Trash2 className="h-4 w-4 text-tv-red" />,
        run: () => clearAllIndicators(),
      },
      {
        id: 'action:reset-settings',
        label: 'Reset Chart Settings to Default',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'reset settings defaults restore',
        icon: <RotateCcw className="h-4 w-4" />,
        run: () => {
          updateSettings(DEFAULT_CHART_SETTINGS);
          pushToast('Settings Reset', 'Chart settings restored to defaults', 'info');
        },
      },
      {
        id: 'action:reset-scale',
        label: 'Auto / Normal Price Scale',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'reset auto normal price scale axis fit',
        icon: <RefreshCw className="h-4 w-4" />,
        run: () => setPriceScaleMode('normal'),
      },
      {
        id: 'action:cloud-sync',
        label: 'Sync Workspace to Cloud Now',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'cloud sync save supabase workspace backup',
        icon: <Cloud className="h-4 w-4" />,
        run: () => {
          syncNow().catch(() => {});
        },
      },
      {
        id: 'action:shortcuts',
        label: 'Keyboard Shortcuts',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        shortcut: '?',
        keywords: 'keyboard shortcuts hotkeys help keys',
        icon: <Keyboard className="h-4 w-4" />,
        run: () => setShortcutsModalOpen(true),
      },
      {
        id: 'action:reset-workspace',
        label: 'Reset Entire Workspace',
        section: 'Chart Actions',
        category: 'actions',
        kind: 'action',
        keywords: 'reset workspace factory clear everything',
        icon: <RotateCcw className="h-4 w-4 text-tv-red" />,
        run: () => resetWorkspace(),
      }
    );

    // Date Ranges
    for (const rng of DATE_RANGES) {
      items.push({
        id: `range:${rng}`,
        label: `Date Range: ${rng}`,
        section: 'Date Ranges',
        category: 'actions',
        kind: 'action',
        keywords: `date range zoom period ${rng.toLowerCase()}`,
        icon: <Calendar className="h-4 w-4" />,
        run: () => requestRange(rng),
      });
    }

    // 4. ALL DRAWING TOOLS
    for (const tool of DRAWING_TOOL_ENTRIES) {
      items.push({
        id: `tool:${tool.id}`,
        label: tool.label,
        section: 'Drawing Tools',
        category: 'drawing',
        kind: 'action',
        active: activeTool === tool.id,
        shortcut: tool.shortcut,
        keywords: `draw drawing tool ${tool.keywords}`,
        icon: tool.icon,
        run: () => setActiveTool(tool.id),
      });
    }

    // 5. ALL INDICATORS & TEMPLATES
    for (const ind of INDICATOR_CATALOG) {
      items.push({
        id: `indicator:${ind.type}`,
        label: `${ind.title} (${ind.shortName})`,
        section: 'Indicators',
        category: 'indicators',
        kind: 'action',
        keywords: `indicator study add ${ind.type.toLowerCase()} ${ind.shortName.toLowerCase()} ${ind.category.toLowerCase()} ${ind.description.toLowerCase()}`,
        icon: <Activity className="h-4 w-4 text-tv-blue" />,
        run: () => addIndicator(ind.type),
      });
    }

    for (const tpl of INDICATOR_TEMPLATES) {
      items.push({
        id: `template:${tpl.id}`,
        label: `Indicator Template: ${tpl.name}`,
        section: 'Indicator Templates',
        category: 'indicators',
        kind: 'action',
        keywords: `template preset indicators ${tpl.name.toLowerCase()} ${tpl.description.toLowerCase()}`,
        icon: <LayoutTemplate className="h-4 w-4 text-tv-blue" />,
        run: () => applyIndicatorTemplate(tpl.id),
      });
    }

    // 6. ALL 21 CHART STYLES
    for (const style of CHART_STYLE_CATALOG) {
      items.push({
        id: `chart-type:${style.id}`,
        label: `Chart Style: ${style.label}`,
        section: 'Chart Styles',
        category: 'chart_types',
        kind: 'action',
        active: chartType === style.id,
        keywords: `chart style type ${style.label.toLowerCase()} ${style.id.replace(/_/g, ' ')}`,
        icon: style.icon,
        run: () => setChartType(style.id),
      });
    }

    // 7. ALL TIMEFRAMES
    for (const tf of getAllTimeframeEntries(customTimeframes)) {
      items.push({
        id: `tf:${tf.value}`,
        label: `Timeframe: ${tf.label} (${tf.value})`,
        section: 'Timeframes',
        category: 'intervals',
        kind: 'action',
        active: timeframe === tf.value,
        keywords: `interval timeframe tf period ${tf.value.toLowerCase()} ${tf.label.toLowerCase()} ${tf.group.toLowerCase()}`,
        icon: <Clock className="h-4 w-4" />,
        run: () => setTimeframe(tf.value),
      });
    }

    // 8. ALL MULTI-CHART LAYOUTS
    for (const lay of LAYOUT_DEFINITIONS) {
      items.push({
        id: `layout:${lay.id}`,
        label: `Layout: ${lay.label}`,
        section: 'Multi-Chart Layouts',
        category: 'layouts',
        kind: 'action',
        active: layoutMode === lay.id,
        keywords: `layout multi chart split grid panes ${lay.label.toLowerCase()} ${lay.count} charts`,
        icon: <Save className="h-4 w-4" />,
        run: () => setLayoutMode(lay.id),
      });
    }

    return items;
  }, [
    settings,
    theme,
    priceScaleMode,
    oiProfile.enabled,
    showStrategyMarkers,
    syncSymbol,
    syncInterval,
    syncCrosshair,
    syncTime,
    syncDateRange,
    syncDrawings,
    syncIndicators,
    syncChartType,
    bottomPanelOpen,
    bottomPanelTab,
    bottomPanelMaximized,
    rightPanelOpen,
    rightPanelTab,
    replayActive,
    canUndo,
    canRedo,
    symbol,
    timeframe,
    customTimeframes,
    chartType,
    layoutMode,
    activeTool,
    updateSettings,
    toggleTheme,
    setPriceScaleMode,
    toggleOiProfile,
    setShowStrategyMarkers,
    setSyncSymbol,
    setSyncInterval,
    setSyncCrosshair,
    setSyncTime,
    setSyncDateRange,
    setSyncDrawings,
    setSyncIndicators,
    setSyncChartType,
    setBottomPanelOpen,
    setBottomPanelMaximized,
    setRightPanelOpen,
    setSymbolModalOpen,
    setCompareModalOpen,
    setIndicatorsModalOpen,
    openAlertModalAtPrice,
    startReplay,
    enterReplayPickMode,
    stopReplay,
    setGoToDateModalOpen,
    setSettingsModalOpen,
    triggerSnapshot,
    exportChartCsv,
    pushToast,
    onToggleZen,
    undoDrawing,
    redoDrawing,
    clearDrawingsForSymbol,
    clearAllIndicators,
    syncNow,
    setShortcutsModalOpen,
    resetWorkspace,
    requestRange,
    setActiveTool,
    addIndicator,
    applyIndicatorTemplate,
    setChartType,
    setTimeframe,
    setLayoutMode,
  ]);

  const itemById = useMemo(() => {
    const map = new Map<string, QuickFunctionItem>();
    for (const it of allItems) map.set(it.id, it);
    return map;
  }, [allItems]);

  // Build grouped display sections
  const sections: { title: string; items: QuickFunctionItem[] }[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);

    if (tokens.length > 0) {
      const scored = allItems
        .filter((it) => category === 'all' || it.category === category)
        .map((it) => ({ item: it, score: scoreItem(it, tokens) }))
        .filter((entry) => entry.score >= 0)
        .sort((a, b) => b.score - a.score);

      if (scored.length === 0) return [];
      return [{ title: `MATCHING FUNCTIONS (${scored.length})`, items: scored.map((s) => s.item) }];
    }

    const result: { title: string; items: QuickFunctionItem[] }[] = [];

    // Show RECENT SEARCH on top (exact TradingView UX)
    if (category === 'all') {
      const recents = recentIds
        .map((id) => itemById.get(id))
        .filter((it): it is QuickFunctionItem => Boolean(it));
      if (recents.length > 0) {
        result.push({ title: 'RECENT SEARCH', items: recents });
      }
    }

    const grouped = new Map<string, QuickFunctionItem[]>();
    for (const it of allItems) {
      if (category !== 'all' && it.category !== category) continue;
      const list = grouped.get(it.section) || [];
      list.push(it);
      grouped.set(it.section, list);
    }
    for (const [secTitle, secItems] of Array.from(grouped.entries())) {
      result.push({ title: secTitle.toUpperCase(), items: secItems });
    }
    return result;
  }, [allItems, category, itemById, query, recentIds]);

  const flatItems = useMemo(() => sections.flatMap((s) => s.items), [sections]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, category, quickSearchModalOpen]);

  useEffect(() => {
    if (!quickSearchModalOpen) return;
    const el = itemRefs.current[selectedIndex];
    el?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, quickSearchModalOpen]);

  const close = () => {
    setQuickSearchModalOpen(false);
    setQuery('');
    setCategory('all');
  };

  const executeItem = (item: QuickFunctionItem) => {
    recordRecent(item.id);
    item.run();
    if (item.kind === 'action') {
      close();
    }
  };

  if (!quickSearchModalOpen) return null;

  let runningIndex = -1;

  return (
    <div
      onClick={close}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 pt-[8vh] backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tv-popover flex max-h-[80vh] w-[94vw] max-w-[560px] flex-col overflow-hidden rounded-xl border border-tv-border shadow-2xl"
      >
        {/* Header (Exact TradingView: "Search tool or function") */}
        <div className="flex items-center justify-between border-b border-tv-border px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h2 className="text-[17px] font-semibold tracking-tight text-tv-text">
              Search tool or function
            </h2>
            <span className="rounded bg-tv-surface2 px-1.5 py-0.5 text-[10px] font-medium text-tv-muted">
              {allItems.length}
            </span>
          </div>
          <button
            onClick={close}
            title="Close (Esc)"
            className="rounded p-1 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search Input */}
        <div className="flex items-center gap-2.5 border-b border-tv-border px-5 py-3">
          <Search className="h-4 w-4 shrink-0 text-tv-muted" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                close();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(flatItems.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && flatItems[selectedIndex]) {
                e.preventDefault();
                executeItem(flatItems[selectedIndex]);
              }
            }}
            placeholder="Search tools, settings, indicators, panels, layouts..."
            className="w-full bg-transparent text-[14px] text-tv-text outline-none placeholder:text-tv-muted"
          />
          {query && (
            <button
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="shrink-0 rounded px-2 py-0.5 text-xs font-medium text-tv-muted hover:bg-tv-hover hover:text-tv-text"
            >
              Clear
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-tv-border px-4 py-2 [scrollbar-width:none]">
          {CATEGORY_TABS.map((tab) => {
            const isActive = category === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setCategory(tab.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                  isActive
                    ? 'bg-tv-text text-tv-bg'
                    : 'bg-tv-surface2 text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Results List */}
        <div className="min-h-[300px] flex-1 overflow-y-auto py-1.5">
          {flatItems.length === 0 ? (
            <div className="py-14 text-center text-xs text-tv-muted">
              No tools or functions match &quot;{query}&quot;
            </div>
          ) : (
            sections.map((section) => (
              <div key={section.title} className="mb-1.5">
                <div className="px-5 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wider text-tv-muted">
                  {section.title}
                </div>
                {section.items.map((item) => {
                  runningIndex += 1;
                  const idx = runningIndex;
                  const isSelected = idx === selectedIndex;
                  return (
                    <button
                      key={`${section.title}-${item.id}`}
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => executeItem(item)}
                      className={`flex w-full items-center justify-between gap-3 px-5 py-2 text-left text-[13.5px] transition-colors ${
                        isSelected ? 'bg-tv-hover text-tv-text' : 'text-tv-text/90 hover:bg-tv-hover/60'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {item.kind === 'toggle' ? (
                          <span
                            className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                              item.checked
                                ? 'border-tv-text bg-tv-text text-tv-bg'
                                : 'border-tv-muted/60 bg-transparent'
                            }`}
                          >
                            {item.checked && <Check className="h-3.5 w-3.5 stroke-[2.75]" />}
                          </span>
                        ) : (
                          <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center text-tv-muted">
                            {item.icon}
                          </span>
                        )}
                        <span className="truncate">{highlightMatch(item.label, query)}</span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {item.active && (
                          <span className="rounded bg-tv-blue/15 px-1.5 py-0.5 text-[10px] font-semibold text-tv-blue">
                            Active
                          </span>
                        )}
                        {item.shortcut && (
                          <kbd className="rounded border border-tv-border bg-tv-surface2 px-1.5 py-0.5 font-mono text-[10px] text-tv-muted">
                            {item.shortcut}
                          </kbd>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
