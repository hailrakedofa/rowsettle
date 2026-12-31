# Data contract

## Sources & identity

Only strict UTF-8 delimited text is accepted. The importer limits each source to 8 MiB, 40,000 records excluding the header, 128 columns and 1.2 million parsed cells including headers. Inputs are processed in memory. A blank record is a record, not a silently discarded line; if its width differs from the header it fails. A final line ending does not create another record. Record numbers count logical records (header = 1), not physical lines inside quoted cells. Unique nonblank header strings are required; recipe output names must contain neither NUL nor unpaired surrogate code units; header selection is case-sensitive.

A recipe maps input header names to ordered output headers and one or more identity fields. Output names, baseline mappings and incoming mappings must each be unique. Omitting a column excludes it from the comparison **and output**; this is a projection, not an automatic preservation of unrelated columns. If you need a column in the merged result, it must have a corresponding header on both sides. Values are strings, including empty strings. No fuzzy join or spreadsheet-style type inference.

```json
{"version":1,"fields":[
  {"name":"SKU","left":"SKU","right":"Item","key":true,"mode":"exact","output":"raw"},
  {"name":"Location","left":"Site","right":"Warehouse","key":true,"mode":"trim","output":"raw"},
  {"name":"Count","left":"Stock","right":"Available","key":false,"mode":"decimal","output":"normalized"}
]}
```

Supported modes: exact; trim; fold (trim, normalize NFC, Unicode lowercase, **not** full linguistic case folding); decimal (ASCII digits, optional sign and decimal point; no currency/group separator/exponent). Comparison is exact; no rounding or tolerance. A whitespace-only key is invalid even in exact mode. For non-key decimal fields an empty value is invalid rather than zero. Trim and fold never alter internal spaces. `output` defaults to `raw` when omitted. The order of key fields in the recipe defines the identity tuple.

## Decisions

Each unique tuple produces one entry. If a tuple has multiple rows on either side, the entire group conflicts; invalid decimal values make the whole unique group invalid. Missing/invalid keys remain separate invalid entries even if they look similar. Every source row belongs to one entry. Current ordering is first appearance in baseline, then incoming-only, followed by invalid-key rows. Within each entry the original order from each source is retained.

- **Changed:** keep baseline/use incoming for the entire mapped record, or choose a source separately for each differing field. Undecided fields block output. When starting with no decision, keys and equal-by-rule fields keep the baseline representation. When refining a whole-row decision, they keep that decision's source; the other differing fields start with that whole-row choice. A field inherits the recipe's write rule regardless of which source was chosen. Added/removed records cannot be split.
- **Added:** keep baseline omits; use incoming includes.
- **Removed:** keep baseline includes; use incoming omits.
- **Equal:** include baseline representation; per-column write rules can still transform it.
- **Invalid / conflict:** audit available, merged output prohibited.

A v1 decision checkpoint uses one character per entry (A = baseline, B = incoming, - = not decided/not applicable); it does not store row values or key strings. It fingerprints the deterministic mapped review (recipe, source headers/dialects/row counts, ordered evidence and statuses). It is not a signature or a hash of the original bytes; unreferenced source cell changes need not change it. It is a mistake guard, not authenticity proof or encryption. For reproducible jobs use identical recipe/source records and the same major format. Re-running with different source ordering generally requires a new review. Both included and excluded decisions remain visible in the audit.

**Field checkpoints (v2):** Only reviews that actually contain field decisions emit `rowsettle.decisions.v2`. A fourth action, `F`, consumes the next string in `fieldChoices`. Its first A/B gives the source of agreeing fields and keys. The other characters follow exactly that entry’s ordered `changes`: A, B or - for unfinished. For example, `AAB` keeps agreeing fields from baseline, the first differing field from baseline, and the second from incoming. The exact old review fingerprint and v1 parser remain supported. This is additive for readers: older releases reject v2, and jobs with only whole-row choices still emit v1. A malformed checkpoint is rejected as a whole. The export-time audit uses `rowsettle.review.v2` only for field jobs; each field records its output name, source and logical record number, or null when not chosen. The raw evidence stays unchanged. The browser shows up to four witnesses per side in its inspector; the JSON audit retains every mapped source record.

Reports and recipes use JSON. Merged CSV uses comma delimiters, doubled quotes when needed and CRLF record endings. Literal leading U+FEFF in a cell is quoted to distinguish it from a transport BOM. All supported delimiters are quoted inside fields so the auto detector observes only structural separators. Spreadsheet-safe output rejects header collisions before emitting an invalid file. Only raw or explicitly selected normalized strings are emitted; a report never masquerades as merged data. The optional spreadsheet guard may prefix strings and header names; JSON evidence remains untouched.
