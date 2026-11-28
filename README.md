# ocr-banchmark — PDF Extraction & Evaluation Benchmark

An Nx monorepo for benchmarking structured PDF data extraction across multiple parsing providers, storing normalized results in PostgreSQL, and evaluating extracted JSON against ground truth.

## Project Structure

- `apps/api` — Fastify + TypeScript API (`POST /parse`, `PATCH /parse/:id`, `GET /parse/pending`, `GET /`)
- `apps/runner` — Batch task runner that submits PDFs to the API, polls until completion, and writes `apps/runner/results.json`
- `packages/db` (`@ocr-banchmark/db`) — Prisma 8 (`@prisma/orm-postgres`) database client and contract schema
- `packages/config` (`@ocr-banchmark/config`) — Shared API URL, runner concurrency/polling settings, and active provider parameter matrix
- `packages/types` (`@ocr-banchmark/types`) — Shared TypeScript provider constants and types

---

## Flow Diagram

```mermaid
flowchart LR
  subgraph Input["apps/runner/src/input/documents/"]
    PDF["&lt;name&gt;.pdf"]
    TRUTH["&lt;name&gt;.json (ground truth)"]
    SCH["&lt;name&gt;-schema.json / schema.json"]
  end

  subgraph Runner["apps/runner"]
    LOAD["loadDocuments()"]
    SUB["POST /parse (p-limit submit)"]
    POLL["PATCH /parse/:id (poll + compareJSON)"]
    OUT["apps/runner/results.json"]
  end

  subgraph API["apps/api"]
    VAL["validateDatalabSchema()"]
    FAC["providerFactory (Datalab, Extend, LlamaIndex, Reducto, Unsiloed, Unstructured)"]
    NORM["Normalize + runEvaluation()"]
  end

  DB[("PostgreSQL (ProviderMapping)")]

  PDF & TRUTH & SCH --> LOAD --> SUB
  SUB --> VAL --> FAC --> DB
  SUB --> POLL
  POLL --> NORM
  DB <--> NORM
  NORM --> POLL --> OUT
```

---

## Prerequisites & Initial Setup

- **Node.js** (v22+ recommended)
- **pnpm** (`10.34.9`)
- **PostgreSQL** instance

Install dependencies (this also runs `postinstall` to build `types` and `config`):

```bash
pnpm install
```

> If you edit `packages/types` or `packages/config`, rebuild them before running apps:
>
> ```bash
> pnpm build:libs
> ```

---

## Environment Variables

Create a `.env` file at the repository root (see [`.env.example`](.env.example)):

```env
# Server
NODE_ENV=development
HOST=0.0.0.0
PORT=3003
LOG_LEVEL=debug
CORS_ORIGIN=*

# Database (used by packages/db)
DATABASE_URL=postgresql://user:password@localhost:5432/dbname

# Provider API keys (apps/api/src/module/pdfParser/env.ts)
DATALAB_API_KEY=
EXTEND_API_KEY=
LLAMA_PROJECT_ID=
LLAMA_PARSE_KEY=
REDUCTO_API_KEY=
UNSILOED_API_KEY=
UNSTRUCTURED_API_KEY=

# Optional: skip external provider calls in API routes
# TEST_MOCK=true
```

> **Note:** `apps/api/src/config.ts` defaults `PORT` to `3003` (matching `baseURL = "http://localhost:3003"` in `packages/config/src/lib/api.ts`), whereas `.env.example` sets `PORT=3000`. Make sure `PORT` in `.env` matches `baseURL` in `packages/config/src/lib/api.ts` when running the runner against the local API.

---

## Database Setup (`packages/db`)

The database contract is defined in `packages/db/src/prisma/contract.prisma` (using `@prisma/orm-postgres`).

1. Emit the Prisma contract artifacts (`contract.json` and `contract.d.ts`):
   ```bash
   pnpm nx emit db
   ```
2. Push/update the schema in PostgreSQL:
   ```bash
   pnpm nx update db
   ```
3. Build `@ocr-banchmark/db` (required because `apps/runner/src/db/providerMapping.ts` imports from `packages/db/dist/index.js`):
   ```bash
   pnpm nx build db
   ```

---

## API Setup & Running (`apps/api`)

Start the API in development (watch) mode:

```bash
pnpm api
# or: pnpm nx serve api
```

Build and run the compiled API:

```bash
pnpm nx start api
```

### Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/` | Health check; runs `SELECT 1 AS ok` against PostgreSQL. |
| `POST` | `/parse` | Multipart upload (`file` PDF up to 50 MB, `schema` JSON string, optional `expectedOutput`). Submits to the selected provider and stores the `ProviderMapping` row. |
| `PATCH` | `/parse/:id` | Polls the provider for `jobId` (or returns cached DB data if `isParsed: true`), normalizes the output, evaluates against `compareJSON` (or stored `manualJson`), and updates `ProviderMapping`. |
| `GET` | `/parse/pending` | Polls all `ProviderMapping` rows where `isParsed` is `false`. |

### Supported Providers & Query Parameters (`POST /parse`)

- `DATALAB`: `parseMode` (`fast` \| `balanced` \| `accurate`), `extractionMode` (`turbo` \| `fast` \| `balanced` \| `accurate`)
- `EXTEND`: `baseProcessor` (`extraction_light` \| `extraction_performance`)
- `LLMAINDEX`: `tier` (`turbo` \| `cost_effective` \| `agentic` \| `agentic_plus`)
- `REDUCTO`: `model` (`r-1` \| `r-1-mini`)
- `UNSILOED`: `mode` (`fast` \| `accurate` \| `agentic_lite`)
- `UNSTRUCTURED`: no extra query parameters

---

## Runner Setup & Running (`apps/runner`)

### 1. Configure Providers & Concurrency

- **API target**: `packages/config/src/lib/api.ts` (`baseURL`, `MOCK_API`)
- **Concurrency & polling**: `packages/config/src/lib/runner.ts`
  - `SUBMIT_CONCURRENCY = 5`
  - `POLL_CONCURRENCY = 10`
  - `POLL_INTERVAL_MS = 3000` (3s)
  - `MAX_WAIT_MS = 15 * 60 * 1000` (15m)
- **Provider matrix**: `packages/config/src/lib/provider.ts` defines which providers and parameter combinations the runner executes (e.g., `DATALAB` is enabled by default; others can be uncommented). Rebuild config after editing:
  ```bash
  pnpm build:libs
  ```

### 2. Where to Put Documents

Place your input files in:

```text
apps/runner/src/input/documents/
```

(`apps/runner/src/input/loadDocument.ts` resolves `src/input/documents` relative to `apps/runner`.)

Use the following naming convention for each document `<name>`:

| File | Purpose | Required When |
| :--- | :--- | :--- |
| `<name>.pdf` | Input PDF document | Always |
| `<name>.json` | Ground-truth JSON used for evaluation | Always |
| `<name>-schema.json` | Extraction JSON schema for `<name>.pdf` | `--schema per-file` (default) |
| `schema.json` | Single shared extraction schema for all PDFs | `--schema shared` |

### 3. Run the Runner

Make sure `apps/api` is running first, then run one of the following:

- **Submit + Poll (`run` mode, per-file schemas — default):**
  ```bash
  pnpm runner
  # or: pnpm nx run runner:run
  ```
- **Submit + Poll with a single shared `schema.json`:**
  ```bash
  pnpm nx run runner:run -- --schema=shared
  ```
- **Poll existing parsed DB jobs (`pool` mode):**
  Queries `ProviderMapping` rows where `isParsed: true` and runs `PATCH /parse/:id` against ground truth (`<name>.json` first, falling back to `manualJson` on the DB row):
  ```bash
  pnpm nx run runner:pool
  # or: pnpm nx run runner:run -- --mode=pool
  ```

Results are written to `apps/runner/results.json` and printed as a summary table in the terminal.

---

## Extraction Schema & Database Schema

### Extraction Schema (`validateDatalabSchema`)

Schemas uploaded in `POST /parse` are validated by `validateDatalabSchema` in `apps/api/src/module/pdfParser/util.ts` using Datalab's `page_schema` rules:

- Must be a JSON-serializable object with root `type: "object"` and a non-empty `properties` object.
- Supported `type` values: `"string"`, `"number"`, `"integer"`, `"boolean"`, `"object"`, `"array"`.
- Every `array` must define `items`.
- `required` must be a `string[]` whose entries exist in `properties`.
- **Non-blocking warnings** (errors if `strict: true`): missing `description` on fields, keywords outside `["type", "properties", "items", "required", "description", "title"]`, vague field names (`data`, `info`, `value`, `values`, `item`, `items`, `field`, `text`), numeric-looking fields typed as `"string"`, or nesting depth `> 3`.

See `apps/runner/src/input/documents/document-schema.json` for a complete example.

### Database Schema (`ProviderMapping`)

Defined in `packages/db/src/prisma/contract.prisma`:

- **Job & Provider**: `id`, `jobId`, `provider` (`DATALAB` \| `LLMAINDEX` \| `REDUCTO` \| `UNSTRUCTURED` \| `UNSILOED` \| `EXTEND`), `parseMode`, `extractionMode`, `tire`, `documentName`, `isParsed`, `createdAt`, `updatedAt` (unique on `[jobId, provider]`, indexed on `jobId`).
- **Payloads**: `parsed_request`, `parsed_response`, `extracted_request`, `extracted_response`, `parsedJson` (normalized output), `manualJson` (ground truth).
- **Metrics**: `pageCount`, `costUnit`, `costPerPage`, `totalCost`, `runtimeMs`, `wallClockMs`, `confidence`.
- **Evaluation**: `score`, `recall`, `precision`, `f1`, `strict`, `matchedCount`, `missingCount`, `extraCount`, `bySection`, `leaves`, `evalVersion`, `evaluatedAt`.

---

## Useful Workspace Commands

```bash
pnpm build          # Build all projects (nx run-many -t build)
pnpm typecheck      # Typecheck all projects (nx run-many -t typecheck)
pnpm build:libs     # Rebuild @ocr-banchmark/types and @ocr-banchmark/config
pnpm nx graph       # Visualize the Nx dependency graph
```
