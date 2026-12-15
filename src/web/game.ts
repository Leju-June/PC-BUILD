/**
 * 연습용 플레이 판. 중력과 고정 지연 없이, 하드드롭할 때만 피스가 고정된다.
 * 회전은 저장소의 SRS 구현을 그대로 쓴다 (180도 회전 없음).
 */
import { PIECES, Piece, Rotation, SHAPES, kicks, Cell } from '../core/pieces.js';
import { Field, WIDTH } from '../core/field.js';

export const SPAWN_X = 4;
export const SPAWN_Y = 6;
export const CEILING = 12;
export const PC_LINES = 4;

export interface Active {
  piece: Piece;
  rot: Rotation;
  x: number;
  y: number;
}

/** 시드가 있는 난수 (같은 문제를 다시 풀 수 있게) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 7-bag 순서를 bags개 만든다.
 * prefix를 주면 첫 가방이 그 순서로 시작하고 나머지만 섞는다 (서로 다른 피스여야 한다).
 */
export function makeBags(seed: number, bags: number, prefix: Piece[] = []): Piece[] {
  if (new Set(prefix).size !== prefix.length || prefix.length > 7) throw new Error('한 가방에는 같은 피스가 두 번 나오지 않아요');
  const r = rng(seed);
  const shuffle = (bag: Piece[]) => {
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
  };
  const out: Piece[] = [...prefix, ...shuffle(PIECES.filter((p) => !prefix.includes(p)))];
  for (let b = 1; b < bags; b++) out.push(...shuffle([...PIECES]));
  return out;
}

export type LockResult = { cleared: number; pc: boolean; over: boolean } | null;

export class Game {
  field: Field;
  queue: Piece[];
  /** 다음에 꺼낼 큐 위치 */
  next = 0;
  hold: Piece | null;
  holdUsed = false;
  cur: Active | null = null;
  placed = 0;
  /** 지금 몇 번째 PC를 하고 있는지 */
  pcNumber: number;
  /** 지금 PC를 시작한 뒤 놓은 피스 수 */
  placedThisPC = 0;
  /** 지금 PC를 시작한 뒤 지운 줄 수 */
  clearedThisPC = 0;
  dead = false;

  constructor(field: Field, queue: Piece[], hold: Piece | null, pcNumber: number) {
    this.field = field.clone();
    this.queue = queue;
    this.hold = hold;
    this.pcNumber = pcNumber;
    this.spawn();
  }

  private take(): Piece | null {
    return this.next < this.queue.length ? this.queue[this.next++] : null;
  }

  private spawn(piece: Piece | null = this.take()): void {
    if (!piece) {
      this.cur = null;
      return;
    }
    this.cur = { piece, rot: 0, x: SPAWN_X, y: SPAWN_Y };
    if (this.collides(this.cur)) {
      this.dead = true;
      this.cur = null;
    }
  }

  cells(a: Active): Cell[] {
    return SHAPES[a.piece][a.rot].map(([dx, dy]) => [a.x + dx, a.y + dy] as Cell);
  }

  collides(a: Active): boolean {
    return this.cells(a).some(([x, y]) => x < 0 || x >= WIDTH || y < 0 || y >= CEILING || this.field.get(x, y) !== '_');
  }

  private tryMove(dx: number, dy: number): boolean {
    if (!this.cur || this.dead) return false;
    const n = { ...this.cur, x: this.cur.x + dx, y: this.cur.y + dy };
    if (this.collides(n)) return false;
    this.cur = n;
    return true;
  }

  left() {
    return this.tryMove(-1, 0);
  }
  right() {
    return this.tryMove(1, 0);
  }
  softDrop() {
    return this.tryMove(0, -1);
  }

  /** 끝까지 왼쪽/오른쪽 (DAS 대신) */
  slide(dx: number) {
    let moved = false;
    while (this.tryMove(dx, 0)) moved = true;
    return moved;
  }

  /** 1 = 시계, 3 = 반시계, 2 = 180도 */
  rotate(dir: 1 | 2 | 3): boolean {
    if (!this.cur || this.dead) return false;
    const to = ((this.cur.rot + dir) % 4) as Rotation;
    for (const [kx, ky] of kicks(this.cur.piece, this.cur.rot, to)) {
      const n = { ...this.cur, rot: to, x: this.cur.x + kx, y: this.cur.y + ky };
      if (!this.collides(n)) {
        this.cur = n;
        return true;
      }
    }
    return false;
  }

  doHold(): boolean {
    if (!this.cur || this.dead || this.holdUsed) return false;
    const p = this.cur.piece;
    const h = this.hold;
    this.hold = p;
    this.holdUsed = true;
    this.spawn(h ?? this.take());
    return true;
  }

  ghost(): Active | null {
    if (!this.cur) return null;
    let g = { ...this.cur };
    while (!this.collides({ ...g, y: g.y - 1 })) g = { ...g, y: g.y - 1 };
    return g;
  }

  hardDrop(): LockResult {
    const g = this.ghost();
    if (!g || this.dead) return null;
    this.field.placeCells(g.piece, this.cells(g));
    const cleared = this.field.clearLines();
    this.placed++;
    this.placedThisPC++;
    this.holdUsed = false;
    this.clearedThisPC += cleared;
    const pc = this.field.isEmpty();
    const over = !pc && this.field.cells.slice(this.linesLeft()).some((r) => r.some((c) => c !== '_'));
    if (pc) {
      this.pcNumber++;
      this.placedThisPC = 0;
      this.clearedThisPC = 0;
      this.field = Field.empty(0);
    }
    if (over) this.dead = true;
    else this.spawn();
    return { cleared, pc, over };
  }

  /** 지금 피스 + 다음 피스들 (솔버에 넘길 큐) */
  upcoming(n: number): Piece[] {
    const out: Piece[] = this.cur ? [this.cur.piece] : [];
    return out.concat(this.queue.slice(this.next, this.next + n));
  }

  /** 이번 PC에서 남은 줄 수 */
  linesLeft(): number {
    return PC_LINES - this.clearedThisPC;
  }

  /** PC까지 남은 피스 수 */
  piecesNeeded(): number {
    return (this.linesLeft() * WIDTH - this.field.filledCount()) / 4;
  }
}
