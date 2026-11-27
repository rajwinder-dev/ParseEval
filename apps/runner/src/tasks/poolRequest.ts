import fs from "node:fs";
import path from "node:path";
import pLimit from "p-limit";
import { setTimeout as sleep } from "node:timers/promises";
import {
  JobResult,
  PollCheck,
  PollResponse,
  SubmittedJob,
} from "../types.js";
import {
  MAX_WAIT_MS,
  POLL_CONCURRENCY,
  POLL_INTERVAL_MS,
} from "@my-nx-repo/config";
import { errorInfo, label } from "../utils.js";
import { expectedOutput } from "../input/expectedOutput.js";
import { http } from "../lib/axios.js";



// ---------- Phase 2: poll ----------
async function checkJob(job: SubmittedJob): Promise<PollCheck> {
  try {
    const res = await http.patch<PollResponse>(`/parse/${job.jobId}`, {
      compareJSON: expectedOutput,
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
          const result = await checkJob(job);
          const elapsed = Date.now() - job.submittedAt;

          if (result.done) {
            pending.delete(job.jobId);
            finished.push({
              provider: job.provider,
              params: job.params,
              jobId: job.jobId,
              status: "done",
              ms: elapsed,
              data: result.data,
            });
            console.log(`✓ ${label(job)} (${elapsed}ms)`);
          } else if (elapsed > MAX_WAIT_MS) {
            pending.delete(job.jobId);
            finished.push({
              provider: job.provider,
              params: job.params,
              jobId: job.jobId,
              status: "timeout",
              ms: elapsed,
              error: result.error ?? "timed out waiting for cached: true",
            });
            console.log(`⏱ ${label(job)} timed out`);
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


