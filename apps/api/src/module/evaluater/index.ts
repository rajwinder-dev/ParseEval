import { CONFIG, Ctx } from "./config.js";
import { aggregate } from "./helpers/aggregate.js";
import { compare } from "./helpers/recursive-compare.js";
import { Evaluation } from "./types.js";

export function evaluate(parsedJson: unknown, manualJson: unknown): Evaluation {
  const cx: Ctx = { cfg: CONFIG };
  const leaves = compare(manualJson, parsedJson, "", "", cx);
  return { ...aggregate(leaves, CONFIG.passThreshold), leaves };
}
