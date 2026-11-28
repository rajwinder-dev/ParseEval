import { baseURL } from "@ocr-banchmark/config";
import axios from "axios";

export const http = axios.create({
  baseURL: baseURL,
  timeout: 60 * 1000,
});

