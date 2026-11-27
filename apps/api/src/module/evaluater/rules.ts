import { Ctx } from "./config.js";
import { RuleName } from "./types.js";
import { lastKey, levRatio, norm, normUrl, parseDate, tokenF1 } from "./utils.js";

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

export function ruleFor(cx: Ctx, sp: string, truth: unknown): RuleName {
  return cx.cfg.rules[sp] ?? cx.cfg.rules[lastKey(sp)] ?? inferRule(lastKey(sp), truth);
}

export function scoreValue(rule: RuleName, t: unknown, p: unknown, cx: Ctx): number {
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


