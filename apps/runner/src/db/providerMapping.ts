
import { db } from 'packages/db/dist/index.js';

export interface ProviderMappingDbRow {
  jobId: string;
  provider: string;
  parseMode: string | null;
  extractionMode: string | null;
  tire: string | null;
  documentName: string | null; // NEW column, see schema note below
  manualJson: unknown | null; // optional ground truth stored on the row
}

export interface ProviderMappingRow {
  jobId: string;
  provider: string;
  params: Record<string, string>;
  documentName: string | null;
  manualJson: unknown | null;
}

export function rowToParams(row: ProviderMappingDbRow): Record<string, string> {
  const params: Record<string, string> = {};
  if (row.parseMode) params.parseMode = row.parseMode;
  if (row.extractionMode) params.extractionMode = row.extractionMode;
  if (row.tire) params.tire = row.tire;
  return params;
}

export async function getParsedMappings(): Promise<ProviderMappingRow[]> {
  const data = await db.orm.public.ProviderMapping.where({
    isParsed: false,
  }).all();

  return data.map((r) => ({
    jobId: r.jobId,
    provider: r.provider,
    params: rowToParams(r),
    documentName: r.documentName,
    manualJson: r.manualJson,
  }));
}
