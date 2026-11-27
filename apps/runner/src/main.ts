import fs from "node:fs";
import path from "node:path";
import pLimit from "p-limit";
import {
  JobResult,
  SubmittedJob,
} from "./types.js";
import {
  POLL_INTERVAL_MS,
  SUBMIT_CONCURRENCY,
} from "@my-nx-repo/config";
import {  jobs } from "./utils.js";
import { submit } from "./tasks/submitRequest.js";
import { pollUntilDone } from "./tasks/poolRequest.js";

const filePath = path.join(process.cwd(), "src", "input", "document.pdf");

function isSubmitted(x: SubmittedJob | JobResult): x is SubmittedJob {
  return "jobId" in x && "submittedAt" in x;
}


// ---------- Main ----------
async function main(): Promise<void> {
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }

  console.log(`Submitting ${jobs.length} jobs...\n`);
  const submitLimit = pLimit(SUBMIT_CONCURRENCY);
  const submittedAll = await Promise.all(
    jobs.map((job) => submitLimit(() => submit(job))),
  );

  const submitted = submittedAll.filter(isSubmitted);
  const failedToSubmit = submittedAll.filter(
    (x): x is JobResult => !isSubmitted(x),
  );

  // Temporary in-memory store: jobId -> job
  const pending = new Map<string, SubmittedJob>(
    submitted.map((j) => [j.jobId, j]),
  );

  console.log(
    `\nPolling ${pending.size} jobs every ${POLL_INTERVAL_MS / 1000}s...\n`,
  );
  const finished = await pollUntilDone(pending);

  const results: JobResult[] = [...finished, ...failedToSubmit];
  fs.writeFileSync("results.json", JSON.stringify(results, null, 2));

  const ok = results.filter((r) => r.status === "done").length;
  console.log(
    `\nDone: ${ok}/${results.length} succeeded. Saved to results.json`,
  );

  console.table(
    results.map((r) => ({
      provider: r.provider,
      params: JSON.stringify(r.params),
      status: r.status,
      ms: "ms" in r ? r.ms : null,
    })),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
