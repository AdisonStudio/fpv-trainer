import { KEY_HELP } from '../input/keyboard';
import { byId, h } from './dom';

/** "No controller: keyboard fallback" card on the external view; collapses to a small button. */
export function createKeyHelp(): (visible: boolean) => void {
  const root = byId('key-help');
  let collapsed = false;
  const body = h('div', {},
    ...KEY_HELP.map(([keys, action]) => h('div', {}, ...keys.split(' ').map((k) => h('kbd', {}, k)), action)),
    h('p', {}, '接上遙控器後先動一下搖桿，瀏覽器才會露出裝置；校正完成後自動改用遙控器。'));
  const toggle = h('button', { class: 'mini', onclick: () => {
    collapsed = !collapsed;
    sync();
  } });
  const title = h('h3', {}, '沒有遙控器：鍵盤操作 ', toggle);
  const sync = () => {
    body.hidden = collapsed;
    title.firstChild!.textContent = collapsed ? '⌨ 鍵盤 ' : '沒有遙控器：鍵盤操作 ';
    toggle.textContent = collapsed ? '展開' : '收合';
  };
  root.append(title, body);
  sync();
  return (visible) => {
    root.hidden = !visible;
  };
}
