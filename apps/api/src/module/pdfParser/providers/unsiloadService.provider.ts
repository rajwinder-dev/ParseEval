import axios, { AxiosInstance } from "axios";
import { UnsiloedJob, UnsiloedMode, UnsiloedSubmit } from "./unsiload.types.js";
import { NormalizedResult, ParsedResult, RawRun, SubmitResult } from "../types.js";
import { diffMs, num, perPage, resp, unwrapScored } from "../util.js";
import { providersEnv } from "../env.js";

export interface MulterFile {
  originalname: string;
  mimetype: string;
  size: number;
}
const paramenters = {
  fast: {
    ocr_engine: "UnsiloedBeta",
    segment_processing: { table: { html: "VLM" }, model_Id: "astra_lite" },
    agentic_ocr: null,
    merge_tables: false,
  },
  accurate: {
    ocr_engine: "UnsiloedBeta",
    segment_processing: { table: { html: "VLM" }, model_Id: "astra_v2" },
    agentic_ocr: null,
    merge_tables: false,
  },
  agentic_lite: {
    ocr_engine: "UnsiloedBeta",
    segment_processing: { table: { html: "VLM" }, model_Id: "astra" },
    agentic_ocr: "standard",
    merge_tables: true,
  },
} as const;
export class UnsiloedService {
  private readonly http: AxiosInstance;
  private readonly mode: UnsiloedMode = "agentic_lite";

  constructor(apiKey = providersEnv.unsiloedApiKey) {
    if (!apiKey) throw new Error("UNSILOED_API_KEY is not configured");

    this.http = axios.create({
      baseURL: "https://prod.visionapi.unsiloed.ai",
      timeout: 2 * 60 * 1000,
      headers: { "api-key": apiKey },
      maxBodyLength: Infinity,
    });
  }

  /** Uploads the PDF with the schema, starts an extract job, and returns the job id. */
  async submit(
    file: MulterFile,
    data: Buffer,
    schema: unknown,
    config?: {
      mode?: UnsiloedMode;
    },
  ): Promise<SubmitResult> {
    const form = new FormData();
    const mode = config?.mode || this.mode;
    const required_paramenters = paramenters[mode];
    form.append(
      "pdf_file",
      new Blob([new Uint8Array(data)], { type: "application/pdf" }),
      file.originalname,
    );
    form.append("schema_data", JSON.stringify(schema));

    Object.entries(required_paramenters).forEach(([key, value]) => {
      if (value === null || value === undefined) {
        return;
      }
      form.append(
        key,
        typeof value === "object" ? JSON.stringify(value) : String(value),
      );
    });
    const res = await this.http.post<UnsiloedSubmit>("/v2/extract", form);
    return {
      parsed_response: res.data,
      parsed_request: {
        fileName: file.originalname,
        schema,
        ...required_paramenters,
      },
      jobId: res.data.job_id,
      parseMode: this.mode,
    };
  }

  /** Returns Unsiloed's raw response for the job (status, result, ...). */
  async result(id: string): Promise<ParsedResult> {
    const { data } = await this.http.get<UnsiloedJob>(
      `/extract/${encodeURIComponent(id)}`,
    );
    const isParsed = data.status === "completed";

    return {
      extracted_response: data,
      extracted_request: { id },
      isParsed,
      normalized: this.normalize(data),
    };
  }
  normalize(raw: UnsiloedJob): NormalizedResult {
    const pageCount = num(raw.metadata?.page_count);
    const totalCost = num(raw.metadata?.credits_charged);

    return {
      json: unwrapScored(raw.result ?? {}),
      pageCount,
      totalCost,
      costUnit: totalCost === null ? null : "credits",
      costPerPage: perPage(totalCost, pageCount),
      runtimeMs: diffMs(raw.created_at, raw.updated_at),
      wallClockMs: num(raw.ms),
      confidence: num(raw.min_confidence_score),
    };
  }
}
