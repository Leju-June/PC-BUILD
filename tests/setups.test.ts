import { describe, it, expect } from 'vitest';
import { Field } from '../src/core/field.js';
import { BASIC_FIELD, BASIC_FIELD_NO_I, matchTarget, fitsSomeTarget } from '../src/web/setups.js';

describe('테스트 빌드 판정', () => {
  it('기초 셋업과 반전, I 홀드 모양을 알아본다', () => {
    expect(matchTarget(BASIC_FIELD)).toBe('basic');
    expect(matchTarget(BASIC_FIELD.mirror())).toBe('basic-mirror');
    expect(matchTarget(BASIC_FIELD_NO_I)).toBe('basic-no-i');
    expect(matchTarget(BASIC_FIELD_NO_I.mirror())).toBe('basic-no-i-mirror');
    // 피스 색이 달라도 모양이 같으면 인정
    expect(matchTarget(Field.parse(['XX____XXXX', 'XXX___XXXX', 'XXXX__XXXX', 'XXX___XXXX']))).toBe('basic');
  });
  it('쌓는 중인 모양은 목표 안에 들어가고, 벗어나면 아니다', () => {
    expect(fitsSomeTarget(Field.parse(['T_________', 'TT________', 'T_________']))).toBe(true);
    expect(matchTarget(Field.parse(['T_________', 'TT________', 'T_________']))).toBe(null);
    expect(fitsSomeTarget(Field.parse(['____OO____', '____OO____']))).toBe(false);
  });
});
