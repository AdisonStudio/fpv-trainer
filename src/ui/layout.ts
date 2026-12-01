import { isTyping } from '../app/view-controls';
import { t } from '../i18n/i18n';
import type { KeyValueStore } from '../input/profile-store';
import { byId, h } from './dom';
import { createSplitter } from './splitter';

/** Which view sits on the left of the top row (the ids keep earlier saved choices valid). */
export const LAYOUTS = ['goggle', 'external'] as const;
export type Layout = (typeof LAYOUTS)[number];
const KEY = 'fpv-trainer.layout';

/**
 * Top row: goggle | splitter | external. L (or the menu) swaps the two views; the panels move
 * in the DOM, so both WebGL canvases keep their contexts and the flight continues.
 * Also wires both row splitters (views, and instructions | settings).
 */
export function createLayoutControl(storage: KeyValueStore | null): void {
  const views = byId('views');
  const goggle = views.querySelector<HTMLElement>('.goggle')!;
  const ext = views.querySelector<HTMLElement>('.ext')!;
  const handle = byId('views-split');
  const select = byId<HTMLSelectElement>('layout-select');
  select.append(...LAYOUTS.map((l) => h('option', { value: l }, t(`layout.${l}` as const))));
  const apply = (layout: Layout) => {
    const [left, right] = layout === 'goggle' ? [goggle, ext] : [ext, goggle];
    views.replaceChildren(left, handle, right);
    select.value = layout;
    storage?.setItem(KEY, layout);
  };
  const fromUrl = LAYOUTS.find((l) => l === new URLSearchParams(location.search).get('layout'));
  const saved = LAYOUTS.find((l) => l === storage?.getItem(KEY));
  select.addEventListener('change', () => apply(select.value as Layout));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyL' && !isTyping(e) && !e.repeat) apply(select.value === 'goggle' ? 'external' : 'goggle');
  });
  apply(fromUrl ?? saved ?? 'goggle');
  // Left share of the top row: about 4:3 for the goggle at 1920 × 1080 by default.
  createSplitter(views, handle, storage, { storageKey: 'fpv-trainer.split.views', defaultPct: 38, minPct: 15, maxPct: 85 });
  createSplitter(byId('lower'), byId('lower-split'), storage, { storageKey: 'fpv-trainer.split.lower', defaultPct: 50, minPct: 25, maxPct: 75 });
}
