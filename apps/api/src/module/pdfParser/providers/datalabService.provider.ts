import axios, { AxiosInstance } from "axios";
import { MulterFile } from "../../../types/multer.type.js";
import {
  DatalabeSubmit,
  DatalabResult,
  ExtractionMode,
  ParseMode,
} from "./datalab.types.js";
import { NormalizedResult, ParsedResult, SubmitResult } from "../types.js";
import { num, perPage, safeParse, secToMs, stripCitations } from "../util.js";
import { providersEnv } from "../env.js";

export class DatalabServiceProvider {
  private readonly http: AxiosInstance;
  private readonly defaultParseMode: ParseMode = "accurate";
  private readonly defaultExtractionMode: ExtractionMode = "turbo";

  constructor(apiKey = providersEnv.datalabApiKey) {
    if (!apiKey) throw new Error("DATALAB_API_KEY is not configured");

    this.http = axios.create({
      baseURL: "https://www.datalab.to/api/v1/extract",
      timeout: 2 * 60 * 1000,
      headers: { "X-API-Key": apiKey },
      maxBodyLength: Infinity,
    });
  }

  async submit(
    file: MulterFile,
    data: Buffer,
    schema: unknown,
    config?: {
      parseMode?: ParseMode;
      extractionMode?: ExtractionMode;
    },
  ): Promise<SubmitResult> {
    const mode = config?.parseMode || this.defaultParseMode;
    const extractionMode = config?.extractionMode || this.defaultExtractionMode;
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(data)], { type: "application/pdf" }),
      file.originalname,
    );

    form.append("page_schema", JSON.stringify(schema));
    form.append("mode", mode);
    form.append("extraction_mode", extractionMode);

    const res = await this.http.post<DatalabeSubmit>("", form);
    return {
      jobId: res.data.request_id,
      parseMode: mode,
      extractionMode: extractionMode,
      parsed_response: res.data,
      parsed_request: {
        pageSchema: schema,
        fileName: file.originalname,
      },
    };
  }

  async result(id: string): Promise<ParsedResult> {
    const { data } = await this.http.get<DatalabResult>(
      `/${encodeURIComponent(id)}`,
    );
    const isParsed = data.status === "complete";
    const normalized = this.normalize(data);
    return {
      extracted_response: data,
      extracted_request: { id },
      isParsed,
      normalized,
    };
  }
  normalize(raw: DatalabResult): NormalizedResult {
    const parsed = safeParse(raw.extraction_schema_json);
    const pageCount = num(raw.page_count);
    const totalCost =
      num(raw.cost_breakdown?.final_cost_cents) ?? num(raw.total_cost);

    return {
      json: parsed ? stripCitations(parsed) : null,
      pageCount,
      totalCost,
      costUnit: totalCost === null ? null : "cents",
      costPerPage: perPage(totalCost, pageCount),
      runtimeMs: secToMs(raw.runtime),
      wallClockMs: num(raw.ms),
    };
  }
}
