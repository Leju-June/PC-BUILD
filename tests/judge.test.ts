import { describe, it, expect } from 'vitest';
import { impossibleVerdict, rejudge } from '../src/web/judge.js';
import type { TrialRecord } from '../src/web/test.js';

describe('불가능 선언 판정 (셋업 완성 기준)', () => {
  it('셋업 완성 때 가능했으면, 누를 때 막혀 있어도 오판이다', () => {
    expect(impossibleVerdict(true, false)).toBe('impossible_wrong');
    expect(impossibleVerdict(true, true)).toBe('impossible_wrong');
  });
  it('셋업 완성 때 불가능했으면 맞힘이다', () => {
    expect(impossibleVerdict(false, false)).toBe('impossible_correct');
  });
  it('셋업 완성 판정이 없을 때만 누른 순간 판정을 쓴다', () => {
    expect(impossibleVerdict(null, true)).toBe('impossible_wrong');
    expect(impossibleVerdict(null, false)).toBe('impossible_correct');
  });
  it('예전 기록도 셋업 완성 기준으로 다시 판정한다', () => {
    const old = { v: 1, outcome: 'impossible_correct', correct: true, possible_at_build: true, possible_at_end: false } as TrialRecord;
    expect(rejudge(old)).toMatchObject({ outcome: 'impossible_wrong', correct: false });
    const pc = { v: 1, outcome: 'pc', correct: true, possible_at_build: true, possible_at_end: true } as TrialRecord;
    expect(rejudge(pc)).toBe(pc);
  });
});
