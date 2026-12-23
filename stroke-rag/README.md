# Stroke Library

Search your own stroke sources by passage. Each guideline recommendation is
its own result, shown with its class of recommendation (COR) and level of
evidence (LOE) exactly as the guideline's table gives them, plus the source,
year and section to cite.

This is phase 1 of a personal stroke RAG. Phase 2 adds an **Ask** panel that
sends the top passages to Claude and gets back an answer whose every sentence
cites one of them. The search here is what decides which passages those are.

```bash
node stroke-rag/ingest.mjs <folder of .txt sources>   # builds stroke-rag/private/library.json
node stroke-rag/selftest.mjs                          # checks the grading rules
```

Then open `stroke-rag/index.html` and choose the library file, or serve the
folder (`python3 -m http.server` in `stroke-rag/`) and it is picked up from
`private/` on its own. Once loaded it stays in that browser (IndexedDB).

---

## Sources

One UTF-8 `.txt` file per source. A first line `TITLE: …` names it; the
NotebookLM export writes them that way. The text is NotebookLM's own
extraction, so there are no page numbers: citations give the guideline
section (`§4.6.2 Choice of Thrombolytic Agent`) instead.

Neither the sources nor the built library are committed. Both live in
`stroke-rag/private/`, which is gitignored, or anywhere else you point the
ingester at.

---

## How a source becomes passages

All rules, in `js/engine.js`, shared by the ingester and the page.

| Step | How |
|---|---|
| Cleaning | The "Downloaded from ahajournals.org" stamp, which the text layer breaks into fragments on every page, and bare page numbers are removed first. Left in, they cut recommendations in half |
| Recommendations, 2018 onward | A line like `2a B-NR` followed by a numbered sentence. The recommendation runs until the next row, the synopsis or the supportive text |
| Recommendations, before 2018 | A sentence followed by `(Class IIa; Level of Evidence B)`. Class I/IIa/IIb/III become COR 1/2a/2b/3. A half-sentence ("… and can be effective (Class IIa)") carries its first half with it |
| Sections | Numbered headings (`4.6.2. Choice of Thrombolytic Agent`). When a parent and child share a line, the child wins |
| Prose | About 1,100 characters, cut at a sentence end; slides with no full stops are cut at twice that |
| Reference lists | Marked as references (by density of "et al", "2021;52" and "doi:") and left out of search, since they match every query |
| Duplicates | The take-home box repeats the table; the first copy is kept |

Every passage also gets coarse topic tags (thrombolysis, thrombectomy, BP,
antiplatelets, anticoagulation, ICH, SAH, CVT, carotid…) by keyword, used
only as filters.

---

## How search ranks

BM25 over the passages, with bedside shorthand expanded to guideline words
(`tpa` → alteplase, `evt` → thrombectomy, `dapt` → dual antiplatelet,
`cvt` → cerebral venous thrombosis…). Then the order a clinician would apply:

- a passage covering every idea in the question beats one that repeats one
  word;
- guideline > AHA/ASA statement > trial > teaching material;
- a graded recommendation > prose, and COR 1 > 2a > 2b;
- newer > older;
- a **superseded** guideline (the 2015 ICH guideline, replaced in 2022) is
  ranked lower and labelled on every result and in every copied citation.
  Add the replacement with a line in `SUPERSEDED`.

What source a file is (guideline, trial, teaching) comes from its title,
except that any file with ten or more graded recommendations counts as a
guideline.

---

## Limits

- Words, not meaning. "Thrombolysis on a DOAC" finds passages that say
  anticoagulant and alteplase, not ones that only paraphrase it. Phase 2
  adds embeddings for that.
- Tables other than the recommendation tables come through as flattened
  text.
- It finds what your sources say. It does not check they are current beyond
  the `SUPERSEDED` list, and it does not make the decision.

---

## Files

| File | What it is |
|---|---|
| `js/engine.js` | Cleaning, chunking, grading, topics, BM25 and ranking. No DOM, so Node runs it |
| `js/store.js` | Keeps the library in IndexedDB |
| `js/app.js` | The page: Search, Sources, Library file |
| `ingest.mjs` | Builds `library.json` from a folder of `.txt` sources |
| `selftest.mjs` | Made-up guideline pages in both table styles; no real guideline text needed |
| `private/` | Gitignored: your sources and the built library |
