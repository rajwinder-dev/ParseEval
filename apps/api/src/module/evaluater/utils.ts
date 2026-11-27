const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const isEmpty = (v: unknown): boolean =>
  v === null ||
  v === undefined ||
  (typeof v === "string" && v.trim() === "") ||
  (Array.isArray(v) && v.length === 0) ||
  (isObj(v) && Object.keys(v).length === 0);

export const round = (n: number, dp = 4) => Number(n.toFixed(dp));
export const div = (a: number, b: number) => (b > 0 ? a / b : 0);
export const join = (base: string, key: string) => (base ? `${base}.${key}` : key);
export const normKey = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, "");
export const lastKey = (sp: string) =>
  (sp.split(".").pop() ?? "").replace(/\[\]$/, "");

/** lowercase, strip latin diacritics, punctuation → space (keeps Indic/other scripts) */
export function norm(s: unknown): string {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
}

export function levRatio(a: string, b: string): number {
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

export function tokenF1(a: string, b: string): number {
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

export function parseDate(v: unknown) {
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

export const normUrl = (v: unknown) =>
  String(v ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");

