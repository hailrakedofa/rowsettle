# Rowsettle

**Know which rows changed between two exports, even when the columns moved or the headers changed.** Map the fields once, compare by stable keys, and choose a whole row or the individual values that belong in the final CSV. Export the decisions alongside the result. Everything runs on your device.

Open **[Rowsettle.html](Rowsettle.html)** from the extracted folder in your browser. No account, package install, server or internet connection is required. On GitHub, download the HTML file first; a source preview is not the running application.

![The stocktake register. Price keeps the catalog's 9.90; Units uses the warehouse count, written as 39.](docs/fields-desktop.png)

## When neither whole row is right

Open **Try a field-by-field stocktake** on the start screen. For R-017 in Leeds, the catalog still owns the price; the warehouse owns the physical count. Under **Price**, choose **Use A** for `9.90`. Under **Units**, choose **Use B** for `0039.00`. The recipe writes that count as `39`. The matched SKU and item name keep their catalog spelling. You can replay the same example from [catalog.csv](examples/catalog.csv), [count-sheet.csv](examples/count-sheet.csv) and [stocktake.recipe.json](examples/stocktake.recipe.json).

Use **Show → Unfinished decisions** to return to unfinished records. If you save after choosing only the price, restoring the checkpoint keeps that choice without guessing the count. Bulk decisions skip a partly reviewed row. Export stays blocked until every differing field has a source. **Undo** restores the previous whole-row or field decision. Hiding the controls keeps your selected sources visible. A true empty cell and literal text such as `(empty)` are distinguished in the inspector and preview.

## A two-minute reconciliation

1. Open **Load inventory example**. The stock register uses `SKU` and `Depot`; the warehouse count uses `Item` and `Warehouse`. The two fields together identify a record.
2. Select **A-104 / Bristol**. The count changed from 42 to 39. Choose **Use incoming** or **Keep baseline**. Another row, A-109, has 180 versus 180.0; with decimal comparison enabled these agree.
3. Open **Decisions & export**. Search or filter before applying bulk decisions. Bulk actions affect undecided records in the full filtered result, not just the current page. Undo reverses the last action as a batch.
4. Open **Preview output rows**. When every difference has a decision and there are no invalid/duplicate identities, export the merged CSV. Save the audit separately to retain the raw evidence.
5. In **Field map & identity**, save the recipe for next week's files. If you need to pause mid-review, use **Save decisions**; reopen the same two exports and recipe before restoring it.

For your own data, load a baseline and incoming file. Exact header names are suggested as mappings, **not** as keys. Pair other headers manually; an account number, transaction ID or compound part-and-site identifier is usually more useful than a row number. The key must be unique on each side. The desk does not invent matches for ambiguous keys.

## What it does

- Strict UTF-8 CSV / TSV / semicolon parsing, quoted separators, embedded newlines, escaped quotes, optional BOM. Auto-detection looks at the header; either delimiter can be overridden.
- Compound keys and renamed/reordered schemas. Per-field rules: exact text, trim exterior whitespace, trim + lowercase (Unicode NFC), or exact base-ten decimal comparison without floating-point rounding.
- Separate comparison and write rules. Compare decimals as numbers but preserve the original spelling, or apply the rule on output. Text identifiers keep leading zeroes unless you explicitly choose decimal normalization.
- Full outer comparison with evidence for changes, additions, removals, matches, duplicate identities and validation errors. The audit contains source record numbers and **raw mapped values**.
- Explicit whole-row, field-by-field or filter-scoped decisions, 30 undo groups, output preview and safe re-entry. Saved decisions are bound to the comparison, not blindly reapplied to next week's file.
- A reproducible CLI uses the same parser and comparison engine as the browser. No runtime dependencies beyond Node for the CLI; the desk needs no Node.
- Original inputs are read-only. If a record is duplicated or an identity is missing, fix the source data and recompare. Rowsettle does not guess which duplicate is authoritative.

## CLI

Requires Node 20+. From the project directory (no `npm install`):

```sh
node src/cli.cjs compare examples/stock-register.csv examples/warehouse-count.csv --recipe examples/stock.recipe.json --report review.json --check
node src/cli.cjs merge examples/stock-register.csv examples/warehouse-count.csv --recipe examples/stock.recipe.json --decisions examples/accept-incoming.decisions.json --out merged.csv --sheet-safe
node src/cli.cjs propose left.csv right.csv --out mapping.json
```

The example comparison prints `changed: 3 | added: 1 | removed: 1 | conflict: 0 | invalid: 0 | equal: 3`. With `--check`, this intentionally exits **1**. Exit **0** means equal, **3** means conflicts or invalid identities/values and **2** means the operation could not be performed. Without `--check`, a completed comparison exits 0 even if it contains differences. The sample checkpoint uses the incoming side for all five differences; the result matches `examples/expected-merged.csv`.

For ambiguous headers add `--left-delim comma` or `--right-delim semicolon` to any command. Valid choices: auto, comma, semicolon, tab. All output paths must be new files. See [data contract and limits](docs/data-contract.md).

## Privacy and safe handling

No analytics, network calls, third-party fonts, remote scripts, uploads or persistent browser storage. The standalone document has a restrictive content policy and bundles all code/styles. Local downloads can contain sensitive data: audit reports retain mapped values from both sides; decision checkpoints contain the previous ordered decision vector (v1), or a compact set of field choices (v2), and a comparison fingerprint rather than your cell values. Use this version of the desk or CLI for v2 checkpoints. A recipe contains schema names but not input rows. Never share these files without reviewing them.

Spreadsheet-safe CSV (default **on** in the desk, opt-in via `--sheet-safe` in the CLI) prefixes certain potentially formula-like cells with an apostrophe; this **changes the exported string**, including negative-looking numbers. Use exact CSV for non-spreadsheet pipelines that need unmodified output. If guarding a header would create duplicate names, the export explicitly blocks and explains the conflict. Rename the fields or use exact CSV only when importing into a non-spreadsheet pipeline. No CSV escaping scheme guarantees identical behavior in every spreadsheet importer.

## Development

```sh
node --test tests/*.test.cjs
node tools/build.cjs
node tools/fixtures.cjs
```

`src/engine.js` is the shared pure reconciliation core; `src/desk.js` is the browser controller. Edit `index.html`, `src/desk.css` and the source scripts, then rebuild the single-file artifact. The optional Playwright acceptance suite uses real file selection, downloads and a CLI replay. See [QA notes](docs/verification.md), [design rationale](docs/design.md) and [roadmap](docs/roadmap.md).

MIT licensed. Not affiliated with any product cited in the design notes.
