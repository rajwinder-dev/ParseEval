// extend.types.ts

/** POST /files/upload → response (only `id` is used) */
export interface ExtendFile {
  object?: "file";
  id: string; // "file_..."
  name?: string;
  [key: string]: unknown;
}
export type baseProcesser = "extraction_light" | "extraction_performance";
export type ExtendRunStatus =
  "PENDING" | "PROCESSING" | "PROCESSED" | "FAILED" | "CANCELLED";

export interface ExtendCitation {
  fileId?: string;
  page?: { number: number; width: number; height: number } | number;
  polygon?: { x: number; y: number }[];
  referenceText?: string;
}

export interface ExtendInsight {
  type: "reasoning" | "issue" | "review_summary" | (string & {});
  content?: string;
  [key: string]: unknown;
}

/** One entry per field path, e.g. "invoice_number", "line_items[0].price" */
export interface ExtendMetadataEntry {
  /** Requires advancedOptions.citationsEnabled = true */
  ocrConfidence?: number | null;
  /** Legacy: null on extraction_performance 4.6.0+, never set on extraction_light */
  logprobsConfidence?: number | null;
  citations?: ExtendCitation[];
  insights?: ExtendInsight[];
  /** 1–5, only with the Review Agent enabled */
  reviewAgentScore?: number;
}

export interface ExtendExtractOutput<T = Record<string, unknown>> {
  /** Your extracted data, conforming to your JSON schema */
  value: T;
  metadata: Record<string, ExtendMetadataEntry | undefined>;
}

export interface ExtendUsage {
  credits?: number | null;
  [key: string]: unknown;
}

/** POST /extract_runs (status will be PENDING) and GET /extract_runs/{id} */
export interface ExtendExtractRun<T = Record<string, unknown>> {
  object: "extract_run";
  id: string; // "exr_..."
  status: ExtendRunStatus;
  ms: string;
  /** Present when status = "PROCESSED" */
  output?: ExtendExtractOutput<T> | null;
  /** Output after human review, present when reviewed = true */
  reviewedOutput?: ExtendExtractOutput<T> | null;
  reviewed?: boolean;

  /** Present when status = "FAILED" */
  failureReason?: ExtendFailureReason | null;
  failureMessage?: string | null;

  file?: {
    id: string;
    name?: string;
    [key: string]: unknown;
    metadata: {
      pageCount: string;
    };
  } | null;
  config?: Record<string, unknown>;
  metadata?: Record<string, unknown> | null; // metadata you sent on create
  parseRunId?: string;
  dashboardUrl?: string;
  usage?: ExtendUsage | null;
  createdAt?: string;
  updatedAt?: string;
}

export type ExtendFailureReason =
  | "INVALID_PROCESSOR"
  | "INVALID_CONFIGURATION"
  | "PARSING_ERROR"
  | (string & {}); // docs list more; keep open-ended

/** Aliases matching your provider's shape */
export type ExtendSubmit = ExtendExtractRun; // POST /extract_runs
export type ExtendResult<T = Record<string, unknown>> = ExtendExtractRun<T>; // GET

export function pickExtracted<T>(run: ExtendExtractRun<T>): T | null {
  return (run.reviewedOutput ?? run.output)?.value ?? null;
}
