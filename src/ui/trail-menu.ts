import { FEATURES } from '../config/features';
import { t } from '../i18n/i18n';
import type { KeyValueStore } from '../input/profile-store';
import { TRAIL_COLOR_BY, type TrailColorBy } from '../render/trail-color';
import { byId, h } from './dom';

export interface TrailOptions {
  showTrail: boolean;
  trailStyle: 'line' | 'ribbon';
  colorBy: TrailColorBy;
  thrustTicks: boolean;
  strobe: boolean;
}

const KEY = 'fpv-trainer.trail';
const DEFAULTS: TrailOptions = { showTrail: true, trailStyle: 'ribbon', colorBy: 'phase', thrustTicks: false, strobe: false };
const HINT: Record<TrailColorBy, 'trail.belly' | 'trail.rampHint' | 'trail.thrustHint'> = { phase: 'trail.belly', speed: 'trail.rampHint', throttle: 'trail.rampHint', thrust: 'trail.thrustHint' };

/** "Trail ▾" menu in the external toolbar. Features switched off in config/features.ts show no control. */
export function createTrailMenu(storage: KeyValueStore | null, onClear: () => void): () => TrailOptions {
  let o: TrailOptions = { ...DEFAULTS };
  try {
    o = { ...DEFAULTS, ...(JSON.parse(storage?.getItem(KEY) ?? '{}') as Partial<TrailOptions>) };
  } catch (e) {
    console.warn('Saved trail options unreadable; using defaults.', e);
  }
  if (o.trailStyle !== 'line') o.trailStyle = 'ribbon'; // older saved styles (e.g. the nose-axis ribbon) map to the flat one
  const save = () => storage?.setItem(KEY, JSON.stringify(o));
  const menu = byId<HTMLDetailsElement>('trail-menu');
  const check = (key: 'showTrail' | 'thrustTicks' | 'strobe', label: string) => {
    const box = h('input', { type: 'checkbox' });
    box.checked = o[key];
    box.addEventListener('change', () => ((o[key] = box.checked), save()));
    return h('label', {}, box, ` ${label}`);
  };
  const select = <K extends 'trailStyle' | 'colorBy'>(key: K, values: readonly TrailOptions[K][], label: (v: TrailOptions[K]) => string) => {
    const el = h('select', {}, ...values.map((v) => h('option', { value: v }, label(v))));
    el.value = o[key];
    el.addEventListener('change', () => ((o[key] = el.value as TrailOptions[K]), save(), sync()));
    return el;
  };
  const hint = h('p', { class: 'muted' });
  const items: HTMLElement[] = [check('showTrail', t('trail.show')), h('button', { onclick: onClear, title: t('ext.clearTitle') }, t('ext.clear'))];
  if (FEATURES.ribbonTrail) items.push(h('label', {}, `${t('trail.style')} `, select('trailStyle', ['line', 'ribbon'] as const, (v) => t(`trail.${v}` as const))));
  const colorSel = select('colorBy', TRAIL_COLOR_BY, (v) => t(`trail.color.${v}` as const));
  if (FEATURES.trailColorBy) items.push(h('label', {}, `${t('trail.colorBy')} `, colorSel));
  if (FEATURES.thrustTicks) items.push(check('thrustTicks', t('trail.ticks')));
  if (FEATURES.strobeGhosts) items.push(check('strobe', t('trail.strobe')));
  const sync = () => {
    // The ribbon has fixed colours (legend shown); "colour by" only applies to the line.
    const ribbon = FEATURES.ribbonTrail && o.trailStyle === 'ribbon';
    colorSel.disabled = ribbon;
    const key = ribbon ? 'trail.belly' : o.colorBy === 'phase' ? null : HINT[o.colorBy];
    hint.textContent = key ? t(key) : '';
    hint.hidden = !key;
  };
  menu.append(h('summary', {}, `${t('ext.trail')} ▾`), h('div', { class: 'menu-body' }, ...items, hint));
  document.addEventListener('pointerdown', (e) => menu.open && !menu.contains(e.target as Node) && (menu.open = false));
  sync();
  // A switched-off feature is forced to its "off" value, whatever was saved.
  return () => ({
    showTrail: o.showTrail,
    trailStyle: FEATURES.ribbonTrail ? o.trailStyle : 'line',
    colorBy: FEATURES.trailColorBy ? o.colorBy : 'phase',
    thrustTicks: FEATURES.thrustTicks && o.thrustTicks,
    strobe: FEATURES.strobeGhosts && o.strobe,
  });
}
