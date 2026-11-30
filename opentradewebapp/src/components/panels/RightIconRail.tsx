'use client';

import React from 'react';
import { useTrading } from '@/lib/store';
import { RightPanelTab } from '@/types/trading';
import {
  AlarmClock,
  ArrowLeftRight,
  BookOpen,
  Calendar,
  Flame,
  HelpCircle,
  Layers,
  List,
  ListOrdered,
  TableProperties,
} from 'lucide-react';

const RAIL_ITEMS: { id: RightPanelTab; label: string; icon: React.ReactNode }[] = [
  { id: 'watchlist', label: 'Watchlist, details and news', icon: <List className="h-4 w-4" /> },
  {
    id: 'options',
    label: 'Options Chain & Strategy Builder (Alt+O)',
    icon: (
      <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M9 2.5v13M2.5 6h4.5M2.5 12h4.5M11 6h4.5M11 12h4.5" strokeLinecap="round" />
        <circle cx="9" cy="9" r="1.5" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  { id: 'alerts', label: 'Alerts', icon: <AlarmClock className="h-4 w-4" /> },
  { id: 'data_window', label: 'Data Window', icon: <TableProperties className="h-4 w-4" /> },
  { id: 'hotlists', label: 'Hotlists', icon: <Flame className="h-4 w-4" /> },
  { id: 'calendar', label: 'Economic Calendar', icon: <Calendar className="h-4 w-4" /> },
  { id: 'dom', label: 'Depth of Market (DOM / Order Book)', icon: <ListOrdered className="h-4 w-4" /> },
  { id: 'order_panel', label: 'Order Panel (Paper Trading)', icon: <ArrowLeftRight className="h-4 w-4" /> },
  { id: 'journal', label: 'Ideas & Trading Notes', icon: <BookOpen className="h-4 w-4" /> },
  { id: 'object_tree', label: 'Object Tree', icon: <Layers className="h-4 w-4" /> },
];

export function RightIconRail() {
  const {
    rightPanelOpen,
    setRightPanelOpen,
    rightPanelTab,
    setRightPanelTab,
    setShortcutsModalOpen,
    alerts,
    positions,
  } = useTrading();

  const activeAlertsCount = alerts.filter((a) => a.active).length;

  const handleClick = (tab: RightPanelTab) => {
    if (rightPanelOpen && rightPanelTab === tab) {
      setRightPanelOpen(false);
    } else {
      setRightPanelTab(tab);
      setRightPanelOpen(true);
    }
  };

  return (
    <aside className="no-scrollbar relative z-40 flex w-[44px] shrink-0 flex-col items-center justify-between overflow-y-auto border-l border-tv-border bg-tv-surface py-1.5">
      <div className="flex flex-col items-center gap-1">
        {RAIL_ITEMS.map((item) => {
          const isActive = rightPanelOpen && rightPanelTab === item.id;
          return (
            <button
              key={item.id}
              title={item.label}
              onClick={() => handleClick(item.id)}
              className={`relative flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-md transition-colors ${
                isActive
                  ? 'bg-tv-blue/15 text-tv-blue'
                  : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
              }`}
            >
              {item.icon}
              {item.id === 'alerts' && activeAlertsCount > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-amber-500 px-0.5 text-[9px] font-bold text-black">
                  {activeAlertsCount}
                </span>
              )}
              {item.id === 'order_panel' && positions.length > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-tv-blue px-0.5 text-[9px] font-bold text-white">
                  {positions.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Help / Keyboard Shortcuts Button */}
      <button
        title="Keyboard Shortcuts (?)"
        onClick={() => setShortcutsModalOpen(true)}
        className="flex h-[34px] w-[34px] items-center justify-center rounded text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
      >
        <HelpCircle className="h-4 w-4" />
      </button>
    </aside>
  );
}
