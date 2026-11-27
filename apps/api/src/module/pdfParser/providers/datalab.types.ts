// datalab.types.ts

export interface DatalabeSubmit {
  success: boolean;
  request_id: string;
  request_check_url: string;
  error?: string | null;
  versions?: Record<string, unknown> | string | null;
}
export type ParseMode = "fast" | "balanced" | "accurate";
export type ExtractionMode = "turbo" | "fast" | "balanced" | "accurate";
export type DatalabStatus = "processing" | "complete" | "failed";

export interface DatalabPhraseCitation {
  block: string; // e.g. "/page/0/Text/3"
  page: number; // 0-based
  text?: string;
  offset?: number;
  length?: number;
  score?: number;
  bbox?: [number, number, number, number];
  bboxes?: [number, number, number, number][];
  value_index?: number;
}

export type DatalabCitation = string | DatalabPhraseCitation;

export interface DatalabFieldScore {
  score: 1 | 2 | 3 | 4 | 5;
  reasoning: string;
}

export interface DatalabFieldMeta {
  extraction_status?: string;
  reasoning?: string;
  verification?: { status?: string; [key: string]: unknown };
  [key: string]: unknown;
}

export interface DatalabResult {
  status: DatalabStatus;
  success?: boolean;
  error?: string | null;
  extraction_schema_json?: string | Record<string, unknown> | null;
  json?: unknown;
  page_count?: number;
  extraction_score_average?: number | null;
  result_url?: string | null;
  versions?: Record<string, unknown> | string | null;
  runtime: number;
  ms: string;
  cost_breakdown: {
    final_cost_cents: string;
  };
  total_cost: string;
}

export type DatalabExtraction<
  T extends Record<string, unknown> = Record<string, unknown>,
> = T & {
  [key: `${string}_citations`]: DatalabCitation[] | undefined;
  [key: `${string}_score`]: DatalabFieldScore | undefined;
  [key: `${string}_meta`]: DatalabFieldMeta | undefined;
};

export function parseExtraction<T extends Record<string, unknown>>(
  result: DatalabResult,
): DatalabExtraction<T> | null {
  const raw = result.extraction_schema_json;
  if (raw == null) return null;
  return (
    typeof raw === "string" ? JSON.parse(raw) : raw
  ) as DatalabExtraction<T>;
}
