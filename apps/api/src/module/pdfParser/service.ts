import { MulterFile } from '../../types/multer.type.js';
import { ParseQuerySchema } from './schema.js';
import {
  getMappingByJobId,
  storeMapping,
  updateMappingByJobId,
} from './util.js';
import { AppError } from '../../lib/errorHandler.js';
import { db } from '@ocr-banchmark/db';
import { evaluationFromRow, runEvaluation } from '../evaluater/index.js';
import { getService } from './providerFactory.js';

// ───────────────────────── Service ─────────────────────────

export class pdfParserService {
  private static submit(
    file: MulterFile,
    buffer: Buffer,
    config: ParseQuerySchema,
    requiredSchema: unknown
  ) {
    switch (config.provider) {
      case 'DATALAB':
        return getService('DATALAB').submit(
          file,
          buffer,
          requiredSchema,
          config
        );
      case 'LLMAINDEX':
        return getService('LLMAINDEX').submit(
          file,
          buffer,
          requiredSchema,
          config
        );
      case 'REDUCTO':
        return getService('REDUCTO').submit(
          file,
          buffer,
          requiredSchema,
          config
        );
      case 'UNSTRUCTURED':
        return getService('UNSTRUCTURED').submit(file, buffer, requiredSchema);
      case 'UNSILOED':
        return getService('UNSILOED').submit(
          file,
          buffer,
          requiredSchema,
          config
        );
      case 'EXTEND':
        return getService('EXTEND').submit(
          file,
          buffer,
          requiredSchema,
          config
        );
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
      requiredSchema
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
    if (!data) throw new AppError(404, 'JobID not found', 'NOT_FOUND');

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

    const service = getService(data.provider);

    const result = await service.result(jobId);

    // ── Fresh result: only cache when the provider returned a finished result
    let ev: ReturnType<typeof runEvaluation> | null = null;

    if (result?.extracted_response && result.isParsed) {
      try {
        ev = runEvaluation(result.normalized.json, data.manualJson);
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
        pdfParserService.parsedPdfResult({ jobId: data.jobId })
      )
    );

    return {
      isCachedAll: parsingResults.every(
        (result) => result.info.cached === true
      ),
    };
  }
}
