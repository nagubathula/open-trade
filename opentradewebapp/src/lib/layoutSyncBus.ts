'use client';

export interface CrosshairSyncEvent {
  sourcePaneId: string;
  time: number | null;
  price: number | null;
}

export interface RangeSyncEvent {
  sourcePaneId: string;
  fromTime: number;
  toTime: number;
  rightTime: number;
}

export interface OiHoverSyncEvent {
  sourcePaneId: string;
  symbol: string;
  strike: number | null;
}

type CrosshairListener = (evt: CrosshairSyncEvent) => void;
type RangeListener = (evt: RangeSyncEvent) => void;
type OiHoverListener = (evt: OiHoverSyncEvent) => void;

/**
 * Zero-React-Overhead 60fps Sync Bus for Multi-Chart Layouts:
 * Synchronizes Crosshair, Time, Date Range, and OI Profile strike hover smoothly
 * across up to 16 simultaneous charts without triggering React tree re-renders.
 */
class LayoutSyncBus {
  private crosshairListeners = new Set<CrosshairListener>();
  private rangeListeners = new Set<RangeListener>();
  private oiHoverListeners = new Set<OiHoverListener>();

  subscribeCrosshair(fn: CrosshairListener): () => void {
    this.crosshairListeners.add(fn);
    return () => this.crosshairListeners.delete(fn);
  }

  emitCrosshair(evt: CrosshairSyncEvent) {
    this.crosshairListeners.forEach((fn) => fn(evt));
  }

  subscribeRange(fn: RangeListener): () => void {
    this.rangeListeners.add(fn);
    return () => this.rangeListeners.delete(fn);
  }

  emitRange(evt: RangeSyncEvent) {
    this.rangeListeners.forEach((fn) => fn(evt));
  }

  subscribeOiHover(fn: OiHoverListener): () => void {
    this.oiHoverListeners.add(fn);
    return () => this.oiHoverListeners.delete(fn);
  }

  emitOiHover(evt: OiHoverSyncEvent) {
    this.oiHoverListeners.forEach((fn) => fn(evt));
  }
}

export const layoutSyncBus = new LayoutSyncBus();
