'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTrading } from '@/lib/store';
import { DrawingToolType } from '@/types/trading';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Circle,
  Eraser,
  Flag,
  GripVertical,
  Highlighter,
  Link2,
  Lock,
  MessageSquare,
  Minus,
  MousePointer2,
  Plus,
  Ruler,
  Square,
  Star,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  Triangle,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface ToolOption {
  id: DrawingToolType;
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
}

interface ToolGroup {
  id: string;
  title: string;
  items: ToolOption[];
}

const STICKER_EMOJIS = [
  '🚀', '🔥', '⚡', '🎯', '⚠️',
  '✅', '❌', '📈', '📉', '💰',
  '💎', '🐂', '🐻', '⬆️', '⬇️',
  '⭐', '🔔', '🏁', '📌', '💡',
];

/* Crisp TradingView-style left sidebar SVG icons matching screenshot 1-to-1 */
const TvIcons = {
  crosshair: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.35">
      <path d="M10 2.5v4.5M10 13v4.5M2.5 10H7M13 10h4.5" strokeLinecap="round" />
    </svg>
  ),
  dot: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="currentColor">
      <circle cx="10" cy="10" r="2.2" />
    </svg>
  ),
  trendline: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.35">
      <circle cx="5.2" cy="10" r="1.8" />
      <path d="M7 10h9.5" strokeLinecap="round" />
    </svg>
  ),
  fib: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M3 5.5h11M3 10h14M6 14.5h11" strokeLinecap="round" />
      <circle cx="15.5" cy="5.5" r="1.4" />
      <circle cx="4.5" cy="14.5" r="1.4" />
    </svg>
  ),
  patterns: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.25">
      <path d="M4 14.5L7.5 6.5L11.5 12L15.5 5.5L16.5 13.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="4" cy="14.5" r="1.3" fill="var(--tv-bg)" />
      <circle cx="7.5" cy="6.5" r="1.3" fill="var(--tv-bg)" />
      <circle cx="11.5" cy="12" r="1.3" fill="var(--tv-bg)" />
      <circle cx="15.5" cy="5.5" r="1.3" fill="var(--tv-bg)" />
      <circle cx="16.5" cy="13.5" r="1.3" fill="var(--tv-bg)" />
    </svg>
  ),
  projection: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M4.5 5h8M10 5v10M7 15h8.5" strokeLinecap="round" />
      <circle cx="14.2" cy="5" r="1.4" />
      <circle cx="5.2" cy="15" r="1.4" />
    </svg>
  ),
  brush: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M15.8 4.2l-5.6 5.6c-1.8.4-3.3 1.7-3.9 3.4-.3.9-.9 1.6-1.8 1.9 1.8.8 4.4.4 5.9-1.1 1.1-1.1 1.5-2.5 1.3-3.7l4.8-4.8a1 1 0 0 0-.7-1.3z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  textT: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M5 4.5h10M10 4.5v11M7.5 15.5h5M5 4.5v1.6M15 4.5v1.6" strokeLinecap="round" />
    </svg>
  ),
  smiley: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.3">
      <circle cx="10" cy="10" r="6.8" />
      <circle cx="7.7" cy="8.5" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="12.3" cy="8.5" r="0.8" fill="currentColor" stroke="none" />
      <path d="M7.2 12c.7 1.3 1.7 1.9 2.8 1.9s2.1-.6 2.8-1.9" strokeLinecap="round" />
    </svg>
  ),
  smartSpark: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M4 4v12M16 4v12" strokeLinecap="round" />
      <path d="M10 6.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5z" strokeLinejoin="round" />
    </svg>
  ),
  magnet: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.35">
      <path d="M5.5 13V9a4.5 4.5 0 0 1 9 0v4h-2.6V9a1.9 1.9 0 0 0-3.8 0v4H5.5z" strokeLinejoin="round" />
      <path d="M5.5 11.2h2.6M11.9 11.2h2.6" />
      <path d="M6.8 15.2l-.7 1.3h1.3l-.6 1.2M13.2 15.2l-.7 1.3h1.3l-.6 1.2" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  stayDrawing: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M3.5 13.5l8-8 2.5 2.5-8 8-3 .5.5-3z" strokeLinejoin="round" />
      <rect x="11.5" y="12.2" width="5" height="4.2" rx="0.8" />
      <path d="M12.7 12.2v-1.2a1.3 1.3 0 0 1 2.6 0v1.2" />
    </svg>
  ),
  hideEyeFx: (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M2.5 9.2c1.8-3 4.4-4.5 7.5-4.5s5.7 1.5 7.5 4.5c-1.8 3-4.4 4.5-7.5 4.5s-5.7-1.5-7.5-4.5z" />
      <circle cx="10" cy="9.2" r="2" />
      <text x="11.8" y="18.2" fontSize="6.5" fontStyle="italic" fontWeight="700" fill="currentColor" stroke="none">
        fx
      </text>
    </svg>
  ),
};

const TOOL_GROUPS: ToolGroup[] = [
  {
    id: 'cursors',
    title: 'Cursors',
    items: [
      { id: 'cursor', label: 'Cross', icon: TvIcons.crosshair },
      { id: 'dot', label: 'Dot', icon: TvIcons.dot },
      { id: 'arrow_cursor', label: 'Arrow', icon: <MousePointer2 className="h-4 w-4" /> },
      { id: 'eraser', label: 'Eraser', icon: <Eraser className="h-4 w-4" /> },
    ],
  },
  {
    id: 'lines',
    title: 'Trend Line Tools',
    items: [
      { id: 'trendline', label: 'Trend Line', shortcut: 'Alt+T', icon: TvIcons.trendline },
      { id: 'ray', label: 'Ray', icon: <ArrowUpRight className="h-4 w-4" /> },
      { id: 'info_line', label: 'Info Line', icon: <TrendingUp className="h-4 w-4" /> },
      { id: 'extended_line', label: 'Extended Line', icon: <Minus className="h-4 w-4 -rotate-45" /> },
      { id: 'horizontal_line', label: 'Horizontal Line', shortcut: 'Alt+H', icon: <Minus className="h-4 w-4" /> },
      {
        id: 'horizontal_ray',
        label: 'Horizontal Ray',
        shortcut: 'Alt+J',
        icon: TvIcons.trendline,
      },
      { id: 'vertical_line', label: 'Vertical Line', shortcut: 'Alt+V', icon: <Minus className="h-4 w-4 rotate-90" /> },
      { id: 'cross_line', label: 'Cross Line', shortcut: 'Alt+C', icon: <Plus className="h-4 w-4" /> },
      {
        id: 'parallel_channel',
        label: 'Parallel Channel',
        icon: (
          <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.4">
            <path d="M3 11L12 3M6 15L15 7" strokeLinecap="round" />
            <path d="M4.5 13L13.5 5" strokeDasharray="2 2" opacity="0.6" />
          </svg>
        ),
      },
    ],
  },
  {
    id: 'fib',
    title: 'Gann and Fibonacci Tools',
    items: [
      { id: 'fib_retracement', label: 'Fib Retracement', shortcut: 'Alt+F', icon: TvIcons.fib },
      {
        id: 'fib_extension',
        label: 'Trend-Based Fib Extension',
        icon: (
          <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3">
            <path d="M2.5 14L7 6l4 4.5M8 4h7.5M8 8.5h7.5M8 13h7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ),
      },
      {
        id: 'pitchfork',
        label: 'Pitchfork',
        icon: (
          <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3">
            <path d="M3 15l12-9M6 7l9-4.5M9 14l6-3M6 7l3 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ),
      },
    ],
  },
  {
    id: 'patterns',
    title: 'Patterns',
    items: [
      { id: 'xabcd', label: 'XABCD Pattern', icon: TvIcons.patterns },
      {
        id: 'head_and_shoulders',
        label: 'Head and Shoulders',
        icon: (
          <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3">
            <path d="M2 13l2.5-4.5L6.5 11 9 4l2.5 7 2-2.5L16 13" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M2 12.5h14" strokeDasharray="2 2" opacity="0.55" />
          </svg>
        ),
      },
      {
        id: 'elliott_wave',
        label: 'Elliott Impulse Wave (12345)',
        icon: (
          <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3">
            <path d="M2.5 14l3-6 2.5 3.5L11.5 4l2 5 2-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ),
      },
    ],
  },
  {
    id: 'positions',
    title: 'Projection & Forecasting',
    items: [
      { id: 'long_position', label: 'Long Position', icon: TvIcons.projection },
      { id: 'short_position', label: 'Short Position', icon: <TrendingDown className="h-4 w-4 text-tv-red" /> },
      { id: 'forecast', label: 'Forecast', icon: <ArrowUpRight className="h-4 w-4 text-tv-green" /> },
      { id: 'price_range', label: 'Price Range', icon: <Ruler className="h-4 w-4" /> },
      {
        id: 'date_range',
        label: 'Date Range',
        icon: (
          <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3">
            <path d="M3 4v10M15 4v10M3 9h12M6 6.5L3 9l3 2.5M12 6.5L15 9l-3 2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ),
      },
      {
        id: 'date_price_range',
        label: 'Date and Price Range',
        icon: (
          <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3">
            <rect x="3" y="4" width="12" height="10" rx="1" strokeDasharray="2 2" />
            <path d="M3 14L15 4" strokeLinecap="round" />
          </svg>
        ),
      },
    ],
  },
  {
    id: 'shapes',
    title: 'Geometric Shapes & Brushes',
    items: [
      { id: 'brush', label: 'Brush', icon: TvIcons.brush },
      { id: 'highlighter', label: 'Highlighter', icon: <Highlighter className="h-4 w-4" /> },
      { id: 'arrow_line', label: 'Arrow', icon: <ArrowUpRight className="h-4 w-4" /> },
      { id: 'arrow_up', label: 'Arrow Mark Up', icon: <ArrowUp className="h-4 w-4 text-tv-green" /> },
      { id: 'arrow_down', label: 'Arrow Mark Down', icon: <ArrowDown className="h-4 w-4 text-tv-red" /> },
      { id: 'rectangle', label: 'Rectangle', icon: <Square className="h-4 w-4" /> },
      { id: 'ellipse', label: 'Ellipse', icon: <Circle className="h-4 w-4" /> },
      { id: 'triangle', label: 'Triangle', icon: <Triangle className="h-4 w-4" /> },
    ],
  },
  {
    id: 'annotations',
    title: 'Annotation Tools',
    items: [
      { id: 'text', label: 'Text', icon: TvIcons.textT },
      { id: 'callout', label: 'Callout', icon: <MessageSquare className="h-4 w-4" /> },
      { id: 'price_label', label: 'Price Label', icon: <Tag className="h-4 w-4" /> },
      { id: 'flag_mark', label: 'Flag Mark', icon: <Flag className="h-4 w-4" /> },
    ],
  },
];

export function LeftDrawingToolbar({
  showFavoritesBar,
  onToggleFavoritesBar,
}: {
  showFavoritesBar?: boolean;
  onToggleFavoritesBar?: () => void;
}) {
  const {
    activeTool,
    setActiveTool,
    activeSticker,
    setActiveSticker,
    settings,
    updateSettings,
    syncDrawings,
    setSyncDrawings,
    clearDrawingsForSymbol,
    clearAllIndicators,
    indicators,
    addIndicator,
    removeIndicator,
    oiProfile,
    toggleOiProfile,
    symbol,
    drawings,
    favoriteTools,
    toggleFavoriteTool,
    pushToast,
  } = useTrading();

  // Remember last selected tool per group (exact TradingView UX)
  const [groupSelection, setGroupSelection] = useState<Record<string, DrawingToolType>>({
    cursors: 'cursor',
    lines: 'trendline',
    fib: 'fib_retracement',
    patterns: 'xabcd',
    positions: 'long_position',
    shapes: 'brush',
    annotations: 'text',
  });

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [menuTop, setMenuTop] = useState<number>(48);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocPointerDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('pointerdown', onDocPointerDown);
    return () => document.removeEventListener('pointerdown', onDocPointerDown);
  }, []);

  const selectTool = (groupId: string, toolId: DrawingToolType) => {
    setGroupSelection((prev) => ({ ...prev, [groupId]: toolId }));
    setActiveTool(toolId);
    setOpenMenu(null);
  };

  const drawingCount = drawings.filter((d) => d.symbol === symbol).length;
  const anyHidden =
    settings.hideAllDrawings ||
    Boolean(settings.hideAllIndicators) ||
    !settings.showPositionsOnChart;

  const autoSrInd = indicators.find((i) => i.type === 'AUTO_SR');
  const autoPatInd = indicators.find((i) => i.type === 'AUTO_PATTERNS');

  const toggleSmartIndicator = (type: 'AUTO_SR' | 'AUTO_PATTERNS') => {
    const existing = indicators.find((i) => i.type === type);
    if (existing) {
      removeIndicator(existing.id);
    } else {
      addIndicator(type);
    }
  };

  const togglePopover = (key: string, el?: HTMLElement | null, estimatedHeight = 260) => {
    setOpenMenu((curr) => {
      if (curr === key) return null;
      if (el && typeof window !== 'undefined') {
        const rect = el.getBoundingClientRect();
        const clampedTop = Math.max(
          44,
          Math.min(window.innerHeight - estimatedHeight, rect.top)
        );
        setMenuTop(clampedTop);
      }
      return key;
    });
  };

  return (
    <aside
      ref={barRef}
      className="no-scrollbar relative z-20 flex w-[50px] shrink-0 flex-col items-center justify-between overflow-y-auto border-r border-tv-border bg-tv-surface py-1.5"
    >
      {/* Top + Middle + Control Stack */}
      <div className="flex flex-col items-center gap-[3px]">
        {/* Section 1: 7 Main Drawing Tool Groups + #8 Stickers/Icons */}
        {TOOL_GROUPS.map((group) => {
          const currentToolId = groupSelection[group.id] ?? group.items[0].id;
          const currentTool =
            group.items.find((i) => i.id === currentToolId) ?? group.items[0];
          const isGroupActive = group.items.some((i) => i.id === activeTool);
          const hasSubmenu = group.items.length > 1;

          return (
            <div key={group.id} className="group relative flex items-center">
              <button
                title={`${currentTool.label}${hasSubmenu ? ' (tap again for more tools)' : ''}`}
                onClick={(e) => {
                  if (isGroupActive && hasSubmenu) {
                    togglePopover(group.id, e.currentTarget, group.items.length * 32 + 44);
                  } else {
                    setActiveTool(currentTool.id);
                    setOpenMenu(null);
                  }
                }}
                className={`flex h-[36px] w-[38px] items-center justify-center rounded-lg transition-colors ${
                  isGroupActive
                    ? 'bg-tv-hover text-tv-text'
                    : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
                }`}
              >
                {currentTool.icon}
              </button>

              {hasSubmenu && (
                <button
                  title={`More ${group.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePopover(group.id, e.currentTarget, group.items.length * 32 + 44);
                  }}
                  className="touch-reveal-subtle absolute bottom-0 right-0 flex h-4 w-3.5 items-end justify-end p-0.5 text-tv-muted opacity-0 transition-opacity hover:text-tv-text group-hover:opacity-100"
                >
                  <svg viewBox="0 0 6 6" className="h-1.5 w-1.5" fill="currentColor">
                    <path d="M6 0v6H0z" />
                  </svg>
                </button>
              )}

              {openMenu === group.id && (
                <div
                  style={{ top: menuTop }}
                  className="tv-popover fixed left-[54px] z-50 max-h-[calc(100dvh-56px)] w-60 overflow-y-auto rounded-lg py-1.5 text-xs"
                >
                  <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                    {group.title}
                  </div>
                  {group.items.map((item) => {
                    const isFav = favoriteTools.includes(item.id);
                    const isSel = activeTool === item.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() => selectTool(group.id, item.id)}
                        className={`group/row mx-1 flex cursor-pointer items-center justify-between rounded px-2.5 py-2 transition-colors ${
                          isSel
                            ? 'bg-tv-text text-tv-bg font-semibold'
                            : 'text-tv-text hover:bg-tv-hover'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className="shrink-0">{item.icon}</span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="ml-2 flex shrink-0 items-center gap-1.5">
                          {item.shortcut && (
                            <span
                              className={`text-[10px] ${
                                isSel ? 'text-tv-bg/70' : 'text-tv-muted'
                              }`}
                            >
                              {item.shortcut}
                            </span>
                          )}
                          <button
                            title={isFav ? 'Remove from Favorites bar' : 'Add to Favorites bar'}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFavoriteTool(item.id);
                            }}
                            className={`touch-reveal rounded p-1 transition-opacity ${
                              isFav
                                ? isSel
                                  ? 'text-tv-bg opacity-100'
                                  : 'text-amber-400 opacity-100'
                                : 'text-tv-muted opacity-0 hover:text-amber-400 group-hover/row:opacity-100'
                            }`}
                          >
                            <Star className={`h-3 w-3 ${isFav ? 'fill-current' : ''}`} />
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* #8: Icons / Stickers / Emojis (Smiley Face Icon) */}
        <div className="group relative flex items-center">
          <button
            title={`Sticker / Icon (${activeSticker})`}
            onClick={(e) => togglePopover('stickers', e.currentTarget, 220)}
            className={`flex h-[36px] w-[38px] items-center justify-center rounded-lg transition-colors ${
              activeTool === 'sticker'
                ? 'bg-tv-hover text-tv-text'
                : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
            }`}
          >
            {activeTool === 'sticker' ? (
              <span className="text-[15px] leading-none">{activeSticker}</span>
            ) : (
              TvIcons.smiley
            )}
          </button>

          {openMenu === 'stickers' && (
            <div
              style={{ top: menuTop }}
              className="tv-popover fixed left-[54px] z-50 w-[212px] rounded-lg p-2.5 text-xs"
            >
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                Chart Icons & Stickers
              </div>
              <div className="grid grid-cols-5 gap-1">
                {STICKER_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => {
                      setActiveSticker(emoji);
                      setActiveTool('sticker');
                      setOpenMenu(null);
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded text-base transition-colors hover:bg-tv-hover ${
                      activeTool === 'sticker' && activeSticker === emoji
                        ? 'bg-tv-blue/20 ring-1 ring-tv-blue'
                        : ''
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="my-1 h-px w-6 bg-tv-border" />

        {/* Section 2: Smart Chart Tools (|✦|), Measure (Ruler), Zoom In (🔍+) */}
        {/* #9: Smart Auto-Tools (|✦|) */}
        <div className="group relative flex items-center">
          <button
            title="Smart Chart Tools (Auto Fib, Auto S&R, Patterns, OI Profile)"
            onClick={(e) => togglePopover('smart', e.currentTarget, 190)}
            className={`flex h-[36px] w-[38px] items-center justify-center rounded-lg transition-colors ${
              openMenu === 'smart' || Boolean(autoSrInd) || Boolean(autoPatInd)
                ? 'bg-tv-hover text-tv-text'
                : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
            }`}
          >
            {TvIcons.smartSpark}
          </button>

          {openMenu === 'smart' && (
            <div
              style={{ top: menuTop }}
              className="tv-popover fixed left-[54px] z-50 w-56 rounded-lg py-1.5 text-xs"
            >
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                Smart Chart Tools
              </div>
              <button
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('opentrade:auto-fib'));
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Auto Fib Retracement</span>
                <span className="rounded bg-tv-blue/15 px-1 text-[9.5px] font-semibold text-tv-blue">
                  DRAW
                </span>
              </button>
              <button
                onClick={() => {
                  toggleSmartIndicator('AUTO_SR');
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Auto Support & Resistance</span>
                {autoSrInd && <Check className="h-3.5 w-3.5 text-tv-blue" />}
              </button>
              <button
                onClick={() => {
                  toggleSmartIndicator('AUTO_PATTERNS');
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Auto Candlestick Patterns</span>
                {autoPatInd && <Check className="h-3.5 w-3.5 text-tv-blue" />}
              </button>
              <div className="my-1 h-px bg-tv-border" />
              <button
                onClick={() => {
                  toggleOiProfile();
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>On-Chart OI Profile</span>
                {oiProfile.enabled && <Check className="h-3.5 w-3.5 text-tv-blue" />}
              </button>
            </div>
          )}
        </div>

        {/* #10: Measure (Ruler) */}
        <button
          title="Measure (Shift + Click)"
          onClick={() => setActiveTool(activeTool === 'measure' ? 'cursor' : 'measure')}
          className={`flex h-[34px] w-[36px] items-center justify-center rounded-lg transition-colors ${
            activeTool === 'measure'
              ? 'bg-tv-text text-tv-bg'
              : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
          }`}
        >
          <Ruler className="h-[17px] w-[17px]" />
        </button>

        {/* #11: Zoom In (Drag box to zoom) + Zoom Out submenu */}
        <div className="group relative flex items-center">
          <button
            title="Zoom In (Drag box on chart to zoom)"
            onClick={() => setActiveTool(activeTool === 'zoom_in' ? 'cursor' : 'zoom_in')}
            className={`flex h-[34px] w-[36px] items-center justify-center rounded-lg transition-colors ${
              activeTool === 'zoom_in'
                ? 'bg-tv-text text-tv-bg'
                : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
            }`}
          >
            <ZoomIn className="h-[17px] w-[17px]" />
          </button>

          <button
            title="Zoom Options"
            onClick={(e) => {
              e.stopPropagation();
              togglePopover('zoom', e.currentTarget, 110);
            }}
            className="touch-reveal-subtle absolute bottom-0 right-0 flex h-4 w-3.5 items-end justify-end p-0.5 text-tv-muted opacity-0 transition-opacity hover:text-tv-text group-hover:opacity-100"
          >
            <svg viewBox="0 0 6 6" className="h-1.5 w-1.5" fill="currentColor">
              <path d="M6 0v6H0z" />
            </svg>
          </button>

          {openMenu === 'zoom' && (
            <div
              style={{ top: menuTop }}
              className="tv-popover fixed left-[54px] z-50 w-44 rounded-lg py-1 text-xs"
            >
              <button
                onClick={() => {
                  setActiveTool('zoom_in');
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                <span>Zoom In (Drag Box)</span>
              </button>
              <button
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('opentrade:zoom-out'));
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <ZoomOut className="h-3.5 w-3.5" />
                <span>Zoom Out</span>
              </button>
            </div>
          )}
        </div>

        <div className="my-1 h-px w-6 bg-tv-border" />

        {/* Section 3: Magnet, Stay in Drawing Mode, Lock All, Hide Options (👁 fx), Sync Drawings (🔗) */}
        {/* #12: Magnet Mode (Weak / Strong) — Inverted High-Contrast Pill when Active like TradingView! */}
        <div className="group relative flex items-center">
          <button
            title={
              settings.magnetMode
                ? `Magnet Mode: ${settings.magnetStrength === 'strong' ? 'Strong' : 'Weak'} (Snaps to OHLC)`
                : 'Magnet Mode: OFF'
            }
            onClick={() => updateSettings({ magnetMode: !settings.magnetMode })}
            className={`flex h-[34px] w-[36px] items-center justify-center rounded-lg transition-colors ${
              settings.magnetMode
                ? 'bg-tv-text text-tv-bg shadow-sm'
                : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
            }`}
          >
            {TvIcons.magnet}
          </button>

          <button
            title="Magnet Strength"
            onClick={(e) => {
              e.stopPropagation();
              togglePopover('magnet', e.currentTarget, 150);
            }}
            className={`touch-reveal-subtle absolute bottom-0 right-0 flex h-4 w-3.5 items-end justify-end p-0.5 opacity-0 transition-opacity group-hover:opacity-100 ${
              settings.magnetMode ? 'text-tv-bg/80' : 'text-tv-muted hover:text-tv-text'
            }`}
          >
            <svg viewBox="0 0 6 6" className="h-1.5 w-1.5" fill="currentColor">
              <path d="M6 0v6H0z" />
            </svg>
          </button>

          {openMenu === 'magnet' && (
            <div
              style={{ top: menuTop }}
              className="tv-popover fixed left-[54px] z-50 w-48 rounded-lg py-1.5 text-xs"
            >
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                Magnet Mode
              </div>
              <button
                onClick={() => {
                  updateSettings({ magnetMode: true, magnetStrength: 'weak' });
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Weak Magnet</span>
                {settings.magnetMode && settings.magnetStrength !== 'strong' && (
                  <Check className="h-3.5 w-3.5 text-tv-blue" />
                )}
              </button>
              <button
                onClick={() => {
                  updateSettings({ magnetMode: true, magnetStrength: 'strong' });
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Strong Magnet</span>
                {settings.magnetMode && settings.magnetStrength === 'strong' && (
                  <Check className="h-3.5 w-3.5 text-tv-blue" />
                )}
              </button>
              <div className="my-1 h-px bg-tv-border" />
              <button
                onClick={() => {
                  updateSettings({ magnetMode: false });
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
              >
                <span>Off</span>
                {!settings.magnetMode && <Check className="h-3.5 w-3.5 text-tv-blue" />}
              </button>
            </div>
          )}
        </div>

        {/* #13: Stay in Drawing Mode */}
        <button
          title="Stay in Drawing Mode"
          onClick={() =>
            updateSettings({ stayInDrawingMode: !settings.stayInDrawingMode })
          }
          className={`flex h-[34px] w-[36px] items-center justify-center rounded-lg transition-colors ${
            settings.stayInDrawingMode
              ? 'bg-tv-text text-tv-bg shadow-sm'
              : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
          }`}
        >
          {TvIcons.stayDrawing}
        </button>

        {/* #14: Lock All Drawing Tools */}
        <button
          title={settings.lockAllDrawings ? 'Unlock All Drawing Tools' : 'Lock All Drawing Tools'}
          onClick={() => updateSettings({ lockAllDrawings: !settings.lockAllDrawings })}
          className={`flex h-[34px] w-[36px] items-center justify-center rounded-lg transition-colors ${
            settings.lockAllDrawings
              ? 'bg-tv-text text-tv-bg shadow-sm'
              : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
          }`}
        >
          {settings.lockAllDrawings ? (
            <Lock className="h-[17px] w-[17px]" />
          ) : (
            <Unlock className="h-[17px] w-[17px]" />
          )}
        </button>

        {/* #15: Hide Options (👁 fx) — Hide drawings / indicators / positions / all */}
        <div className="group relative flex items-center">
          <button
            title={anyHidden ? 'Show Hidden Chart Elements' : 'Hide Drawings'}
            onClick={() =>
              updateSettings({ hideAllDrawings: !settings.hideAllDrawings })
            }
            className={`flex h-[34px] w-[36px] items-center justify-center rounded-lg transition-colors ${
              anyHidden
                ? 'bg-tv-text text-tv-bg shadow-sm'
                : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
            }`}
          >
            {TvIcons.hideEyeFx}
          </button>

          <button
            title="Hide Options"
            onClick={(e) => {
              e.stopPropagation();
              togglePopover('hide', e.currentTarget, 190);
            }}
            className={`touch-reveal-subtle absolute bottom-0 right-0 flex h-4 w-3.5 items-end justify-end p-0.5 opacity-0 transition-opacity group-hover:opacity-100 ${
              anyHidden ? 'text-tv-bg/80' : 'text-tv-muted hover:text-tv-text'
            }`}
          >
            <svg viewBox="0 0 6 6" className="h-1.5 w-1.5" fill="currentColor">
              <path d="M6 0v6H0z" />
            </svg>
          </button>

          {openMenu === 'hide' && (
            <div
              style={{ top: menuTop }}
              className="tv-popover fixed left-[54px] z-50 w-52 rounded-lg py-1.5 text-xs"
            >
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                Hide Options
              </div>
              <button
                onClick={() => updateSettings({ hideAllDrawings: !settings.hideAllDrawings })}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Hide drawings</span>
                {settings.hideAllDrawings && <Check className="h-3.5 w-3.5 text-tv-blue" />}
              </button>
              <button
                onClick={() =>
                  updateSettings({ hideAllIndicators: !settings.hideAllIndicators })
                }
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Hide indicators</span>
                {settings.hideAllIndicators && <Check className="h-3.5 w-3.5 text-tv-blue" />}
              </button>
              <button
                onClick={() =>
                  updateSettings({
                    showPositionsOnChart: !settings.showPositionsOnChart,
                  })
                }
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Hide positions & orders</span>
                {!settings.showPositionsOnChart && <Check className="h-3.5 w-3.5 text-tv-blue" />}
              </button>
              <div className="my-1 h-px bg-tv-border" />
              <button
                onClick={() => {
                  const hideEverything = !(
                    settings.hideAllDrawings &&
                    settings.hideAllIndicators &&
                    !settings.showPositionsOnChart
                  );
                  updateSettings({
                    hideAllDrawings: hideEverything,
                    hideAllIndicators: hideEverything,
                    showPositionsOnChart: !hideEverything,
                  });
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 font-medium text-tv-text hover:bg-tv-hover"
              >
                <span>{anyHidden ? 'Show all' : 'Hide all'}</span>
              </button>
            </div>
          )}
        </div>

        {/* #16: Sync Drawings to Layout (Chain Link Icon) — Inverted High-Contrast Pill when Active! */}
        <div className="group relative flex items-center">
          <button
            title={
              syncDrawings
                ? 'Sync drawings in layout: ON (Click to disable)'
                : 'Sync drawings in layout: OFF (Click to enable)'
            }
            onClick={() => setSyncDrawings(!syncDrawings)}
            className={`flex h-[34px] w-[36px] items-center justify-center rounded-lg transition-colors ${
              syncDrawings
                ? 'bg-tv-text text-tv-bg shadow-sm'
                : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
            }`}
          >
            <Link2 className="h-[17px] w-[17px] -rotate-45" />
          </button>

          <button
            title="Drawing Sync Mode"
            onClick={(e) => {
              e.stopPropagation();
              togglePopover('sync_draw', e.currentTarget, 120);
            }}
            className={`touch-reveal-subtle absolute bottom-0 right-0 flex h-4 w-3.5 items-end justify-end p-0.5 opacity-0 transition-opacity group-hover:opacity-100 ${
              syncDrawings ? 'text-tv-bg/80' : 'text-tv-muted hover:text-tv-text'
            }`}
          >
            <svg viewBox="0 0 6 6" className="h-1.5 w-1.5" fill="currentColor">
              <path d="M6 0v6H0z" />
            </svg>
          </button>

          {openMenu === 'sync_draw' && (
            <div
              style={{ top: menuTop }}
              className="tv-popover fixed left-[54px] z-50 w-48 rounded-lg py-1.5 text-xs"
            >
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                Drawing Sync
              </div>
              <button
                onClick={() => {
                  setSyncDrawings(true);
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Sync in layout</span>
                {syncDrawings && <Check className="h-3.5 w-3.5 text-tv-blue" />}
              </button>
              <button
                onClick={() => {
                  setSyncDrawings(false);
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Do not sync</span>
                {!syncDrawings && <Check className="h-3.5 w-3.5 text-tv-blue" />}
              </button>
            </div>
          )}
        </div>

        <div className="my-1 h-px w-6 bg-tv-border" />

        {/* #17: Remove Objects (Trash Can) */}
        <div className="group relative flex items-center">
          <button
            title={`Remove Objects (${drawingCount} drawings)`}
            onClick={(e) => togglePopover('trash', e.currentTarget, 140)}
            className="flex h-[36px] w-[38px] items-center justify-center rounded-lg text-tv-muted transition-colors hover:bg-tv-hover/70 hover:text-tv-red"
          >
            <Trash2 className="h-[17px] w-[17px]" />
          </button>

          {openMenu === 'trash' && (
            <div
              style={{ top: menuTop }}
              className="tv-popover fixed left-[54px] z-50 w-56 rounded-lg py-1.5 text-xs"
            >
              <button
                onClick={() => {
                  clearDrawingsForSymbol(symbol);
                  setOpenMenu(null);
                  pushToast('Drawings Removed', `Cleared drawings on ${symbol}`, 'info');
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Remove drawings</span>
                <span className="text-tv-muted tabular-nums">{drawingCount}</span>
              </button>
              <button
                onClick={() => {
                  clearAllIndicators();
                  setOpenMenu(null);
                  pushToast('Indicators Removed', 'Cleared all indicators', 'info');
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span>Remove indicators</span>
              </button>
              <div className="my-1 h-px bg-tv-border" />
              <button
                onClick={() => {
                  clearDrawingsForSymbol(symbol);
                  clearAllIndicators();
                  setOpenMenu(null);
                  pushToast('Chart Cleared', 'Removed all drawings & indicators', 'info');
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-tv-red hover:bg-tv-hover"
              >
                <span>Remove drawings & indicators</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* #18: Bottom-Pinned Favorite Drawing Tools Bar Toggle (High-Contrast White Rounded Star Pill!) */}
      <div className="relative flex flex-col items-center">
        {onToggleFavoritesBar && (
          <button
            title={
              showFavoritesBar
                ? 'Hide Favorite Drawing Tools Bar'
                : 'Show Favorite Drawing Tools Bar'
            }
            onClick={onToggleFavoritesBar}
            className={`flex h-[34px] w-[36px] items-center justify-center rounded-lg transition-colors ${
              showFavoritesBar
                ? 'bg-tv-text text-tv-bg shadow-sm'
                : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
            }`}
          >
            <Star className="h-[17px] w-[17px]" />
          </button>
        )}
      </div>
    </aside>
  );
}

/**
 * Signature TradingView Draggable Floating Favorite Drawing Tools Bar
 */
export function FloatingFavoritesBar({ visible }: { visible: boolean }) {
  const { favoriteTools, activeTool, setActiveTool } = useTrading();
  const [pos, setPos] = useState({ x: 76, y: 124 });

  useEffect(() => {
    const clampOnResize = () => {
      setPos((p) => ({
        x: Math.max(54, Math.min(window.innerWidth - 220, p.x)),
        y: Math.max(44, Math.min(window.innerHeight - 90, p.y)),
      }));
    };
    window.addEventListener('resize', clampOnResize);
    return () => window.removeEventListener('resize', clampOnResize);
  }, []);

  if (!visible || favoriteTools.length === 0) return null;

  const allTools: ToolOption[] = [
    ...TOOL_GROUPS.flatMap((g) => g.items),
    { id: 'measure', label: 'Measure', icon: <Ruler className="h-4 w-4" /> },
    { id: 'zoom_in', label: 'Zoom In', icon: <ZoomIn className="h-4 w-4" /> },
  ];
  const items = favoriteTools
    .map((id) => allTools.find((t) => t.id === id))
    .filter((x): x is ToolOption => Boolean(x));

  if (items.length === 0) return null;

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = pos.x;
    const origY = pos.y;
    const onMove = (ev: PointerEvent) => {
      setPos({
        x: Math.max(54, Math.min(window.innerWidth - 220, origX + (ev.clientX - startX))),
        y: Math.max(44, Math.min(window.innerHeight - 90, origY + (ev.clientY - startY))),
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
      style={{ left: pos.x, top: pos.y }}
      className="tv-popover fixed z-30 flex items-center gap-0.5 rounded-md px-1 py-1"
    >
      <div
        onPointerDown={startDrag}
        title="Drag Favorite Drawing Tools Bar"
        className="flex cursor-grab touch-none items-center px-1 py-1 text-tv-muted hover:text-tv-text active:cursor-grabbing"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </div>
      {items.map((tool) => (
        <button
          key={tool.id}
          title={tool.label}
          onClick={() => setActiveTool(activeTool === tool.id ? 'cursor' : tool.id)}
          className={`flex h-[32px] w-[32px] items-center justify-center rounded transition-colors ${
            activeTool === tool.id
              ? 'bg-tv-blue/20 text-tv-blue'
              : 'text-tv-text hover:bg-tv-hover'
          }`}
        >
          {tool.icon}
        </button>
      ))}
    </div>
  );
}
