/**
 * fumen(테트리스 판 공유용 문자열) 변환. 실제 인코딩은 MIT 라이선스의 tetris-fumen 패키지를 쓴다.
 * 만든 문자열은 https://fumen.zui.jp/?<코드> 또는 https://knewjade.github.io/fumen-for-mobile/#?d=<코드> 에서 볼 수 있다.
 */
import { decoder, encoder, Field as FumenField } from 'tetris-fumen';
import { Field, CellKind } from './field.js';

export function fieldToFumen(fields: Field | Field[], comments: string[] = []): string {
  const list = Array.isArray(fields) ? fields : [fields];
  return encoder.encode(
    list.map((f, i) => ({
      field: FumenField.create(f.toLines().join('')),
      comment: comments[i],
    })),
  );
}

export function fumenToFields(code: string): Field[] {
  return decoder.decode(code).map((page) => {
    const lines = page.field
      .str({ reduced: true, garbage: false })
      .split('\n')
      .map((l) => l.replace(/[^IJLOSTZX_]/g, '_'));
    const f = Field.parse(lines.length ? lines : ['__________']);
    // 비어 있는 윗줄은 잘라낸다
    while (f.height && f.cells[f.height - 1].every((c: CellKind) => c === '_')) f.cells.pop();
    return f;
  });
}

export function fumenUrl(code: string): string {
  return `https://knewjade.github.io/fumen-for-mobile/#?d=${code}`;
}
