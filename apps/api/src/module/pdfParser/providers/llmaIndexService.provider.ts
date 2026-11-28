import axios, { AxiosInstance } from "axios";
import { LlamaindexResult, LlamaTier, llmaResponse } from "./llmaIndex.types.js";
import { NormalizedResult, ParsedResult, RawRun, SubmitResult } from "../types.js";
import { diffMs, num, perPage, resp, secToMs } from "../util.js";
import { providersEnv } from "../env.js";

export interface MulterFile {
  originalname: string;
  mimetype: string;
  size: number;
}

export class LlamaServiceProvider {
  private readonly http: AxiosInstance;
  private readonly projectId = providersEnv.llamaProjectId;
  private readonly defaultTier: LlamaTier = "turbo";
  constructor(apiKey = providersEnv.llamaParseKey) {
    if (!apiKey) throw new Error("LLAMA_PARSE_KEY is not configured");

    this.http = axios.create({
      baseURL: "https://api.cloud.llamaindex.ai",
      timeout: 2 * 60 * 1000,
      headers: { Authorization: `Bearer ${apiKey}` },
      maxBodyLength: Infinity,
      params: this.projectId ? { project_id: this.projectId } : undefined,
    });
  }

  async submit(
    file: MulterFile,
    data: Buffer,
    schema: unknown,
    config?: {
      tier?: LlamaTier;
    },
  ): Promise<SubmitResult> {
    const configuration = {
      tier: config?.tier || this.defaultTier,
      extraction_target: "per_doc",
      data_schema: schema,
      cite_sources: false,
      confidence_scores: false,
    };
    const fileId = await this.upload(file, data);
    const res = await this.http.post<llmaResponse>("/api/v2/extract", {
      file_input: fileId,
      configuration,
    });

    return {
      parsed_response: res.data,
      jobId: res.data.id,
      tire: configuration.tier,
      parsed_request: configuration,
    };
  }

  async result(id: string): Promise<ParsedResult> {
    const { data } = await this.http.get<LlamaindexResult>(
      `/api/v2/extract/${encodeURIComponent(id)}`,
    );

    const isParsed = data.status === "COMPLETED";
    return {
      extracted_response: data,
      extracted_request: { id },
      isParsed,
      normalized: this.normalize(data),
    };
  }

  private async upload(file: MulterFile, data: Buffer): Promise<string> {
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(data)], { type: "application/pdf" }),
      file.originalname,
    );
    form.append("purpose", "extract");

    const res = await this.http.post<{ id: string }>(
      "/api/v1/beta/files",
      form,
    );
    return res.data.id;
  }
  normalize(raw: LlamaindexResult): NormalizedResult {
    const pageCount = num(raw.usage?.pages) ?? num(raw.metadata?.page_count);
    const totalCost = num(raw.usage?.credits);

    return {
      json: raw.extract_result ?? null,
      pageCount,
      totalCost,
      costUnit: totalCost === null ? null : "credits",
      costPerPage: perPage(totalCost, pageCount),
      runtimeMs: diffMs(raw.created_at, raw.updated_at),
      wallClockMs: num(raw.ms),
    };
  }
}
