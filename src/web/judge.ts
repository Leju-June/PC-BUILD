/**
 * "불가능" 선언 판정. 기준은 셋업을 완성한 순간의 판이에요.
 * 그때 PC가 가능했다면, 그 뒤에 피스를 잘못 놓아 막힌 상태에서 눌러도 오판이에요.
 */
import type { Outcome, TrialRecord } from './test.js';

/** 셋업 완성 순간 판정이 없을 때만 (계산 실패 등) 누른 순간의 판으로 대신해요. */
export function impossibleVerdict(possibleAtBuild: boolean | null, possibleAtDeclare: boolean | null): Outcome {
  const truth = possibleAtBuild ?? possibleAtDeclare;
  return truth ? 'impossible_wrong' : 'impossible_correct';
}

/** 예전(v1, 누른 순간 기준) 기록을 셋업 완성 기준으로 다시 판정해서 보여 줘요. DB의 원본은 그대로 둬요. */
export function rejudge<T extends TrialRecord>(r: T): T {
  if ((r.outcome !== 'impossible_correct' && r.outcome !== 'impossible_wrong') || r.possible_at_build == null) return r;
  const outcome = impossibleVerdict(r.possible_at_build, r.possible_at_end);
  return outcome === r.outcome ? r : { ...r, outcome, correct: outcome === 'impossible_correct' };
}
