# Why a reconciliation desk?

A recurring operations job: compare an authoritative catalog with a supplier count, settle the exceptions, then repeat the process on next week's files. Column names differ between systems, rows move, numeric exports change spelling and identical IDs can occur at multiple sites. A raw text diff and an unreviewed join both answer the wrong question.

## Workflow references

These official product guides document recurring professional workflows, not a forecast of adoption:

- [Microsoft Power Query: merge queries](https://learn.microsoft.com/en-us/power-query/merge-queries-overview) shows paired source selectors and explicitly ordered multi-column joins. Rowsettle makes the pairing a visible recipe, but will not select the identity without the operator.
- [Beyond Compare: Table Compare](https://www.scootersoftware.com/v5help/viewtable.html) documents comparison by corresponding columns rather than physical position and synchronized differences. Rowsettle replaces two full horizontal grids with a field-oriented inspector for one selected identity.
- [OpenRefine: transforming data](https://openrefine.org/docs/manual/transforming) separates temporary views from permanent edits. Rowsettle separates comparison rules from rules used when writing output, and keeps original inputs read-only.
- [VisiData: combining datasets](https://www.visidata.org/docs/join/) organizes joins around keyed sheets. Rowsettle similarly makes the key explicit while retaining every ambiguous member as evidence.

## Layout choice and revision

We considered (1) two synchronized full-width source grids with a change gutter and (2) an exception register followed by a before/after field inspection. The first is strong for scanning small, identically shaped sheets. Here schemas differ, filenames can be long and there may be 128 columns. We selected the register: problems stay visible without horizontal scrolling, changing the active record changes the inspector, and a two-field key reads as an identity rather than a row index.

The first screen used the same tall introduction after comparison as it used on an empty desk; the selected field delta and decision buttons fell below the viewport at ordinary desktop sizes. The final working layout compacts the masthead once a comparison exists, gives the source labels and delimiters a narrow working band, and removes the decorative worksheet number. The record register and field inspector share a compact grid in a cool gray-blue workspace with a navy command strip, consistent system sans and monospace identifiers. Column separators make the register feel like a workbench rather than an editorial page. Changed cells show the baseline in pale rose with strike-through and the incoming value in pale blue with stronger weight. Status words, labeled columns and decision text keep the distinction independent of color. On a phone, selection moves focus to the inspector, with an explicit return to the selected row.

No public badges, simulated progress, fabricated account activity, generic dashboard metric cards, network fonts or tracking. The inventory example is clearly identified as synthetic; its counts come from the same engine as uploaded files.

![The same review register at a narrow viewport](mobile.png)
