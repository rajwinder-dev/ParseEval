import axios from "axios";
import FormData from "form-data";
import fs from "node:fs";
import {
  Job,
  JobResult,
  SubmitResponse,
  SubmittedJob,
} from "../types.js";
import { errorInfo,  label } from "../utils.js";
import { requiredSchema } from "../input/requiredSchema.js";
import { expectedOutput } from "../input/expectedOutput.js";
import path from "node:path";
import { http } from "../lib/axios.js";

const filePath = path.join(process.cwd(), "src", "input", "document.pdf");

export async function submit(job: Job): Promise<SubmittedJob | JobResult> {
  const form = new FormData();
  form.append("schema", JSON.stringify(requiredSchema));
  form.append("expectedOutput", JSON.stringify(expectedOutput));

  form.append("file", fs.createReadStream(filePath));
  const submittedAt = Date.now();

  try {
    const res = await http.post<SubmitResponse>("/parse", form, {
      params: { provider: job.provider, ...job.params },
      headers: form.getHeaders(),
      maxBodyLength: Infinity,
    });
    const { jobId } = res.data;
    console.log(`→ submitted ${label(job)} → ${jobId}`);
    return { ...job, jobId, submittedAt };
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined;
    console.log(`✗ submit failed ${label(job)}: ${status ?? errorInfo(err)}`);
    console.log(
      `ERROR:`,
      axios.isAxiosError(err)
        ? (err.response?.data ?? errorInfo(err))
        : errorInfo(err),
    );
    return { ...job, status: "submit_failed", error: errorInfo(err) };
  }
}

