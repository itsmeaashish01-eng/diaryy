#!/usr/bin/env node
/* ================================================
   STROKE LIBRARY — ingest.mjs
   Builds the library file the Library page searches.

     node stroke-rag/ingest.mjs <folder of .txt sources> [out.json]

   Each source is one UTF-8 text file. A first line "TITLE: …" names it
   (that is how the NotebookLM export writes them); otherwise the file
   name does. Output defaults to stroke-rag/private/library.json, which is
   gitignored: the guidelines are copyrighted and the folder may one day
   hold your own notes, so neither belongs in a repository.

   The chunking rules live in js/engine.js, shared with the page, so the
   ingester and the browser can never disagree about what a passage is.
   ================================================ */

import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const win = {};
runInContext(readFileSync(join(HERE, "js", "engine.js"), "utf8"), createContext({ window: win }), {
  filename: "stroke-rag/js/engine.js",
});
const E = win.SR.engine;

const [inDir, outArg] = process.argv.slice(2);
if (!inDir) {
  console.error("usage: node stroke-rag/ingest.mjs <folder of .txt sources> [out.json]");
  process.exit(2);
}
const outFile = resolve(outArg || join(HERE, "private", "library.json"));

/* "(3). Guidelines for the Management of … (2015).pdf" -> a name short
   enough to sit in a citation. */
function shortName(title) {
  return title
    .replace(/\.pdf$/i, "")
    .replace(/^\(\d+\)\.\s*/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
}

const files = readdirSync(inDir).filter((f) => f.endsWith(".txt")).sort();
const docs = [];
const chunks = [];

for (const file of files) {
  const raw = readFileSync(join(inDir, file), "utf8");
  const m = raw.match(/^TITLE:\s*(.+)$/m);
  const title = m ? m[1].trim() : basename(file, ".txt");
  const body = raw.replace(/^TITLE:.*\n(SOURCE:.*\n)?/, "");
  const { kind, year } = E.describe(title.replace(/_/g, " "), body);
  const src = docs.length;
  const parts = E.chunk(body);
  docs.push({
    title, short: shortName(title), file, kind, year,
    supersededBy: E.supersededBy(title),
    chars: body.length, passages: parts.length,
    recs: parts.filter((p) => p.kind === "rec").length,
  });
  for (const p of parts) {
    chunks.push({ id: chunks.length, src, ...p, topics: E.tag(`${p.section} ${p.text}`) });
  }
}

mkdirSync(dirname(outFile), { recursive: true });
const library = { version: 1, built: new Date().toISOString(), name: basename(resolve(inDir)), docs, chunks };
writeFileSync(outFile, JSON.stringify(library));

const recs = chunks.filter((c) => c.kind === "rec").length;
console.log(`${docs.length} sources, ${chunks.length} passages (${recs} graded recommendations) -> ${outFile}`);
for (const d of docs) {
  console.log(`  ${String(d.passages).padStart(5)} passages ${String(d.recs).padStart(4)} recs  ${d.kind.padEnd(9)} ${d.year || "    "}  ${d.short}`);
}
