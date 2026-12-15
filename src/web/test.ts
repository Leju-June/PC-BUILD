/**
 * 테스트 모드: 빈 판에서 기초 셋업을 쌓고 1st PC까지 시간을 잰다.
 * 셋업이 완성되면 실제로 나올 피스 기준으로 PC 가능 여부를 몰래 계산해 두고,
 * 끝나면 (PC 성공 / 불가능 선언 / 4줄 초과) 결과를 페이지 DB에 한 판씩 저장한다.
 */
import { Piece } from '../core/pieces.js';
import { Field } from '../core/field.js';
import { Game, makeBags, PC_LINES } from './game.js';
import { makeWorker } from './workers.js';
import { BUILD_TARGETS, matchTarget, fitsSomeTarget } from './setups.js';
import { mini, chips, boardHtml, playBoardHtml } from './ui.js';
import type { CheckRequest, CheckResponse } from './types.js';
import { InputController, Action, getHandling } from './input.js';
import { impossibleVerdict, rejudge } from './judge.js';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export type Outcome =
  | 'pc' // PC 성공
  | 'impossible_correct' // 불가능을 맞게 선언
  | 'impossible_wrong' // 가능했는데 불가능 선언
  | 'fail_possible' // 가능했는데 4줄을 넘김
  | 'fail_impossible' // 불가능했는데 선언하지 않고 시도하다 4줄을 넘김
  | 'fail_unknown'; // 셋업을 못 만든 채 4줄을 넘김

export const OUTCOME_LABEL: Record<Outcome, string> = {
  pc: 'PC 성공',
  impossible_correct: '불가능 맞힘',
  impossible_wrong: '불가능 오판',
  fail_possible: '실패 (가능했음)',
  fail_impossible: '놓침 (불가능했음)',
  fail_unknown: '실패 (셋업 전)',
};

/** DB에 저장하는 한 판의 기록 */
export interface TrialRecord {
  /** 2부터 "불가능"을 셋업 완성 순간 기준으로 판정해요. 1은 누른 순간 기준이었어요. */
  v: 1 | 2;
  /** 시작 시각 (기기 시간대 포함 ISO) */
  started_at: string;
  started_ms: number;
  seed: number;
  /** 처음 21피스 (첫 3가방) */
  queue: string;
  /** 완성한 셋업 id, 셋업을 못 만들었으면 'other' */
  setup: string;
  /** 시작부터 셋업 완성까지 (ms) */
  build_ms: number | null;
  /** 셋업 완성 시점 홀드 */
  hold_at_build: Piece | null;
  /** 셋업 완성 시점에 실제로 나올 피스로 PC가 가능했는지 */
  possible_at_build: boolean | null;
  /** 끝난 시점(선언·실패)에 PC가 가능했는지 */
  possible_at_end: boolean | null;
  outcome: Outcome;
  /** PC 성공 또는 불가능을 맞힘 */
  correct: boolean;
  /** 시작부터 1st PC까지 (ms), PC를 못 했으면 null */
  pc_ms: number | null;
  /** 시작부터 불가능 선언까지 (ms) */
  declare_ms: number | null;
  /** 시작부터 끝까지 (ms) */
  total_ms: number;
  pieces: number;
  holds: number;
  /** 이동·회전·홀드·드롭 입력 수 */
  inputs: number;
  /** 셋업 완성 시점에 솔버가 찾은 해 (가능했을 때) */
  answer: string | null;
  /** 이 판의 조작 감도 (프레임, sdf는 null이면 ∞) */
  handling: { arr: number; das: number; dcd: number; sdf: number | null };
  /** 판정 기준을 바꾸면서 다시 판정한 예전 기록의 원래 결과 */
  rejudged_from?: Outcome;
}

type Phase = 'idle' | 'countdown' | 'build' | 'solve' | 'judging' | 'done';

let phase: Phase = 'idle';
let game: Game | null = null;
let seed = 0;
let t0 = 0;
let rec: Partial<TrialRecord> = {};
let answer: CheckResponse | null = null;
let raf = 0;
let worker: Worker | null = null;
let checkId = 0;
/** 셋업 완성 시점 판정이 끝나기를 기다릴 때 */
let buildCheck: Promise<void> | null = null;

// ---------- DB ----------
interface Store {
  col: { doc(id: string): { set(d: object): Promise<void> } } & {
    orderBy(f: string, d?: string): { limit(n: number): { onSnapshot(n: (s: any) => void, e: (err: any) => void): () => void } };
  };
}
let store: Store | null = null;
let dbState: 'loading' | 'ready' | 'off' = 'loading';
let records: (TrialRecord & { id: string })[] = [];
const unsaved: (TrialRecord & { id: string })[] = [];
let downloads: { save(r: { filename: string; data: string }): Promise<unknown> } | null = null;

async function initDb() {
  const c = (window as unknown as { claude?: { use(n: string): Promise<any> } }).claude;
  if (!c?.use) {
    dbState = 'off';
    renderStats();
    return;
  }
  c.use('downloads').then((d) => {
    downloads = d;
    renderStats();
  });
  const timer = window.setTimeout(() => {
    if (dbState === 'loading') {
      $('tdbnote').textContent = '기록 저장소에 아직 연결하지 못했어요. 이번 기록은 화면에만 남아요.';
    }
  }, 10000);
  try {
    const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
    const uid = user ? await user.id() : null;
    if (!db || !uid) throw new Error('no db');
    const col = db.collection(`trials/${uid}/runs`);
    store = { col };
    col
      .orderBy('started_ms', 'desc')
      .limit(1000)
      .onSnapshot(
        (snap: any) => {
          clearTimeout(timer);
          dbState = 'ready';
          records = snap.docs.map((d: any) => ({ ...rejudge(d.data() as TrialRecord), id: d.id }));
          renderStats();
        },
        () => {
          clearTimeout(timer);
          dbState = 'off';
          renderStats();
        },
      );
  } catch {
    clearTimeout(timer);
    dbState = 'off';
    renderStats();
  }
}

async function save(r: TrialRecord & { id: string }) {
  if (!store) {
    unsaved.push(r);
    renderStats();
    return;
  }
  try {
    const { id, ...data } = r;
    await store.col.doc(id).set(data);
    $('tsave').textContent = '기록을 저장했어요.';
  } catch (e) {
    unsaved.push(r);
    const code = (e as { code?: string }).code;
    $('tsave').textContent =
      code === 'quota_exceeded' ? '저장 공간이 가득 차서 저장하지 못했어요.' : '저장하지 못했어요. 아래 "다시 저장"을 눌러 주세요.';
    renderStats();
  }
}

// ---------- 판정 ----------
function check(field: Field, queue: Piece[], hold: Piece | null, lines: number): Promise<CheckResponse> {
  worker ??= makeWorker();
  const id = ++checkId;
  const w = worker;
  return new Promise((resolve) => {
    const on = (ev: MessageEvent<CheckResponse>) => {
      if (ev.data.kind !== 'check' || ev.data.id !== id) return;
      w.removeEventListener('message', on);
      resolve(ev.data);
    };
    w.addEventListener('message', on);
    const req: CheckRequest = { kind: 'check', id, lines: field.toLines(field.height), queue, hold, pcLines: lines };
    w.postMessage(req);
  });
}

function checkNow(g: Game) {
  return check(g.field, g.upcoming(g.piecesNeeded()), g.hold, g.linesLeft());
}

// ---------- 진행 ----------
const now = () => performance.now() - t0;

function localIso(d: Date) {
  const off = -d.getTimezoneOffset();
  const p = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, '0');
  return (
    `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}` +
    `${off >= 0 ? '+' : '-'}${p(off / 60)}:${p(off % 60)}`
  );
}

function begin() {
  seed = (Math.random() * 2 ** 31) | 0;
  const queue = makeBags(seed, 14);
  game = new Game(Field.empty(0), queue, null, 1);
  answer = null;
  buildCheck = null;
  rec = { v: 2, seed, queue: queue.slice(0, 21).join(''), setup: 'other', build_ms: null, hold_at_build: null,
    possible_at_build: null, possible_at_end: null, pc_ms: null, declare_ms: null, holds: 0, inputs: 0, answer: null,
    handling: (({ arr, das, dcd, sdf }) => ({ arr, das, dcd, sdf: sdf === Infinity ? null : sdf }))(getHandling()) };
  $('tsave').textContent = '';
  phase = 'countdown';
  let n = 3;
  const tick = () => {
    if (phase !== 'countdown') return;
    if (n === 0) {
      phase = 'build';
      t0 = performance.now();
      const d = new Date();
      rec.started_at = localIso(d);
      rec.started_ms = d.getTime();
      loop();
      render();
      return;
    }
    $('tcount').textContent = String(n--);
    render();
    setTimeout(tick, 600);
  };
  tick();
}

function loop() {
  cancelAnimationFrame(raf);
  const step = () => {
    if (phase === 'build' || phase === 'solve') {
      $('ttimer').textContent = (now() / 1000).toFixed(2);
      raf = requestAnimationFrame(step);
    }
  };
  raf = requestAnimationFrame(step);
}

function startSolve(setup: string) {
  if (!game) return;
  phase = 'solve';
  rec.setup = setup;
  rec.build_ms = setup === 'other' ? null : Math.round(now());
  rec.hold_at_build = game.hold;
  render();
  const token = seed;
  buildCheck = checkNow(game).then((res) => {
    if (token !== seed) return;
    answer = res;
    rec.possible_at_build = res.possible;
    rec.answer = res.steps ? res.steps.map((s) => (s.hold ? 'h' : '') + s.piece).join(' ') : null;
  });
}

function finish(outcome: Outcome, extra: Partial<TrialRecord> = {}, endedAt = Math.round(now())) {
  if (!game) return;
  cancelAnimationFrame(raf);
  const total = endedAt;
  phase = 'done';
  Object.assign(rec, extra, {
    outcome,
    correct: outcome === 'pc' || outcome === 'impossible_correct',
    total_ms: total,
    pieces: game.placed,
  });
  $('ttimer').textContent = (total / 1000).toFixed(2);
  const r = { ...(rec as TrialRecord), id: `${rec.started_ms}-${seed}` };
  records = [r, ...records.filter((x) => x.id !== r.id)];
  render();
  renderStats();
  save(r);
}

async function onLocked(r: ReturnType<Game['hardDrop']>) {
  if (!game || !r) return;
  if (r.pc) {
    finish('pc', { pc_ms: Math.round(now()), possible_at_end: true, possible_at_build: rec.possible_at_build ?? true });
    return;
  }
  if (r.over) {
    const token = seed;
    const at = Math.round(now());
    phase = 'judging';
    render();
    await buildCheck;
    if (token !== seed) return;
    const outcome: Outcome =
      rec.possible_at_build === true ? 'fail_possible' : rec.possible_at_build === false ? 'fail_impossible' : 'fail_unknown';
    finish(outcome, { possible_at_end: false }, at);
    return;
  }
  if (phase === 'build') {
    const t = matchTarget(game.field);
    if (t) startSolve(t);
    else if (!fitsSomeTarget(game.field) && game.placed >= 6) startSolve('other');
  }
}

async function declareImpossible() {
  if (!game || phase !== 'solve') return;
  const at = Math.round(now());
  const token = seed;
  phase = 'judging';
  cancelAnimationFrame(raf);
  render();
  // 판정은 셋업을 완성한 순간의 판 기준이에요. 그때 PC가 가능했다면 이후에 막혔어도 오판이에요.
  // 누른 순간의 판도 계산해서 possible_at_end로 남겨 두면, 셋업 뒤에 놓친 판을 따로 분석할 수 있어요.
  const [res] = await Promise.all([checkNow(game), buildCheck]);
  if (token !== seed) return;
  if (rec.possible_at_build == null) {
    rec.possible_at_build = res.possible;
    if (res.possible) answer = res;
  }
  finish(impossibleVerdict(rec.possible_at_build, res.possible), { declare_ms: at, possible_at_end: res.possible }, at);
}

function act(kind: string) {
  if (!game || (phase !== 'build' && phase !== 'solve')) return;
  switch (kind) {
    case 'left': game.left(); break;
    case 'right': game.right(); break;
    case 'sl': game.slide(-1); break;
    case 'sr': game.slide(1); break;
    case 'soft': game.softDrop(); break;
    case 'bottom': while (game.softDrop()); break;
    case 'cw': game.rotate(1); break;
    case 'ccw': game.rotate(3); break;
    case '180': game.rotate(2); break;
    case 'hold': if (game.doHold()) rec.holds = (rec.holds ?? 0) + 1; break;
    case 'drop': onLocked(game.hardDrop()); break;
  }
  render();
}

// ---------- 그리기 ----------
function render() {
  $('tboard').innerHTML = game ? playBoardHtml(game) : playBoardHtml(new Game(Field.empty(0), [], null, 1));
  $('thold').innerHTML = mini(game?.hold ?? null);
  $('thold').classList.toggle('used', !!game?.holdUsed);
  $('tnext').innerHTML = game ? game.queue.slice(game.next, game.next + 5).map(mini).join('') : '';
  const over = $('tover');
  over.hidden = phase === 'build' || phase === 'solve' || phase === 'done';
  $('tcount').hidden = phase !== 'countdown';
  $('tidle').hidden = phase !== 'idle';
  $('tjudge').hidden = phase !== 'judging';
  $('tres').hidden = phase !== 'done';
  const phaseText: Record<Phase, string> = {
    idle: '준비',
    countdown: '곧 시작',
    build: '1단계: 기초 셋업 쌓기',
    solve: '2단계: 1st PC 하거나 불가능 선언',
    judging: '판정 중',
    done: '끝',
  };
  $('tphase').textContent = phaseText[phase];
  $<HTMLButtonElement>('tno').disabled = phase !== 'solve';
  if (phase === 'done') renderResult();
}

function fmt(ms: number | null | undefined) {
  return ms == null ? '-' : `${(ms / 1000).toFixed(2)}초`;
}

function renderResult() {
  const r = rec as TrialRecord;
  const name = BUILD_TARGETS.find((t) => t.id === r.setup)?.name ?? '다른 모양';
  let truth =
    r.possible_at_build === null
      ? '셋업을 완성하지 않아 판정하지 않았어요'
      : r.possible_at_build
        ? '셋업을 완성한 순간 이 판은 PC가 가능했어요'
        : '셋업을 완성한 순간 이 판은 PC가 불가능했어요';
  if (r.possible_at_build && r.possible_at_end === false && r.outcome !== 'pc')
    truth += '. 그 뒤에 놓은 피스 때문에 끝날 때는 막혀 있었어요';
  let ans = '';
  if (answer?.possible && answer.solvedLines && answer.steps)
    ans = `<div class="tans"><p class="sub">셋업을 완성한 판에서 솔버가 찾은 마무리</p>${boardHtml(answer.solvedLines)}<p class="seq">${chips(answer.steps)}</p></div>`;
  $('tres').innerHTML = `
    <p class="big ${r.correct ? 'yes' : 'no'}">${OUTCOME_LABEL[r.outcome]}</p>
    <dl class="tfacts">
      <div><dt>1st PC까지</dt><dd>${fmt(r.pc_ms)}</dd></div>
      <div><dt>셋업 완성</dt><dd>${fmt(r.build_ms)}</dd></div>
      <div><dt>셋업</dt><dd>${esc(name)}</dd></div>
      <div><dt>입력 / 피스</dt><dd>${r.inputs} / ${r.pieces}</dd></div>
    </dl>
    <p class="sub">${truth}.</p>${ans}
    <button type="button" class="primary" id="tagain">다음 문제 (Enter)</button>`;
  $('tagain').addEventListener('click', begin);
}

function pct(a: number, b: number) {
  return b ? `${Math.round((100 * a) / b)}%` : '-';
}
function avg(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

function renderStats() {
  const note = $('tdbnote');
  if (dbState === 'off') note.textContent = '이 화면에서는 기록 저장소를 쓸 수 없어요. 기록은 이 창을 닫으면 사라져요.';
  else if (dbState === 'ready') note.textContent = `기록 ${records.length}판이 저장돼 있어요.`;
  const all = [...unsaved.filter((u) => !records.some((r) => r.id === u.id)), ...records];
  const n = all.length;
  const pcs = all.filter((r) => r.outcome === 'pc');
  const possible = all.filter((r) => r.possible_at_build === true);
  const impossible = all.filter((r) => r.possible_at_build === false);
  const pcTimes = pcs.map((r) => r.pc_ms!).filter((x) => x != null);
  const builds = all.map((r) => r.build_ms).filter((x): x is number => x != null);
  const best = pcTimes.length ? Math.min(...pcTimes) : null;
  const figs = [
    ['시도', `${n}판`],
    ['정답률', pct(all.filter((r) => r.correct).length, n)],
    ['가능한 판 PC 성공', pct(possible.filter((r) => r.outcome === 'pc').length, possible.length) + ` (${possible.length}판)`],
    ['불가능한 판 맞힘', pct(impossible.filter((r) => r.outcome === 'impossible_correct').length, impossible.length) + ` (${impossible.length}판)`],
    ['평균 1st PC', fmt(avg(pcTimes))],
    ['최고 1st PC', fmt(best)],
    ['평균 셋업 완성', fmt(avg(builds))],
    ['불가능 오판', `${all.filter((r) => r.outcome === 'impossible_wrong').length}번`],
  ];
  $('tfigs').innerHTML = figs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('trows').innerHTML = all
    .slice(0, 30)
    .map((r) => {
      const d = new Date(r.started_ms);
      const when = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const setup = BUILD_TARGETS.find((t) => t.id === r.setup)?.name ?? '다른 모양';
      return `<tr><td>${when}</td><td>${esc(setup)}</td><td class="${r.correct ? 'yes' : 'no'}">${OUTCOME_LABEL[r.outcome] ?? esc(String(r.outcome))}</td><td>${fmt(r.build_ms)}</td><td>${fmt(r.pc_ms)}</td></tr>`;
    })
    .join('');
  $('tempty').hidden = n > 0;
  $<HTMLButtonElement>('tcsv').hidden = !downloads;
  $<HTMLButtonElement>('tretry').hidden = !unsaved.length || !store;
}

const CSV_COLS: (keyof TrialRecord)[] = [
  'started_at', 'setup', 'outcome', 'correct', 'possible_at_build', 'possible_at_end', 'pc_ms', 'build_ms', 'declare_ms',
  'total_ms', 'pieces', 'holds', 'inputs', 'hold_at_build', 'queue', 'seed', 'answer', 'handling',
];

function csv(): string {
  const all = [...unsaved.filter((u) => !records.some((r) => r.id === u.id)), ...records];
  const cell = (v: unknown) => {
    const s = v == null ? '' : typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k}=${x ?? 'inf'}`).join(' ') : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [CSV_COLS.join(','), ...all.map((r) => CSV_COLS.map((c) => cell(r[c])).join(','))].join('\n');
}

const input = new InputController(
  () => document.body.dataset.view === 'test',
  (a) => act(a),
);

function onKey(e: KeyboardEvent) {
  if (document.body.dataset.view !== 'test') return;
  const t = e.target as HTMLElement;
  if (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'text')) return;
  if (e.code === 'Enter' && (phase === 'idle' || phase === 'done')) {
    e.preventDefault();
    begin();
    return;
  }
  if (e.code === 'KeyN') {
    e.preventDefault();
    if (!e.repeat) declareImpossible();
    return;
  }
  const live = phase === 'build' || phase === 'solve';
  if (input.keydown(e) && !e.repeat && live) rec.inputs = (rec.inputs ?? 0) + 1;
}


export function initTest() {
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', (e) => input.keyup(e));
  $('tpad').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-a]');
    if (!b) return;
    if (phase === 'build' || phase === 'solve') rec.inputs = (rec.inputs ?? 0) + 1;
    act(b.dataset.a!);
    input.afterAction(b.dataset.a as Action);
  });
  $('tstart').addEventListener('click', begin);
  $('tno').addEventListener('click', declareImpossible);
  $('tcsv').addEventListener('click', async () => {
    try {
      await downloads!.save({ filename: 'pc-test.csv', data: csv() });
    } catch {
      /* 거절하면 그대로 둔다 */
    }
  });
  $('tcopy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(csv());
      $('tcopy').textContent = '복사했어요';
    } catch {
      $('tcopy').textContent = '복사하지 못했어요';
    }
    setTimeout(() => ($('tcopy').textContent = 'CSV 복사'), 2000);
  });
  $('tretry').addEventListener('click', async () => {
    const list = unsaved.splice(0);
    for (const r of list) await save(r);
    renderStats();
  });
  render();
  renderStats();
  initDb();
}
