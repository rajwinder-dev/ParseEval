# Evaluater Documentation

Documentation for the JSON evaluation module located in [`apps/api/src/module/evaluater/`](apps/api/src/module/evaluater/index.ts).

The evaluater compares a provider-extracted JSON (`parsedJson`) against a ground-truth JSON (`manualJson`) and produces leaf-level diffs, per-section scores, and overall precision/recall/F1 metrics.

---

## 1. Architecture & Basic Diagram

```mermaid
flowchart TD
    A["evaluate(parsedJson, manualJson)"] --> B["compare(t, p, path, schemaPath, cx)"]

    B --> C{"isIgnored?"}
    C -- Yes --> Z["[] (skip)"]
    C -- No --> D{"Empty Check"}

    D -- "Both empty" --> D1["countEmptyTruth & (null or '') -> match (1.0), else []"]
    D -- "Only truth empty" --> D2["flatten(p) -> extra leaves (score 0)"]
    D -- "Only parsed empty" --> D3["flatten(t) -> missing leaves (score 0)"]

    D -- "Both non-empty" --> E{"Type of truth (t)"}

    E -- "Object" --> F["compareObjects: normKey match -> recurse compare() + extra"]
    E -- "Array of Primitives" --> G["scoreValue matrix -> greedyMatch(matchThreshold) -> match / missing / extra"]
    E -- "Array of Objects" --> H["compare() matrix -> rowScore -> greedyMatch(rowMatchThreshold) -> match / missing / extra"]
    E -- "Primitive" --> I["ruleFor() -> scoreValue() -> match leaf"]

    F --> J["Leaf[]"]
    G --> J
    H --> J
    I --> J
    D1 --> J
    D2 --> J
    D3 --> J

    J --> K["aggregate(leaves, passThreshold)"]
    K --> L["Evaluation { score, recall, precision, f1, strict, counts, bySection, leaves }"]
```

---

## 2. Design Patterns Used

| Pattern | Where | Purpose |
| :--- | :--- | :--- |
| **Recursive Structural Diffing** | [`helpers/recursive-compare.ts`](apps/api/src/module/evaluater/helpers/recursive-compare.ts) | Walks `manualJson` and `parsedJson` in parallel, tracking both a concrete `path` (e.g. `tables.experience[0].job_title`) and a generic `schemaPath` (e.g. `tables.experience[].job_title`). |
| **Strategy Pattern** | [`rules.ts`](apps/api/src/module/evaluater/rules.ts) | `ruleFor()` selects a `RuleName` strategy (`exact`, `string`, `text`, `email`, `phone`, `url`, `date`, `number`) and `scoreValue()` executes the corresponding comparison algorithm. |
| **Greedy Bipartite Matching** | [`helpers/leaf.ts`](apps/api/src/module/evaluater/helpers/leaf.ts) | `greedyMatch()` pairs unordered array items (both primitive lists and object rows) by sorting all `(i, j, similarity)` candidates descending and greedily picking non-overlapping pairs above a threshold. |
| **Map-Reduce (Flatten & Aggregate)** | [`helpers/leaf.ts`](apps/api/src/module/evaluater/helpers/leaf.ts), [`helpers/aggregate.ts`](apps/api/src/module/evaluater/helpers/aggregate.ts) | Unmatched or mismatched subtrees are flattened into atomic `Leaf` records (`match`, `missing`, `extra`), then reduced into weighted summary metrics. |
| **Context / Config Injection** | [`config.ts`](apps/api/src/module/evaluater/config.ts) | `Ctx` (`{ cfg: CONFIG }`) threads configuration through recursive calls without mutating global state. |

---

## 3. How It Evaluates

### Entry Points ([`index.ts`](apps/api/src/module/evaluater/index.ts))
- `evaluate(parsedJson, manualJson)`: Runs `compare()` to collect `Leaf[]`, then `aggregate()` to compute metrics.
- `runEvaluation(parsedJson, manualJson)`: Wraps `evaluate()` and returns `{ fields, evaluation }` for database persistence (`evalVersion: 'v1'`, `evaluatedAt`) and API responses.
- `evaluationFromRow(row)`: Reconstructs the `evaluation` object from a persisted DB row.

### Step 1: Ignore & Empty Handling
1. If `schemaPath` matches any entry or prefix in `ignorePaths`, evaluation stops and returns `[]`.
2. `isEmpty(v)` treats `null`, `undefined`, whitespace-only strings, `[]`, and `{}` as empty.
3. If both `t` and `p` are empty:
   - If `countEmptyTruth` is `true` and `t === null || t === ""`, emits a `match` leaf with `score: 1`.
   - Otherwise returns `[]`.
4. If only `t` is empty, `p` is flattened into `extra` leaves (`score: 0`).
5. If only `p` is empty, `t` is flattened into `missing` leaves (`score: 0`).

### Step 2: Type-Based Comparison
- **Objects (`compareObjects`)**: Object keys are normalized with `normKey` (lowercase, strips non-alphanumeric characters). Matching keys are compared recursively; keys present only in `p` are flattened as `extra`. If `p` is not an object, `t` becomes `missing` and `p` becomes `extra`.
- **Arrays (`compareArrays`)**: Non-array `p` values are wrapped as `[p]`.
  - **Array of Primitives** (e.g. `skills`): Resolves one rule for `schemaPath[]`, builds an all-pairs similarity matrix using `scoreValue()`, and pairs items with `greedyMatch(..., matchThreshold)`. Unpaired `t` items become `missing`; unpaired `p` items become `extra` (with `[+j]` in `path`).
  - **Array of Objects** (e.g. `experience`, `education`): Runs full recursive `compare()` for every `(t[i], p[j])` pair, computes each pair's weighted row score, and pairs rows with `greedyMatch(..., rowMatchThreshold)`. Matched rows emit their cached leaves; unpaired rows are flattened as `missing` or `extra`.
- **Primitives**: Single-element primitive arrays on `p` (`[x]`) are unwrapped to `x`. If `p` is still an object or array, `t` is `missing` and `p` is `extra`. Otherwise `ruleFor()` picks a rule and `scoreValue()` computes a `0..1` score.

### Step 3: Rule Resolution & Scoring ([`rules.ts`](apps/api/src/module/evaluater/rules.ts), [`utils.ts`](apps/api/src/module/evaluater/utils.ts))
`ruleFor(cx, schemaPath, truth)` checks in order:
1. `cfg.rules[schemaPath]` (exact schema path override)
2. `cfg.rules[lastKey(schemaPath)]` (bare field name override)
3. `inferRule(lastKey(schemaPath), truth)` (automatic inference):
   - `/email/` → `email`
   - `/phone|mobile/` → `phone`
   - `/url|link|website|portfolio/` → `url`
   - `/date|year/` → `date`
   - `/summary|description|responsibilit|highlight|about/` → `text`
   - `typeof truth === "number"` → `number`
   - fallback → `string`

**Scoring rules (`scoreValue`):**
- `exact`: `1` if `norm(t) === norm(p)` (lowercase, NFKD diacritic-stripped, punctuation → space), else `0`.
- `string`: Levenshtein similarity `levRatio(norm(t), norm(p))`. Returns `0` if below `similarityFloor`.
- `text`: `0.5 * levRatio(a, b) + 0.5 * tokenF1(a, b)` on normalized strings. Returns `0` if below `similarityFloor`.
- `email`: `1` if trimmed, lowercased strings (with leading `mailto:` stripped) match, else `0`.
- `phone`: Strips non-digits and compares the last 10 digits; `1` if equal and non-empty, else `0`.
- `url`: `1` if `normUrl(t) === normUrl(p)` (lowercase, strips `http(s)://`, `www.`, trailing `/`), else `0`.
- `number`: Strips commas, parses with `Number()`, returns `1` if both are finite and `|a - b| < 1e-9`, else `0`.
- `date`: `parseDate()` extracts `present` keywords (`present|current|ongoing|now|till date|to date`), 4-digit year (`19xx`/`20xx`), and month.
  - If either is `present`: `1` if both `present`, else `0`.
  - If either year is `null`: falls back to `norm(t) === norm(p) ? 1 : 0`.
  - Different years → `0`; same year but different known months → `0.5`; otherwise `1`.

### Step 4: Aggregation ([`helpers/aggregate.ts`](apps/api/src/module/evaluater/helpers/aggregate.ts))
Let `truthL` be leaves where `kind !== "extra"` (`match` + `missing`) and `predL` be leaves where `kind !== "missing"` (`match` + `extra`). All metrics are rounded to 4 decimal places:
- `score`: Weighted average across **all** leaves (`Σ(weight * score) / Σ(weight)`). Penalizes hallucinations because `extra` leaves have `score = 0`.
- `recall`: Weighted average across `truthL`.
- `precision`: Weighted average across `predL`.
- `f1`: Harmonic mean `2 * precision * recall / (precision + recall)` (or `0`).
- `strict`: Unweighted fraction of `truthL` with `score >= passThreshold`.
- `bySection`: Weighted score grouped by the top-level key of `leaf.path` (or `"(root)"`).
- `counts`: `{ manualLeaves, matched, missing, extra, passed }`.

---

## 4. Configuration Reference ([`types.ts`](apps/api/src/module/evaluater/types.ts) & [`config.ts`](apps/api/src/module/evaluater/config.ts))

| Config Key | Type | Default in `CONFIG` | Meaning |
| :--- | :--- | :--- | :--- |
| `rules` | `Record<string, RuleName>` | `tables.experience[].start_date`, `tables.experience[].end_date`, `tables.education[].start_year`, `tables.education[].end_year` → `"date"` | Forces a specific scoring rule by `schemaPath` or bare key name, bypassing `inferRule()`. |
| `weights` | `Record<string, number>` | `full_name: 2`, `email: 2`, `phone: 2`, `tables.experience[].company: 2`, `tables.experience[].job_title: 2` | Multiplier for a leaf's importance in `score`, `recall`, `precision`, `bySection`, and `rowScore`. Unlisted fields default to `1`. |
| `ignorePaths` | `string[]` | `[]` | Schema paths (or prefixes) excluded completely from comparison and flattening. |
| `passThreshold` | `number` | `0.9` | Minimum leaf `score` (`0..1`) required to count as `"passed"` in `strict` and `counts.passed`. |
| `matchThreshold` | `number` | `0.6` | Minimum similarity (`0..1`) required by `greedyMatch` to pair items in a primitive array. |
| `rowMatchThreshold` | `number` | `0.3` | Minimum weighted row similarity (`0..1`) required by `greedyMatch` to pair rows in an array of objects. |
| `similarityFloor` | `number` | `0.5` | Cutoff for `string` and `text` rules; similarities below this value are treated as `0`. |
| `countEmptyTruth` | `boolean` | `true` | When `true`, if truth is `null` or `""` and provider is also empty, counts as a correct `match` leaf (`score: 1`) instead of being skipped. |
