import { Leaf } from "../types.js";
import { div, round } from "../utils.js";

export function aggregate(leaves: Leaf[], pass: number) {
  const truthL = leaves.filter((l) => l.kind !== "extra");
  const predL = leaves.filter((l) => l.kind !== "missing");
  const wsum = (ls: Leaf[]) => ls.reduce((s, l) => s + l.weight, 0);
  const wscore = (ls: Leaf[]) => ls.reduce((s, l) => s + l.weight * l.score, 0);

  const recall = div(wscore(truthL), wsum(truthL));
  const precision = div(wscore(predL), wsum(predL));

  const bySectionAcc = new Map<string, Leaf[]>();
  for (const l of leaves) {
    const top = l.path.split(/[.\[]/)[0] || "(root)";
    bySectionAcc.set(top, [...(bySectionAcc.get(top) ?? []), l]);
  }
  const bySection: Record<string, number> = {};
  for (const [k, ls] of bySectionAcc) bySection[k] = round(div(wscore(ls), wsum(ls)));

  return {
    score: round(div(wscore(leaves), wsum(leaves))),
    recall: round(recall),
    precision: round(precision),
    f1: round(precision + recall ? (2 * precision * recall) / (precision + recall) : 0),
    strict: round(div(truthL.filter((l) => l.score >= pass).length, truthL.length)),
    counts: {
      manualLeaves: truthL.length,
      matched: leaves.filter((l) => l.kind === "match").length,
      missing: leaves.filter((l) => l.kind === "missing").length,
      extra: leaves.filter((l) => l.kind === "extra").length,
      passed: truthL.filter((l) => l.score >= pass).length,
    },
    bySection,
  };
}


