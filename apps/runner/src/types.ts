export type ProviderName =
  | "DATALAB"
  | "EXTEND"
  | "LLMAINDEX"
  | "REDUCTO"
  | "UNSILOED"
  | "UNSTRUCTURED";

export type ProviderOptions = Record<string, readonly string[]>;
export type Params = Record<string, string>;

/** A provider + params combination (from config). */
export interface Job {
  provider: ProviderName;
  params: Params;
}

/** A job bound to one input document (src/input/documents/<documentName>.pdf). */
export interface DocumentJob extends Job {
  documentName: string;
}

export interface SubmittedJob extends DocumentJob {
  jobId: string;
  submittedAt: number;
}

export interface SubmitResponse {
  jobId: string;
}

export interface PollResponse {
  cached?: boolean;
  [key: string]: unknown;
}

export type JobResult =
  | (DocumentJob & { status: "done"; jobId: string; ms: number; data: PollResponse })
  | (DocumentJob & { status: "timeout"; jobId: string; ms: number; error: unknown })
  | (DocumentJob & { status: "submit_failed"; error: unknown });

export type PollCheck =
  | { done: true; data: PollResponse }
  | { done: false; error?: unknown };
