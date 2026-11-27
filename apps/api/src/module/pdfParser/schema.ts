import { Static, Type } from "@sinclair/typebox";

// 2. Define your inline schemas using TypeBox

export const providers = {
  DATALAB: "DATALAB",
  LLMAINDEX: "LLMAINDEX",
  REDUCTO: "REDUCTO",
  UNSTRUCTURED: "UNSTRUCTURED",
  UNSILOED: "UNSILOED",
  EXTEND: "EXTEND",
} as const;

export type Provider = (typeof providers)[keyof typeof providers];
export const parseParamsSchema = Type.Object({
  provider: Type.Enum(providers),
});

export type ParseParamsSchema = Static<typeof parseParamsSchema>;

export const parseParamsResultSchema = Type.Object({
  id: Type.String(),
});

export type parseParamsResultSchema = Static<typeof parseParamsResultSchema>;
export const responseSchema = Type.Object({
  success: Type.Boolean(),
  provider: Type.String(),
  id: Type.String(),
});
const lit = <T extends string>(...vals: T[]) =>
  Type.Union(vals.map((v) => Type.Literal(v)));

export const parseQuerySchema = Type.Union([
  Type.Object({
    provider: Type.Literal("DATALAB"),
    parseMode: lit("fast", "balanced", "accurate"),
    extractionMode: lit("turbo", "fast", "balanced", "accurate"),
  }),
  Type.Object({
    provider: Type.Literal("EXTEND"),
    baseProcessor: lit("extraction_light", "extraction_performance"),
  }),
  Type.Object({
    provider: Type.Literal("LLMAINDEX"),
    tier: lit("turbo", "cost_effective", "agentic", "agentic_plus"),
  }),
  Type.Object({
    provider: Type.Literal("REDUCTO"),
    model: lit("r-1", "r-1-mini"),
  }),
  Type.Object({
    provider: Type.Literal("UNSILOED"),
    mode: lit("fast", "accurate", "agentic_lite"),
  }),
  Type.Object({
    provider: Type.Literal("UNSTRUCTURED"),
  }),
]);

export type ParseQuerySchema = Static<typeof parseQuerySchema>;
