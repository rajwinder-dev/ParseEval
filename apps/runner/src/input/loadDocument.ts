import fs from "node:fs";
import path from "node:path";

export type SchemaMode = "per-file" | "shared";

export interface DocumentInput {
  name: string; // "invoice" for invoice.pdf
  pdfPath: string;
  schema: unknown; // from invoice-schema.json or shared schema.json
  expectedOutput: unknown; // ground truth, from invoice.json
}

export const DOCUMENTS_DIR = path.join(process.cwd(), "src", "input", "documents");
const SHARED_SCHEMA_FILE = "schema.json";

function readJson(file: string): unknown {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/**
 * Folder layout (src/input/documents):
 *   name.pdf            document
 *   name.json           ground truth
 *   name-schema.json    schema   (per-file mode)
 *   schema.json         schema   (shared mode, one for all documents)
 */
export function loadDocuments(
  schemaMode: SchemaMode,
  opts: { needSchema?: boolean } = {},
): DocumentInput[] {
  const needSchema = opts.needSchema ?? true;

  if (!fs.existsSync(DOCUMENTS_DIR)) {
    throw new Error(`Documents folder not found: ${DOCUMENTS_DIR}`);
  }

  const pdfs = fs
    .readdirSync(DOCUMENTS_DIR)
    .filter((f) => f.toLowerCase().endsWith(".pdf"))
    .sort();

  if (pdfs.length === 0) throw new Error(`No PDF files in ${DOCUMENTS_DIR}`);

  const sharedPath = path.join(DOCUMENTS_DIR, SHARED_SCHEMA_FILE);
  const problems: string[] = [];

  if (needSchema && schemaMode === "shared" && !fs.existsSync(sharedPath)) {
    problems.push(`Missing shared schema: ${SHARED_SCHEMA_FILE}`);
  }

  const docs: DocumentInput[] = [];

  for (const pdf of pdfs) {
    const name = path.basename(pdf, path.extname(pdf));
    const truthPath = path.join(DOCUMENTS_DIR, `${name}.json`);
    const schemaPath =
      schemaMode === "shared"
        ? sharedPath
        : path.join(DOCUMENTS_DIR, `${name}-schema.json`);

    if (!fs.existsSync(truthPath)) problems.push(`${name}: missing ${name}.json (ground truth)`);
    if (needSchema && !fs.existsSync(schemaPath)) {
      problems.push(`${name}: missing ${path.basename(schemaPath)}`);
    }
    if (problems.length) continue;

    docs.push({
      name,
      pdfPath: path.join(DOCUMENTS_DIR, pdf),
      expectedOutput: readJson(truthPath),
      schema: needSchema ? readJson(schemaPath) : undefined,
    });
  }

  if (problems.length) {
    throw new Error(`Input problems:\n - ${problems.join("\n - ")}`);
  }
  return docs;
}
