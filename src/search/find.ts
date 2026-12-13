/**
 * 순서 검색: 지금 PC 번호, 홀드, 보이는 피스 순서를 받아 쓸 수 있는 셋업과 PC 해를 찾는다.
 */
import { Piece } from '../core/pieces.js';
import { Field } from '../core/field.js';
import { loopPosition } from '../core/bag.js';
import { SetupEntry } from './entries.js';
import { solvePC, solveSetup, renderSolution, Solution } from './solver.js';

export interface SetupMatch {
  entry: SetupEntry;
  /** 셋업을 쌓는 방법 */
  build: Solution;
  /** 셋업을 쌓은 직후 판 (피스 색 포함) */
  builtField: Field;
  /** 남은 피스로 바로 찾은 PC 해 (피스가 모자라면 없음) */
  pc?: Solution;
  /** 셋업 + PC를 합쳐 그린 판 */
  finalField?: Field;
}

export interface FindQuery {
  pcNumber: number;
  queue: Piece[];
  hold?: Piece | null;
  /** 현재 판 (생략하면 빈 판) */
  field?: Field;
}

export function findSetups(lib: SetupEntry[], q: FindQuery): SetupMatch[] {
  const pos = loopPosition(q.pcNumber);
  const field = q.field ?? Field.empty(0);
  const hold = q.hold ?? null;
  const out: SetupMatch[] = [];
  for (const entry of lib) {
    if (entry.pc_number !== pos) continue;
    if (!sameField(entry.start, field)) continue;
    const builds = solveSetup(field, entry.build, q.queue, hold, {
      exclude: entry.keep_in_hold ? [entry.keep_in_hold] : [],
    });
    if (!builds.length) continue;
    const build = builds[0];
    if (entry.keep_in_hold && build.hold !== entry.keep_in_hold && !q.queue.slice(build.nextIndex).includes(entry.keep_in_hold)) {
      continue;
    }
    const lines = entry.solve?.lines ?? 4;
    const rest = q.queue.slice(build.nextIndex);
    const pcs = solvePC(entry.build, rest, build.hold, lines);
    const built = renderSolution(field, build);
    const match: SetupMatch = { entry, build, builtField: built };
    if (pcs.length) {
      match.pc = pcs[0];
      match.finalField = renderSolution(built, pcs[0]);
    }
    out.push(match);
  }
  // PC까지 확정된 것 먼저, 그다음 성공률 높은 순
  const rate = (m: SetupMatch) => (m.entry.success_rate ? m.entry.success_rate.success / m.entry.success_rate.total : 0);
  return out.sort((a, b) => Number(!!b.pc) - Number(!!a.pc) || rate(b) - rate(a));
}

/** 데이터에 없는 경우를 위해 솔버로 바로 PC를 찾는다 */
export function findDirectPC(q: FindQuery, lines = 4, maxSolutions = 1): { solution: Solution; field: Field }[] {
  const field = q.field ?? Field.empty(0);
  return solvePC(field, q.queue, q.hold ?? null, lines, { maxSolutions }).map((s) => ({
    solution: s,
    field: renderSolution(field, s),
  }));
}

function sameField(a: Field, b: Field): boolean {
  const h = Math.max(a.height, b.height);
  return a.masks(h).join() === b.masks(h).join();
}
