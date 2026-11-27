import { Multipart } from "@fastify/multipart";
import { db } from "../../prisma/db.js";
import { Provider } from "./schema.js";
import { ProviderMappingUpdate, RawRun } from "./types.js";

export async function storeMapping(data: {
  jobId: string;
  provider: Provider;
  parse_response?: any;
  parse_request?: any;
  extract_request?: any;
  extract_response?: any;
  parseMode?: string;
  extractionMode?: string;
  tire?: string;
}) {
  return db.orm.public.ProviderMapping.create(data);
}

export async function getMappingByJobId(jobId: string) {
  return await db.orm.public.ProviderMapping.first({
    jobId,
  });
}
export async function updateMappingByJobId({
  jobId,
  data,
}: {
  jobId: string;
  data: ProviderMappingUpdate;
}) {
  return await db.orm.public.ProviderMapping.where({ jobId }).update(data);
}

// ───────────────────────── Tiny utilities for parsejson ─────────────────────────

export const isObj = (v: unknown): v is Record<string, any> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

export const secToMs = (s: unknown): number | null => {
  const n = num(s);
  return n === null ? null : Math.round(n * 1000);
};

export const diffMs = (start?: string, end?: string): number | null => {
  if (!start || !end) return null;
  const d = Date.parse(end) - Date.parse(start);
  return Number.isFinite(d) && d >= 0 ? d : null;
};

export const round = (n: number, dp = 6) => Number(n.toFixed(dp));

export const perPage = (cost: number | null, pages: number | null) =>
  cost !== null && pages ? round(cost / pages) : null;

export const resp = (raw: RawRun) => raw.data?.result?.extracted_response ?? {};

export function safeParse(s: unknown): unknown {
  if (typeof s !== "string") return null;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

export function stripCitations(v: any): any {
  if (Array.isArray(v)) return v.map(stripCitations);
  if (isObj(v)) {
    const out: Record<string, any> = {};
    for (const [k, val] of Object.entries(v)) {
      if (k.endsWith("_citations")) continue;
      out[k] = stripCitations(val);
    }
    return out;
  }
  return v;
}

/** Unwraps Unsiloed's { value, score, citation } and { __value__ } wrappers */
export function unwrapScored(v: any): any {
  if (Array.isArray(v)) {
    return v.filter((x) => x !== null && x !== undefined).map(unwrapScored);
  }
  if (isObj(v)) {
    if ("__value__" in v) return unwrapScored(v.__value__);
    if ("value" in v && ("score" in v || "citation" in v)) {
      return unwrapScored(v.value);
    }
    const out: Record<string, any> = {};
    for (const [k, val] of Object.entries(v)) out[k] = unwrapScored(val);
    return out;
  }
  return v;
}
// =
export function getMultipartFieldValue(
  field: Multipart | Multipart[] | undefined,
): string | undefined {
  if (!field || Array.isArray(field)) return undefined;
  return field.type === "field" ? (field.value as string) : undefined;
}

// ───────────────────────── Validation  ─────────────────────────
/**
 * Validates that a schema is compatible with Datalab's structured extraction
 * `page_schema` (POST /api/v1/extract). It checks the schema only, never data.
 *
 * Rules come from Datalab's docs:
 * - page_schema is JSON Schema: root `type: "object"` with a root `properties` object
 * - fields use `type` + `description`; arrays use `items`; `required` is a string[]
 * - keep schemas flat, use specific field names, use `number` for numeric values
 */

export type Severity = "error" | "warning";

export interface SchemaIssue {
  severity: Severity;
  path: string;
  message: string;
}

export interface SchemaResult {
  /** true when there are no errors (warnings do not block) */
  valid: boolean;
  errors: SchemaIssue[];
  warnings: SchemaIssue[];
}

export interface DatalabValidateOptions {
  /** Nesting depth above which a warning is raised. Default: 3 */
  maxDepth?: number;
  /** Turn every warning into an error. Default: false */
  strict?: boolean;
}

const TYPES = ["string", "number", "integer", "boolean", "object", "array"];

/** Keywords shown in Datalab's docs. Anything else is flagged as a warning. */
const DOCUMENTED_KEYWORDS = new Set([
  "type",
  "properties",
  "items",
  "required",
  "description",
  "title",
]);

const VAGUE_NAMES = new Set([
  "data",
  "info",
  "value",
  "values",
  "item",
  "items",
  "field",
  "text",
]);

const NUMERIC_HINTS =
  /(^|_)(amount|total|price|quantity|qty|revenue|income|count|sum|rate)(_|$)/i;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function validateDatalabSchema(
  schema: unknown,
  options: DatalabValidateOptions = {},
): SchemaResult {
  const { maxDepth = 3, strict = false } = options;
  const issues: SchemaIssue[] = [];

  const add = (severity: Severity, path: string, message: string) =>
    issues.push({ severity, path: path || "(root)", message });

  // 1. Must survive JSON.stringify (page_schema is sent as a JSON string)
  try {
    const json = JSON.stringify(schema);
    if (json === undefined) throw new Error("not serializable");
    if (json.includes("undefined")) {
      // undefined values are dropped by stringify; functions/symbols too
    }
  } catch {
    add(
      "error",
      "",
      "schema is not JSON-serializable (circular reference or unsupported value)",
    );
    return finish(issues, strict);
  }

  // 2. Root rules
  if (!isObject(schema)) {
    add("error", "", "schema must be an object");
    return finish(issues, strict);
  }
  if (schema.type !== "object") {
    add("error", "", 'root must have type "object"');
  }
  if (
    !isObject(schema.properties) ||
    Object.keys(schema.properties).length === 0
  ) {
    add("error", "", "root must have a non-empty `properties` object");
  }

  // 3. Walk every node
  const walk = (
    node: unknown,
    path: string,
    depth: number,
    isRoot: boolean,
  ): void => {
    if (!isObject(node)) {
      add("error", path, "schema node must be an object");
      return;
    }

    const { type, properties, items, required, description } = node;

    // type
    if (typeof type !== "string") {
      add("error", path, "missing or non-string `type`");
    } else if (!TYPES.includes(type)) {
      add(
        "error",
        path,
        `unsupported type "${type}" (use ${TYPES.join(", ")})`,
      );
    }

    // description (recommended on every field, not on the root)
    if (
      !isRoot &&
      (typeof description !== "string" || description.trim() === "")
    ) {
      add(
        "warning",
        path,
        "missing `description` (helps the model understand what to extract)",
      );
    }

    // unknown keywords
    for (const key of Object.keys(node)) {
      if (!DOCUMENTED_KEYWORDS.has(key)) {
        add(
          "warning",
          path,
          `keyword "${key}" is not shown in Datalab's docs and may be ignored`,
        );
      }
    }

    // properties
    if (properties !== undefined) {
      if (type !== "object") {
        add("error", path, "`properties` is only valid on type object");
      }
      if (!isObject(properties)) {
        add("error", path, "`properties` must be an object");
      } else {
        for (const [key, child] of Object.entries(properties)) {
          const childPath = path ? `${path}.${key}` : key;

          if (VAGUE_NAMES.has(key.toLowerCase())) {
            add(
              "warning",
              childPath,
              `vague field name "${key}", be specific (e.g. invoice_number)`,
            );
          }
          if (
            isObject(child) &&
            child.type === "string" &&
            NUMERIC_HINTS.test(key)
          ) {
            add(
              "warning",
              childPath,
              'looks numeric but is type "string"; Datalab recommends "number" for amounts and quantities',
            );
          }

          walk(child, childPath, depth + 1, false);
        }
      }
    } else if (type === "object" && !isRoot) {
      add("warning", path, "object without `properties`, nothing to extract");
    }

    // items
    if (type === "array") {
      if (items === undefined) {
        add("error", path, "array is missing `items`");
      } else {
        walk(items, `${path}[]`, depth + 1, false);
      }
    } else if (items !== undefined) {
      add("error", path, "`items` is only valid on type array");
    }

    // required
    if (required !== undefined) {
      if (
        !Array.isArray(required) ||
        !required.every((r) => typeof r === "string")
      ) {
        add("error", path, "`required` must be an array of strings");
      } else if (isObject(properties)) {
        for (const key of required) {
          if (!(key in properties)) {
            add(
              "error",
              path ? `${path}.${key}` : key,
              "listed in `required` but not defined in `properties`",
            );
          }
        }
      } else if (required.length > 0) {
        add("error", path, "`required` used without `properties`");
      }
    }

    // depth
    if (depth > maxDepth && (type === "object" || type === "array")) {
      add(
        "warning",
        path,
        `nesting depth ${depth} exceeds ${maxDepth}; Datalab recommends flat schemas`,
      );
    }
  };

  walk(schema, "", 0, true);
  return finish(issues, strict);
}

function finish(issues: SchemaIssue[], strict: boolean): SchemaResult {
  const normalized = strict
    ? issues.map((i) => ({ ...i, severity: "error" as Severity }))
    : issues;
  const errors = normalized.filter((i) => i.severity === "error");
  const warnings = normalized.filter((i) => i.severity === "warning");
  return { valid: errors.length === 0, errors, warnings };
}
