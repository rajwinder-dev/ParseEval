export type ProviderName =
  | "DATALAB"
  | "EXTEND"
  | "LLMAINDEX"
  | "REDUCTO"
  | "UNSILOED"
  | "UNSTRUCTURED";

export type ProviderOptions = Record<string, readonly string[]>;
export type Params = Record<string, string>;

export interface Job {
  provider: ProviderName;
  params: Params;
}

export interface SubmittedJob extends Job {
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
  | (Job & { status: "done"; jobId: string; ms: number; data: PollResponse })
  | (Job & { status: "timeout"; jobId: string; ms: number; error: unknown })
  | (Job & { status: "submit_failed"; error: unknown });

export type PollCheck =
  | { done: true; data: PollResponse }
  | { done: false; error?: unknown };


