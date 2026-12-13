/**
 * 셋업 데이터(YAML 텍스트)를 해석한다. 파일 시스템을 쓰지 않아서 브라우저에서도 쓸 수 있다.
 * 형식은 docs/data-format.md 참고.
 */
import { parse } from 'yaml';
import { Field } from '../core/field.js';
import { Piece, isPiece } from '../core/pieces.js';

export interface SetupEntry {
  id: string;
  name: string;
  pc_number: number;
  description?: string;
  /** 셋업 시작 판 (생략하면 빈 판) */
  start: Field;
  /** 셋업 완성 모양 (피스 글자 또는 X) */
  build: Field;
  /** 사람이 보기 좋은 쌓기 예시 (피스 글자로 칠한 판) */
  example?: Field;
  /** 셋업을 쌓는 동안 홀드에 남겨둬야 하는 피스 */
  keep_in_hold?: Piece;
  /** 성공률 계산 조건 */
  solve?: { pattern: string; hold?: Piece; lines?: number };
  success_rate?: { success: number; total: number };
  next_pc?: number[];
  sources: string[];
  tags: string[];
  /** 자동 생성된 좌우 반전이면 원본 id */
  mirror_of?: string;
  file: string;
}

function lines(v: unknown, what: string): Field {
  if (typeof v !== 'string') throw new Error(`${what}은(는) 여러 줄 문자열이어야 합니다`);
  return Field.parse(v);
}

function optPiece(v: unknown, what: string): Piece | undefined {
  if (v == null) return undefined;
  if (typeof v !== 'string' || !isPiece(v.toUpperCase())) throw new Error(`${what}: 피스 글자가 아닙니다 (${v})`);
  return v.toUpperCase() as Piece;
}

export function parseEntry(raw: any, file: string): SetupEntry {
  const need = (k: string) => {
    if (raw?.[k] == null) throw new Error(`${file}: '${k}' 항목이 없습니다`);
    return raw[k];
  };
  const pc = Number(need('pc_number'));
  if (!(pc >= 1 && pc <= 7)) throw new Error(`${file}: pc_number는 1~7이어야 합니다`);
  return {
    id: String(need('id')),
    name: String(need('name')),
    pc_number: pc,
    description: raw.description,
    start: raw.start ? lines(raw.start, 'start') : Field.empty(0),
    build: lines(need('build'), 'build'),
    example: raw.example ? lines(raw.example, 'example') : undefined,
    keep_in_hold: optPiece(raw.keep_in_hold, 'keep_in_hold'),
    solve: raw.solve
      ? { pattern: String(raw.solve.pattern), hold: optPiece(raw.solve.hold, 'solve.hold'), lines: raw.solve.lines }
      : undefined,
    success_rate: raw.success_rate,
    next_pc: raw.next_pc,
    sources: raw.sources ?? [],
    tags: raw.tags ?? [],
    file,
  };
}

export function mirrorEntry(e: SetupEntry): SetupEntry {
  const swap = (p?: Piece) => (p ? (({ J: 'L', L: 'J', S: 'Z', Z: 'S' }) as Record<string, Piece>)[p] ?? p : p);
  return {
    ...e,
    id: `${e.id}-mirror`,
    name: `${e.name} (좌우 반전)`,
    start: e.start.mirror(),
    build: e.build.mirror(),
    example: e.example?.mirror(),
    keep_in_hold: swap(e.keep_in_hold),
    solve: e.solve && {
      ...e.solve,
      hold: swap(e.solve.hold),
      pattern: e.solve.pattern.replace(/[JLSZ]/g, (c) => swap(c as Piece)!),
    },
    mirror_of: e.id,
  };
}

/** YAML 텍스트 목록에서 셋업 목록을 만든다 (mirror가 false가 아니면 좌우 반전본도 추가) */
export function buildLibrary(sources: { file: string; text: string }[]): SetupEntry[] {
  const out: SetupEntry[] = [];
  for (const { file, text } of sources) {
    const raw = parse(text);
    const e = parseEntry(raw, file);
    out.push(e);
    if (raw.mirror !== false) out.push(mirrorEntry(e));
  }
  const ids = new Set<string>();
  for (const e of out) {
    if (ids.has(e.id)) throw new Error(`id가 겹칩니다: ${e.id}`);
    ids.add(e.id);
  }
  return out;
}
