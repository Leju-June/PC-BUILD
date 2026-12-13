import { describe, it, expect } from 'vitest';
import { SHAPES, kicks, parsePieces } from '../src/core/pieces.js';
import { Field } from '../src/core/field.js';
import { bagOffset, isValidBagSequence, loopPosition } from '../src/core/bag.js';
import { fieldToFumen, fumenToFields } from '../src/core/fumen.js';

describe('pieces', () => {
  it('회전 4번이면 원래 모양', () => {
    for (const rots of Object.values(SHAPES)) expect(rots).toHaveLength(4);
    expect(SHAPES.I[1]).toEqual([[0, 1], [0, 0], [0, -1], [0, -2]]);
  });
  it('SRS 킥 (T 0→R)', () => {
    expect(kicks('T', 0, 1)).toEqual([[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]]);
    expect(kicks('I', 0, 1)).toEqual([[1, 0], [-1, 0], [2, 0], [-1, -1], [2, 2]]);
  });
  it('순서 문자열 읽기', () => {
    expect(parsePieces('t i, o')).toEqual(['T', 'I', 'O']);
    expect(() => parsePieces('TQ')).toThrow();
  });
});

describe('bag', () => {
  it('PC 루프의 가방 위치', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => bagOffset(n))).toEqual([0, 3, 6, 2, 5, 1, 4]);
    expect(loopPosition(8)).toBe(1);
  });
  it('7-bag 규칙 검사', () => {
    expect(isValidBagSequence(parsePieces('IJLOSTZI'))).toBe(true);
    expect(isValidBagSequence(parsePieces('IJLOSTI'))).toBe(false);
    expect(isValidBagSequence(parsePieces('TTI'), 6)).toBe(true);
  });
});

describe('field & fumen', () => {
  it('fumen 왕복 변환', () => {
    const f = Field.parse(['JJJZZ_____', 'OOJTZZ____', 'OOLTTSS___', 'LLLTSS____']);
    expect(fumenToFields(fieldToFumen(f))[0].toString()).toBe(f.toString());
  });
  it('sfinder 문서의 PCO fumen 읽기', () => {
    expect(fumenToFields('v115@9gE8DeG8CeH8BeG8CeA8JeAgH')[0].toLines()).toEqual([
      'XXXXX____X',
      'XXXXXX___X',
      'XXXXXXX__X',
      'XXXXXX___X',
    ]);
  });
  it('좌우 반전', () => {
    expect(Field.parse(['JS________']).mirror().toLines()).toEqual(['________ZL']);
  });
});
