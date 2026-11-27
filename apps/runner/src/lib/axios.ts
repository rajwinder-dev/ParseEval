import { baseURL } from "@my-nx-repo/config";
import axios from "axios";

export const http = axios.create({
  baseURL: baseURL,
  timeout: 60 * 1000,
});

