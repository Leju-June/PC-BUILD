import { Field } from '../core/field.js';
import { PC_LINES } from './game.js';

/** 사진 속 기초 셋업 (첫 가방 7개) */
export const BASIC_FIELD = Field.parse(['ZZ____ILLL', 'TZZ___ILOO', 'TTSS__IJOO', 'TSS___IJJJ']);
/** 같은 셋업에서 I를 놓지 않고 홀드에 둔 판 */
export const BASIC_FIELD_NO_I = Field.parse(['ZZ_____LLL', 'TZZ____LOO', 'TTSS___JOO', 'TSS____JJJ']);

/** 테스트에서 빌드 완성으로 인정하는 모양 (좌우 반전 포함) */
export const BUILD_TARGETS = [
  { id: 'basic', name: '기초 (I 세움)', field: BASIC_FIELD },
  { id: 'basic-mirror', name: '기초 반전 (I 세움)', field: BASIC_FIELD.mirror() },
  { id: 'basic-no-i', name: '기초 (I 홀드)', field: BASIC_FIELD_NO_I },
  { id: 'basic-no-i-mirror', name: '기초 반전 (I 홀드)', field: BASIC_FIELD_NO_I.mirror() },
].map((t) => ({ ...t, masks: t.field.masks(4) }));

/** 판이 빌드 목표 중 하나와 똑같으면 그 id */
export function matchTarget(field: Field): string | null {
  if (field.height > PC_LINES && field.cells.slice(PC_LINES).some((r) => r.some((c) => c !== '_'))) return null;
  const m = field.masks(PC_LINES).join();
  return BUILD_TARGETS.find((t) => t.masks.join() === m)?.id ?? null;
}

/** 지금까지 쌓은 칸이 빌드 목표 중 하나 안에 들어가는지 (아직 셋업을 쌓는 중인지) */
export function fitsSomeTarget(field: Field): boolean {
  const m = field.masks(PC_LINES);
  if (field.height > PC_LINES && field.cells.slice(PC_LINES).some((r) => r.some((c) => c !== '_'))) return false;
  return BUILD_TARGETS.some((t) => m.every((row, y) => (row & t.masks[y]) === row));
}
