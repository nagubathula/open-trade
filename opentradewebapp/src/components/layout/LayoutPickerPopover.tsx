'use client';

import React from 'react';
import { useTrading } from '@/lib/store';
import {
  LAYOUT_DEFINITIONS,
  LAYOUT_ROW_COUNTS,
  LayoutDefinition,
} from '@/lib/layouts';
import { Info } from 'lucide-react';

/** Crisp wireframe SVG matching TradingView's exact layout icon style */
export function LayoutWireframeIcon({
  layout,
  size = 20,
}: {
  layout: LayoutDefinition;
  size?: number;
}) {
  const pad = 1.5;
  const innerW = 20 - pad * 2;
  const innerH = 16 - pad * 2;
  return (
    <svg
      width={size}
      height={Math.round(size * 0.8)}
      viewBox="0 0 20 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
    >
      <rect x={pad} y={pad} width={innerW} height={innerH} rx="1.8" />
      {layout.cells.map((cell, idx) => {
        const x = pad + ((cell.colStart - 1) / layout.cols) * innerW;
        const y = pad + ((cell.rowStart - 1) / layout.rows) * innerH;
        const w = (cell.colSpan / layout.cols) * innerW;
        const h = (cell.rowSpan / layout.rows) * innerH;
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width={w}
            height={h}
            strokeWidth="0.9"
          />
        );
      })}
    </svg>
  );
}

function TvSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[18px] w-[32px] shrink-0 cursor-pointer items-center rounded-full transition-colors ${
        checked ? 'bg-tv-text' : 'bg-tv-border'
      }`}
    >
      <span
        className={`inline-block h-[14px] w-[14px] transform rounded-full transition-transform ${
          checked
            ? 'translate-x-[16px] bg-tv-bg'
            : 'translate-x-[2px] bg-tv-muted'
        }`}
      />
    </button>
  );
}

export function LayoutPickerPopover({ onClose }: { onClose: () => void }) {
  const {
    layoutMode,
    setLayoutMode,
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
  } = useTrading();

  const syncRows: {
    label: string;
    tip: string;
    checked: boolean;
    onChange: (v: boolean) => void;
    pro?: boolean;
  }[] = [
    {
      label: 'Symbol',
      tip: 'Synchronize ticker symbol across every chart pane in the layout',
      checked: syncSymbol,
      onChange: setSyncSymbol,
    },
    {
      label: 'Interval',
      tip: 'Synchronize timeframe across every chart pane in the layout',
      checked: syncInterval,
      onChange: setSyncInterval,
    },
    {
      label: 'Crosshair',
      tip: 'Show a synchronized vertical crosshair and timestamp across all charts simultaneously',
      checked: syncCrosshair,
      onChange: setSyncCrosshair,
    },
    {
      label: 'Time',
      tip: 'Keep the rightmost visible timestamp aligned across all charts when scrolling',
      checked: syncTime,
      onChange: setSyncTime,
    },
    {
      label: 'Date range',
      tip: 'Synchronize the exact visible date range (zoom & pan) across all charts in the layout',
      checked: syncDateRange,
      onChange: setSyncDateRange,
    },
    {
      label: 'Drawings',
      tip: 'ON: Drawings on a symbol sync live across every chart showing that symbol. OFF: Drawings stay private to each chart pane.',
      checked: syncDrawings,
      onChange: setSyncDrawings,
      pro: true,
    },
    {
      label: 'Indicators',
      tip: 'ON: All charts share the same indicators & edits. OFF: Each chart pane has its own independent indicators.',
      checked: syncIndicators,
      onChange: setSyncIndicators,
      pro: true,
    },
    {
      label: 'Chart style',
      tip: 'Synchronize chart type (Candles, Heikin Ashi, Renko, Line, Area) across all charts',
      checked: syncChartType,
      onChange: setSyncChartType,
      pro: true,
    },
    {
      label: 'OI Profile',
      tip: 'ON: Synchronize on-chart Call/Put OI Profile bars, selected expiry & strike hover across all charts in the layout.',
      checked: oiProfile.syncAcrossCharts,
      onChange: (v) => updateOiProfile({ syncAcrossCharts: v }),
      pro: true,
    },
  ];

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="tv-popover absolute right-0 top-[36px] z-50 flex max-h-[82vh] w-[356px] flex-col overflow-hidden rounded-lg text-xs"
    >
      {/* Multi-Chart Layout Wireframe Rows (1 through 16) */}
      <div className="flex-1 overflow-y-auto px-3 py-1.5">
        {LAYOUT_ROW_COUNTS.map((cnt) => {
          const layouts = LAYOUT_DEFINITIONS.filter((l) => l.count === cnt);
          if (layouts.length === 0) return null;
          return (
            <div
              key={cnt}
              className="flex items-center gap-2 border-b border-tv-border/60 py-1.5 last:border-b-0"
            >
              <span className="w-5 shrink-0 text-[11px] font-medium text-tv-muted tabular-nums">
                {cnt}
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {layouts.map((lay) => {
                  const isActive = layoutMode === lay.id;
                  return (
                    <button
                      key={lay.id}
                      title={lay.label}
                      onClick={() => {
                        setLayoutMode(lay.id);
                        onClose();
                      }}
                      className={`flex h-[28px] w-[30px] items-center justify-center rounded-md transition-colors ${
                        isActive
                          ? 'bg-tv-text text-tv-bg shadow-sm'
                          : 'text-tv-text hover:bg-tv-hover'
                      }`}
                    >
                      <LayoutWireframeIcon layout={lay} size={20} />
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* SYNC IN LAYOUT Section (Exact TradingView Switches + Drawings/Indicators/Style Pro Sync!) */}
      <div className="shrink-0 border-t border-tv-border bg-tv-surface2/50 px-3.5 py-2.5">
        <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-tv-muted">
          SYNC IN LAYOUT
        </div>
        <div className="space-y-2">
          {syncRows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[12.5px] text-tv-text">{row.label}</span>
                {row.pro && (
                  <span className="rounded bg-tv-blue/15 px-1 py-0.5 text-[9px] font-bold text-tv-blue">
                    PRO
                  </span>
                )}
                <span title={row.tip} className="cursor-help text-tv-muted hover:text-tv-text">
                  <Info className="h-3.5 w-3.5" />
                </span>
              </div>
              <TvSwitch checked={row.checked} onChange={row.onChange} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
