'use client';

import React, { useState } from 'react';
import { useTrading } from '@/lib/store';
import { getLayoutDefinition } from '@/lib/layouts';
import { TradingChart } from './TradingChart';
import { ReplayControlBar } from './ReplayControlBar';

export function MultiChartGrid() {
  const { layoutMode, panes, activePaneId, setActivePaneId } = useTrading();
  const [maximizedPaneId, setMaximizedPaneId] = useState<string | null>(null);

  const layout = getLayoutDefinition(layoutMode);
  const visibleCount = maximizedPaneId ? 1 : layout.count;

  const renderPane = (
    p: (typeof panes)[number],
    style?: React.CSSProperties,
    showMax = true
  ) => (
    <div key={p.id} style={style} className="min-h-0 min-w-0 overflow-hidden">
      <TradingChart
        pane={p}
        isActive={p.id === activePaneId}
        isPrimary={p.id === activePaneId}
        onSelectPane={() => setActivePaneId(p.id)}
        showMaximizeBtn={showMax}
        isMaximized={Boolean(maximizedPaneId)}
        onToggleMaximize={() => {
          if (maximizedPaneId) {
            setMaximizedPaneId(null);
          } else {
            setActivePaneId(p.id);
            setMaximizedPaneId(p.id);
          }
        }}
      />
    </div>
  );

  let gridContent: React.ReactNode;

  if (layout.count === 1) {
    const active = panes.find((p) => p.id === activePaneId) ?? panes[0];
    gridContent = (
      <div className="h-full w-full">
        <TradingChart
          pane={active}
          isActive={true}
          isPrimary={true}
          onSelectPane={() => setActivePaneId(active.id)}
        />
      </div>
    );
  } else if (maximizedPaneId) {
    const target = panes.find((p) => p.id === maximizedPaneId) ?? panes[0];
    gridContent = (
      <div className="h-full w-full">
        {renderPane(target, { width: '100%', height: '100%' }, true)}
      </div>
    );
  } else {
    gridContent = (
      <div
        className="grid h-full w-full gap-[2px] bg-tv-border"
        style={{
          gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
        }}
      >
        {layout.cells.map((cell, idx) => {
          const pane = panes[idx] ?? panes[0];
          return renderPane(pane, {
            gridColumn: `${cell.colStart} / span ${cell.colSpan}`,
            gridRow: `${cell.rowStart} / span ${cell.rowSpan}`,
          });
        })}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {gridContent}
      {/* Global Draggable TradingView Synchronized Multi-Chart Replay Bar */}
      <ReplayControlBar visibleChartCount={visibleCount} />
    </div>
  );
}
