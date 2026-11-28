import pLimit from "p-limit";
import { setTimeout as sleep } from "node:timers/promises";
import { JobResult, PollCheck, PollResponse, SubmittedJob } from "../types.js";
import { MAX_WAIT_MS, POLL_CONCURRENCY, POLL_INTERVAL_MS } from "@ocr-banchmark/config";
import { docLabel, errorInfo } from "../utils.js";
import { http } from "../lib/axios.js";

/** Returns the ground truth for a job, or undefined when there is none. */
export type ExpectedResolver = (job: SubmittedJob) => unknown | undefined;

// ---------- Phase 2: poll ----------
async function checkJob(job: SubmittedJob, expected: unknown): Promise<PollCheck> {
  try {
    const res = await http.patch<PollResponse>(`/parse/${job.jobId}`, {
      compareJSON: expected,
    });
    if (res.data?.cached === true) {
      return { done: true, data: res.data };
    }
    return { done: false };
  } catch (err) {
    // Treat as "not ready yet" so transient errors don't kill the run
    return { done: false, error: errorInfo(err) };
  }
}

export async function pollUntilDone(
  pending: Map<string, SubmittedJob>,
  getExpected: ExpectedResolver,
): Promise<JobResult[]> {
  const limit = pLimit(POLL_CONCURRENCY);
  const finished: JobResult[] = [];
  let round = 0;

  while (pending.size > 0) {
    round++;
    const batch = [...pending.values()];

    await Promise.all(
      batch.map((job) =>
        limit(async () => {
          const base = {
            documentName: job.documentName,
            provider: job.provider,
            params: job.params,
            jobId: job.jobId,
          };

          // Can't compare without ground truth: fail this job right away
          const expected = getExpected(job);
          if (expected === undefined) {
            pending.delete(job.jobId);
            finished.push({
              ...base,
              status: "timeout",
              ms: Date.now() - job.submittedAt,
              error: `no ground truth found for job ${job.jobId} (document: ${job.documentName})`,
            });
            console.log(`✗ ${docLabel(job)} no ground truth`);
            return;
          }

          const result = await checkJob(job, expected);
          const elapsed = Date.now() - job.submittedAt;

          if (result.done) {
            pending.delete(job.jobId);
            finished.push({ ...base, status: "done", ms: elapsed, data: result.data });
            console.log(`✓ ${docLabel(job)} (${elapsed}ms)`);
          } else if (elapsed > MAX_WAIT_MS) {
            pending.delete(job.jobId);
            finished.push({
              ...base,
              status: "timeout",
              ms: elapsed,
              error: result.error ?? "timed out waiting for cached: true",
            });
            console.log(`⏱ ${docLabel(job)} timed out`);
          }
        }),
      ),
    );

    if (pending.size > 0) {
      console.log(`… round ${round}: ${pending.size} still pending`);
      await sleep(POLL_INTERVAL_MS);
    }
  }

  return finished;
}
