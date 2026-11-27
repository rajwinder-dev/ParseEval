// Space for the DB layer. Move into @my-nx-repo/db next to updateMappingByJobId if you prefer.
// import { db } from "@my-nx-repo/db";

/** Columns the runner needs from ProviderMapping. */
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

/** Rebuild the params object the API was called with from the nullable columns. */
export function rowToParams(row: ProviderMappingDbRow): Record<string, string> {
  const params: Record<string, string> = {};
  if (row.parseMode) params.parseMode = row.parseMode;
  if (row.extractionMode) params.extractionMode = row.extractionMode;
  if (row.tire) params.tire = row.tire;
  return params;
}

/** Pool mode source: every mapping where isParsed is true (instead of one jobId). */
export async function getParsedMappings(): Promise<ProviderMappingRow[]> {
  // const rows: ProviderMappingDbRow[] = await db.orm.public.ProviderMapping
  //   .where({ isParsed: true })
  //   .select("jobId", "provider", "parseMode", "extractionMode", "tire", "documentName", "manualJson");
  const rows: ProviderMappingDbRow[] = [];
  throw new Error("DB not connected yet: implement getParsedMappings()");

  return rows.map((r) => ({
    jobId: r.jobId,
    provider: r.provider,
    params: rowToParams(r),
    documentName: r.documentName,
    manualJson: r.manualJson,
  }));
}
