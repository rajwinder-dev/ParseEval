import axios, { AxiosError } from "axios";
import { Job, Params, ProviderName, ProviderOptions } from "./types.js";
import { providers } from "@ocr-banchmark/config";

export function combinations(options: ProviderOptions): Params[] {
  const keys = Object.keys(options);
  if (keys.length === 0) return [{}];

  return keys.reduce<Params[]>(
    (acc, key) =>
      acc.flatMap((combo) =>
        (options[key] ?? []).map((value) => ({ ...combo, [key]: value }))
      ),
    [{}]
  );
}

export const jobs: Job[] = (Object.entries(providers) as [ProviderName, ProviderOptions][])
  .flatMap(([provider, options]) =>
    combinations(options).map((params) => ({ provider, params }))
  );

export const label = (job: Job): string => `${job.provider} ${JSON.stringify(job.params)}`;

/** Same as label, prefixed with the document name when the job has one. */
export const docLabel = (job: Job & { documentName?: string }): string =>
  job.documentName ? `${job.documentName} | ${label(job)}` : label(job);

export function errorInfo(err: unknown): unknown {
  if (axios.isAxiosError(err)) {
    return (err as AxiosError).response?.data ?? err.message;
  }
  return err instanceof Error ? err.message : err;
}
