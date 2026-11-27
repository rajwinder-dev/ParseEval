export const providers = {
  DATALAB: {
    parseMode: ["fast"], // "balanced", "accurate"
    extractionMode: ["turbo"], // "fast", "balanced", "accurate"
  },
  // EXTEND: {
  //   baseProcessor: ["extraction_light", "extraction_performance"],
  // },
  // LLMAINDEX: {
  //   tier: ["turbo", "cost_effective"], // "agentic","agentic_plus"
  // },
  // REDUCTO: {
  //   model: ["r-1"], //"r-1-mini"
  // },
  // UNSILOED: {
  //   mode: ["fast", "accurate"], //"agentic_lite"
  // },
  // UNSTRUCTURED: {},
} as const;

