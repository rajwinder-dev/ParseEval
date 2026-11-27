// llmaIndex.types.ts

/** POST /api/v1/beta/files → response (only `id` is used) */
export interface LlamaUploadedFile {
  id: string; // "dfl-..."
  [key: string]: unknown;
}

export type LlamaExtractStatus =
  "PENDING" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";

export type LlamaTier = "cost_effective" | "agentic" | "agentic_plus" | "turbo";

/** Resolved configuration. Always on create/cancel; on GET only with expand=configuration */
export interface LlamaExtractConfiguration {
  data_schema?: Record<string, unknown>;
  tier?: LlamaTier;
  version?: string;
  extraction_target?: "per_doc" | "per_page" | "per_table_row";
  target_pages?: string;
  cite_sources?: boolean;
  confidence_scores?: boolean;
  [key: string]: unknown;
}

/** Credits billed. Only with expand=usage; null until completion */
export interface LlamaExtractUsage {
  credits?: number | null;
  extract_credits?: number | null;
  pages: string;
  /** null when file_input was a parse job you created yourself */
  parse_credits?: number | null;
}

export interface LlamaBoundingBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LlamaCitation {
  page: number; // 1-based
  matching_text: string;
  /** Not present in turbo mode */
  bounding_boxes?: LlamaBoundingBox[];
  page_dimensions?: { width: number; height: number };
}

export interface LlamaFieldMetadata {
  /** Present when cite_sources = true */
  citation?: LlamaCitation[];
  /** 0–1, present when confidence_scores = true */
  confidence?: number;
}

/** Only with expand=extract_metadata */
export interface LlamaExtractMetadata {
  field_metadata?: {
    /**
     * Mirrors your schema shape, including nested objects and arrays
     * (e.g. items[0].amount → document_metadata.items[0].amount).
     */
    document_metadata?: Record<string, unknown>;
  };
  parse_job_id?: string | null;
  parse_tier?: string | null;
}

/** Job object: returned by POST /api/v2/extract and GET /api/v2/extract/{id} */
export interface LlamaExtractJob<TResult = Record<string, unknown>> {
  id: string; // "ext-..."
  status: LlamaExtractStatus;
  file_input: string; // "dfl-..." or "pjb-..."
  project_id: string;
  created_at: string;
  updated_at: string;
  error_message?: string | null;
  ms: string;
  /** Shaped by your data_schema. Array for per_table_row, object otherwise. */
  extract_result?: TResult | TResult[] | null;

  extract_metadata?: LlamaExtractMetadata | null;
  configuration?: LlamaExtractConfiguration | null;
  configuration_id?: string | null;
  usage?: LlamaExtractUsage | null;

  /** Documented as always null, though the API reference shows metadata.usage.num_pages_extracted */
  metadata?: {
    usage?: { num_pages_extracted?: number | null };
    page_count: string;
  } | null;
}

/** What your provider uses */
export type llmaResponse = LlamaExtractJob; // submit
export type LlamaindexResult = LlamaExtractJob; // result
