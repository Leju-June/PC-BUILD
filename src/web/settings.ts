/** 조작 감도 설정 패널 (ARR, DAS, DCD, SDF) */
import { getHandling, setHandling, DEFAULT_HANDLING, FRAME, Handling } from './input.js';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SDF_INF = 41;

const ROWS: { key: keyof Handling; label: string; desc: string; min: number; max: number }[] = [
  { key: 'arr', label: 'ARR', desc: '자동 이동 간격', min: 0, max: 5 },
  { key: 'das', label: 'DAS', desc: '자동 이동 시작까지', min: 1, max: 20 },
  { key: 'dcd', label: 'DCD', desc: '회전·드롭 뒤 자동 이동 멈춤', min: 0, max: 20 },
  { key: 'sdf', label: 'SDF', desc: '소프트드롭 속도', min: 5, max: SDF_INF },
];

function valueText(key: keyof Handling, v: number) {
  if (key === 'sdf') return v === Infinity ? '∞' : `${v}X`;
  return `${v}F <small>${Math.round(v * FRAME)}ms</small>`;
}

function summary(h: Handling) {
  return `ARR ${h.arr}F · DAS ${h.das}F · DCD ${h.dcd}F · SDF ${h.sdf === Infinity ? '∞' : h.sdf + 'X'}`;
}

function render() {
  const h = getHandling();
  $('hsum').textContent = summary(h);
  for (const r of ROWS) {
    const v = h[r.key];
    $<HTMLInputElement>(`h-${r.key}`).value = String(r.key === 'sdf' && v === Infinity ? SDF_INF : v);
    $(`hv-${r.key}`).innerHTML = valueText(r.key, v);
  }
}

export function initSettings() {
  $('hrows').innerHTML = ROWS.map(
    (r) => `<label class="hrow" for="h-${r.key}"><span class="hl">${r.label}<small>${r.desc}</small></span>
      <input type="range" id="h-${r.key}" min="${r.min}" max="${r.max}" step="1">
      <span class="hv" id="hv-${r.key}"></span></label>`,
  ).join('');
  for (const r of ROWS) {
    $<HTMLInputElement>(`h-${r.key}`).addEventListener('input', (e) => {
      const n = Number((e.target as HTMLInputElement).value);
      setHandling({ ...getHandling(), [r.key]: r.key === 'sdf' && n >= SDF_INF ? Infinity : n });
      render();
    });
  }
  $('hreset').addEventListener('click', () => {
    setHandling({ ...DEFAULT_HANDLING });
    render();
  });
  render();
}
