# Development direction

This version is an operational two-export workflow, not a claim to replace a database or spreadsheet. It deliberately avoids unsafe fuzzy identities and silent conflict resolution. Priorities are ordered by the pain they remove:

1. **Large jobs:** stream the parser and move indexing off the UI thread; disk-backed indices for larger datasets. Keep duplicate groups and row coverage intact. Gate: compare a million-row fixture against an independent database join and publish measured memory/latency by machine.
2. **Review efficiency:** individual source choices for changed fields, resumable partial decisions and their provenance shipped in 0.2.0. Duplicate groups still block merging. Future work: guided manual resolution for those groups and a separate export of excluded records; retain each original witness and add backward-compatibility fixtures.
3. **Repeated jobs:** named local recipe library, preview of schema drift, and a migration guide for older recipes/checkpoints. No cloud or background sending as a prerequisite.
4. **Interoperability:** optional XLSX reader, explicit date/locale decimal adapters, and incremental snapshots; no automatic lossy coercion. Add test cases for leading zeroes, time zones, merged cells and financial precision before enabling each adapter.

Issues with a minimal pair of non-sensitive sample CSVs, recipe, expected output and actual outcome are the most useful contributions. Do not upload proprietary data or real customer exports.
