// reducto.types.ts

/** POST /upload → response (only file_id is used) */
export interface ReductoUpload {
  file_id: string;
  [key: string]: unknown;
}

/** POST /extract_async → response */
export interface ReductoSubmit {
  job_id: string;
}

export type ReductoJobStatus = "Pending" | "Completed" | "Failed" | "Idle";
export type ReductoModel =  "r-1" | "r-1-mini"
/** Returned instead of inline data when the payload is too large (or force_url_result) */
export interface ReductoUrlResult {
  type: "url";
  url: string; // presigned, fetch it to get the real data
  result_id: string;
}

export interface ReductoExtractUsage {
  num_pages: number;
  num_fields: number;
  credits?: number | null;
  extract_mode?: "super_agent" | "extract" | "spreadsheet_agent" | null;
  usage_breakdown?: Record<string, unknown> | null;
}

/** Legacy extract (response_type: "extract") */
export interface ReductoExtractResponse<T = Record<string, unknown>> {
  response_type: "extract";
  job_id?: string | null;
  usage: ReductoExtractUsage;
  duration?: number | null;
  studio_link?: string | null;
  /** List of objects matching your schema; length 1 when chunking is disabled (default) */
  result: T[] | ReductoUrlResult;
  citations: unknown[] | ReductoUrlResult | null;
  response_confidence?: Record<string, unknown> | null;
}

/** Newer extract (response_type: "v3_extract") */
export interface ReductoV3ExtractResponse<T = Record<string, unknown>> {
  response_type: "v3_extract";
  job_id?: string | null;
  usage: ReductoExtractUsage;
  duration?: number | null;
  studio_link?: string | null;
  confidence?: "high" | "low" | null;
  confidence_reason?: string | null;
  /** Docs type this loosely (any value or array) */
  result: T | T[];
}

export type ReductoExtractResult<T = Record<string, unknown>> =
  | ReductoExtractResponse<T>
  | ReductoV3ExtractResponse<T>;

export type ReductoErrorName =
  | "TIMEOUT" | "CAPACITY_TIMEOUT" | "CUSTOMER_TIMEOUT" | "INTERNAL_ERROR"
  | "DOCUMENT_CORRUPT" | "DOCUMENT_EMPTY" | "DOCUMENT_UNSUPPORTED"
  | "DOCUMENT_TOO_LARGE" | "DOCUMENT_PASSWORD_PROTECTED"
  | "LLM_OUTPUT_PARSE_FAILED" | "LLM_PROVIDER_ERROR"
  | "INVALID_CONFIG" | "INVALID_SCHEMA" | "AUTH_ERROR"
  | "RATE_LIMIT" | "JOB_CANCELLED"
  | (string & {}); // the enum has more members; keep open-ended

export interface ReductoErrorDetail {
  code: number;
  name: ReductoErrorName;
  message: string;
  job_id?: string | null;
}

/** GET /job/{job_id}. Only `status` is guaranteed. */
export interface ReductoJob<T = Record<string, unknown>> {
  status: ReductoJobStatus;
  result?: ReductoExtractResult<T> | null;
  /** 0–100 */
  progress?: number | null;
  /** Failure message when status = "Failed" */
  reason?: string | null;
  error?: ReductoErrorDetail | null;

  // "Enhanced" fields, present on some responses
  type?: "Parse" | "Extract" | "Split" | "Edit" | "Pipeline" | "Classify" | "Chart" | null;
  num_pages?: number | null;
  total_pages?: number | null;
  duration?: number | null;
  created_at?: string | null;
  source?: unknown;
  raw_config?: string | null;
  bucket?: unknown;
  usage: {
    num_pages: string;
    credits: string
  },
  ms: string
}

/** Helper: pull the extracted object out regardless of response variant */
export function pickExtracted<T>(job: ReductoJob<T>): T | null {
  const r = job.result;
  if (!r || ("result" in r && (r.result as ReductoUrlResult)?.type === "url")) return null;
  const data = r.result as T | T[];
  return Array.isArray(data) ? (data[0] ?? null) : data;
}
