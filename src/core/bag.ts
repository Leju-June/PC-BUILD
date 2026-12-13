/**
 * 7-bag과 PC 루프 계산.
 * 4줄 PC 한 번에 10피스를 쓰므로, n번째 PC를 시작할 때까지 놓은 피스는 10(n-1)개다.
 * 7번의 PC = 70피스 = 10가방이라 8번째 PC는 다시 1st PC와 같은 위치가 된다.
 */
import { PIECES, Piece } from './pieces.js';

export const PC_LOOP_LENGTH = 7;

/** n번째 PC 시작 시점에 이미 놓인 피스 수 */
export function piecesPlacedBefore(pcNumber: number): number {
  return 10 * (pcNumber - 1);
}

/**
 * n번째 PC 시작 시, 현재 가방에서 이미 꺼낸(놓았거나 홀드에 든) 피스 수.
 * holding=true면 홀드에 하나가 들어 있다고 본다.
 */
export function bagOffset(pcNumber: number, holding = false): number {
  return (piecesPlacedBefore(pcNumber) + (holding ? 1 : 0)) % 7;
}

/** 1~7 범위의 루프 위치로 정규화 (8th PC → 1) */
export function loopPosition(pcNumber: number): number {
  return ((pcNumber - 1) % PC_LOOP_LENGTH) + 1;
}

/**
 * 가방 경계를 고려할 때 순서가 7-bag 규칙에 맞는지 확인한다.
 * offset = 첫 피스가 가방의 몇 번째(0부터)인지.
 */
export function isValidBagSequence(seq: Piece[], offset = 0): boolean {
  let seen = new Set<Piece>();
  for (let i = 0; i < seq.length; i++) {
    if ((i + offset) % 7 === 0) seen = new Set();
    if (seen.has(seq[i])) return false;
    seen.add(seq[i]);
  }
  return true;
}

/** 가방 위치와 지금까지 본 피스로, 현재 가방에 남은 피스 */
export function remainingInBag(seenInCurrentBag: Piece[]): Piece[] {
  return PIECES.filter((p) => !seenInCurrentBag.includes(p));
}

/** k개를 고르는 순열 (서로 다른 피스) */
export function permutations<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  const out: T[][] = [];
  items.forEach((it, i) => {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const tail of permutations(rest, k - 1)) out.push([it, ...tail]);
  });
  return out;
}
