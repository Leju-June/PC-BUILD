#!/usr/bin/env node
/**
 * 명령줄 도구.
 *   pc search --pc 1 --queue TLJOSZI --hold I   순서로 셋업과 PC 해 찾기
 *   pc solve  --queue IJLOSTZTSZ [--field ...]  솔버로 바로 PC 찾기
 *   pc percent --field "..." --pattern "*p4" [--hold I]   성공률 계산
 *   pc verify                                   데이터의 성공률을 다시 계산해 비교
 *   pc list [--pc N]                            셋업 목록
 *   pc loop                                     PC 번호별 가방 위치 표
 */
import { parseArgs } from 'node:util';
import { Field } from '../core/field.js';
import { parsePieces, Piece } from '../core/pieces.js';
import { bagOffset, PC_LOOP_LENGTH } from '../core/bag.js';
import { fieldToFumen, fumenToFields, fumenUrl } from '../core/fumen.js';
import { loadLibrary } from '../search/library.js';
import { findSetups, findDirectPC } from '../search/find.js';
import { percent } from '../search/percent.js';
import { renderSolution, Solution } from '../search/solver.js';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    pc: { type: 'string', default: '1' },
    queue: { type: 'string', short: 'q' },
    hold: { type: 'string', short: 'H' },
    field: { type: 'string', short: 'f' },
    fumen: { type: 'string' },
    pattern: { type: 'string', short: 'p' },
    lines: { type: 'string', default: '4' },
    max: { type: 'string', default: '3' },
  },
});

const cmd = positionals[0] ?? 'help';

function readField(): Field | undefined {
  if (values.fumen) return fumenToFields(values.fumen)[0];
  if (values.field) return Field.parse(values.field.split(/[\/\n]/));
  return undefined;
}
const hold = (): Piece | null => (values.hold ? parsePieces(values.hold)[0] ?? null : null);

function show(field: Field, indent = '  '): string {
  return field
    .toLines(Math.max(field.height, 4))
    .map((l) => indent + '|' + l.replace(/_/g, '.') + '|')
    .join('\n');
}

function describe(sol: Solution): string {
  return sol.steps.map((s) => (s.usedHold ? '(홀드)' : '') + s.placement.piece).join(' → ');
}

switch (cmd) {
  case 'search': {
    if (!values.queue) throw new Error('--queue 가 필요합니다');
    const query = { pcNumber: Number(values.pc), queue: parsePieces(values.queue), hold: hold(), field: readField() };
    const lib = loadLibrary();
    const matches = findSetups(lib, query);
    console.log(`${query.pcNumber}번째 PC, 홀드 ${query.hold ?? '없음'}, 순서 ${query.queue.join('')}\n`);
    if (!matches.length) console.log('저장된 셋업 중 이 순서로 쌓을 수 있는 것이 없습니다.\n');
    for (const m of matches) {
      const r = m.entry.success_rate;
      console.log(`■ ${m.entry.name}${r ? `  (성공률 ${((100 * r.success) / r.total).toFixed(2)}%)` : ''}`);
      console.log(`  쌓는 순서: ${describe(m.build)}   남은 홀드: ${m.build.hold ?? '없음'}`);
      console.log(show(m.builtField));
      if (m.pc && m.finalField) {
        console.log(`  PC 마무리: ${describe(m.pc)}`);
        console.log(show(m.finalField));
        console.log(`  ${fumenUrl(fieldToFumen(m.finalField))}`);
      } else {
        console.log('  지금 보이는 피스만으로는 PC 마무리를 확정할 수 없습니다 (다음 피스를 더 넣어 보세요).');
      }
      console.log();
    }
    if (!matches.some((m) => m.pc)) {
      console.log('솔버로 직접 찾은 PC:');
      const f0 = query.field ?? Field.empty(0);
      const need = (Number(values.lines) * 10 - f0.filledCount()) / 4;
      const have = query.queue.length + (query.hold ? 1 : 0);
      if (have < need) {
        console.log(`  피스가 부족합니다: ${need}개가 필요한데 홀드 포함 ${have}개입니다. 다음 피스를 더 넣어 주세요.`);
        break;
      }
      const direct = findDirectPC(query, Number(values.lines), Number(values.max));
      if (!direct.length) console.log('  이 순서로는 PC가 없습니다.');
      for (const d of direct) console.log(`  ${describe(d.solution)}\n${show(d.field)}\n  ${fumenUrl(fieldToFumen(d.field))}\n`);
    }
    break;
  }
  case 'solve': {
    if (!values.queue) throw new Error('--queue 가 필요합니다');
    const direct = findDirectPC(
      { pcNumber: 1, queue: parsePieces(values.queue), hold: hold(), field: readField() },
      Number(values.lines),
      Number(values.max),
    );
    if (!direct.length) console.log('PC가 없습니다.');
    for (const d of direct) console.log(`${describe(d.solution)}\n${show(d.field)}\n${fumenUrl(fieldToFumen(d.field))}\n`);
    break;
  }
  case 'percent': {
    const field = readField() ?? Field.empty(4);
    const r = percent(field, values.pattern ?? '*p7', hold(), Number(values.lines));
    console.log(`성공률 ${(100 * r.rate).toFixed(2)}% (${r.success}/${r.total})`);
    if (r.failedQueues.length && r.failedQueues.length <= 50) console.log('실패하는 순서:', r.failedQueues.join(' '));
    break;
  }
  case 'verify': {
    let bad = 0;
    for (const e of loadLibrary()) {
      if (!e.solve || !e.success_rate) continue;
      const r = percent(e.build, e.solve.pattern, e.solve.hold ?? null, e.solve.lines ?? 4);
      const ok = r.success === e.success_rate.success && r.total === e.success_rate.total;
      if (!ok) bad++;
      console.log(`${ok ? '✓' : '✗'} ${e.id}: 계산 ${r.success}/${r.total}, 기록 ${e.success_rate.success}/${e.success_rate.total}`);
    }
    process.exitCode = bad ? 1 : 0;
    break;
  }
  case 'list': {
    for (const e of loadLibrary()) {
      if (values.pc && positionals.includes('list') && process.argv.includes('--pc') && e.pc_number !== Number(values.pc)) continue;
      console.log(`[${e.pc_number}] ${e.id}  ${e.name}`);
      console.log(show(e.example ?? e.build));
    }
    break;
  }
  case 'loop': {
    console.log('PC 번호 | 시작 전 놓은 피스 | 가방 안 위치(홀드 없음) | 가방 안 위치(홀드 있음)');
    for (let n = 1; n <= PC_LOOP_LENGTH; n++) {
      console.log(`${n}번째`.padEnd(8) + `| ${String(10 * (n - 1)).padEnd(18)}| ${String(bagOffset(n)).padEnd(24)}| ${bagOffset(n, true)}`);
    }
    break;
  }
  default:
    console.log(`사용법:
  npm run pc -- search --pc 1 --queue TLJOSZIIJLO --hold ""
  npm run pc -- solve --queue IJLOSTZTSZ
  npm run pc -- percent --field "XXXXX____X/XXXXXX___X/XXXXXXX__X/XXXXXX___X" --pattern "*p4"
  npm run pc -- verify | list | loop`);
}
