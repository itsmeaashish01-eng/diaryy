#!/usr/bin/env node
/* ================================================
   STROKE LIBRARY — selftest.mjs
   The parts that can be checked without a browser.

     node stroke-rag/selftest.mjs

   What is protected here is the grading. A recommendation filed under the
   wrong class, or a superseded guideline that looks current, reads as
   right and is wrong — so those are pinned down with small made-up
   guideline pages in both table styles. No real guideline text is used,
   so the test needs none of the (private, copyrighted) sources.
   ================================================ */

import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const win = {};
runInContext(readFileSync(join(HERE, "js", "engine.js"), "utf8"), createContext({ window: win }), {
  filename: "stroke-rag/js/engine.js",
});
const E = win.SR.engine;

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed++;
  else failures.push(detail ? `${name} — ${detail}` : name);
}

/* ---- a 2018-onward table, with journal furniture in the middle ---- */
const NEW_STYLE = [
  "4.6. Intravenous Thrombolytics 4.6.2. Choice of Thrombolytic Agent",
  "COR LOE Recommendations",
  "1 A",
  "1. In adult patients with AIS eligible for IVT, tenecteplase at a dose of 0.25 mg/kg or alteplase",
  "D ow",
  "nloaded from http://ahajournals.org by on M",
  "ay 26, 2026",
  "at 0.9 mg/kg is recommended.12,13",
  "3: No Benefit B-R",
  "2. Tenecteplase at a dose of 0.4 mg/kg is not recommended over 0.25 mg/kg.",
  "Synopsis Tenecteplase is given as a single bolus, which is simpler than an infusion.",
].join("\n");

const a = E.chunk(NEW_STYLE);
const recs = a.filter((c) => c.kind === "rec");
check("new style: two recommendations", recs.length === 2, `got ${recs.length}`);
check("new style: class and level", recs[0] && recs[0].cor === "1" && recs[0].loe === "A");
check("new style: class 3 kept with its words", recs[1] && recs[1].cor === "3: No Benefit" && recs[1].loe === "B-R");
check("new style: text runs over the watermark",
  recs[0] && /alteplase at 0\.9 mg\/kg is recommended\.$/.test(recs[0].text), recs[0] && recs[0].text);
check("new style: watermark gone", !a.some((c) => /ahajournals|D ow/.test(c.text)));
check("new style: child heading wins", recs[0] && recs[0].section === "4.6.2 Choice of Thrombolytic Agent", recs[0] && recs[0].section);
check("new style: synopsis is prose", a.some((c) => c.kind === "text" && /single bolus/.test(c.text)));

const inline = E.chunk("Some prose about BP after endovascular thrombectomy 2a B-NR 9. In patients who undergo EVT, it is reasonable to maintain BP at or below 180/105 mm Hg.").filter((c) => c.kind === "rec");
check("new style: a row run into the line before", inline.length === 1 && inline[0].cor === "2a" && inline[0].loe === "B-NR", JSON.stringify(inline));

/* ---- a pre-2018 guideline, recommendations in brackets ---- */
const OLD_STYLE = [
  "Blood Pressure Recommendations",
  "1. For ICH patients presenting with SBP between 150 and 220 mm Hg, acute lowering of SBP to 140 mm Hg is safe (Class I; Level of Evidence A) and can be effective for improving functional outcome (Class IIa; Level of Evidence B). (Revised from the previous guideline)",
  "2. Aspirin monotherapy can probably be restarted in the days after ICH (Class IIa; Level of Evidence B).",
].join("\n");
const b = E.chunk(OLD_STYLE).filter((c) => c.kind === "rec");
check("old style: three graded statements", b.length === 3, `got ${b.length}`);
check("old style: Class I -> COR 1", b[0] && b[0].cor === "1" && b[0].loe === "A");
check("old style: a half-sentence carries its first half",
  b[1] && b[1].cor === "2a" && /^For ICH patients/.test(b[1].text) && /functional outcome$/.test(b[1].text), b[1] && b[1].text);
check("old style: bracket leftovers stripped", b[2] && /^Aspirin monotherapy/.test(b[2].text), b[2] && b[2].text);

/* ---- what kind of source ---- */
const d1 = E.describe("prabhakaran-et-al-2026-guideline-for-the-early-management.pdf", "");
check("describe: guideline and year", d1.kind === "guideline" && d1.year === 2026, JSON.stringify(d1));
check("describe: a handout is teaching", E.describe("2026 04 C42 Goldstein Handout AAN", "").kind === "teaching");
check("describe: a trial", E.describe("Ticagrelor and Aspirin or Aspirin Alone in Acute Ischemic Stroke or TIA (July 2020).pdf", "").kind === "trial");
check("describe: a table makes a guideline", E.describe("AHA STrroke TIA 2021.pdf", "1 A\n1. x\n".repeat(12)).kind === "guideline");
check("superseded: 2015 ICH", Boolean(E.supersededBy("(3). Guidelines for the Management of Spontaneous Intracerebral Hemorrhage (2015).pdf")));
check("superseded: 2026 AIS is current", !E.supersededBy("2026 Guideline for the Early Management of Patients With Acute Ischemic Stroke"));

/* ---- reference lists are not answers ---- */
check("refs: detected", E.isRefs("12. Smith J, et al. Stroke. 2021;52:1-9. 13. Lee K, et al. Lancet. 2019;3:4. 14. Wu X, et al. JAMA. 2020;8:9."));
check("refs: prose is not refs", !E.isRefs("In patients with AIS, tenecteplase is recommended within 4.5 hours of last known well."));

/* ---- search ---- */
const lib = {
  docs: [
    { title: "2026 AIS guideline", short: "2026 AIS guideline", kind: "guideline", year: 2026, supersededBy: null },
    { title: "Resident handbook", short: "Resident handbook", kind: "teaching", year: 2019, supersededBy: null },
    { title: "ICH 2015", short: "ICH 2015", kind: "guideline", year: 2015, supersededBy: "2022 ICH guideline" },
  ],
  chunks: [
    { id: 0, src: 1, kind: "text", section: "", text: "Alteplase dose is 0.9 mg/kg, alteplase max 90 mg, alteplase bolus 10%.", topics: ["ivt"] },
    { id: 1, src: 0, kind: "rec", cor: "1", loe: "A", section: "4.6.2 Choice of Thrombolytic Agent", text: "Alteplase at a dose of 0.9 mg/kg is recommended for eligible patients.", topics: ["ivt"] },
    { id: 2, src: 2, kind: "rec", cor: "2a", loe: "B", section: "", text: "Aspirin can be restarted after intracerebral hemorrhage.", topics: ["ich", "antiplatelet"] },
    { id: 3, src: 0, kind: "refs", section: "", text: "1. Smith J, et al. Alteplase. Stroke. 2021;52:1.", topics: ["ivt"] },
  ],
};
const idx = E.buildIndex(lib);
const r1 = E.search(idx, "tpa dose");
check("search: tpa means alteplase", r1.terms.includes("alteplase"));
check("search: the graded guideline beats the handbook", r1.hits[0] && r1.hits[0].chunk.id === 1, r1.hits.map((h) => h.chunk.id).join(","));
check("search: reference lists left out", !r1.hits.some((h) => h.chunk.kind === "refs"));
check("search: recommendations-only filter", E.search(idx, "alteplase", { recsOnly: true }).hits.every((h) => h.chunk.kind === "rec"));
check("search: topic filter", E.search(idx, "restarted", { topics: ["ivt"] }).hits.length === 0);
const cite = E.cite(lib.chunks[2], lib.docs[2]);
check("cite: carries the class and the warning", /COR 2a, LOE B/.test(cite) && /superseded/.test(cite), cite);
check("marks: ranges on the words", E.marks("Alteplase is given", ["alteplase"]).length === 1);

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log("  ✗ " + f);
process.exit(failures.length ? 1 : 0);
