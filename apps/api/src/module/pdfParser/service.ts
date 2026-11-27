import { MulterFile } from "../../types/multer.type.js";
import { DatalabServiceProvider } from "./providers/datalabService.provider.js";
import { ExtendServiceProvider } from "./providers/extendService.provider.js";
import { LlamaServiceProvider } from "./providers/llmaIndexService.provider.js";
import { ReductoServiceProvider } from "./providers/rediuctoService.provider.js";
import { UnsiloedService } from "./providers/unsiloadService.provider.js";
import { UnstructuredServiceProvider } from "./providers/unstructuredService.provider.js";
import { ParseQuerySchema } from "./schema.js";
import { getMappingByJobId, storeMapping, updateMappingByJobId } from "./util.js";
import { AppError } from "../../lib/errorHandler.js";
import { db } from "@my-nx-repo/db";
import { evaluate } from "../evaluater/index.js";

const services = {
  DATALAB: new DatalabServiceProvider(),
  LLMAINDEX: new LlamaServiceProvider(),
  REDUCTO: new ReductoServiceProvider(),
  UNSTRUCTURED: new UnstructuredServiceProvider(),
  UNSILOED: new UnsiloedService(),
  EXTEND: new ExtendServiceProvider(),
} as const;

// ───────────────────────── Evaluation helpers ─────────────────────────

/** Bump when CONFIG in evaluater.ts changes. Rows scored with an older version get re-scored. */
const EVAL_VERSION = "v1";

type MappingRow = NonNullable<Awaited<ReturnType<typeof getMappingByJobId>>>;

/** Runs evaluate() and returns both the DB fields and the API response shape. */
const runEvaluation = (parsedJson: unknown, manualJson: unknown) => {
  const { score, recall, precision, f1, strict, counts, bySection, leaves } =
    evaluate(parsedJson, manualJson);

  const fields = {
    manualJson,
    score,
    recall,
    precision,
    f1,
    strict,
    matchedCount: counts.matched,
    missingCount: counts.missing,
    extraCount: counts.extra,
    bySection,
    leaves,
    evalVersion: EVAL_VERSION,
    evaluatedAt: new Date(),
  };

  const evaluation = {
    score,
    recall,
    precision,
    f1,
    strict,
    counts: {
      matched: counts.matched,
      missing: counts.missing,
      extra: counts.extra,
    },
    bySection,
    leaves,
  };

  return { fields, evaluation };
};

const evaluationFromRow = (row: MappingRow) => ({
  score: row.score,
  recall: row.recall,
  precision: row.precision,
  f1: row.f1,
  strict: row.strict,
  counts: {
    matched: row.matchedCount,
    missing: row.missingCount,
    extra: row.extraCount,
  },
  bySection: row.bySection,
  leaves: row.leaves,
});

// ───────────────────────── Service ─────────────────────────

export class pdfParserService {
  private static submit(
    file: MulterFile,
    buffer: Buffer,
    config: ParseQuerySchema,
    requiredSchema: unknown,
  ) {
    switch (config.provider) {
      case "DATALAB":
        return services.DATALAB.submit(file, buffer, requiredSchema, config);
      case "LLMAINDEX":
        return services.LLMAINDEX.submit(file, buffer, requiredSchema, config);
      case "REDUCTO":
        return services.REDUCTO.submit(file, buffer, requiredSchema, config);
      case "UNSTRUCTURED":
        return services.UNSTRUCTURED.submit(file, buffer, requiredSchema);
      case "UNSILOED":
        return services.UNSILOED.submit(file, buffer, requiredSchema, config);
      case "EXTEND":
        return services.EXTEND.submit(file, buffer, requiredSchema, config);
    }
  }

  static parsePdf = async ({
    file,
    buffer,
    config,
    requiredSchema,
  }: {
    file: MulterFile;
    buffer: Buffer;
    config: ParseQuerySchema;
    requiredSchema: any;
  }) => {
    const result = await pdfParserService.submit(
      file,
      buffer,
      config,
      requiredSchema,
    );
    await storeMapping({
      provider: config.provider,
      ...result,
    });
    return result;
  };

  static parsedPdfResult = async ({
    jobId,
    compareJSON,
  }: {
    jobId: string;
    compareJSON?: unknown;
  }) => {
    const data = await getMappingByJobId(jobId);
    if (!data) throw new AppError(404, "JobID not found", "NOT_FOUND");

    if (data.isParsed && data.extracted_response) {
      let evaluation: ReturnType<typeof evaluationFromRow> | null = null;
      try {
        const ev = runEvaluation(data.parsedJson, compareJSON);
        await updateMappingByJobId({
          jobId,
          data: {
            isParsed: true,
            extracted_request: data.extracted_request,
            extracted_response: data.extracted_response,
            ...(compareJSON ? ev.fields : {}),
          },
        });
        evaluation = ev.evaluation as unknown as typeof evaluation;
      } catch (err) {
        console.error(`[evaluate] failed for job ${jobId}`, err);
      }

      return {
        info: { provider: data.provider, jobId, cached: true },
        result: {
          extracted_response: data.extracted_response,
          extracted_request: data.extracted_request,
        },
        evaluation,
      };
    }

    const service = services[data.provider];
    if (!service) {
      throw new AppError(
        500,
        `Unsupported provider: ${data.provider}`,
        "INVALID_PROVIDER",
      );
    }

    const result = await service.result(jobId);

    // ── Fresh result: only cache when the provider returned a finished result
    let ev: ReturnType<typeof runEvaluation> | null = null;

    if (result?.extracted_response && result.isParsed) {
      try {
        ev = runEvaluation(
          result.normalized.json,
          data.manualJson ,
        );
      } catch (err) {
        console.error(`[evaluate] failed for job ${jobId}`, err);
      }

      // one write: provider result + normalized values + evaluation
      await updateMappingByJobId({
        jobId,
        data: {
          extracted_response: result.extracted_response,
          extracted_request: result.extracted_request,
          isParsed: result.isParsed,
          parsedJson: result.normalized.json,
          pageCount: result.normalized.pageCount,
          totalCost: result.normalized.totalCost,
          costUnit: result.normalized.costUnit,
          costPerPage: result.normalized.costPerPage,
          runtimeMs: result.normalized.runtimeMs,
          wallClockMs: result.normalized.wallClockMs,
          confidence: result.normalized.confidence,
          ...(ev?.fields ?? {}),
        },
      });
    }

    return {
      info: { provider: data.provider, jobId, cached: false },
      result,
      normalized: result.normalized,
      evaluation: ev?.evaluation ?? null,
    };
  };

  static async parsePendingResults() {
    const results = await db.orm.public.ProviderMapping.where({
      isParsed: false,
    }).all();

    const parsingResults = await Promise.all(
      results.map((data) =>
        pdfParserService.parsedPdfResult({ jobId: data.jobId }),
      ),
    );

    return {
      isCachedAll: parsingResults.every(
        (result) => result.info.cached === true,
      ),
    };
  }
}
