import { MulterFile } from "../../types/multer.type.js";
import { Provider } from "./schema.js";

export type SubmitResult = {
  jobId: string;
  parseMode?: string;
  extractionMode?: string;
  parsed_request: unknown;
  parsed_response: unknown;
  tire?: string;
};
export type ParsedResult = {
  extracted_request: unknown;
  extracted_response: unknown;
  isParsed: boolean;
  normalized: NormalizedResult;
};
export interface PdfProvider {
  submit(file: MulterFile, buffer: Buffer): Promise<SubmitResult>;
}

// ───────────────────────── Types ─────────────────────────

export interface RawRun {
  provider: Provider;
  params?: Record<string, unknown>;
  jobId?: string;
  status?: string;
  ms?: number;
  data: {
    result: {
      extracted_response: any;
      extracted_request?: any;
    };
  };
}

export interface NormalizedResult {
  json: unknown;
  pageCount: number | null;
  totalCost: number | null;
  costUnit: "cents" | "credits" | null;
  costPerPage: number | null;
  runtimeMs: number | null;
  wallClockMs: number | null;
  confidence?: number | null;
}

export interface ProviderMappingUpdate {
  isParsed: boolean;
  extracted_request: any;
  extracted_response: any;
  parsedJson?: any;
  manualJson?: any;

  // normalizer output
  pageCount?: number | null;
  totalCost?: number | null;
  costUnit?: string | null;
  costPerPage?: number | null;
  runtimeMs?: number | null;
  wallClockMs?: number | null;
  confidence?: number | null;

  // evaluation result (set by evaluate())
  score?: number | null;
  recall?: number | null;
  precision?: number | null;
  f1?: number | null;
  strict?: number | null;
  matchedCount?: number | null;
  missingCount?: number | null;
  extraCount?: number | null;
  bySection?: Record<string, number> | null;
  leaves?: any;
  evalVersion?: string | null;
  evaluatedAt?: Date | null;
}
