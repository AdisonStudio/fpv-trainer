import type { KeyValueStore } from '../input/profile-store';

export interface SplitOptions {
  storageKey: string;
  defaultPct: number; // left share, %
  minPct: number;
  maxPct: number;
}

export const clampPct = (v: number, o: SplitOptions): number => Math.max(o.minPct, Math.min(o.maxPct, v));

/**
 * Drag the handle to set the left share of `container` (CSS var --split); both sides adapt.
 * Double-click restores the default. The share is remembered locally.
 */
export function createSplitter(container: HTMLElement, handle: HTMLElement, storage: KeyValueStore | null, o: SplitOptions): void {
  const set = (pct: number) => container.style.setProperty('--split', `${clampPct(pct, o).toFixed(1)}%`);
  const saved = Number(storage?.getItem(o.storageKey));
  set(Number.isFinite(saved) && saved > 0 ? saved : o.defaultPct);
  let dragging = false;
  const pctAt = (clientX: number) => {
    const r = container.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * 100;
  };
  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    handle.setPointerCapture(e.pointerId);
    handle.classList.add('dragging');
  });
  handle.addEventListener('pointermove', (e) => dragging && set(pctAt(e.clientX)));
  const end = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove('dragging');
    const pct = clampPct(pctAt(e.clientX), o);
    set(pct);
    storage?.setItem(o.storageKey, pct.toFixed(1));
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  handle.addEventListener('dblclick', () => {
    set(o.defaultPct);
    storage?.removeItem(o.storageKey);
  });
}
