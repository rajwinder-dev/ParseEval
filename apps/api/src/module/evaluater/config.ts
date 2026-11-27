import { EvalConfig } from "./types.js";

export const CONFIG: Required<EvalConfig> = {
  rules: {
    "tables.experience[].start_date": "date",
    "tables.experience[].end_date": "date",
    "tables.education[].start_year": "date",
    "tables.education[].end_year": "date",
  },
  weights: {
    full_name: 2,
    email: 2,
    phone: 2,
    "tables.experience[].company": 2,
    "tables.experience[].job_title": 2,
  },
  ignorePaths: [],
  passThreshold: 0.9,
  matchThreshold: 0.6,
  rowMatchThreshold: 0.3,
  similarityFloor: 0.5,
  countEmptyTruth: true,
};

export interface Ctx {
  cfg: Required<EvalConfig>;
}
