import { PIECES, Piece, isPiece } from '../core/pieces.js';
import { bagOffset } from '../core/bag.js';
import { fumenUrl } from '../core/fumen.js';
import type { SearchRequest, SearchResponse, StepView, MatchView } from './types.js';
import { makeWorker } from './workers.js';
import { initPractice } from './practice.js';
import { initTest } from './test.js';
import { initSettings } from './settings.js';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];

interface State {
  pc: number;
  hold: Piece | null;
  queue: Piece[];
}
const KEY = 'pc-library:state';
const sample: State = { pc: 1, hold: null, queue: [...'ILJOTSZTSZO'] as Piece[] };
let state: State = sample;
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  if (saved && Array.isArray(saved.queue)) state = { pc: saved.pc || 1, hold: saved.hold ?? null, queue: saved.queue.filter(isPiece) };
} catch {}
const history: State[] = [];

let worker: Worker;
let reqId = 0;
let timer = 0;

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {}
}

function set(next: Partial<State>, record = true) {
  if (record) history.push({ ...state, queue: [...state.queue] });
  if (history.length > 100) history.shift();
  state = { ...state, ...next };
  save();
  renderControls();
  clearTimeout(timer);
  timer = window.setTimeout(search, 250);
}

function mino(p: Piece | '_' | 'X', extra = '') {
  return `<i class="m m${p === '_' ? 'E' : p}${extra}"></i>`;
}

function chips(steps: StepView[]) {
  return steps
    .map((s) => `<span class="chip c${s.piece}">${s.hold ? '<small>홀드</small>' : ''}${s.piece}</span>`)
    .join('<span class="ar">›</span>');
}

function board(lines: string[], dim?: string[]) {
  const cells = lines
    .map((row, y) => [...row].map((c, x) => mino(c as Piece, dim && dim[y][x] !== '_' ? ' old' : '')).join(''))
    .join('');
  return `<div class="board">${cells}</div>`;
}

function renderControls() {
  $('pcs').innerHTML = ORD.map((o, i) => {
    const n = i + 1;
    const off = bagOffset(n);
    const bar = Array.from({ length: 7 }, (_, k) => `<b class="${k < off ? 'used' : ''}"></b>`).join('');
    return `<button type="button" class="pc${state.pc === n ? ' on' : ''}" data-pc="${n}" aria-pressed="${state.pc === n}">
      <span>${o} PC</span><span class="bag" title="가방에서 이미 쓴 피스 ${off}개">${bar}</span></button>`;
  }).join('');
  $('holds').innerHTML =
    `<button type="button" class="hp${state.hold === null ? ' on' : ''}" data-hold="">없음</button>` +
    PIECES.map((p) => `<button type="button" class="hp c${p}${state.hold === p ? ' on' : ''}" data-hold="${p}">${p}</button>`).join('');
  const input = $<HTMLInputElement>('queue');
  if (document.activeElement !== input) input.value = state.queue.join('');
  $('qview').innerHTML = state.queue.length
    ? state.queue.map((p, i) => `<span class="chip c${p}${(i + bagOffset(state.pc, !!state.hold)) % 7 === 0 && i ? ' gap' : ''}">${p}</span>`).join('')
    : '<span class="hint">아래 버튼이나 키보드로 순서를 넣어 주세요</span>';
  const off = bagOffset(state.pc, !!state.hold);
  $('baginfo').textContent = `${ORD[state.pc - 1]} PC는 지금 가방에서 ${off}개를 이미 꺼낸 위치에서 시작해요. 첫 ${7 - off}개가 이 가방의 나머지예요.`;
}

function search() {
  const id = ++reqId;
  $('status').textContent = '계산 중…';
  $('results').setAttribute('aria-busy', 'true');
  const req: SearchRequest = { kind: 'search', id, pcNumber: state.pc, queue: state.queue, hold: state.hold };
  worker.postMessage(req);
}

function matchCard(m: MatchView, i: number) {
  const rate = m.rate !== null ? `<div class="rate"><div class="track"><div style="width:${(m.rate * 100).toFixed(1)}%"></div></div><span>성공률 ${(m.rate * 100).toFixed(2)}% <small>(${esc(m.ratio!)})</small></span></div>` : '';
  const finish = m.pcSteps
    ? `<div class="pair"><figure>${board(m.builtLines)}<figcaption>셋업 완성</figcaption></figure><span class="to">→</span>
       <figure>${board(m.finalLines!, m.builtLines)}<figcaption>퍼펙트 클리어</figcaption></figure></div>
       <p class="seq"><b>쌓기</b> ${chips(m.buildSteps)}</p>
       <p class="seq"><b>마무리</b> ${chips(m.pcSteps)}</p>
       <a class="fumen" href="${esc(fumenUrl(m.fumen!))}" target="_blank" rel="noopener">fumen으로 보기</a>`
    : `<div class="pair"><figure>${board(m.builtLines)}<figcaption>셋업 완성</figcaption></figure></div>
       <p class="seq"><b>쌓기</b> ${chips(m.buildSteps)}</p>
       <p class="note">지금 넣은 순서로는 마무리가 정해지지 않아요. 다음 피스를 더 넣어 보세요.${m.holdAfter ? ` 셋업 뒤 홀드: ${m.holdAfter}` : ''}</p>`;
  return `<article class="card${i === 0 ? ' top' : ''}"><header><h3>${esc(m.name)}</h3>${m.pcSteps ? '<span class="ok">PC 가능</span>' : ''}</header>${rate}${finish}</article>`;
}

function randomQueue(): Piece[] {
  const shuffle = (a: Piece[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const off = bagOffset(state.pc, !!state.hold);
  const need = 11 - (state.hold ? 1 : 0);
  const out: Piece[] = shuffle([...PIECES]).slice(0, 7 - off);
  while (out.length < need) out.push(...shuffle([...PIECES]));
  return out.slice(0, need);
}

function initSearch() {
  worker = makeWorker();
  worker.onmessage = (ev: MessageEvent<SearchResponse>) => {
    const r = ev.data;
    if (r.id !== reqId) return;
    $('results').removeAttribute('aria-busy');
    if (r.error) {
      $('status').textContent = `오류: ${r.error}`;
      $('results').innerHTML = '';
      return;
    }
    const found = r.matches.filter((m) => m.pcSteps).length + (r.direct?.length ?? 0);
    $('status').textContent = found ? `PC 방법을 찾았어요 (${(r.ms / 1000).toFixed(1)}초)` : `PC 방법이 없어요 (${(r.ms / 1000).toFixed(1)}초)`;
    let html = r.matches.map(matchCard).join('');
    if (r.direct) {
      html += r.direct.length
        ? r.direct
            .map(
              (d) => `<article class="card${r.matches.length ? '' : ' top'}"><header><h3>솔버가 직접 찾은 PC</h3><span class="ok">PC 가능</span></header>
            <p class="sub">저장된 셋업에 없는 순서라서 솔버로 바로 찾았어요.</p>
            <div class="pair"><figure>${board(d.lines)}<figcaption>퍼펙트 클리어</figcaption></figure></div>
            <p class="seq"><b>순서</b> ${chips(d.steps)}</p>
            <a class="fumen" href="${esc(fumenUrl(d.fumen))}" target="_blank" rel="noopener">fumen으로 보기</a></article>`,
            )
            .join('')
        : `<article class="card empty"><h3>이 순서로는 4줄 PC가 없어요</h3><p class="sub">홀드를 바꾸거나 다른 순서를 넣어 보세요.</p></article>`;
    }
    if (r.shortage)
      html += `<article class="card empty"><h3>피스가 ${r.shortage.need - r.shortage.have}개 더 필요해요</h3><p class="sub">4줄 PC에는 10개가 필요한데 홀드 포함 ${r.shortage.have}개예요.</p></article>`;
    if (!html) html = `<article class="card empty"><h3>맞는 셋업이 없어요</h3></article>`;
    $('results').innerHTML = html;
  };

  $('pcs').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-pc]');
    if (b) set({ pc: Number(b.dataset.pc) });
  });
  $('holds').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-hold]');
    if (b) set({ hold: (b.dataset.hold || null) as Piece | null });
  });
  $('keys').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-k]');
    if (!b) return;
    const k = b.dataset.k!;
    if (k === 'back') set({ queue: state.queue.slice(0, -1) });
    else if (k === 'clear') set({ queue: [] });
    else if (k === 'rand') set({ queue: randomQueue() });
    else if (k === 'undo') {
      const prev = history.pop();
      if (prev) set(prev, false);
    } else if (isPiece(k)) set({ queue: [...state.queue, k] });
  });
  $('queue').addEventListener('input', (e) => {
    const v = (e.target as HTMLInputElement).value.toUpperCase();
    set({ queue: [...v].filter(isPiece) });
  });
  $('queue').addEventListener('blur', renderControls);
  
  $('keys').innerHTML =
    PIECES.map((p) => `<button type="button" class="key c${p}" data-k="${p}" aria-label="${p} 추가">${p}</button>`).join('') +
    `<div class="fns"><button type="button" class="key fn" data-k="back">지우기</button><button type="button" class="key fn" data-k="undo">되돌리기</button>
     <button type="button" class="key fn" data-k="clear">비우기</button><button type="button" class="key fn" data-k="rand">무작위</button></div>`;
  renderControls();
  search();
}

let searchReady = false;
let testReady = false;
function route() {
  const view = location.hash === '#search' ? 'search' : location.hash === '#test' ? 'test' : 'practice';
  document.body.dataset.view = view;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('nav.tabs a'))
    a.setAttribute('aria-current', a.getAttribute('href') === '#' + view ? 'page' : 'false');
  if (view === 'test' && !testReady) {
    testReady = true;
    initTest();
  }
  if (view === 'search' && !searchReady) {
    searchReady = true;
    initSearch();
  }
}
window.addEventListener('hashchange', route);
initSettings();
route();
initPractice();
