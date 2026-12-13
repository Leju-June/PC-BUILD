import { describe, it, expect } from 'vitest';
import { loadLibrary } from '../src/search/library.js';
import { findSetups } from '../src/search/find.js';
import { parsePieces } from '../src/core/pieces.js';
import { percent } from '../src/search/percent.js';

const lib = loadLibrary();

describe('패턴 데이터', () => {
  it('모든 YAML을 읽고 반전본을 만든다', () => {
    expect(lib.some((e) => e.id === 'pco-i-hold-mirror')).toBe(true);
  });
  it('예시 판은 셋업 모양과 같다', () => {
    for (const e of lib) if (e.example) expect(e.example.masks(4)).toEqual(e.build.masks(4));
  });
  it('기록된 성공률이 계산값과 같다', () => {
    for (const e of lib) {
      if (!e.solve || !e.success_rate) continue;
      const r = percent(e.build, e.solve.pattern, e.solve.hold ?? null, e.solve.lines ?? 4);
      expect([e.id, r.success, r.total]).toEqual([e.id, e.success_rate.success, e.success_rate.total]);
    }
  }, 120000);
});

describe('순서 검색', () => {
  it('두 가방 순서로 PCO와 PC 마무리를 찾는다', () => {
    const m = findSetups(lib, { pcNumber: 1, queue: parsePieces('ILJOTSZTSZO') });
    expect(m.length).toBeGreaterThan(0);
    expect(m[0].pc).toBeDefined();
    expect(m[0].finalField!.filledCount()).toBe(40);
  }, 60000);
});
