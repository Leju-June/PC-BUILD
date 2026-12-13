/**
 * 성공률 계산: 주어진 판에서 가능한 모든 순서 중 PC가 되는 비율.
 * 순서 패턴은 sfinder와 같은 표기의 일부를 지원한다:
 *   *      : 7종 중 아무거나 하나
 *   *p4    : 한 가방에서 4개 (서로 다름, 순서 있음)
 *   [SZT]  : 괄호 안 중 하나,  [SZT]p2 : 그 중 2개
 *   T      : 정해진 피스
 *   쉼표로 이어 붙인다. 예: "T,*p4", "I,[SZ],*p3"
 */
import { PIECES, Piece, parsePieces } from '../core/pieces.js';
import { permutations } from '../core/bag.js';
import { Field } from '../core/field.js';
import { solvePC } from './solver.js';

export function expandPattern(pattern: string): Piece[][] {
  let seqs: Piece[][] = [[]];
  for (const raw of pattern.split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = raw.match(/^(\*|\[[A-Za-z]+\]|[IJLOSTZijlostz]+)(?:p(\d))?(!)?$/);
    if (!m) throw new Error(`패턴을 읽을 수 없습니다: ${raw}`);
    const [, body, pStr, bang] = m;
    let parts: Piece[][];
    if (body === '*' || body.startsWith('[')) {
      const pool = body === '*' ? [...PIECES] : parsePieces(body.slice(1, -1));
      const k = bang ? pool.length : pStr ? Number(pStr) : 1;
      parts = permutations(pool, k);
    } else {
      parts = [parsePieces(body)];
    }
    const next: Piece[][] = [];
    for (const s of seqs) for (const p of parts) next.push([...s, ...p]);
    seqs = next;
  }
  return seqs;
}

export interface PercentResult {
  success: number;
  total: number;
  rate: number;
  failedQueues: string[];
}

export function percent(field: Field, pattern: string, hold: Piece | null = null, lines = 4): PercentResult {
  const queues = expandPattern(pattern);
  let success = 0;
  const failedQueues: string[] = [];
  for (const q of queues) {
    if (solvePC(field, q, hold, lines).length) success++;
    else failedQueues.push(q.join(''));
  }
  return { success, total: queues.length, rate: success / queues.length, failedQueues };
}
