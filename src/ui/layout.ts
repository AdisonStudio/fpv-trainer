import { isTyping } from '../app/view-controls';
import type { KeyValueStore } from '../input/profile-store';
import { byId, h } from './dom';

export const LAYOUTS = ['external', 'goggle'] as const;
export type Layout = (typeof LAYOUTS)[number];
const LABEL: Record<Layout, string> = { external: '外部主視角', goggle: 'Goggle 主視角' };
const KEY = 'fpv-trainer.layout';

/**
 * Which view gets the big centre area. The two view panels swap places in the DOM, so both
 * WebGL canvases keep their contexts and the flight is not interrupted. L toggles;
 * ?layout=goggle picks one at start; the choice is remembered locally.
 */
export function createLayoutControl(storage: KeyValueStore | null): void {
  const app = byId('app');
  const ext = app.querySelector<HTMLElement>('.ext')!;
  const goggle = app.querySelector<HTMLElement>('.goggle')!;
  const right = app.querySelector<HTMLElement>('.right')!;
  const keyHelp = byId('key-help');
  const select = byId<HTMLSelectElement>('layout-select');
  select.append(...LAYOUTS.map((l) => h('option', { value: l }, LABEL[l])));
  const apply = (layout: Layout) => {
    const big = layout === 'goggle' ? goggle : ext;
    const small = layout === 'goggle' ? ext : goggle;
    app.classList.toggle('layout-goggle', layout === 'goggle');
    app.insertBefore(big, right); // grid child in the "ext" area
    right.prepend(small); // top of the right column
    big.append(keyHelp); // the keyboard card stays on the big view
    select.value = layout;
    storage?.setItem(KEY, layout);
  };
  const fromUrl = LAYOUTS.find((l) => l === new URLSearchParams(location.search).get('layout'));
  const saved = LAYOUTS.find((l) => l === storage?.getItem(KEY));
  select.addEventListener('change', () => apply(select.value as Layout));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyL' && !isTyping(e) && !e.repeat) apply(select.value === 'goggle' ? 'external' : 'goggle');
  });
  apply(fromUrl ?? saved ?? 'external');
}
