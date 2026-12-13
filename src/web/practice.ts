/**
 * 연습 모드: 사진 셋업(기초)에서 1st PC를 직접 놓아 보고, 이어서 2nd PC까지 연습한다.
 */
import { PIECES, Piece, SHAPES, isPiece } from '../core/pieces.js';
import { Field } from '../core/field.js';
import { Game, makeBags, rng, PC_LINES } from './game.js';
import { makeWorker } from './workers.js';
import type { CheckRequest, CheckResponse, StepView, ExamplesRequest, ExamplesResponse, Example } from './types.js';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];
const ord = (n: number) => ORD[n - 1] ?? `${n}th`;
const VISIBLE = 8;

/** 사진 속 기초 셋업 (첫 가방 7개) */
export const BASIC_FIELD = Field.parse(['ZZ____ILLL', 'TZZ___ILOO', 'TTSS__IJOO', 'TSS___IJJJ']);
/** 같은 셋업에서 I를 놓지 않고 홀드에 둔 판 */
export const BASIC_FIELD_NO_I = Field.parse(['ZZ_____LLL', 'TZZ____LOO', 'TTSS___JOO', 'TSS____JJJ']);

type Stage = 'basic1' | 'basic2' | 'empty';
const STAGES: { id: Stage; label: string; desc: string }[] = [
  { id: 'basic1', label: '1st PC 기초', desc: '기초 셋업이 쌓인 상태에서 다음 가방으로 1st PC를 마무리해요. 성공하면 2nd PC로 이어져요.' },
  { id: 'basic2', label: '2nd PC 바로', desc: '기초 셋업의 1st PC를 끝낸 상태(남은 피스와 홀드 그대로)에서 2nd PC를 시작해요.' },
  { id: 'empty', label: '빈 판부터', desc: '첫 가방부터 직접 셋업을 쌓아 1st PC를 해요.' },
];

interface Snap {
  field: Field;
  next: number;
  hold: Piece | null;
  holdUsed: boolean;
  cur: Game['cur'];
  placed: number;
  pcNumber: number;
  placedThisPC: number;
  clearedThisPC: number;
  dead: boolean;
}

const KEY = 'pc-library:practice';
/** hold: '' = 비움, '?' = 무작위, 아니면 그 피스 */
let prefs = { stage: 'basic1' as Stage, hint: true, prefix: '', hold: '?', setup: 'i' as 'i' | 'noi' };
/** 첫 셋업에서 I를 놓지 않았으면 I는 홀드에 있다 */
const noI = () => prefs.setup === 'noi';
const setupField = () => (noI() ? BASIC_FIELD_NO_I : BASIC_FIELD);
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) ?? '{}'));
} catch {}
const savePrefs = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {}
};

let seed = (Math.random() * 2 ** 31) | 0;
let game: Game | null = null;
let undo: Snap[] = [];
let pcs = 0;
let lastCheck: CheckResponse | null = null;
let checkId = 0;
let checker: Worker | null = null;
let busy = false;
let showAnswer = false;
let intro = '';
let exWorker: Worker | null = null;
let exId = 0;

const prefixPieces = () => [...prefs.prefix].filter(isPiece) as Piece[];

/** 첫 모양을 만든 뒤 홀드에 든 피스 (다음 가방에서 먼저 꺼낸 피스) */
function startHold(): Piece | null {
  if (noI()) return 'I';
  if (prefs.hold === '') return null;
  if (isPiece(prefs.hold)) return prefs.hold;
  const pool = PIECES.filter((p) => !prefixPieces().includes(p));
  return pool[Math.floor(rng(seed ^ 0x5bd1e995)() * pool.length)];
}
let curHold: Piece | null = null;
const label = () => (curHold ? `홀드 ${curHold} + ` : '') + prefs.prefix;

function boardHtml(lines: string[], cls = 'board sm') {
  return `<div class="${cls}">${lines.map((r) => [...r].map((c) => `<i class="m m${c === '_' ? 'E' : c}"></i>`).join('')).join('')}</div>`;
}

function exampleHtml(e: Example) {
  return `<figure class="ex">${boardHtml(e.lines)}<figcaption class="seq">${chips(e.steps)}</figcaption></figure>`;
}

function renderExamples(res: ExamplesResponse | null) {
  const box = $('pex');
  const pre = label();
  if (prefs.stage !== 'basic1' || !prefs.prefix) {
    box.innerHTML = '';
    return;
  }
  if (!res) {
    box.innerHTML = `<h2>${pre}로 시작할 때 예제</h2><p class="sub">찾는 중…</p>`;
    return;
  }
  if (res.error) {
    box.innerHTML = `<p class="sub">오류: ${res.error.replace(/[<>&]/g, '')}</p>`;
    return;
  }
  let html = `<h2>${pre}로 시작할 때 예제</h2>`;
  if (res.exact.length) {
    html += `<p class="sub">이 순서 그대로 PC가 되는 방법 ${res.exact.length}가지예요 (판 모양이 다른 것만, 홀드를 적게 쓰는 순).</p><div class="exs">${res.exact.map(exampleHtml).join('')}</div>`;
  } else if (res.rescue.length) {
    const have = prefixPieces().length + (curHold ? 1 : 0);
    const need = (PC_LINES * 10 - setupField().filledCount()) / 4;
    html += have < need
      ? `<p class="sub">${pre}만으로는 피스가 모자라요. 다음 피스에 따라 이렇게 놓으면 돼요.</p>`
      : `<p class="sub">${pre}만으로는 PC가 안 돼요. 다음 피스가 아래처럼 오면 가능해요.</p>`;
    html += res.rescue
      .map((r) => `<h3 class="next">다음이 <span class="chip c${r.piece}">${r.piece}</span>일 때</h3><div class="exs">${r.examples.map(exampleHtml).join('')}</div>`)
      .join('');
    const fail = PIECES.filter((p) => !prefs.prefix.includes(p) && (noI() || p !== curHold) && !res.rescue.some((r) => r.piece === p));
    if (fail.length) html += `<p class="sub">다음이 ${fail.join(', ')}이면 PC가 안 돼요.</p>`;
  } else {
    html += `<p class="sub">이 순서로 시작하면 다음에 무엇이 와도 PC가 안 돼요.</p>`;
  }
  if (html.includes('<small>홀드</small>'))
    html += `<p class="sub">"홀드"가 붙은 피스는 지금 피스를 홀드에 넣거나 홀드와 바꿔서 놓는다는 뜻이에요.</p>`;
  box.innerHTML = html;
}

function loadExamples() {
  renderExamples(null);
  if (prefs.stage !== 'basic1' || !prefs.prefix) return;
  exWorker?.terminate();
  exWorker = makeWorker();
  const id = ++exId;
  exWorker.onmessage = (ev: MessageEvent<ExamplesResponse>) => {
    if (ev.data.id === id) renderExamples(ev.data);
  };
  const req: ExamplesRequest = {
    kind: 'examples',
    id,
    lines: setupField().toLines(4),
    prefix: prefixPieces(),
    hold: curHold,
    pcLines: PC_LINES,
  };
  exWorker.postMessage(req);
}

function applyPrefix(raw: string) {
  const ps = [...raw.toUpperCase()].filter(isPiece) as Piece[];
  const err = $('pqerr');
  if (new Set(ps).size !== ps.length) {
    err.textContent = '한 가방에는 같은 피스가 두 번 나오지 않아요.';
    return;
  }
  if (!noI() && isPiece(prefs.hold) && ps.includes(prefs.hold)) {
    err.textContent = `홀드의 ${prefs.hold}도 다음 가방에서 나온 피스라서 순서에 또 넣을 수 없어요.`;
    return;
  }
  err.textContent = '';
  prefs.prefix = ps.join('');
  savePrefs();
  start('basic1', true);
}

function snap(g: Game): Snap {
  return {
    field: g.field.clone(),
    next: g.next,
    hold: g.hold,
    holdUsed: g.holdUsed,
    cur: g.cur && { ...g.cur },
    placed: g.placed,
    pcNumber: g.pcNumber,
    placedThisPC: g.placedThisPC,
    clearedThisPC: g.clearedThisPC,
    dead: g.dead,
  };
}
function restore(g: Game, s: Snap) {
  Object.assign(g, { ...s, field: s.field.clone(), cur: s.cur && { ...s.cur } });
}

function check(field: Field, queue: Piece[], hold: Piece | null, pcLines: number): Promise<CheckResponse> {
  if (busy && checker) {
    checker.terminate();
    checker = null;
  }
  checker ??= makeWorker();
  const id = ++checkId;
  busy = true;
  const w = checker;
  return new Promise((resolve) => {
    w.onmessage = (ev: MessageEvent<CheckResponse>) => {
      if (ev.data.id !== id) return;
      busy = false;
      resolve(ev.data);
    };
    const req: CheckRequest = { kind: 'check', id, lines: field.toLines(field.height), queue, hold, pcLines };
    w.postMessage(req);
  });
}

async function runCheck() {
  if (!game) return;
  lastCheck = null;
  renderVerdict();
  if (game.dead) return;
  const need = game.piecesNeeded();
  const id = checkId + 1;
  const res = await check(game.field, game.upcoming(need), game.hold, game.linesLeft());
  if (res.id !== id || res.id !== checkId) return;
  lastCheck = res;
  renderVerdict();
}

async function start(stage: Stage, newSeed = false) {
  if (newSeed) seed = (Math.random() * 2 ** 31) | 0;
  prefs.stage = stage;
  savePrefs();
  undo = [];
  showAnswer = false;
  intro = '';
  game = null;
  renderAll();
  curHold = null;
  if (stage === 'basic1') {
    curHold = startHold();
    // I를 안 놓은 셋업이면 홀드의 I는 첫 가방 것이라 다음 가방은 7개가 그대로 나온다
    const fromBag2 = curHold && !noI();
    const q = makeBags(seed, 14, fromBag2 ? [curHold!, ...prefixPieces()] : prefixPieces());
    game = new Game(setupField(), fromBag2 ? q.slice(1) : q, curHold, 1);
  } else if (stage === 'empty') {
    game = new Game(Field.empty(0), makeBags(seed, 14), null, 1);
  } else {
    // 기초 셋업에서 1st PC가 되는 가방이 나올 때까지 뽑는다
    $('pverdict').textContent = '1st PC를 끝낸 상태를 만드는 중…';
    for (let tries = 0; tries < 30; tries++) {
      const h = noI() ? 'I' : prefs.hold === '' ? null : PIECES[Math.floor(rng(seed ^ 0x5bd1e995)() * 7)];
      const all = makeBags(seed, 14, h && !noI() ? [h] : []);
      const queue = h && !noI() ? all.slice(1) : all;
      const res = await check(setupField(), queue.slice(0, noI() ? 5 : 4), h, PC_LINES);
      if (res.possible && res.steps) {
        game = new Game(Field.empty(0), queue.slice(res.nextIndex), res.holdAfter, 2);
        intro =
          (noI() ? 'I를 홀드에 둔 셋업에서 ' : h ? `첫 모양 뒤 홀드 ${h}에서 ` : '') +
          `1st PC를 ${res.steps.map((s) => (s.hold ? '홀드 ' : '') + s.piece).join(' → ')} 로 끝냈다고 보고 시작해요.`;
        break;
      }
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    }
  }
  renderAll();
  loadExamples();
  runCheck();
}

function act(fn: (g: Game) => unknown, lockAction = false) {
  if (!game || game.dead) return;
  if (lockAction) undo.push(snap(game));
  const r = fn(game) as ReturnType<Game['hardDrop']> | boolean;
  if (lockAction && r && typeof r === 'object') {
    showAnswer = false;
    if (r.pc) {
      pcs++;
      toast(`${ord(game.pcNumber - 1)} PC 성공! 이어서 ${ord(game.pcNumber)} PC`);
    } else if (r.over) {
      toast(`${PC_LINES}줄을 넘었어요. 되돌리기나 다시를 눌러 보세요`, true);
    }
    runCheck();
  }
  renderAll();
}

let toastTimer = 0;
function toast(msg: string, bad = false) {
  const t = $('ptoast');
  t.textContent = msg;
  t.className = bad ? 'show bad' : 'show';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.className = ''), 2600);
}

function mini(p: Piece | null) {
  if (!p) return '<div class="mini"></div>';
  const cells = SHAPES[p][0];
  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const minX = Math.min(...xs);
  const maxY = Math.max(...ys);
  const w = Math.max(...xs) - minX + 1;
  const h = maxY - Math.min(...ys) + 1;
  const grid: string[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const on = cells.some((c) => c[0] - minX === x && maxY - c[1] === y);
      grid.push(`<i class="m ${on ? 'm' + p : 'mN'}"></i>`);
    }
  return `<div class="mini" style="grid-template-columns:repeat(${w},var(--s))">${grid.join('')}</div>`;
}

function renderBoard() {
  const b = $('pboard');
  if (!game) {
    b.innerHTML = '';
    return;
  }
  const cur = game.cur ? game.cells(game.cur) : [];
  const g = game.ghost();
  const ghost = g ? game.cells(g) : [];
  const lim = game.linesLeft();
  const out: string[] = [];
  for (let y = VISIBLE - 1; y >= 0; y--)
    for (let x = 0; x < 10; x++) {
      const f = game.field.get(x, y);
      let cls = f === '_' ? 'mE' : 'm' + f;
      if (cur.some((c) => c[0] === x && c[1] === y)) cls = 'm' + game.cur!.piece + ' live';
      else if (f === '_' && ghost.some((c) => c[0] === x && c[1] === y)) cls = 'mE ghost g' + game.cur!.piece;
      if (y >= lim) cls += ' above';
      if (y === lim - 1) cls += ' edge';
      out.push(`<i class="m ${cls}"></i>`);
    }
  b.innerHTML = out.join('');
}

function chips(steps: StepView[]) {
  return steps
    .map((s) => `<span class="chip c${s.piece}">${s.hold ? '<small>홀드</small>' : ''}${s.piece}</span>`)
    .join('<span class="ar">›</span>');
}

function renderVerdict() {
  const v = $('pverdict');
  const a = $('panswer');
  if (!game) return;
  if (game.dead) {
    v.textContent = `${PC_LINES}줄을 넘어서 이번 PC는 실패예요.`;
    v.className = 'verdict no';
  } else if (!lastCheck) {
    v.textContent = prefs.hint ? '확인 중…' : '';
    v.className = 'verdict';
  } else if (!prefs.hint) {
    v.textContent = '';
    v.className = 'verdict';
  } else if (lastCheck.possible) {
    v.textContent = '지금 상태에서 PC 가능해요';
    v.className = 'verdict yes';
  } else {
    v.textContent = '이대로는 PC가 안 돼요 (실제로 나올 피스 기준)';
    v.className = 'verdict no';
  }
  if (showAnswer && lastCheck) {
    a.innerHTML = lastCheck.possible
      ? `${boardHtml(lastCheck.solvedLines!)}<p class="seq"><b>순서</b> ${chips(lastCheck.steps!)}</p>`
      : '<p class="sub">지금 상태와 나올 피스로는 PC 방법이 없어요. 되돌리기로 한 수 전으로 가 보세요.</p>';
  } else if (showAnswer) a.innerHTML = '<p class="sub">계산 중…</p>';
  else a.innerHTML = '';
}

function renderAll() {
  $('pstages').innerHTML = STAGES.map(
    (s) => `<button type="button" data-stage="${s.id}" class="${prefs.stage === s.id ? 'on' : ''}" aria-pressed="${prefs.stage === s.id}">${s.label}</button>`,
  ).join('');
  const st = STAGES.find((s) => s.id === prefs.stage)!;
  $('psetupbox').hidden = prefs.stage === 'empty';
  $('pqholdrow').hidden = noI();
  $('psetup').innerHTML = (
    [
      ['i', 'I 세움'],
      ['noi', 'I 안 놓음 (홀드 I)'],
    ] as const
  )
    .map(([v, t]) => `<button type="button" data-setup="${v}" class="${prefs.setup === v ? 'on' : ''}" aria-pressed="${prefs.setup === v}">${t}</button>`)
    .join('');
  $('pprefix').hidden = prefs.stage !== 'basic1';
  const hopts: [string, string][] = [['', '비움'], ['?', '무작위'], ...PIECES.map((p) => [p, p] as [string, string])];
  $('pqhold').innerHTML = hopts
    .map(
      ([v, t]) =>
        `<button type="button" data-qh="${v}" class="hp${isPiece(v) ? ' c' + v : ''}${prefs.hold === v ? ' on' : ''}" aria-pressed="${prefs.hold === v}">${t}</button>`,
    )
    .join('');
  const pq = $<HTMLInputElement>('pq');
  if (document.activeElement !== pq) pq.value = prefs.prefix;
  $('pdesc').textContent = intro || st.desc;
  $<HTMLInputElement>('phint').checked = prefs.hint;
  if (game) {
    $('phold').innerHTML = mini(game.hold);
    $('phold').classList.toggle('used', game.holdUsed);
    $('pnext').innerHTML = game.queue.slice(game.next, game.next + 5).map(mini).join('');
    $('pinfo').innerHTML = `<b>${ord(game.pcNumber)} PC</b> · PC까지 피스 ${Math.max(0, game.piecesNeeded())}개 · 성공 ${pcs}번`;
  }
  renderBoard();
  renderVerdict();
}

function onKey(e: KeyboardEvent) {
  if (location.hash === '#search') return;
  const t = e.target as HTMLElement;
  if (t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'text') return;
  const map: Record<string, () => void> = {
    ArrowLeft: () => act((g) => g.left()),
    ArrowRight: () => act((g) => g.right()),
    ArrowDown: () =>
      act((g) => {
        if (e.shiftKey) while (g.softDrop());
        else g.softDrop();
      }),
    ArrowUp: () => act((g) => g.rotate(1)),
    KeyX: () => act((g) => g.rotate(1)),
    KeyZ: () => act((g) => g.rotate(3)),
    ControlLeft: () => act((g) => g.rotate(3)),
    KeyC: () => act((g) => g.doHold()),
    ShiftLeft: () => act((g) => g.doHold()),
    Space: () => act((g) => g.hardDrop(), true),
    KeyR: () => start(prefs.stage),
    Backspace: () => doUndo(),
  };
  const f = map[e.code];
  if (!f) return;
  e.preventDefault();
  f();
}

function doUndo() {
  const s = undo.pop();
  if (!s || !game) return;
  restore(game, s);
  showAnswer = false;
  renderAll();
  runCheck();
}

export function initPractice() {
  document.addEventListener('keydown', onKey);
  $('pstages').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-stage]');
    if (b) start(b.dataset.stage as Stage, true);
  });
  $('ppad').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-a]');
    if (!b) return;
    const a = b.dataset.a!;
    if (a === 'drop') act((g) => g.hardDrop(), true);
    else if (a === 'left') act((g) => g.left());
    else if (a === 'right') act((g) => g.right());
    else if (a === 'sl') act((g) => g.slide(-1));
    else if (a === 'sr') act((g) => g.slide(1));
    else if (a === 'soft') act((g) => g.softDrop());
    else if (a === 'cw') act((g) => g.rotate(1));
    else if (a === 'ccw') act((g) => g.rotate(3));
    else if (a === 'hold') act((g) => g.doHold());
  });
  $('pqform').addEventListener('submit', (e) => {
    e.preventDefault();
    applyPrefix($<HTMLInputElement>('pq').value);
  });
  $('psetup').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-setup]');
    if (!b || b.dataset.setup === prefs.setup) return;
    prefs.setup = b.dataset.setup as 'i' | 'noi';
    savePrefs();
    if (prefs.stage === 'basic1') applyPrefix($<HTMLInputElement>('pq').value);
    else start(prefs.stage, true);
  });
  $('pqhold').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-qh]');
    if (!b) return;
    const prev = prefs.hold;
    prefs.hold = b.dataset.qh!;
    const pq = $<HTMLInputElement>('pq');
    // 홀드와 겹치는 피스는 순서에서 뺀다
    if (isPiece(prefs.hold)) pq.value = [...pq.value.toUpperCase()].filter((c) => c !== prefs.hold).join('');
    if (prev !== prefs.hold) applyPrefix(pq.value);
  });
  $('pqclear').addEventListener('click', () => {
    $<HTMLInputElement>('pq').value = '';
    applyPrefix('');
  });
  $('pretry').addEventListener('click', () => start(prefs.stage));
  $('pnew').addEventListener('click', () => start(prefs.stage, true));
  $('pundo').addEventListener('click', doUndo);
  $('pshow').addEventListener('click', () => {
    showAnswer = !showAnswer;
    renderVerdict();
  });
  $('phint').addEventListener('change', (e) => {
    prefs.hint = (e.target as HTMLInputElement).checked;
    savePrefs();
    renderVerdict();
  });
  start(prefs.stage);
}
