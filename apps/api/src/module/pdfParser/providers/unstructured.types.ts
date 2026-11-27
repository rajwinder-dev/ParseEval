// unstructured.types.ts

export type UnstructuredJobStatus =
  | "queued"
  | "processing"
  | "failed"
  | "completed"
  | "completed_with_warnings"
  | "cancelled";

/** Status inside the parse result itself (subset of the above) */
export type UnstructuredTransformStatus =
  "processing" | "completed" | "completed_with_warnings";
export type UnstructuredProfile = "balanced" | "best";
export type UnstructuredErrorCode =
  | "invalid_input"
  | "missing_input"
  | "invalid_output_format"
  | "output_option_unavailable"
  | "malformed_schema_json"
  | "schema_too_large"
  | "invalid_schema"
  | "unauthorized"
  | "quota_exceeded"
  | "insufficient_balance"
  | "file_too_large"
  | "unsupported_file_type"
  | "could_not_parse"
  | "rate_limited"
  | "parse_job_failed"
  | "input_url_expired"
  | "profile_unavailable"
  | "profile_temporarily_unavailable"
  | "result_expired"
  | "parse_not_complete"
  | "parse_expired"
  | "internal_error"
  | "not_found"
  | "method_not_allowed"
  | "job_not_terminal"
  | "forbidden"
  | "authorization_unavailable"
  | "client_closed_request";

export interface UnstructuredError {
  code: UnstructuredErrorCode;
  message: string;
}

export interface UnstructuredSourceFile {
  file_id: string | null;
  filename: string | null;
  mimetype: string | null;
  /** Source file is deleted after 24h */
  expires_at: string | null;
}

export interface UnstructuredElementMetadata {
  page_number: number | null; // 1-based
  /** Only with include=coordinates; shape isn't documented in detail */
  coordinates: unknown | null;
  /** Only with include=table_html */
  text_as_html: string | null;
  /** 0–1 agreement with OCR text */
  parse_confidence?: number | null;
}

export interface UnstructuredElement {
  element_id: string;
  /** e.g. "NarrativeText", "Title", "Table", ... (open-ended) */
  type: string;
  text: string | null;
  metadata: UnstructuredElementMetadata;
}

export interface UnstructuredWarning {
  code: string;
  message: string;
}

export interface UnstructuredFailedPage {
  page: number;
  code: string;
  message: string;
}

export interface UnstructuredDegradedPage {
  page: number;
  failed_regions: number;
  total_regions: number;
}

/** Only populated for extraction jobs (POST /extract or parse with a schema) */
export interface UnstructuredExtractionResult {
  data: unknown | null;
  /** Keyed by RFC 6901 JSON Pointer */
  field_metadata: Record<
    string,
    {
      citation?: {
        locators: {
          type: "element";
          element_id: string;
          element_index?: number;
        }[];
      };
    }
  >;
}

export interface UnstructuredParseResult {
  id: string;
  status: UnstructuredTransformStatus;
  profile: "balanced" | "best" | null;
  /** null when output=elements */
  markdown: string | null;
  format_version: string; // "2.0"
  metadata: { page_count: number | null };
  extracted_data: UnstructuredExtractionResult[] | null;
  warnings?: UnstructuredWarning[];
  failed_pages?: UnstructuredFailedPage[];
  degraded_pages?: UnstructuredDegradedPage[];
  /** Your array of elements when output=elements */
  elements: UnstructuredElement[];
  source: UnstructuredSourceFile | null;
}

/** GET /jobs/{id} */
export interface UnstructuredJob {
  id: string;
  status: UnstructuredJobStatus;
  filename?: string | null;
  file_id: string | null;
  cancellation_requested?: boolean;
  source?: UnstructuredSourceFile | null;
  error?: UnstructuredError | null;
  configuration?: {
    profile: "balanced" | "best" | null;
    advanced_options: { enrichments: { image_description: boolean } } | null;
  } | null;
  result?: UnstructuredParseResult | null;
  request_source?: "transform-ui" | "transform-api" | null;
  ms: number;
}

/**
 * POST /parse:
 *  - 200 → finished ParseResult (sync)
 *  - 202 → still running; poll the `Location` header (/api/v2/jobs/{id}).
 *    With `Prefer: wait=0` you get 202 immediately.
 * The 202 body isn't documented in the pages I saw, so only `id` is typed here.
 */
export type UnstructuredSubmitBody =
  UnstructuredParseResult | (Partial<UnstructuredJob> & { id: string });
