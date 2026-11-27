export type RuleName =
  | "exact"
  | "string"
  | "text"
  | "email"
  | "phone"
  | "url"
  | "date"
  | "number";

export interface EvalConfig {
  /** Rule overrides. Key = schema path ("tables.experience[].start_date") or bare key ("email"). */
  rules?: Record<string, RuleName>;
  /** Weight overrides (same key style as rules). Default weight = 1. */
  weights?: Record<string, number>;
  /** Schema paths (or prefixes) to skip entirely. */
  ignorePaths?: string[];
  /** A leaf counts as "correct" in the strict score at or above this. Default 0.9 */
  passThreshold?: number;
  /** Min similarity to pair two list items. Default 0.6 */
  matchThreshold?: number;
  /** Min similarity to pair two rows of an array of objects. Default 0.3 */
  rowMatchThreshold?: number;
  /** Fuzzy string/text similarity below this is treated as 0. Default 0.5 */
  similarityFloor?: number;
  /** If truth is null/"" and provider is also empty, count it as a correct leaf. Default true */
  countEmptyTruth?: boolean;
}

export interface Leaf {
  path: string; // concrete: tables.experience[0].job_title
  schemaPath: string; // generic:  tables.experience[].job_title
  kind: "match" | "missing" | "extra";
  rule: RuleName | null;
  expected: unknown;
  actual: unknown;
  score: number; // 0..1
  weight: number;
}

export interface Evaluation {
  score: number; // weighted Σscore / (manual leaves + extra leaves) - penalises hallucinations
  recall: number; // weighted Σscore / manual leaves
  precision: number; // weighted Σscore / parsed leaves
  f1: number;
  strict: number; // share of manual leaves with score >= passThreshold
  counts: {
    manualLeaves: number;
    matched: number;
    missing: number;
    extra: number;
    passed: number;
  };
  bySection: Record<string, number>; // score per top-level key
  leaves: Leaf[]; // every field with expected / actual / score
}

