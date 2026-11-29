import fs from "node:fs";
import pLimit from "p-limit";
import { JobResult, ProviderName, SubmittedJob } from "./types.js";
import { POLL_INTERVAL_MS, SUBMIT_CONCURRENCY } from "@ocr-banchmark/config";
import { jobs } from "./utils.js";
import { submit } from "./tasks/submitRequest.js";
import { pollUntilDone } from "./tasks/poolRequest.js";
import { loadDocuments, SchemaMode } from "./input/loadDocument.js";
import { getParsedMappings } from "./db/providerMapping.js";

// Usage:
//   nx run runner:run -- --mode run [--schema per-file|shared]   submit all documents, then poll
//   nx run runner:pool                                           poll only, jobs from DB (isParsed: true)
function parseArgs() {
  const args = process.argv.slice(2);
  // supports both "--mode pool" and "--mode=pool" (nx forwards the second form)
  const get = (flag: string, fallback: string) => {
    const eq = args.find((a) => a.startsWith(`${flag}=`));
    if (eq) return eq.slice(flag.length + 1);
    const i = args.indexOf(flag);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
  };
  const mode = get("--mode", "run");
  const schema = get("--schema", "per-file");
  if (mode !== "run" && mode !== "pool") throw new Error(`Invalid --mode: ${mode}`);
  if (schema !== "per-file" && schema !== "shared") throw new Error(`Invalid --schema: ${schema}`);
  return { mode, schemaMode: schema as SchemaMode };
}

function isSubmitted(x: SubmittedJob | JobResult): x is SubmittedJob {
  return "jobId" in x && "submittedAt" in x;
}

async function runMode(schemaMode: SchemaMode): Promise<JobResult[]> {
  const docs = loadDocuments(schemaMode);
  const expectedByDocument = new Map(docs.map((d) => [d.name, d.expectedOutput]));

  const tasks = docs.flatMap((doc) => jobs.map((job) => ({ doc, job })));
  console.log(`Submitting ${tasks.length} jobs (${docs.length} documents × ${jobs.length} configs)...\n`);

  const submitLimit = pLimit(SUBMIT_CONCURRENCY);
  const submittedAll = await Promise.all(
    tasks.map(({ doc, job }) => submitLimit(() => submit(job, doc))),
  );

  const submitted = submittedAll.filter(isSubmitted);
  const failedToSubmit = submittedAll.filter((x): x is JobResult => !isSubmitted(x));

  const pending = new Map<string, SubmittedJob>(submitted.map((j) => [j.jobId, j]));
  console.log(`\nPolling ${pending.size} jobs every ${POLL_INTERVAL_MS / 1000}s...\n`);

  const finished = await pollUntilDone(pending, (job) =>
    expectedByDocument.get(job.documentName),
  );
  return [...finished, ...failedToSubmit];
}

async function poolMode(): Promise<JobResult[]> {
  // Schema isn't needed to compare, only ground truth
  const docs = loadDocuments("per-file", { needSchema: false });
  const expectedByDocument = new Map(docs.map((d) => [d.name, d.expectedOutput]));

  const rows = await getParsedMappings(); // ProviderMapping where isParsed: false
  console.log(`Found ${rows.length} parsed jobs in DB\n`);

  const now = Date.now(); // timeout clock starts now, original submit time isn't known
  const manualByJobId = new Map(rows.map((r) => [r.jobId, r.manualJson ?? undefined]));
  const pending = new Map<string, SubmittedJob>(
    rows.map((r) => [
      r.jobId,
      {
        jobId: r.jobId,
        provider: r.provider as ProviderName,
        params: r.params,
        documentName: r.documentName ?? "(unknown)",
        submittedAt: now,
      },
    ]),
  );

  // Ground truth: <documentName>.json first, then the row's manualJson
  return pollUntilDone(
    pending,
    (job) => expectedByDocument.get(job.documentName) ?? manualByJobId.get(job.jobId),
  );
}

async function main(): Promise<void> {
  const { mode, schemaMode } = parseArgs();
  const results = mode === "run" ? await runMode(schemaMode) : await poolMode();

  fs.writeFileSync("results.json", JSON.stringify(results, null, 2));

  const ok = results.filter((r) => r.status === "done").length;
  console.log(`\nDone: ${ok}/${results.length} succeeded. Saved to results.json`);

  console.table(
    results.map((r) => ({
      document: r.documentName,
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
