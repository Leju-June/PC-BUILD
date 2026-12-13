import { describe, it, expect } from 'vitest';
import { Field } from '../src/core/field.js';
import { Game, makeBags } from '../src/web/game.js';
import { PIECES } from '../src/core/pieces.js';

describe('연습 판', () => {
  it('7-bag 순서는 가방마다 7종이 한 번씩', () => {
    const q = makeBags(42, 3);
    for (let b = 0; b < 3; b++) expect(new Set(q.slice(b * 7, b * 7 + 7)).size).toBe(7);
    expect(makeBags(42, 1)).toEqual(makeBags(42, 1));
  });
  it('첫 가방을 정한 순서로 시작', () => {
    const q = makeBags(7, 2, ['T', 'L', 'J']);
    expect(q.slice(0, 3)).toEqual(['T', 'L', 'J']);
    expect(new Set(q.slice(0, 7)).size).toBe(7);
    expect(() => makeBags(7, 1, ['T', 'T'])).toThrow();
  });
  it('I 하나로 한 줄을 지우면 PC', () => {
    const g = new Game(Field.parse(['XXX____XXX']), ['I', 'T'], null, 1);
    const r = g.hardDrop();
    expect(r).toEqual({ cleared: 1, pc: true, over: false });
    expect(g.pcNumber).toBe(2);
    expect(g.cur?.piece).toBe('T');
  });
  it('홀드는 한 피스에 한 번만', () => {
    const g = new Game(Field.empty(0), ['T', 'S', 'Z'], null, 1);
    expect(g.doHold()).toBe(true);
    expect(g.cur?.piece).toBe('S');
    expect(g.doHold()).toBe(false);
    g.hardDrop();
    expect(g.doHold()).toBe(true);
    expect(g.cur?.piece).toBe('T');
    expect(g.hold).toBe('Z');
  });
  it('이동과 벽', () => {
    const g = new Game(Field.empty(0), ['O'], null, 1);
    g.slide(-1);
    expect(g.cur?.x).toBe(0);
    expect(g.left()).toBe(false);
  });
  it('4줄을 넘으면 실패', () => {
    const g = new Game(Field.parse(['XXXXXXXXX_', 'XXXXXXXXX_', 'XXXXXXXXX_', 'X_XXXXXXXX']), ['O'], null, 1);
    g.slide(1);
    const r = g.hardDrop();
    expect(r?.over).toBe(true);
    expect(g.dead).toBe(true);
  });
  it('남은 피스 수', () => {
    const g = new Game(Field.parse(['ZZ____ILLL', 'TZZ___ILOO', 'TTSS__IJOO', 'TSS___IJJJ']), [...PIECES], null, 1);
    expect(g.piecesNeeded()).toBe(3);
  });
});
