'use client';

import React from 'react';
import { ChartType } from '@/types/trading';
import { useTrading } from '@/lib/store';
import { ChevronDown, ChevronUp, Star } from 'lucide-react';

export interface ChartStyleMeta {
  id: ChartType;
  label: string;
  group: number;
  icon: React.ReactNode;
}

export const CHART_STYLE_CATALOG: ChartStyleMeta[] = [
  // Group 1: Candles & Bars
  {
    id: 'bars',
    label: 'Bars',
    group: 1,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.35">
        <path d="M5.5 3v12M5.5 7H3M5.5 11.5h2.2M12.5 3.5v11.5M12.5 6.5h-2.2M12.5 11h2.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'candles',
    label: 'Candles',
    group: 1,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.25">
        <path d="M5.5 2.5v2.5m0 7v3.5" strokeLinecap="round" />
        <rect x="3.5" y="5" width="4" height="7" rx="0.6" />
        <path d="M12.5 3.5v2m0 6.5v3" strokeLinecap="round" />
        <rect x="10.5" y="5.5" width="4" height="6.5" rx="0.6" />
      </svg>
    ),
  },
  {
    id: 'hollow_candles',
    label: 'Hollow candles',
    group: 1,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.25">
        <path d="M5.5 2.5v2.5m0 7v3.5" strokeLinecap="round" />
        <rect x="3.7" y="5" width="3.6" height="7" rx="0.5" fill="currentColor" />
        <path d="M12.5 3.5v2m0 6.5v3" strokeLinecap="round" />
        <rect x="10.7" y="5.5" width="3.6" height="6.5" rx="0.5" />
      </svg>
    ),
  },
  {
    id: 'volume_candles',
    label: 'Volume candles',
    group: 1,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.25">
        <path d="M4.5 3v2.5m0 6.5v3" strokeLinecap="round" />
        <rect x="3.2" y="5.5" width="2.6" height="6.5" rx="0.5" />
        <path d="M11.5 2.5v2.5m0 7.5v3" strokeLinecap="round" />
        <rect x="8.8" y="5" width="5.4" height="7.5" rx="0.5" />
      </svg>
    ),
  },

  // Group 2: Lines
  {
    id: 'line',
    label: 'Line',
    group: 2,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M2 13l4-4.5 3.8 2.5L16 4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'line_with_markers',
    label: 'Line with markers',
    group: 2,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.3">
        <path d="M2.5 13l4-4.5 4 2.5 5-6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="6.5" cy="8.5" r="1.4" fill="var(--tv-bg)" />
        <circle cx="10.5" cy="11" r="1.4" fill="var(--tv-bg)" />
        <circle cx="15.5" cy="5" r="1.4" fill="var(--tv-bg)" />
      </svg>
    ),
  },
  {
    id: 'step_line',
    label: 'Step line',
    group: 2,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.35">
        <path d="M2 13h3.5V9.5H9V11h3V5.5h4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },

  // Group 3: Areas & Baseline
  {
    id: 'area',
    label: 'Area',
    group: 3,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.3">
        <path d="M2 13.5l4-5 3.8 2.5L16 4.5v9H2z" fill="currentColor" fillOpacity="0.22" stroke="none" />
        <path d="M2 13.5l4-5 3.8 2.5L16 4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'hlc_area',
    label: 'HLC area',
    group: 3,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.2">
        <path d="M2 9.5l4-4.5 4 2.8 6-4.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M2 12.2l4-4.2 4 2.6 6-4.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
        <path d="M2 14.8l4-4 4 2.4 6-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'baseline',
    label: 'Baseline',
    group: 3,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.3">
        <path d="M2 9.5h14" strokeDasharray="1.8 1.8" opacity="0.65" />
        <path d="M2.5 13l3.8-6.8 3.6 5.2 5.6-5.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },

  // Group 4: Columns & High-Low
  {
    id: 'columns',
    label: 'Columns',
    group: 4,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.25">
        <rect x="2.5" y="9" width="2.8" height="6" rx="0.4" />
        <rect x="7.6" y="4.5" width="2.8" height="10.5" rx="0.4" />
        <rect x="12.7" y="7.5" width="2.8" height="7.5" rx="0.4" />
      </svg>
    ),
  },
  {
    id: 'high_low',
    label: 'High-low',
    group: 4,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.25">
        <rect x="4" y="4" width="3.5" height="9.5" rx="0.5" />
        <rect x="10.5" y="6" width="3.5" height="8" rx="0.5" />
      </svg>
    ),
  },

  // Group 5: Order Flow & Profile Styles
  {
    id: 'volume_footprint',
    label: 'Volume footprint',
    group: 5,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.25">
        <path d="M5 3v12" strokeLinecap="round" />
        <rect x="3.5" y="5.5" width="3" height="6.5" rx="0.4" />
        <path d="M9 5h5.5M9 8h4M9 11h6M9 14h3.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'tpo',
    label: 'Time price opportunity',
    group: 5,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.15">
        <rect x="3" y="3" width="3" height="3" />
        <rect x="6" y="3" width="3" height="3" />
        <rect x="3" y="6" width="3" height="3" />
        <rect x="6" y="6" width="3" height="3" />
        <rect x="9" y="6" width="3" height="3" />
        <rect x="12" y="6" width="3" height="3" />
        <rect x="3" y="9" width="3" height="3" />
        <rect x="6" y="9" width="3" height="3" />
        <rect x="9" y="9" width="3" height="3" />
        <rect x="3" y="12" width="3" height="3" />
        <rect x="6" y="12" width="3" height="3" />
      </svg>
    ),
  },
  {
    id: 'session_volume_profile',
    label: 'Session volume profile',
    group: 5,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.2">
        <path d="M3.5 3v12" strokeLinecap="round" />
        <rect x="3.5" y="4" width="6" height="2.4" rx="0.3" />
        <rect x="3.5" y="6.8" width="11" height="2.4" rx="0.3" />
        <rect x="3.5" y="9.6" width="8.5" height="2.4" rx="0.3" />
        <rect x="3.5" y="12.4" width="4.5" height="2.2" rx="0.3" />
      </svg>
    ),
  },

  // Group 6: Price-Based / Alternative Charts
  {
    id: 'heikin_ashi',
    label: 'Heikin Ashi',
    group: 6,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.25">
        <path d="M5.5 4.5v2.5m0 5.5v2.5" strokeLinecap="round" />
        <rect x="3.7" y="7" width="3.6" height="5.5" rx="0.5" />
        <path d="M12.5 2.5v2.5m0 6v2" strokeLinecap="round" />
        <rect x="10.7" y="5" width="3.6" height="6" rx="0.5" />
      </svg>
    ),
  },
  {
    id: 'renko',
    label: 'Renko',
    group: 6,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.25">
        <rect x="2.5" y="11" width="3.8" height="3.8" rx="0.4" />
        <rect x="6.5" y="7.1" width="3.8" height="3.8" rx="0.4" />
        <rect x="10.5" y="3.2" width="3.8" height="3.8" rx="0.4" />
      </svg>
    ),
  },
  {
    id: 'line_break',
    label: 'Line break',
    group: 6,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.25">
        <rect x="3" y="8" width="3" height="5" rx="0.4" />
        <rect x="7.5" y="4" width="3" height="6" rx="0.4" />
        <rect x="12" y="7.5" width="3" height="7" rx="0.4" />
      </svg>
    ),
  },
  {
    id: 'kagi',
    label: 'Kagi',
    group: 6,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.35">
        <path d="M3 14.5V6h3.5v7.5H10V4h4v10" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'point_and_figure',
    label: 'Point & figure',
    group: 6,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.2">
        <path d="M3.5 4.5l2.5 2.5m0-2.5L3.5 7M3.5 9l2.5 2.5m0-2.5L3.5 11.5M12 4.5l2.5 2.5m0-2.5L12 7" strokeLinecap="round" />
        <circle cx="9.2" cy="10.2" r="1.4" />
        <circle cx="9.2" cy="14" r="1.4" />
        <circle cx="4.8" cy="14" r="1.4" />
      </svg>
    ),
  },
  {
    id: 'range',
    label: 'Range',
    group: 6,
    icon: (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.3">
        <path d="M5.5 3.5v9M5.5 7H3M5.5 10h2M12.5 4v6M12.5 6.5h-2M12.5 8.5h2" strokeLinecap="round" />
        <text x="10.2" y="15.5" fontSize="6.5" fill="currentColor" stroke="none" fontWeight="700">
          R
        </text>
      </svg>
    ),
  },
];

const CHART_STYLE_MAP: Record<ChartType, ChartStyleMeta> = Object.fromEntries(
  CHART_STYLE_CATALOG.map((item) => [item.id, item])
) as Record<ChartType, ChartStyleMeta>;

export function ChartStylePicker({
  isOpen,
  onToggle,
  onClose,
}: {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const { chartType, setChartType, favoriteChartTypes, toggleFavoriteChartType } =
    useTrading();

  const activeMeta = CHART_STYLE_MAP[chartType] ?? CHART_STYLE_CATALOG[1];

  // Build pinned favorites bar matching TradingView screenshot:
  // Shows all starred styles in canonical order; if active style isn't starred, show it too!
  const pinnedStyles = CHART_STYLE_CATALOG.filter((ct) =>
    favoriteChartTypes.includes(ct.id)
  );
  const toolbarButtons = pinnedStyles.some((ct) => ct.id === chartType)
    ? pinnedStyles
    : [...pinnedStyles, activeMeta];

  return (
    <div className="relative flex items-center">
      {/* Pinned Favorite Chart Style Icons (Exact TradingView Toolbar UX) */}
      <div className="hidden items-center gap-0.5 lg:flex">
        {toolbarButtons.map((ct) => {
          const isSelected = ct.id === chartType;
          return (
            <button
              key={ct.id}
              type="button"
              onClick={() => {
                setChartType(ct.id);
                onClose();
              }}
              title={`Chart Style: ${ct.label}`}
              className={`flex h-[30px] w-[30px] items-center justify-center rounded transition-colors ${
                isSelected
                  ? 'bg-tv-hover text-tv-text shadow-sm'
                  : 'text-tv-muted hover:bg-tv-hover/70 hover:text-tv-text'
              }`}
            >
              {ct.icon}
            </button>
          );
        })}
      </div>

      {/* Compact single-icon fallback on tablets & narrow screens */}
      <button
        type="button"
        onClick={onToggle}
        title={`Chart Style: ${activeMeta.label}`}
        className="flex h-[30px] items-center gap-0.5 rounded px-1.5 text-tv-text transition-colors hover:bg-tv-hover lg:hidden"
      >
        {activeMeta.icon}
        <ChevronDown className="h-3 w-3 text-tv-muted" />
      </button>

      {/* Caret Toggle Button (Matches TradingView ^ / v right after pinned style icons) */}
      <button
        type="button"
        onClick={onToggle}
        title="All Chart Styles"
        className={`hidden h-[30px] w-[20px] items-center justify-center rounded transition-colors lg:flex ${
          isOpen
            ? 'bg-tv-hover text-tv-text'
            : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
        }`}
      >
        {isOpen ? (
          <ChevronUp className="h-3 w-3" />
        ) : (
          <ChevronDown className="h-3 w-3" />
        )}
      </button>

      {/* TradingView 6-Group Chart Styles Dropdown Menu */}
      {isOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="tv-popover absolute left-0 top-[36px] z-50 max-h-[82vh] w-[244px] overflow-y-auto rounded-lg py-1.5 text-[12.5px]"
        >
          {CHART_STYLE_CATALOG.map((ct, idx) => {
            const prevGroup = idx > 0 ? CHART_STYLE_CATALOG[idx - 1].group : ct.group;
            const showDivider = idx > 0 && ct.group !== prevGroup;
            const isSelected = ct.id === chartType;
            const isFav = favoriteChartTypes.includes(ct.id);

            return (
              <React.Fragment key={ct.id}>
                {showDivider && (
                  <div className="my-1.5 border-t border-tv-border/80" />
                )}
                <div
                  onClick={() => {
                    setChartType(ct.id);
                    onClose();
                  }}
                  className={`group mx-1.5 flex cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 transition-colors ${
                    isSelected
                      ? 'bg-tv-text text-tv-bg font-medium'
                      : 'text-tv-text/90 hover:bg-tv-hover'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0">{ct.icon}</span>
                    <span className="truncate">{ct.label}</span>
                  </div>

                  <button
                    type="button"
                    title={
                      isFav ? 'Remove from favorites toolbar' : 'Add to favorites toolbar'
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavoriteChartType(ct.id);
                    }}
                    className={`ml-2 shrink-0 rounded p-0.5 transition-opacity ${
                      isFav
                        ? isSelected
                          ? 'text-tv-bg opacity-100'
                          : 'text-tv-text opacity-95'
                        : isSelected
                        ? 'touch-reveal text-tv-bg/60 opacity-0 group-hover:opacity-100'
                        : 'touch-reveal text-tv-muted opacity-0 group-hover:opacity-100 hover:text-tv-text'
                    }`}
                  >
                    <Star
                      className="h-3.5 w-3.5"
                      fill={isFav ? 'currentColor' : 'none'}
                    />
                  </button>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
