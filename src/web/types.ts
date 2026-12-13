import type { Piece } from '../core/pieces.js';

export interface SearchRequest {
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
  id: number;
  matches: MatchView[];
  direct: DirectView[] | null;
  /** 피스가 모자랄 때 필요한 수와 가진 수 */
  shortage: { need: number; have: number } | null;
  ms: number;
  error?: string;
}
