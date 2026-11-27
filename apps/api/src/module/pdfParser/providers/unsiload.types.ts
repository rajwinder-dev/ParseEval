// unsiloed.types.ts

/** POST /v2/extract → response */
export interface UnsiloedSubmit {
  job_id: string;
  status: UnsiloedStatus;
  quota_remaining?: number;
}
export type UnsiloedMode = "fast" | "accurate" | "agentic_lite";
/**
 * Docs only list "completed", "failed" and in-progress values like "queued"/"processing".
 * Examples also check "review" and "Succeeded", so keep it open-ended.
 */
export type UnsiloedStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "review"
  | "Succeeded"
  | (string & {});

/** Every extracted leaf comes wrapped as { value, score } */
export interface UnsiloedField<V = unknown> {
  value: V;
  /** 0–1, higher is better */
  score: number;
  /** Present when enable_citations is on; shape isn't documented */
  citations?: unknown;
}

/**
 * Arrays/objects are wrapped recursively: the array itself has { value, score },
 * and each property inside every row is again { value, score }.
 */
export type UnsiloedResult = Record<string, UnsiloedField>;

/** GET /extract/{job_id} */
export interface UnsiloedJob {
  job_id: string;
  status: UnsiloedStatus;
  file_name?: string;
  /** Temporary signed S3 URL */
  file_url?: string;
  created_at?: string;
  updated_at?: string;
  metadata?: {
    page_count?: number;
    /** Original order of your top-level schema fields */
    order?: string[];
    /** Echo of the submitted schema */
    schema?: Record<string, unknown>;
    credits_charged: number;
  };
  /** Present when status = "completed" */
  result?: UnsiloedResult | null;
  /** Present when status = "failed" (examples read `result.error`) */
  error?: string | null;
  ms: number;
  min_confidence_score: string;
}

/** Unwrap { value, score } wrappers into plain data */
export function unwrapUnsiloed(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(unwrapUnsiloed);
  if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if ("value" in o && "score" in o) return unwrapUnsiloed(o.value);
    return Object.fromEntries(
      Object.entries(o).map(([k, v]) => [k, unwrapUnsiloed(v)]),
    );
  }
  return node;
}
