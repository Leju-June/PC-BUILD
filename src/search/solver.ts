/**
 * PC 솔버와 셋업(모양 채우기) 솔버.
 * 홀드는 실제 게임과 같다: 지금 피스를 놓거나, 홀드와 바꿔서 홀드 피스를 놓는다.
 * 홀드가 비어 있으면 지금 피스를 홀드에 넣고 다음 피스를 놓는다.
 */
import { Piece } from '../core/pieces.js';
import { Field, FULL_ROW, WIDTH } from '../core/field.js';
import { findPlacements, Placement } from './placements.js';

export interface Step {
  placement: Placement;
  /** 이 피스를 놓기 전에 홀드를 썼는지 */
  usedHold: boolean;
  /** 이 피스를 놓은 직후 지워진 줄 수 */
  linesCleared: number;
}

export interface Solution {
  steps: Step[];
  /** 끝난 뒤 다음 피스 위치 (큐 인덱스) */
  nextIndex: number;
  /** 끝난 뒤 홀드에 남은 피스 */
  hold: Piece | null;
}

export interface SolveOptions {
  /** 홀드 사용 여부 (기본 true) */
  useHold?: boolean;
  /** 찾을 최대 해 개수 (기본 1) */
  maxSolutions?: number;
  /** 셋업 쌓기에서 놓으면 안 되는 피스 (예: 홀드에 남겨둘 I) */
  exclude?: Piece[];
  /** 180도 회전 허용 (기본 false, sfinder 기본값과 같게) */
  allow180?: boolean;
}

interface Choice {
  piece: Piece;
  nextIndex: number;
  hold: Piece | null;
  usedHold: boolean;
}

function choices(queue: Piece[], idx: number, hold: Piece | null, useHold: boolean): Choice[] {
  const out: Choice[] = [];
  if (idx < queue.length) out.push({ piece: queue[idx], nextIndex: idx + 1, hold, usedHold: false });
  if (!useHold) return out;
  if (hold !== null) {
    if (idx < queue.length && hold !== queue[idx]) {
      out.push({ piece: hold, nextIndex: idx + 1, hold: queue[idx], usedHold: true });
    } else if (idx >= queue.length) {
      out.push({ piece: hold, nextIndex: idx, hold: null, usedHold: true });
    }
  } else if (idx + 1 < queue.length && queue[idx + 1] !== queue[idx]) {
    out.push({ piece: queue[idx + 1], nextIndex: idx + 2, hold: queue[idx], usedHold: true });
  }
  return out;
}

function placeOnRows(rows: number[], p: Placement): number[] {
  const next = [...rows];
  for (const [x, y] of p.cells) {
    while (next.length <= y) next.push(0);
    next[y] |= 1 << x;
  }
  return next;
}

/**
 * 퍼펙트 클리어를 찾는다.
 * @param field 시작 판 (높이 lines 이하)
 * @param lines PC할 줄 수 (보통 4)
 */
export function solvePC(
  field: Field,
  queue: Piece[],
  hold: Piece | null = null,
  lines = 4,
  opts: SolveOptions = {},
): Solution[] {
  const useHold = opts.useHold ?? true;
  const max = opts.maxSolutions ?? 1;
  const start = field.masks(lines);
  if (field.height > lines && field.cells.slice(lines).some((r) => r.some((c) => c !== '_'))) return [];
  const empty = start.reduce((n, m) => n + WIDTH - popcount(m), 0);
  if (empty % 4 !== 0) return [];
  const solutions: Solution[] = [];
  const failed = new Set<string>();
  const path: Step[] = [];

  const dfs = (rows: number[], idx: number, h: Piece | null): boolean => {
    if (rows.length === 0) {
      solutions.push({ steps: [...path], nextIndex: idx, hold: h });
      return solutions.length >= max;
    }
    const need = rows.reduce((n, m) => n + WIDTH - popcount(m), 0) / 4;
    const available = queue.length - idx + (h ? 1 : 0);
    if (available < need) return false;
    const key = rows.join(',') + '|' + idx + '|' + h;
    if (failed.has(key)) return false;
    const before = solutions.length;
    const tried = new Set<string>();
    for (const c of choices(queue, idx, h, useHold)) {
      const ck = c.piece + c.nextIndex + c.hold;
      if (tried.has(ck)) continue;
      tried.add(ck);
      for (const p of findPlacements(rows, c.piece, rows.length, opts.allow180)) {
        const placed = placeOnRows(rows, p);
        const remaining = placed.filter((m) => m !== FULL_ROW);
        if (holeCheckFails(remaining)) continue;
        path.push({ placement: p, usedHold: c.usedHold, linesCleared: placed.length - remaining.length });
        const done = dfs(remaining, c.nextIndex, c.hold);
        path.pop();
        if (done) return true;
      }
    }
    if (solutions.length === before) failed.add(key);
    return false;
  };

  dfs(start, 0, hold);
  return solutions;
}

/**
 * 빈칸 묶음 검사: 줄이 지워지면 위아래가 붙을 수 있으므로, 같은 열에서 이어지는 것으로 보고
 * 열 사이가 완전히 막힌 경우에만 "4의 배수가 아닌 구역"을 실패로 판정한다.
 */
function holeCheckFails(rows: number[]): boolean {
  if (rows.length === 0) return false;
  // 각 열의 빈칸 수
  const colEmpty: number[] = [];
  for (let x = 0; x < WIDTH; x++) {
    let n = 0;
    for (const m of rows) if (!(m & (1 << x))) n++;
    colEmpty.push(n);
  }
  // 모든 줄에서 채워진 열은 벽이 된다 (줄이 지워져도 다른 줄에선 계속 채워져 있음)
  let acc = 0;
  for (let x = 0; x < WIDTH; x++) {
    if (colEmpty[x] === 0) {
      if (acc % 4 !== 0) return true;
      acc = 0;
    } else acc += colEmpty[x];
  }
  return acc % 4 !== 0;
}

function popcount(m: number): number {
  let n = 0;
  while (m) {
    m &= m - 1;
    n++;
  }
  return n;
}

/**
 * 셋업 쌓기: start 판에서 target 판 모양이 되도록 피스를 놓는다 (줄 지우기 없음).
 * 놓는 피스는 target에서 새로 채워질 칸에만 들어가야 한다.
 * target의 칸에 피스 글자가 적혀 있으면 그 피스만 그 칸에 놓을 수 있다.
 */
export function solveSetup(
  start: Field,
  target: Field,
  queue: Piece[],
  hold: Piece | null = null,
  opts: SolveOptions = {},
): Solution[] {
  const useHold = opts.useHold ?? true;
  const max = opts.maxSolutions ?? 1;
  const height = Math.max(start.height, target.height);
  const startRows = start.masks(height);
  const targetRows = target.masks(height);
  for (let y = 0; y < height; y++) if ((startRows[y] & targetRows[y]) !== startRows[y]) return [];
  const goal = targetRows.join(',');
  const solutions: Solution[] = [];
  const failed = new Set<string>();
  const path: Step[] = [];
  const pieceAt = (x: number, y: number) => target.get(x, y);

  const dfs = (rows: number[], idx: number, h: Piece | null): boolean => {
    if (rows.join(',') === goal) {
      solutions.push({ steps: [...path], nextIndex: idx, hold: h });
      return solutions.length >= max;
    }
    const key = rows.join(',') + '|' + idx + '|' + h;
    if (failed.has(key)) return false;
    const before = solutions.length;
    for (const c of choices(queue, idx, h, useHold)) {
      if (opts.exclude?.includes(c.piece)) continue;
      for (const p of findPlacements(rows, c.piece, height, opts.allow180)) {
        const ok = p.cells.every(([x, y]) => {
          if (!(targetRows[y] & (1 << x))) return false;
          const k = pieceAt(x, y);
          return k === 'X' || k === c.piece;
        });
        if (!ok) continue;
        path.push({ placement: p, usedHold: c.usedHold, linesCleared: 0 });
        const done = dfs(placeOnRows(rows, p), c.nextIndex, c.hold);
        path.pop();
        if (done) return true;
      }
    }
    if (solutions.length === before) failed.add(key);
    return false;
  };
  dfs(startRows, 0, hold);
  return solutions;
}

/** 해의 각 단계를 판에 그려서 최종 판을 돌려준다 (줄 지우기 전 모습, 피스 색 포함) */
export function renderSolution(field: Field, sol: Solution): Field {
  // 줄 지우기가 섞이면 좌표가 밀리므로, 지워진 줄을 원래 위치로 되돌려 그린다.
  const out = field.clone();
  const liveRows: number[] = Array.from({ length: Math.max(out.height, 4) }, (_, i) => i);
  while (out.height < liveRows.length) out.cells.push(Array(WIDTH).fill('_'));
  for (const st of sol.steps) {
    for (const [x, y] of st.placement.cells) {
      const realY = liveRows[y];
      while (out.height <= realY) out.cells.push(Array(WIDTH).fill('_'));
      out.cells[realY][x] = st.placement.piece;
    }
    if (st.linesCleared) {
      const next: number[] = [];
      for (const ry of liveRows) if (out.cells[ry].some((c) => c === '_')) next.push(ry);
      liveRows.splice(0, liveRows.length, ...next);
    }
  }
  return out;
}
