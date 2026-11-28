export const providersEnv = {
  datalabApiKey: process.env.DATALAB_API_KEY,
  extendApiKey: process.env.EXTEND_API_KEY,
  llamaProjectId: process.env.LLAMA_PROJECT_ID,
  llamaParseKey: process.env.LLAMA_PARSE_KEY,
  reductoApiKey: process.env.REDUCTO_API_KEY,
  unsiloedApiKey: process.env.UNSILOED_API_KEY,
  unstructuredApiKey: process.env.UNSTRUCTURED_API_KEY,
} as const;
