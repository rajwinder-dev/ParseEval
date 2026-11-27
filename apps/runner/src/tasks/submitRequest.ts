import axios from "axios";
import FormData from "form-data";
import fs from "node:fs";
import { Job, JobResult, SubmitResponse, SubmittedJob } from "../types.js";
import { docLabel, errorInfo } from "../utils.js";
import { http } from "../lib/axios.js";
import { DocumentInput } from "../input/loadDocument.js";

export async function submit(
  job: Job,
  doc: DocumentInput,
): Promise<SubmittedJob | JobResult> {
  const docJob = { ...job, documentName: doc.name };

  const form = new FormData();
  form.append("schema", JSON.stringify(doc.schema));
  form.append("expectedOutput", JSON.stringify(doc.expectedOutput));
  form.append("file", fs.createReadStream(doc.pdfPath));
  const submittedAt = Date.now();

  try {
    const res = await http.post<SubmitResponse>("/parse", form, {
      params: { provider: job.provider, ...job.params },
      headers: form.getHeaders(),
      maxBodyLength: Infinity,
    });
    const { jobId } = res.data;
    console.log(`→ submitted ${docLabel(docJob)} → ${jobId}`);
    return { ...docJob, jobId, submittedAt };
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined;
    console.log(`✗ submit failed ${docLabel(docJob)}: ${status ?? errorInfo(err)}`);
    console.log(
      `ERROR:`,
      axios.isAxiosError(err)
        ? (err.response?.data ?? errorInfo(err))
        : errorInfo(err),
    );
    return { ...docJob, status: "submit_failed", error: errorInfo(err) };
  }
}
