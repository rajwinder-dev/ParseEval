import axios, { AxiosInstance } from "axios";
import {
  baseProcesser,
  ExtendExtractRun,
  ExtendFile,
  ExtendResult,
} from "./extend.types.js";
import { NormalizedResult, ParsedResult, RawRun, SubmitResult } from "../types.js";
import { diffMs, num, perPage, resp } from "../util.js";
import { providersEnv } from "../env.js";

export interface MulterFile {
  originalname: string;
  mimetype: string;
  size: number;
}

export class ExtendServiceProvider {
  private readonly http: AxiosInstance;
  private readonly defaultBaseProcessor: baseProcesser =
    "extraction_performance";
  constructor(apiKey = providersEnv.extendApiKey) {
    if (!apiKey) throw new Error("EXTEND_API_KEY is not configured");

    this.http = axios.create({
      baseURL: "https://api.extend.ai", // US1. EU: https://api.eu1.extend.ai
      timeout: 2 * 60 * 1000,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "x-extend-api-version": "2026-02-09", // required on raw HTTP calls
      },
      maxBodyLength: Infinity,
    });
  }

  async submit(
    file: MulterFile,
    data: Buffer,
    schema: unknown,
    config?: {
      baseProcessor?: baseProcesser;
    },
  ): Promise<SubmitResult> {
    const baseProcessor = config?.baseProcessor || this.defaultBaseProcessor;
    const extendSchema = toExtendSchema(schema as JsonSchema);
    const fileId = await this.upload(file, data);

    const res = await this.http.post<ExtendExtractRun>("/extract_runs", {
      file: { id: fileId },
      config: { schema: extendSchema, baseProcessor: baseProcessor },
    });
    return {
      parsed_response: res.data,
      jobId: res.data.id,
      tire: baseProcessor,
      parsed_request: {
        fileId,
        schema: extendSchema,
        baseProcessor,
      },
    };
  }

  async result(id: string): Promise<ParsedResult> {
    const { data } = await this.http.get<ExtendExtractRun>(
      `/extract_runs/${encodeURIComponent(id)}`,
    );

    const isParsed = data.status === "PROCESSED";
    const normalized = this.normalize(data);
    return {
      extracted_response: data,
      extracted_request: { id },
      isParsed,
      normalized,
    };
  }

  private async upload(file: MulterFile, data: Buffer) {
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(data)], { type: "application/pdf" }),
      file.originalname,
    );

    const res = await this.http.post<ExtendFile>("/files/upload", form);
    return res.data.id;
  }
  normalize(raw: ExtendResult): NormalizedResult {
    const pageCount = num(raw.file?.metadata?.pageCount);
    const totalCost = num(raw.usage?.totalCredits) ?? num(raw.usage?.credits);

    return {
      json: raw.output?.value ?? null,
      pageCount,
      totalCost,
      costUnit: totalCost === null ? null : "credits",
      costPerPage: perPage(totalCost, pageCount),
      runtimeMs: diffMs(raw.createdAt, raw.updatedAt),
      wallClockMs: num(raw.ms),
    };
  }
}

type JsonSchema = Record<string, any>;
const PRIMITIVES = new Set(["string", "number", "integer", "boolean"]);

function toExtendSchema(schema: JsonSchema, isArrayItem = false): JsonSchema {
  if (!schema || typeof schema !== "object") return schema;
  const out: JsonSchema = { ...schema };

  // Only make non-item schemas nullable; Extend requires items.type to be a plain string
  if (!isArrayItem) {
    if (typeof out.type === "string" && PRIMITIVES.has(out.type)) {
      out.type = [out.type, "null"];
    } else if (
      Array.isArray(out.type) &&
      out.type.some((t: string) => PRIMITIVES.has(t))
    ) {
      if (!out.type.includes("null")) out.type = [...out.type, "null"];
    }

    if (
      Array.isArray(out.enum) &&
      Array.isArray(out.type) &&
      !out.enum.includes(null)
    ) {
      out.enum = [...out.enum, null];
    }
  }

  if (out.properties) {
    out.properties = Object.fromEntries(
      Object.entries(out.properties).map(([k, v]) => [
        k,
        toExtendSchema(v as JsonSchema),
      ]),
    );
  }
  if (out.items) {
    out.items = Array.isArray(out.items)
      ? out.items.map((i: JsonSchema) => toExtendSchema(i, true))
      : toExtendSchema(out.items, true);
  }
  for (const key of ["anyOf", "oneOf", "allOf"]) {
    if (Array.isArray(out[key])) {
      out[key] = out[key].map((s: JsonSchema) => toExtendSchema(s));
    }
  }
  return out;
}
