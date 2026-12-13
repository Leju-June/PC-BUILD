import { describe, it, expect } from 'vitest';
import { Field } from '../src/core/field.js';
import { parsePieces } from '../src/core/pieces.js';
import { solvePC, solveSetup } from '../src/search/solver.js';
import { percent, expandPattern } from '../src/search/percent.js';
import { findPlacements } from '../src/search/placements.js';

const PCO_I_PLACED = Field.parse(['XXXXX____X', 'XXXXXX___X', 'XXXXXXX__X', 'XXXXXX___X']);
const PCO_I_HOLD = Field.parse(['XXXXX_____', 'XXXXXX____', 'XXXXXXX___', 'XXXXXX____']);

describe('placements', () => {
  it('빈 판의 O는 9곳, I는 17곳', () => {
    expect(findPlacements([0, 0, 0, 0], 'O', 4)).toHaveLength(9);
    expect(findPlacements([0, 0, 0, 0], 'I', 4)).toHaveLength(17);
  });
});

describe('PC 솔버', () => {
  it('패턴 펼치기', () => {
    expect(expandPattern('*p4')).toHaveLength(840);
    expect(expandPattern('T,[SZ]')).toEqual([['T', 'S'], ['T', 'Z']]);
  });
  it('PCO(I 세로) 성공률은 514/840 (sfinder 문서 값)', () => {
    const r = percent(PCO_I_PLACED, '*p4');
    expect([r.success, r.total]).toEqual([514, 840]);
  });
  it('PCO(I 홀드) 성공률은 711/840 (Hard Drop 위키 값)', () => {
    const r = percent(PCO_I_HOLD, '*p4', 'I');
    expect([r.success, r.total]).toEqual([711, 840]);
  }, 30000);
  it('빈 판에서 10피스 PC', () => {
    const sols = solvePC(Field.empty(4), parsePieces('TLJOSZIOSJL'));
    expect(sols).toHaveLength(1);
    expect(sols[0].steps).toHaveLength(10);
  }, 30000);
  it('셋업 쌓기는 순서에 따라 가능 여부가 다르다', () => {
    expect(solveSetup(Field.empty(4), PCO_I_HOLD, parsePieces('LOJTSZ'), null, { useHold: false })).toHaveLength(1);
    expect(solveSetup(Field.empty(4), PCO_I_HOLD, parsePieces('TOLJSZ'), null, { useHold: false })).toHaveLength(0);
  });
});
