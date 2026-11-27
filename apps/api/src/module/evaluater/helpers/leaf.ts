import { join } from "path";
import { isObj } from "../../pdfParser/util.js";
import { Ctx } from "../config.js";
import { Leaf, RuleName } from "../types.js";
import { isEmpty, lastKey } from "../utils.js";

export const weightFor = (cx: Ctx, sp: string) =>
  cx.cfg.weights[sp] ?? cx.cfg.weights[lastKey(sp)] ?? 1;

export const isIgnored = (cx: Ctx, sp: string) =>
  cx.cfg.ignorePaths.some(
    (p) => sp === p || sp.startsWith(`${p}.`) || sp.startsWith(`${p}[`)
  );

export function leaf(
  cx: Ctx,
  kind: Leaf["kind"],
  path: string,
  sp: string,
  expected: unknown,
  actual: unknown,
  score: number,
  rule: RuleName | null
): Leaf {
  return { path, schemaPath: sp, kind, rule, expected, actual, score, weight: weightFor(cx, sp) };
}

/** Every primitive under `v` becomes a missing/extra leaf */
export function flatten(
  v: unknown,
  path: string,
  sp: string,
  kind: "missing" | "extra",
  cx: Ctx
): Leaf[] {
  if (isIgnored(cx, sp) || isEmpty(v)) return [];
  if (Array.isArray(v))
    return v.flatMap((x, i) => flatten(x, `${path}[${i}]`, `${sp}[]`, kind, cx));
  if (isObj(v))
    return Object.entries(v).flatMap(([k, x]) =>
      flatten(x, join(path, k), join(sp, k), kind, cx)
    );
  return [
    kind === "missing"
      ? leaf(cx, "missing", path, sp, v, undefined, 0, null)
      : leaf(cx, "extra", path, sp, undefined, v, 0, null),
  ];
}

export function greedyMatch(sims: number[][], threshold: number) {
  const cand: [number, number, number][] = [];
  sims.forEach((row, i) =>
    row.forEach((s, j) => {
      if (s >= threshold && s > 0) cand.push([i, j, s]);
    })
  );
  cand.sort((a, b) => b[2] - a[2]);
  const usedT = new Set<number>();
  const usedP = new Set<number>();
  const pairs: [number, number, number][] = [];
  for (const [i, j, s] of cand) {
    if (usedT.has(i) || usedP.has(j)) continue;
    usedT.add(i);
    usedP.add(j);
    pairs.push([i, j, s]);
  }
  return { pairs, usedT, usedP };
}

