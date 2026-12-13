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
