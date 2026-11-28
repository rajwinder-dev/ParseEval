import axios, { AxiosInstance } from "axios";
import {
  ReductoExtractResult,
  ReductoJob,
  ReductoModel,
  ReductoSubmit,
} from "./rediucto.types.js";
import { NormalizedResult, ParsedResult, RawRun, SubmitResult } from "../types.js";
import { num, perPage, resp, secToMs } from "../util.js";
import { providersEnv } from "../env.js";

export interface MulterFile {
  originalname: string;
  mimetype: string;
  size: number;
}

export class ReductoServiceProvider {
  private readonly http: AxiosInstance;
  private readonly defaultModel: ReductoModel = "r-1-mini";
  constructor(apiKey = providersEnv.reductoApiKey) {
    if (!apiKey) throw new Error("REDUCTO_API_KEY is not configured");

    this.http = axios.create({
      baseURL: "https://platform.reducto.ai",
      timeout: 2 * 60 * 1000,
      headers: { Authorization: `Bearer ${apiKey}` },
      maxBodyLength: Infinity,
    });
  }

  /** Uploads the PDF, starts an async extract job, and returns the job id. */
  async submit(
    file: MulterFile,
    data: Buffer,
    schema: unknown,
    config?: {
      model?: ReductoModel;
    },
  ): Promise<SubmitResult> {
    const fileId = await this.upload(file, data);
    const model = config?.model || this.defaultModel;
    const res = await this.http.post<ReductoSubmit>("/extract_async", {
      input: fileId,
      instructions: { schema },
      parsing: { settings: { model: model } },
    });
    return {
      jobId: res.data.job_id,
      tire: model,
      parsed_response: res.data,
      parsed_request: {
        schema,
      },
    };
  }

  /** Returns Reducto's raw response for the job (status, result, reason, ...). */
  async result(id: string): Promise<ParsedResult> {
    const { data } = await this.http.get<ReductoJob>(
      `/job/${encodeURIComponent(id)}`,
    );

    const isParsed = data.status === "Completed";
    return {
      extracted_response: data,
      extracted_request: { id },
      isParsed,
      normalized: this.normalize(data.result || undefined),
    };
  }

  private async upload(file: MulterFile, data: Buffer): Promise<string> {
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(data)], { type: "application/pdf" }),
      file.originalname,
    );

    const res = await this.http.post("/upload", form);
    return res.data.file_id;
  }
  normalize(raw: ReductoExtractResult | undefined): NormalizedResult {
    const first = Array.isArray(raw?.result) ? raw.result[0] : raw?.result;
    const pageCount = num(raw?.usage?.num_pages);
    const totalCost = num(raw?.usage?.credits);
    return {
      json: first ?? null,
      pageCount,
      totalCost,
      costUnit: totalCost === null ? null : "credits",
      costPerPage: perPage(totalCost, pageCount),
      runtimeMs: secToMs(raw?.duration),
      wallClockMs: null,
    };
  }
}
