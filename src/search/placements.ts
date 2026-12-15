/**
 * 한 피스를 현재 판에 놓을 수 있는 모든 최종 위치를 찾는다.
 * 스폰 위치에서 좌우 이동, 소프트드롭, 시계·반시계 회전(SRS 킥)으로 갈 수 있는 곳만 센다.
 * 그래서 T-스핀이나 밑으로 밀어 넣기(턱) 같은 실제 조작으로만 가능한 자리도 포함된다.
 */
import { Piece, Rotation, SHAPES, kicks, Cell } from '../core/pieces.js';
import { WIDTH } from '../core/field.js';

export interface Placement {
  piece: Piece;
  rot: Rotation;
  x: number;
  y: number;
  /** 판 위의 실제 4칸 */
  cells: Cell[];
}

const SPAWN_X = 4;

function collides(rows: number[], piece: Piece, rot: Rotation, x: number, y: number, ceiling: number): boolean {
  for (const [dx, dy] of SHAPES[piece][rot]) {
    const cx = x + dx;
    const cy = y + dy;
    if (cx < 0 || cx >= WIDTH || cy < 0 || cy >= ceiling) return true;
    if (cy < rows.length && rows[cy] & (1 << cx)) return true;
  }
  return false;
}

/**
 * @param rows 줄 비트마스크 (rows[0]=맨 아랫줄)
 * @param limit 이 높이 이상에 걸치는 자리는 버린다 (PC 높이 제한)
 * @param allow180 180도 회전도 쓸 수 있는지 (기본은 공식 SRS처럼 없음)
 */
export function findPlacements(rows: number[], piece: Piece, limit: number, allow180 = false): Placement[] {
  const ceiling = limit + 4;
  const spawnY = limit + 1;
  const result = new Map<string, Placement>();
  if (collides(rows, piece, 0, SPAWN_X, spawnY, ceiling)) return [];

  const seen = new Set<number>();
  const key = (r: number, x: number, y: number) => (r * 32 + (x + 4)) * 64 + (y + 4);
  const stack: [Rotation, number, number][] = [[0, SPAWN_X, spawnY]];
  seen.add(key(0, SPAWN_X, spawnY));

  const push = (r: Rotation, x: number, y: number) => {
    const k = key(r, x, y);
    if (seen.has(k)) return;
    seen.add(k);
    stack.push([r, x, y]);
  };

  while (stack.length) {
    const [r, x, y] = stack.pop()!;
    if (!collides(rows, piece, r, x - 1, y, ceiling)) push(r, x - 1, y);
    if (!collides(rows, piece, r, x + 1, y, ceiling)) push(r, x + 1, y);
    if (!collides(rows, piece, r, x, y - 1, ceiling)) push(r, x, y - 1);
    else {
      // 더 내려갈 수 없으면 여기서 고정 가능
      const cells = SHAPES[piece][r].map(([dx, dy]) => [x + dx, y + dy] as Cell);
      if (cells.every(([, cy]) => cy < limit)) {
        const id = cells
          .map(([cx, cy]) => cy * WIDTH + cx)
          .sort((a, b) => a - b)
          .join(',');
        if (!result.has(id)) result.set(id, { piece, rot: r, x, y, cells });
      }
    }
    for (const dir of allow180 ? ([1, 3, 2] as const) : ([1, 3] as const)) {
      const to = ((r + dir) % 4) as Rotation;
      for (const [kx, ky] of kicks(piece, r, to)) {
        if (!collides(rows, piece, to, x + kx, y + ky, ceiling)) {
          push(to, x + kx, y + ky);
          break;
        }
      }
    }
  }
  return [...result.values()];
}
