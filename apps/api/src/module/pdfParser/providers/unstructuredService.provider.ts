import axios, { AxiosInstance } from "axios";
import { MulterFile } from "../../../types/multer.type.js";
import {
  UnstructuredJob,
  UnstructuredProfile,
  UnstructuredSubmitBody,
} from "./unstructured.types.js";
import { NormalizedResult, ParsedResult, RawRun, SubmitResult } from "../types.js";
import { num, resp, round } from "../util.js";
import { providersEnv } from "../env.js";

export class UnstructuredServiceProvider {
  private readonly http: AxiosInstance;
  private readonly profile: UnstructuredProfile = "best";

  constructor(apiKey = providersEnv.unstructuredApiKey) {
    if (!apiKey) throw new Error("UNSTRUCTURED_API_KEY is not configured");

    this.http = axios.create({
      baseURL: "https://transform.unstructured.io/api/v2",
      timeout: 2 * 60 * 1000,
      headers: { "unstructured-api-key": apiKey.trim() },
      maxBodyLength: Infinity,
    });
  }

  async submit(file: MulterFile, data: Buffer, schema: unknown): Promise<SubmitResult> {
    const form = new FormData();
    form.append(
      "input",
      new Blob([new Uint8Array(data)], {
        type: file.mimetype || "application/pdf",
      }),
      file.originalname,
    );
    form.append("profile", this.profile);
    form.append("output", "elements");

    const res = await this.http.post<UnstructuredSubmitBody>("/parse", form, {
      headers: { Prefer: "wait=0" },
    });
    return {
      parsed_response: res.data,
      parsed_request: {
        profile: this.profile,
        schema,
      },
      jobId: res.data.id,
      tire: this.profile,
    };
  }

  async result(id: string): Promise<ParsedResult> {
    const { data } = await this.http.get<UnstructuredJob>(
      `/jobs/${encodeURIComponent(id)}`,
      {
        params: { output: "elements" },
      },
    );
    const isParsed = data.result?.status === "completed"; // not verified
    return {
      extracted_response: data,
      extracted_request: {
        id,
        output: "elementes",
      },
      isParsed,
      normalized: this.normalize(data)
    };
  }
  normalize(raw: UnstructuredJob): NormalizedResult {
    const elements = (raw.result?.elements ?? []).map((e: any) => ({
      type: e.type,
      text: e.text,
      page: e.metadata?.page_number ?? null,
      confidence: e.metadata?.parse_confidence ?? null,
    }));
    const confs: number[] = elements
      .map((e: any) => e.confidence)
      .filter((c: unknown): c is number => typeof c === "number");

    return {
      json: { elements },
      pageCount: num(raw.result?.metadata?.page_count),
      totalCost: null,
      costUnit: null,
      costPerPage: null,
      runtimeMs: null,
      wallClockMs: num(raw.ms),
      confidence: confs.length
        ? round(confs.reduce((a, b) => a + b, 0) / confs.length, 4)
        : null,
    };
  }
}
