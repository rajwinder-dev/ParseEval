import { join } from "path";
import { isObj } from "../../pdfParser/util.js";
import { Ctx } from "../config.js";
import { ruleFor, scoreValue } from "../rules.js";
import { Leaf } from "../types.js";
import { div, isEmpty, normKey } from "../utils.js";
import { flatten, greedyMatch, isIgnored, leaf } from "./leaf.js";

export function compare(t: unknown, p: unknown, path: string, sp: string, cx: Ctx): Leaf[] {
  if (isIgnored(cx, sp)) return [];

  const tEmpty = isEmpty(t);
  const pEmpty = isEmpty(p);

  if (tEmpty && pEmpty) {
    // truth explicitly null/"" and provider also empty → correct "nothing"
    return cx.cfg.countEmptyTruth && (t === null || t === "")
      ? [leaf(cx, "match", path, sp, t, p, 1, null)]
      : [];
  }
  if (tEmpty) return flatten(p, path, sp, "extra", cx);
  if (pEmpty) return flatten(t, path, sp, "missing", cx);

  if (Array.isArray(t)) return compareArrays(t, p, path, sp, cx);

  if (isObj(t)) {
    if (!isObj(p))
      return [
        ...flatten(t, path, sp, "missing", cx),
        ...flatten(p, path, sp, "extra", cx),
      ];
    return compareObjects(t, p, path, sp, cx);
  }

  // truth is a primitive
  if (Array.isArray(p) && p.length === 1 && !isObj(p[0]) && !Array.isArray(p[0])) p = p[0];
  if (isObj(p) || Array.isArray(p))
    return [
      ...flatten(t, path, sp, "missing", cx),
      ...flatten(p, path, sp, "extra", cx),
    ];

  const rule = ruleFor(cx, sp, t);
  return [leaf(cx, "match", path, sp, t, p, scoreValue(rule, t, p, cx), rule)];
}

function compareObjects(
  t: Record<string, unknown>,
  p: Record<string, unknown>,
  path: string,
  sp: string,
  cx: Ctx
): Leaf[] {
  const pKeys = new Map<string, string>();
  for (const k of Object.keys(p)) pKeys.set(normKey(k), k);

  const out: Leaf[] = [];
  const seen = new Set<string>();

  for (const k of Object.keys(t)) {
    const nk = normKey(k);
    seen.add(nk);
    const pk = pKeys.get(nk);
    out.push(
      ...compare(t[k], pk !== undefined ? p[pk] : undefined, join(path, k), join(sp, k), cx)
    );
  }
  for (const [nk, k] of pKeys) {
    if (!seen.has(nk)) out.push(...flatten(p[k], join(path, k), join(sp, k), "extra", cx));
  }
  return out;
}

function compareArrays(
  t: unknown[],
  p: unknown,
  path: string,
  sp: string,
  cx: Ctx
): Leaf[] {
  const pa = Array.isArray(p) ? p : [p];
  const isPrimitive = (x: unknown) => !isObj(x) && !Array.isArray(x);
  const itemSp = `${sp}[]`;
  const out: Leaf[] = [];

  // ── list of primitives (skills, responsibilities, highlights…)
  if (t.every(isPrimitive)) {
    const prim = (x: unknown) => (isPrimitive(x) ? x : JSON.stringify(x));
    const rule = ruleFor(cx, itemSp, t[0]);
    const sims = t.map((a) => pa.map((b) => scoreValue(rule, a, prim(b), cx)));
    const { pairs, usedT, usedP } = greedyMatch(sims, cx.cfg.matchThreshold);

    for (const [i, j, s] of pairs)
      out.push(leaf(cx, "match", `${path}[${i}]`, itemSp, t[i], pa[j], s, rule));
    t.forEach((a, i) => {
      if (!usedT.has(i)) out.push(...flatten(a, `${path}[${i}]`, itemSp, "missing", cx));
    });
    pa.forEach((b, j) => {
      if (!usedP.has(j)) out.push(...flatten(b, `${path}[+${j}]`, itemSp, "extra", cx));
    });
    return out;
  }

  // ── array of objects (experience, projects, education…): align rows first
  const cache = t.map((a, i) =>
    pa.map((b) => compare(a, b, `${path}[${i}]`, itemSp, cx))
  );
  const rowScore = (ls: Leaf[]) =>
    div(
      ls.reduce((s, l) => s + l.weight * l.score, 0),
      ls.reduce((s, l) => s + l.weight, 0)
    );
  const sims = cache.map((row) => row.map(rowScore));
  const { pairs, usedT, usedP } = greedyMatch(sims, cx.cfg.rowMatchThreshold);

  for (const [i, j] of pairs) out.push(...(cache[i]?.[j] ?? []));
  t.forEach((a, i) => {
    if (!usedT.has(i)) out.push(...flatten(a, `${path}[${i}]`, itemSp, "missing", cx));
  });
  pa.forEach((b, j) => {
    if (!usedP.has(j)) out.push(...flatten(b, `${path}[+${j}]`, itemSp, "extra", cx));
  });
  return out;
}

