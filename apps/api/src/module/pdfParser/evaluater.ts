/**
 * Rule-based comparison: evaluate(parsedJson, manualJson) -> accuracy object.
 *
 * Every primitive value in manualJson is a "leaf", scored 0..1 by a rule
 * (exact / string / text / email / phone / url / date / number).
 * Lists are aligned item-by-item, arrays of objects row-by-row.
 *
 *   match   = leaf exists on both sides (score may be partial or 0)
 *   missing = in manualJson, absent in parsedJson
 *   extra   = in parsedJson, absent in manualJson (hallucination / noise)
 *
 * Tune rules / weights / thresholds in CONFIG below.
 */

// ───────────────────────── Types ─────────────────────────

export type RuleName =
  | "exact"
  | "string"
  | "text"
  | "email"
  | "phone"
  | "url"
  | "date"
  | "number";

export interface EvalConfig {
  /** Rule overrides. Key = schema path ("tables.experience[].start_date") or bare key ("email"). */
  rules?: Record<string, RuleName>;
  /** Weight overrides (same key style as rules). Default weight = 1. */
  weights?: Record<string, number>;
  /** Schema paths (or prefixes) to skip entirely. */
  ignorePaths?: string[];
  /** A leaf counts as "correct" in the strict score at or above this. Default 0.9 */
  passThreshold?: number;
  /** Min similarity to pair two list items. Default 0.6 */
  matchThreshold?: number;
  /** Min similarity to pair two rows of an array of objects. Default 0.3 */
  rowMatchThreshold?: number;
  /** Fuzzy string/text similarity below this is treated as 0. Default 0.5 */
  similarityFloor?: number;
  /** If truth is null/"" and provider is also empty, count it as a correct leaf. Default true */
  countEmptyTruth?: boolean;
}

export interface Leaf {
  path: string; // concrete: tables.experience[0].job_title
  schemaPath: string; // generic:  tables.experience[].job_title
  kind: "match" | "missing" | "extra";
  rule: RuleName | null;
  expected: unknown;
  actual: unknown;
  score: number; // 0..1
  weight: number;
}

export interface Evaluation {
  score: number; // weighted Σscore / (manual leaves + extra leaves) - penalises hallucinations
  recall: number; // weighted Σscore / manual leaves
  precision: number; // weighted Σscore / parsed leaves
  f1: number;
  strict: number; // share of manual leaves with score >= passThreshold
  counts: {
    manualLeaves: number;
    matched: number;
    missing: number;
    extra: number;
    passed: number;
  };
  bySection: Record<string, number>; // score per top-level key
  leaves: Leaf[]; // every field with expected / actual / score
}

// ───────────────────────── Config ─────────────────────────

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

interface Ctx {
  cfg: Required<EvalConfig>;
}


// ───────────────────────── Text utils ─────────────────────────

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isEmpty = (v: unknown): boolean =>
  v === null ||
  v === undefined ||
  (typeof v === "string" && v.trim() === "") ||
  (Array.isArray(v) && v.length === 0) ||
  (isObj(v) && Object.keys(v).length === 0);

const round = (n: number, dp = 4) => Number(n.toFixed(dp));
const div = (a: number, b: number) => (b > 0 ? a / b : 0);
const join = (base: string, key: string) => (base ? `${base}.${key}` : key);
const normKey = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, "");
const lastKey = (sp: string) =>
  (sp.split(".").pop() ?? "").replace(/\[\]$/, "");

/** lowercase, strip latin diacritics, punctuation → space (keeps Indic/other scripts) */
function norm(s: unknown): string {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
}

function levRatio(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (cur[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return 1 - (prev[n] ?? 0) / Math.max(m, n);
}

function tokenF1(a: string, b: string): number {
  const ta = a.split(" ").filter(Boolean);
  const tb = b.split(" ").filter(Boolean);
  if (!ta.length || !tb.length) return 0;
  const bag = new Map<string, number>();
  for (const t of tb) bag.set(t, (bag.get(t) ?? 0) + 1);
  let common = 0;
  for (const t of ta) {
    const c = bag.get(t) ?? 0;
    if (c > 0) {
      common++;
      bag.set(t, c - 1);
    }
  }
  if (!common) return 0;
  const p = common / tb.length;
  const r = common / ta.length;
  return (2 * p * r) / (p + r);
}

const MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

function parseDate(v: unknown) {
  const s = String(v ?? "").toLowerCase();
  const present = /\b(present|current|ongoing|now|till date|to date)\b/.test(s);
  const y = s.match(/\b(?:19|20)\d{2}\b/);
  let month: number | null = null;
  const mi = MONTHS.findIndex((m) => new RegExp(`\\b${m}`).test(s));
  if (mi >= 0) month = mi + 1;
  else {
    const mm = s.match(/\b(0?[1-9]|1[0-2])\s*[\/\-.]\s*(?:19|20)\d{2}\b/);
    if (mm) month = Number(mm[1]);
  }
  return { present, year: y ? Number(y[0]) : null, month };
}

const normUrl = (v: unknown) =>
  String(v ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");

// ───────────────────────── Rules ─────────────────────────

function inferRule(key: string, truth: unknown): RuleName {
  const k = key.toLowerCase();
  if (/email/.test(k)) return "email";
  if (/phone|mobile/.test(k)) return "phone";
  if (/url|link|website|portfolio/.test(k)) return "url";
  if (/date|year/.test(k)) return "date";
  if (/summary|description|responsibilit|highlight|about/.test(k)) return "text";
  if (typeof truth === "number") return "number";
  return "string";
}

function ruleFor(cx: Ctx, sp: string, truth: unknown): RuleName {
  return cx.cfg.rules[sp] ?? cx.cfg.rules[lastKey(sp)] ?? inferRule(lastKey(sp), truth);
}

/** Scores one pair of primitives, 0..1 */
function scoreValue(rule: RuleName, t: unknown, p: unknown, cx: Ctx): number {
  const floor = cx.cfg.similarityFloor;
  switch (rule) {
    case "exact":
      return norm(t) === norm(p) ? 1 : 0;

    case "string": {
      const r = levRatio(norm(t), norm(p));
      return r >= floor ? r : 0;
    }

    case "text": {
      const a = norm(t);
      const b = norm(p);
      const r = 0.5 * levRatio(a, b) + 0.5 * tokenF1(a, b);
      return r >= floor ? r : 0;
    }

    case "email":
      return String(t).trim().toLowerCase().replace(/^mailto:/, "") ===
        String(p).trim().toLowerCase().replace(/^mailto:/, "")
        ? 1
        : 0;

    case "phone": {
      const a = String(t).replace(/\D/g, "");
      const b = String(p).replace(/\D/g, "");
      if (!a || !b) return 0;
      return a.slice(-10) === b.slice(-10) ? 1 : 0;
    }

    case "url":
      return normUrl(t) === normUrl(p) ? 1 : 0;

    case "number": {
      const a = Number(String(t).replace(/,/g, ""));
      const b = Number(String(p).replace(/,/g, ""));
      return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-9 ? 1 : 0;
    }

    case "date": {
      const a = parseDate(t);
      const b = parseDate(p);
      if (a.present || b.present) return a.present === b.present ? 1 : 0;
      if (a.year === null || b.year === null) return norm(t) === norm(p) ? 1 : 0;
      if (a.year !== b.year) return 0;
      if (a.month !== null && b.month !== null && a.month !== b.month) return 0.5;
      return 1;
    }
  }
}

// ───────────────────────── Leaf helpers ─────────────────────────

const weightFor = (cx: Ctx, sp: string) =>
  cx.cfg.weights[sp] ?? cx.cfg.weights[lastKey(sp)] ?? 1;

const isIgnored = (cx: Ctx, sp: string) =>
  cx.cfg.ignorePaths.some(
    (p) => sp === p || sp.startsWith(`${p}.`) || sp.startsWith(`${p}[`)
  );

function leaf(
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
function flatten(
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

function greedyMatch(sims: number[][], threshold: number) {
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

// ───────────────────────── Recursive compare ─────────────────────────

function compare(t: unknown, p: unknown, path: string, sp: string, cx: Ctx): Leaf[] {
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

// ───────────────────────── Aggregation ─────────────────────────

function aggregate(leaves: Leaf[], pass: number) {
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

// ───────────────────────── Public API ─────────────────────────

export function evaluate(parsedJson: unknown, manualJson: unknown): Evaluation {
  const cx: Ctx = { cfg: CONFIG };
  const leaves = compare(manualJson, parsedJson, "", "", cx);
  return { ...aggregate(leaves, CONFIG.passThreshold), leaves };
}
