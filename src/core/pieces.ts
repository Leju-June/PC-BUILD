/**
 * 테트로미노 정의와 SRS 회전.
 * 좌표계: x는 왼쪽(0)→오른쪽(9), y는 아래(0)→위. 각 피스의 미노 좌표는 회전 중심 기준이다.
 * 회전은 "순수 회전 + 오프셋 표" 방식(SRS의 원래 정의)으로 구현한다.
 */
export const PIECES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'] as const;
export type Piece = (typeof PIECES)[number];
export type Rotation = 0 | 1 | 2 | 3; // 0=스폰, 1=R(시계), 2=180, 3=L
export type Cell = readonly [number, number];

const SPAWN_SHAPES: Record<Piece, Cell[]> = {
  I: [[-1, 0], [0, 0], [1, 0], [2, 0]],
  J: [[-1, 1], [-1, 0], [0, 0], [1, 0]],
  L: [[1, 1], [-1, 0], [0, 0], [1, 0]],
  O: [[0, 0], [1, 0], [0, 1], [1, 1]],
  S: [[-1, 0], [0, 0], [0, 1], [1, 1]],
  T: [[0, 1], [-1, 0], [0, 0], [1, 0]],
  Z: [[-1, 1], [0, 1], [0, 0], [1, 0]],
};

function rotateCW(c: Cell): Cell {
  return [c[1], 0 - c[0]];
}

/** SHAPES[piece][rotation] = 중심 기준 미노 4칸 */
export const SHAPES: Record<Piece, Cell[][]> = Object.fromEntries(
  PIECES.map((p) => {
    const rots: Cell[][] = [SPAWN_SHAPES[p]];
    for (let r = 1; r < 4; r++) rots.push(rots[r - 1].map(rotateCW));
    return [p, rots];
  }),
) as Record<Piece, Cell[][]>;

const JLSTZ_OFFSETS: Cell[][] = [
  [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
  [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
  [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
];
const I_OFFSETS: Cell[][] = [
  [[0, 0], [-1, 0], [2, 0], [-1, 0], [2, 0]],
  [[-1, 0], [0, 0], [0, 0], [0, 1], [0, -2]],
  [[-1, 1], [1, 1], [-2, 1], [1, 0], [-2, 0]],
  [[0, 1], [0, 1], [0, 1], [0, -1], [0, 2]],
];
const O_OFFSETS: Cell[][] = [[[0, 0]], [[0, -1]], [[-1, -1]], [[-1, 0]]];

/** from → to 회전 시 시도할 이동량 목록 (SRS 킥) */
export function kicks(piece: Piece, from: Rotation, to: Rotation): Cell[] {
  if ((from + 2) % 4 === to) return kicks180(piece, from);
  const table = piece === 'I' ? I_OFFSETS : piece === 'O' ? O_OFFSETS : JLSTZ_OFFSETS;
  return table[from].map((o, i) => [o[0] - table[to][i][0], o[1] - table[to][i][1]] as Cell);
}

/**
 * 180도 회전 킥. 공식 SRS에는 180도 회전이 없어서, 널리 쓰이는 SRS+ 방식의 표를 쓴다.
 * 순수 회전 뒤 오프셋 차이(I·O의 중심 보정)를 먼저 더하고 표의 이동량을 시도한다.
 */
const KICKS_180: Record<string, Cell[]> = {
  '0>2': [[0, 0], [0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0]],
  '2>0': [[0, 0], [0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0]],
  '1>3': [[0, 0], [1, 0], [1, 2], [1, 1], [0, 2], [0, 1]],
  '3>1': [[0, 0], [-1, 0], [-1, 2], [-1, 1], [0, 2], [0, 1]],
};

export function kicks180(piece: Piece, from: Rotation): Cell[] {
  const to = ((from + 2) % 4) as Rotation;
  const table = piece === 'I' ? I_OFFSETS : piece === 'O' ? O_OFFSETS : JLSTZ_OFFSETS;
  const bx = table[from][0][0] - table[to][0][0];
  const by = table[from][0][1] - table[to][0][1];
  if (piece === 'O') return [[bx, by]];
  return KICKS_180[`${from}>${to}`].map(([x, y]) => [x + bx, y + by] as Cell);
}

export function isPiece(c: string): c is Piece {
  return (PIECES as readonly string[]).includes(c);
}

/** "TIL OSZ" 같은 문자열을 피스 배열로. 공백·쉼표는 무시. */
export function parsePieces(s: string): Piece[] {
  const out: Piece[] = [];
  for (const ch of s.toUpperCase()) {
    if (ch === ' ' || ch === ',') continue;
    if (!isPiece(ch)) throw new Error(`알 수 없는 피스: ${ch}`);
    out.push(ch);
  }
  return out;
}

export const MIRROR_PIECE: Record<Piece, Piece> = { I: 'I', J: 'L', L: 'J', O: 'O', S: 'Z', T: 'T', Z: 'S' };
