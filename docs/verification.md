# Release verification · 0.1.1

Verified on Linux with Node 24.24.0 and actual Chromium 158.0.8127.0, using the single downloadable HTML over `file://` with network disabled.

- **35 passing Node test groups**: strict parser/limits and malformed input; a fixture-based workflow; precision beyond Number.MAX_SAFE_INTEGER; compound keys and collisions; missing/duplicate keys; projection and explicit output normalization; raw string retention; guard behavior; immutable inputs; repeatable package build; concrete CLI exit codes and fail-closed file handling.
- The property groups include **300 randomized joins**, each compared with an independent dictionary construction, plus **600 seeded round trips** over CSV, TSV and semicolon delimiters with quotes, newlines and Unicode.
- **17 end-to-end browser acceptance groups**: keyboard starting from home; filtering/clear/undo; multi-page bulk scope; manual and imported recipes; actual source upload / output download; closing, reopening and restoring decisions; changed source rejection; explicit normalized output; delimiter overrides; real errors and recovery; long identities; source replacement cancellation; out-of-order async reads. A browser-created checkpoint reproduced the browser's saved merged CSV **byte-for-byte** when passed to the separate CLI process.
- Compared layouts at 320, 390, 768, 1024 and 1440 CSS pixels with no document-level horizontal overflow. The mobile inspector/return controls navigate focus. Screenshot inspection informed the compact working state.
- No HTTP requests or JavaScript exceptions during the offline browser acceptance sequence.

The acceptance suite caught a subtle issue: editing the field map after the first comparison changed stale controls, not the next exported recipe. The scenario failed before the fix and passed after it. Another negative case caught delimiter detection selecting a different dialect after exceeding the column limit; detection now determines the delimiter before applying strict parse limits.

A separate deterministic full-limit workload (40,000 records × 2 files, four columns, reverse order) matched all 40,000 identities, found the expected 1,082 changed and 38,918 equal, and resolved all 40,000 outputs. One Linux Node 24 run on this cloud computer took 550 ms to parse both files and 1,580 ms to reconcile, with process peak RSS 224 MiB. These figures are not a promise for a phone, browser, or different data. Reproduce with `node tools/benchmark.cjs`.

The independent 0.1.0 review also found two export defects: an imported recipe could use NUL in an output header, and an unquoted literal U+FEFF in the first header could be read as the file BOM. The 0.1.1 patch rejects NUL and unpaired Unicode surrogates in output names, quotes BOM-leading cells, quotes all recognized delimiter characters, and prevents spreadsheet escaping from collapsing distinct headers. Four new engine tests failed on 0.1.0 and passed on 0.1.1; two new real-CLI tests exercise failed output creation and export/reimport. Three real-browser groups check invalid recipe import without stale-state mutation, BOM-distinct output header round-trip, and clear local export errors with exact-mode recovery. The refreshed navy/gray workbench was also inspected at both desktop and mobile widths, with text status and semantic row/column headers independent of color.

## Reproduce

```sh
node --test tests/*.test.cjs
node tools/build.cjs
python tests/browser_e2e.py
```

The optional UI suite requires Playwright for Python and a compatible Chromium. Set `CHROMIUM_PATH` to an existing binary if not using Playwright's default. The test creates temporary outputs and loads only the bundled synthetic fixtures. Give the script a dedicated output folder if you want its PNG screenshots and captured downloads. The shipped UI and CLI have **no dependency** on the browser test harness.

## Not verified

No native Windows/macOS run, Firefox or Safari compatibility certification, mobile hardware test, formal accessibility audit, locale-dependent spreadsheet import certification or third-party penetration testing. Only the stated bounded in-memory workload is supported. Modern browsers with Web Crypto are required for portable decision checkpoints; if unavailable the core review and audit export still work. No cloud accounts or external datasets were involved.
