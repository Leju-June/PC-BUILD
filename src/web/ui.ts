/** 연습·테스트 화면이 함께 쓰는 그리기 함수 */
import { Piece, SHAPES } from '../core/pieces.js';
import type { StepView } from './types.js';
import type { Game } from './game.js';

const VISIBLE = 8;

/** 연습 판: 쌓인 칸, 지금 피스, 고스트, PC 줄 위쪽 표시 */
export function playBoardHtml(game: Game): string {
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
  return out.join('');
}

export function boardHtml(lines: string[], cls = 'board sm') {
  return `<div class="${cls}">${lines.map((r) => [...r].map((c) => `<i class="m m${c === '_' ? 'E' : c}"></i>`).join('')).join('')}</div>`;
}

export function mini(p: Piece | null) {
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

export function chips(steps: StepView[]) {
  return steps
    .map((s) => `<span class="chip c${s.piece}">${s.hold ? '<small>홀드</small>' : ''}${s.piece}</span>`)
    .join('<span class="ar">›</span>');
}
