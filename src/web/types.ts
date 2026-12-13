import type { Piece } from '../core/pieces.js';

export interface SearchRequest {
  kind: 'search';
  id: number;
  pcNumber: number;
  queue: Piece[];
  hold: Piece | null;
}

export interface StepView {
  piece: Piece;
  hold: boolean;
}

export interface MatchView {
  id: string;
  name: string;
  rate: number | null;
  ratio: string | null;
  description?: string;
  buildSteps: StepView[];
  holdAfter: Piece | null;
  builtLines: string[];
  pcSteps: StepView[] | null;
  finalLines: string[] | null;
  fumen: string | null;
}

export interface DirectView {
  steps: StepView[];
  lines: string[];
  fumen: string;
}

export interface SearchResponse {
  kind: 'search';
  id: number;
  matches: MatchView[];
  direct: DirectView[] | null;
  /** 피스가 모자랄 때 필요한 수와 가진 수 */
  shortage: { need: number; have: number } | null;
  ms: number;
  error?: string;
}

/** 연습 판에서 지금 상태로 PC가 가능한지 묻는다 */
export interface CheckRequest {
  kind: 'check';
  id: number;
  /** 판 (위→아래 줄 문자열) */
  lines: string[];
  queue: Piece[];
  hold: Piece | null;
  /** 남은 PC 줄 수 */
  pcLines: number;
}

export interface CheckResponse {
  kind: 'check';
  id: number;
  possible: boolean;
  steps: StepView[] | null;
  /** 해를 그린 판 (pcLines줄) */
  solvedLines: string[] | null;
  /** 해대로 놓은 뒤 다음 큐 위치와 홀드 */
  nextIndex: number;
  holdAfter: Piece | null;
  ms: number;
  error?: string;
}

/** 정해진 순서로 PC하는 예제를 모두 찾는다 */
export interface ExamplesRequest {
  kind: 'examples';
  id: number;
  lines: string[];
  prefix: Piece[];
  /** 시작할 때 홀드에 든 피스 */
  hold: Piece | null;
  pcLines: number;
}

export interface Example {
  steps: StepView[];
  lines: string[];
}

export interface ExamplesResponse {
  kind: 'examples';
  id: number;
  /** 넣은 순서만으로 되는 풀이 (판 모양이 다른 것만) */
  exact: Example[];
  /** 넣은 순서만으로 안 될 때, 다음에 이 피스가 오면 되는 풀이 */
  rescue: { piece: Piece; examples: Example[] }[];
  ms: number;
  error?: string;
}
