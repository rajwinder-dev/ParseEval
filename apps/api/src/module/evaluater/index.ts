import { getMappingByJobId } from "../pdfParser/util.js";
import { CONFIG, Ctx } from "./config.js";
import { aggregate } from "./helpers/aggregate.js";
import { compare } from "./helpers/recursive-compare.js";
import { Evaluation } from "./types.js";

const EVAL_VERSION = 'v1';

export function evaluate(parsedJson: unknown, manualJson: unknown): Evaluation {
  const cx: Ctx = { cfg: CONFIG };
  const leaves = compare(manualJson, parsedJson, "", "", cx);
  return { ...aggregate(leaves, CONFIG.passThreshold), leaves };
}



type MappingRow = NonNullable<Awaited<ReturnType<typeof getMappingByJobId>>>;

export const runEvaluation = (parsedJson: unknown, manualJson: unknown) => {
  const { score, recall, precision, f1, strict, counts, bySection, leaves } =
    evaluate(parsedJson, manualJson);

  const fields = {
    manualJson,
    score,
    recall,
    precision,
    f1,
    strict,
    matchedCount: counts.matched,
    missingCount: counts.missing,
    extraCount: counts.extra,
    bySection,
    leaves,
    evalVersion: EVAL_VERSION,
    evaluatedAt: new Date(),
  };

  const evaluation = {
    score,
    recall,
    precision,
    f1,
    strict,
    counts: {
      matched: counts.matched,
      missing: counts.missing,
      extra: counts.extra,
    },
    bySection,
    leaves,
  };

  return { fields, evaluation };
};

export const evaluationFromRow = (row: MappingRow) => ({
  score: row.score,
  recall: row.recall,
  precision: row.precision,
  f1: row.f1,
  strict: row.strict,
  counts: {
    matched: row.matchedCount,
    missing: row.missingCount,
    extra: row.extraCount,
  },
  bySection: row.bySection,
  leaves: row.leaves,
});

