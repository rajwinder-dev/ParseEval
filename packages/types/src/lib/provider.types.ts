export const providers = {
  DATALAB: "DATALAB",
  LLMAINDEX: "LLMAINDEX",
  REDUCTO: "REDUCTO",
  UNSTRUCTURED: "UNSTRUCTURED",
  UNSILOED: "UNSILOED",
  EXTEND: "EXTEND",
} as const;

export type Provider = (typeof providers)[keyof typeof providers];

