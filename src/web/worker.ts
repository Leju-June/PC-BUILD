/// <reference lib="webworker" />
import { PATTERN_SOURCES } from 'virtual:patterns';
import { buildLibrary } from '../search/entries.js';
import { findSetups, findDirectPC } from '../search/find.js';
import { fieldToFumen } from '../core/fumen.js';
import type { Solution } from '../search/solver.js';
import { Field } from '../core/field.js';
import { solvePC, renderSolution } from '../search/solver.js';
import { PIECES, Piece } from '../core/pieces.js';
import type {
  SearchRequest,
  SearchResponse,
  StepView,
  CheckRequest,
  CheckResponse,
  ExamplesRequest,
  ExamplesResponse,
  Example,
} from './types.js';

const lib = buildLibrary(PATTERN_SOURCES);
const steps = (s: Solution): StepView[] => s.steps.map((st) => ({ piece: st.placement.piece, hold: st.usedHold }));

function check(q: CheckRequest): CheckResponse {
  const t0 = performance.now();
  const res: CheckResponse = { kind: 'check', id: q.id, possible: false, steps: null, solvedLines: null, nextIndex: 0, holdAfter: null, ms: 0 };
  try {
    const field = q.lines.length ? Field.parse(q.lines) : Field.empty(0);
    const sol = solvePC(field, q.queue, q.hold, q.pcLines, { allow180: true })[0];
    if (sol) {
      res.possible = true;
      res.steps = steps(sol);
      res.solvedLines = renderSolution(field, sol).toLines(q.pcLines);
      res.nextIndex = sol.nextIndex;
      res.holdAfter = sol.hold;
    }
  } catch (e) {
    res.error = String((e as Error).message ?? e);
  }
  res.ms = Math.round(performance.now() - t0);
  return res;
}

/** 판 모양이 다른 풀이만, 홀드를 적게 쓰는 순으로 */
function distinct(field: Field, queue: Piece[], hold: Piece | null, pcLines: number, max = 8): Example[] {
  const byBoard = new Map<string, Example & { holds: number }>();
  for (const sol of solvePC(field, queue, hold, pcLines, { maxSolutions: 200, allow180: true })) {
    const lines = renderSolution(field, sol).toLines(pcLines);
    const key = lines.join('/');
    const holds = sol.steps.filter((s) => s.usedHold).length;
    const prev = byBoard.get(key);
    if (!prev || holds < prev.holds) byBoard.set(key, { steps: steps(sol), lines, holds });
  }
  return [...byBoard.values()]
    .sort((a, b) => a.holds - b.holds)
    .slice(0, max)
    .map(({ steps, lines }) => ({ steps, lines }));
}

function examples(q: ExamplesRequest): ExamplesResponse {
  const t0 = performance.now();
  const res: ExamplesResponse = { kind: 'examples', id: q.id, exact: [], rescue: [], ms: 0 };
  try {
    const field = q.lines.length ? Field.parse(q.lines) : Field.empty(0);
    res.exact = distinct(field, q.prefix, q.hold, q.pcLines);
    const need = (q.pcLines * 10 - field.filledCount()) / 4;
    const have = q.prefix.length + (q.hold ? 1 : 0);
    if (!res.exact.length && have <= need && have < 7) {
      for (const p of PIECES) {
        if (q.prefix.includes(p) || p === q.hold) continue;
        const ex = distinct(field, [...q.prefix, p], q.hold, q.pcLines, 3);
        if (ex.length) res.rescue.push({ piece: p, examples: ex });
      }
    }
  } catch (e) {
    res.error = String((e as Error).message ?? e);
  }
  res.ms = Math.round(performance.now() - t0);
  return res;
}

self.onmessage = (ev: MessageEvent<SearchRequest | CheckRequest | ExamplesRequest>) => {
  if (ev.data.kind === 'examples') {
    (self as unknown as Worker).postMessage(examples(ev.data));
    return;
  }
  if (ev.data.kind === 'check') {
    (self as unknown as Worker).postMessage(check(ev.data));
    return;
  }
  const q = ev.data;
  const t0 = performance.now();
  const res: SearchResponse = { kind: 'search', id: q.id, matches: [], direct: null, shortage: null, ms: 0 };
  try {
    const query = { pcNumber: q.pcNumber, queue: q.queue, hold: q.hold };
    res.matches = findSetups(lib, query).map((m) => ({
      id: m.entry.id,
      name: m.entry.name,
      rate: m.entry.success_rate ? m.entry.success_rate.success / m.entry.success_rate.total : null,
      ratio: m.entry.success_rate ? `${m.entry.success_rate.success}/${m.entry.success_rate.total}` : null,
      description: m.entry.description,
      buildSteps: steps(m.build),
      holdAfter: m.build.hold,
      builtLines: m.builtField.toLines(4),
      pcSteps: m.pc ? steps(m.pc) : null,
      finalLines: m.finalField ? m.finalField.toLines(4) : null,
      fumen: m.finalField ? fieldToFumen(m.finalField) : null,
    }));
    if (!res.matches.some((m) => m.pcSteps)) {
      const have = q.queue.length + (q.hold ? 1 : 0);
      if (have < 10) res.shortage = { need: 10, have };
      else
        res.direct = findDirectPC(query, 4, 1).map((d) => ({
          steps: steps(d.solution),
          lines: d.field.toLines(4),
          fumen: fieldToFumen(d.field),
        }));
    }
  } catch (e) {
    res.error = String((e as Error).message ?? e);
  }
  res.ms = Math.round(performance.now() - t0);
  (self as unknown as Worker).postMessage(res);
};
