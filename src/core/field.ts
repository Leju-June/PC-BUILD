/**
 * 폭 10칸의 판. 각 줄은 10비트 정수(비트 x = 열 x), rows[0]이 맨 아랫줄.
 * 각 칸이 어떤 피스로 채워졌는지는 표시용으로 따로 보관한다.
 */
import { Piece, SHAPES, Rotation, Cell, MIRROR_PIECE, isPiece } from './pieces.js';

export const WIDTH = 10;
export const FULL_ROW = (1 << WIDTH) - 1;

/** 칸 내용: '_' 빈칸, 'X' 회색(이미 쌓인 블록), 또는 피스 글자 */
export type CellKind = '_' | 'X' | Piece;

export class Field {
  constructor(public cells: CellKind[][] = []) {}

  static empty(height = 4): Field {
    return new Field(Array.from({ length: height }, () => Array<CellKind>(WIDTH).fill('_')));
  }

  /**
   * 위에서 아래 순서로 적은 줄 문자열에서 판을 만든다.
   * 예: ["XXXXX____X", "XXXXXX___X"]  ('_' 또는 '.'은 빈칸)
   */
  static parse(lines: string[] | string): Field {
    const arr = (typeof lines === 'string' ? lines.split(/\s*\n\s*/) : lines).map((l) => l.trim()).filter(Boolean);
    const cells = arr.reverse().map((line) => {
      if (line.length !== WIDTH) throw new Error(`한 줄은 ${WIDTH}칸이어야 합니다: "${line}"`);
      return [...line].map((ch): CellKind => {
        const u = ch.toUpperCase();
        if (u === '_' || u === '.') return '_';
        if (u === 'X' || u === 'G' || u === '#') return 'X';
        if (isPiece(u)) return u;
        throw new Error(`알 수 없는 칸 문자: ${ch}`);
      });
    });
    return new Field(cells);
  }

  get height(): number {
    return this.cells.length;
  }

  clone(): Field {
    return new Field(this.cells.map((r) => [...r]));
  }

  get(x: number, y: number): CellKind {
    return this.cells[y]?.[x] ?? '_';
  }

  isFilled(x: number, y: number): boolean {
    if (x < 0 || x >= WIDTH || y < 0) return true;
    return this.get(x, y) !== '_';
  }

  rowMask(y: number): number {
    let m = 0;
    const row = this.cells[y];
    if (!row) return 0;
    for (let x = 0; x < WIDTH; x++) if (row[x] !== '_') m |= 1 << x;
    return m;
  }

  masks(height = this.height): number[] {
    return Array.from({ length: height }, (_, y) => this.rowMask(y));
  }

  place(piece: Piece, rot: Rotation, x: number, y: number): void {
    for (const [dx, dy] of SHAPES[piece][rot]) {
      while (this.cells.length <= y + dy) this.cells.push(Array<CellKind>(WIDTH).fill('_'));
      this.cells[y + dy][x + dx] = piece;
    }
  }

  placeCells(piece: Piece, cells: Cell[]): void {
    for (const [x, y] of cells) {
      while (this.cells.length <= y) this.cells.push(Array<CellKind>(WIDTH).fill('_'));
      this.cells[y][x] = piece;
    }
  }

  /** 꽉 찬 줄을 지우고 지운 줄 수를 돌려준다. */
  clearLines(): number {
    const before = this.cells.length;
    this.cells = this.cells.filter((r) => r.some((c) => c === '_'));
    return before - this.cells.length;
  }

  isEmpty(): boolean {
    return this.cells.every((r) => r.every((c) => c === '_'));
  }

  filledCount(): number {
    return this.cells.reduce((n, r) => n + r.filter((c) => c !== '_').length, 0);
  }

  mirror(): Field {
    return new Field(
      this.cells.map((r) => [...r].reverse().map((c) => (c === '_' || c === 'X' ? c : MIRROR_PIECE[c]))),
    );
  }

  /** 회색 블록으로 바꾼 사본 (셋업 완성 판을 다음 단계 시작 판으로 쓸 때) */
  grayed(): Field {
    return new Field(this.cells.map((r) => r.map((c) => (c === '_' ? '_' : 'X'))));
  }

  toLines(height = this.height): string[] {
    const out: string[] = [];
    for (let y = height - 1; y >= 0; y--) out.push(Array.from({ length: WIDTH }, (_, x) => this.get(x, y)).join(''));
    return out;
  }

  toString(): string {
    return this.toLines().join('\n');
  }
}
