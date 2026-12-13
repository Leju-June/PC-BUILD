/// <reference lib="webworker" />
import { PATTERN_SOURCES } from 'virtual:patterns';
import { buildLibrary } from '../search/entries.js';
import { findSetups, findDirectPC } from '../search/find.js';
import { fieldToFumen } from '../core/fumen.js';
import type { Solution } from '../search/solver.js';
import { Field } from '../core/field.js';
import { solvePC, renderSolution } from '../search/solver.js';
import type { SearchRequest, SearchResponse, StepView, CheckRequest, CheckResponse } from './types.js';

const lib = buildLibrary(PATTERN_SOURCES);
const steps = (s: Solution): StepView[] => s.steps.map((st) => ({ piece: st.placement.piece, hold: st.usedHold }));

function check(q: CheckRequest): CheckResponse {
  const t0 = performance.now();
  const res: CheckResponse = { kind: 'check', id: q.id, possible: false, steps: null, solvedLines: null, nextIndex: 0, holdAfter: null, ms: 0 };
  try {
    const field = q.lines.length ? Field.parse(q.lines) : Field.empty(0);
    const sol = solvePC(field, q.queue, q.hold, q.pcLines)[0];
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

self.onmessage = (ev: MessageEvent<SearchRequest | CheckRequest>) => {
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
