/* ================================================
   STROKE LIBRARY — engine.js
   Turning your stroke sources into passages, and finding the right ones.

     clean()      strip journal watermarks and page furniture
     chunk()      one source -> passages; a guideline recommendation is
                  always its own passage, with its COR and LOE
     describe()   what kind of source it is, and its year
     tag()        which clinical topics a passage is about
     buildIndex() BM25 over every passage
     search()     ranked passages for a question

   All rules, no model, no network. A recommendation's class and level of
   evidence are read off the guideline's own table here, so nothing
   downstream (Claude included) ever has to guess them.

   Nothing touches the document when the file loads, so the ingester and
   the selftest run it in Node with a bare `window`.
   ================================================ */
window.SR = window.SR || {};

(function (SR) {
  "use strict";

  const squash = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();

  /* ---- cleaning -----------------------------------------------------
     PDFs from ahajournals.org carry a vertical "Downloaded from …" stamp
     that the text layer breaks into fragments on every page. Left in,
     they split recommendations in half and pollute every search. */
  const FURNITURE = [
    /^D\s?ow\s*$/,
    /^n?loaded from https?:\/\/\S+ by .*$/i,
    /^(M\s*)?a?y?\s*\d{1,2},\s*\d{4}\s*$/,
    /^CLINICAL STATEM\s?ENTS\s*$/,
    /^AND GUIDELINES\s*$/,
    /^Downloaded from .*$/i,
    /^\s*e?\d{1,4}\s*$/,                 // bare page numbers
    /^Stroke\. \d{4};\d+:.*$/,           // running footers
  ];

  function clean(text) {
    return String(text || "")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .filter((line) => !FURNITURE.some((re) => re.test(line.trim())))
      .join("\n");
  }

  /* ---- what kind of source -------------------------------------------
     First match wins, so a "guideline" handout from a conference is still
     teaching material, and a trial reported in a guideline-sized PDF is a
     trial. Rank order is used by search: guidance before evidence before
     teaching. */
  const KINDS = [
    { id: "teaching", label: "Teaching", rank: 0.85,
      re: /(resident|handbook|packet|lecture|handout|\bslides\b|orientation|\bconti\b|\bAAN\b|controversies)/i },
    { id: "quality", label: "Quality measures", rank: 1.0, re: /\bquality measures\b/i },
    { id: "guideline", label: "Guideline", rank: 1.2, re: /\bguideline/i },
    { id: "statement", label: "AHA/ASA statement", rank: 1.1,
      re: /\b(scienti.{0,3}c statement|AHA|ASA)\b/i },
    { id: "trial", label: "Trial", rank: 1.0,
      re: /\b(trial|randomi[sz]ed|versus|vs\.?|or aspirin alone|ACAS|dual antiplatelet treatment)\b/i },
    { id: "study", label: "Study or review", rank: 0.95, re: /./ },
  ];
  const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k]));

  function describe(title, text) {
    const t = String(title || "");
    let kind = KINDS.find((k) => k.re.test(t)).id;
    // A long AHA PDF with a recommendation table is a guideline whatever
    // its file was called ("AHA STrroke TIA 2021.pdf").
    if ((kind === "statement" || kind === "study") && countRecs(text) >= 10) kind = "guideline";
    const years = t.match(/\b(19[89]\d|20[0-4]\d)\b/g);
    return { kind, year: years ? Number(years[years.length - 1]) : null };
  }

  /* ---- sources that a newer one replaces ------------------------------
     Kept, not hidden: an old recommendation is still worth reading, but it
     must never look current. */
  const SUPERSEDED = [
    { re: /intracerebral hemorrhage.*2015/i, by: "2022 AHA/ASA guideline for spontaneous ICH" },
  ];
  function supersededBy(title) {
    const hit = SUPERSEDED.find((s) => s.re.test(title || ""));
    return hit ? hit.by : null;
  }

  /* ---- topics ----------------------------------------------------------
     Used to filter before searching. Deliberately coarse: a passage can
     carry several, and a missed tag only means it is found by words
     instead. */
  const TOPICS = [
    { id: "ivt", label: "Thrombolysis", re: /\b(thromboly|alteplase|tenecteplase|IVT|rt-?PA|tPA|TNK)/i },
    { id: "evt", label: "Thrombectomy", re: /\b(thrombectomy|EVT|endovascular|large vessel occlusion|LVO|ASPECTS)/i },
    { id: "imaging", label: "Imaging", re: /\b(CTA|CT angiograph|perfusion|CTP|MRI|DWI|FLAIR|penumbra|core infarct)/i },
    { id: "bp", label: "Blood pressure", re: /\b(blood pressure|BP|hypertensi|antihypertensive|systolic)/i },
    { id: "antiplatelet", label: "Antiplatelets", re: /\b(antiplatelet|aspirin|clopidogrel|ticagrelor|DAPT|dual antiplatelet|cilostazol)/i },
    { id: "anticoag", label: "Anticoagulation", re: /\b(anticoagula|warfarin|DOAC|apixaban|rivaroxaban|dabigatran|edoxaban|heparin|atrial fibrillation|AF\b)/i },
    { id: "ich", label: "ICH", re: /\b(intracerebral hemorrhage|ICH\b|hematoma|reversal|andexanet|prothrombin complex)/i },
    { id: "sah", label: "SAH", re: /\b(subarachnoid|aneurysm|aSAH|vasospasm|nimodipine|DCI\b)/i },
    { id: "cvt", label: "Venous thrombosis", re: /\b(venous sinus|cerebral venous|CVT|CVST)/i },
    { id: "carotid", label: "Carotid", re: /\b(carotid|endarterectomy|CEA\b|stenting|CAS\b)/i },
    { id: "prevention", label: "Secondary prevention", re: /\b(secondary prevention|statin|LDL|lipid|diabetes|HbA1c|smoking|PFO|patent foramen)/i },
    { id: "tia", label: "TIA", re: /\b(TIA|transient ischemic attack|ABCD)/i },
    { id: "rehab", label: "Rehab", re: /\b(rehabilitation|motor recovery|dysphagia|physical therapy|aphasia)/i },
    { id: "systems", label: "Prehospital and systems", re: /\b(EMS|prehospital|mobile stroke unit|telestroke|door-to-needle)/i },
  ];
  function tag(text) {
    return TOPICS.filter((t) => t.re.test(text)).map((t) => t.id);
  }

  /* ---- recommendations --------------------------------------------------
     Two table styles appear in AHA/ASA guidelines:

       2018 onward   "COR LOE Recommendations", then for each row a line
                     "2a B-NR" and the numbered text on the next line.
       before 2018   the class and level follow the sentence in brackets:
                     "… is recommended (Class I; Level of Evidence B)."  */
  const COR_LINE = /^(1|2a|2b|3:\s?No Benefit|3:\s?Harm|3)\s+(A|B-R|B-NR|C-LD|C-EO)\s*$/;
  const OLD_STYLE = /\((?:[^()]*?;\s*)?Class (I{1,3}a?b?|IIa|IIb|III)\s*[;,]\s*Level of Evidence ([ABC])[^)]*\)/g;
  const STOP = /^(COR LOE|Synopsis|Recommendation-Specific|Recommendations? for|Knowledge Gaps|Table \d|Figure \d|\d+(\.\d+)+\.?\s)/;

  function countRecs(text) {
    const lines = String(text || "").split("\n");
    let n = lines.filter((l) => COR_LINE.test(l.trim())).length;
    n += (String(text || "").match(OLD_STYLE) || []).length;
    return n;
  }

  const OLD_COR = { I: "1", IIa: "2a", IIb: "2b", III: "3" };

  /* A numbered heading such as "4.6.1. Thrombolysis Decision-Making".
     Text often runs on after it on the same line, so the heading is cut
     at the first sign of body text. */
  const HEADING = /^(\d{1,2}(?:\.\d{1,2}){1,3})\.?\s+([A-Z][^\n]{2,200})$/;
  function headingOf(line) {
    const m = line.match(HEADING);
    if (!m) return null;
    let num = m[1], rest = m[2];
    // "5.4. Cardioembolism 5.4.1. Atrial Fibrillation": a parent and its
    // first child share a line, and the passage belongs to the child.
    const inner = rest.match(/^[^0-9]{2,60}?\s(\d{1,2}(?:\.\d{1,2}){1,3})\.?\s+([A-Z].*)$/);
    if (inner && inner[1].startsWith(num + ".")) { num = inner[1]; rest = inner[2]; }
    let title = rest.split(/\s(?:COR\b|Recommendations? for|Synopsis|In patients|\d+\.\s)/)[0];
    title = title.replace(/[ .]+$/, "");
    if (title.length > 90 || /\.\s\S/.test(title) || /\. \. \./.test(rest)) return null;
    return `${num} ${title}`;
  }

  /* A reference list reads like the text it cites ("Blood pressure
     targets after thrombectomy. Stroke. 2021;52:…") and so matches every
     search. It is kept, marked, and ranked well below what it supports. */
  function isRefs(body) {
    const n = (body.match(/\bet al\b|\b(19|20)\d\d;\s?\d+|\bdoi:/gi) || []).length;
    return n * 1000 / Math.max(body.length, 1) >= 3;
  }

  /* ---- chunking ---------------------------------------------------------- */
  const TARGET = 1100;   // characters of prose per passage
  const MIN = 200;

  // A table row the text layer ran into the line before it:
  // "After endovascular thrombectomy 2a B-NR 9. In patients who…".
  const INLINE_COR = /\s(1|2a|2b|3:\s?No Benefit|3:\s?Harm)\s+(A|B-R|B-NR|C-LD|C-EO)\s+(\d{1,2}\.\s)/g;

  function chunk(text) {
    const lines = clean(text).replace(INLINE_COR, "\n$1 $2\n$3").split("\n");
    const out = [];
    let section = "";
    let buf = [];
    let bufLen = 0;

    const flush = () => {
      const body = squash(buf.join(" "));
      buf = []; bufLen = 0;
      if (body.length < 40) return;
      // Pre-2018 guidelines: pull each bracketed recommendation out as its
      // own passage, taking the sentences before it back to the previous one.
      let last = 0, m;
      OLD_STYLE.lastIndex = 0;
      while ((m = OLD_STYLE.exec(body))) {
        // The recommendation is the sentences just before the bracket, back
        // to the previous one; a long run is cut at a sentence start.
        let recText = squash(body.slice(last, m.index));
        if (recText.length > 900) {
          const cut = recText.indexOf(". ", recText.length - 900);
          recText = cut > 0 ? recText.slice(cut + 2) : recText.slice(-900);
        }
        // Drop what the previous bracket left behind ("). (Revised from the
        // previous guideline)") and any "…: Recommendations 1." lead-in.
        const lead = recText.lastIndexOf("Recommendations ");
        if (lead >= 0 && /^Recommendations \d+\.\s/.test(recText.slice(lead))) recText = recText.slice(lead + 16);
        recText = recText
          .replace(/^[.;,\s]*(\((New|Revised|Unchanged)[^)]*\)[.\s]*)*/i, "")
          .replace(/^\d+\.\s*/, "");
        const prev = out[out.length - 1];
        if (/^[a-z]/.test(recText) && prev && prev.kind === "rec") {
          // "… is safe (Class I) and can be effective (Class IIa)": the second
          // half means nothing alone, so it carries the first half with it.
          recText = `${prev.text} … ${recText}`;
        }
        if (recText.length > 30) {
          out.push({ kind: "rec", section, cor: OLD_COR[m[1]] || m[1], loe: m[2], text: recText });
        }
        last = m.index + m[0].length;
      }
      if (last === 0) out.push({ kind: isRefs(body) ? "refs" : "text", section, text: body });
      else {
        const rest = squash(body.slice(last));
        if (rest.length >= MIN) out.push({ kind: "text", section, text: rest });
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const h = headingOf(line);
      if (h) { flush(); section = h; }

      const cor = line.match(COR_LINE);
      if (cor && /^\d+\.\s/.test((lines[i + 1] || "").trim())) {
        flush();
        const parts = [lines[i + 1].trim().replace(/^\d+\.\s*/, "")];
        let j = i + 2;
        while (j < lines.length) {
          const next = lines[j].trim();
          if (!next) { j++; continue; }
          if (COR_LINE.test(next) || STOP.test(next) || /^\d+\.\s/.test(next)) break;
          parts.push(next);
          j++;
        }
        out.push({
          kind: "rec", section,
          cor: cor[1].replace(/:\s?/, ": "), loe: cor[2],
          text: squash(parts.join(" ")).replace(/(\D)\d{1,3}(?:[–,-]\d{1,3})*$/, "$1"),
        });
        i = j - 1;
        continue;
      }

      buf.push(line);
      bufLen += line.length;
      // Slides and handouts rarely end a line with a full stop, so past
      // twice the target a passage is cut wherever it is.
      if ((bufLen >= TARGET && /[.:;]$/.test(line)) || bufLen >= 2 * TARGET) flush();
    }
    flush();

    // The same recommendation is often printed twice (a "top take-home"
    // box and the table). Keep the first.
    const seen = new Set();
    return out.filter((c) => {
      const key = c.text.toLowerCase().slice(0, 160);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  /* ---- search ---------------------------------------------------------- */
  const STOPWORDS = new Set(("a an and are as at be by for from has have in is it its of on or " +
    "should that the this to was were with which who may can than these those patients patient " +
    "after before into not no be been being").split(" "));

  // Bedside shorthand -> the words the guidelines use.
  const SYNONYMS = {
    tpa: ["alteplase"], rtpa: ["alteplase"], tnk: ["tenecteplase"], tnkase: ["tenecteplase"],
    ivt: ["thrombolysis", "intravenous"], lytics: ["thrombolysis"], lysis: ["thrombolysis"],
    evt: ["thrombectomy", "endovascular"], mt: ["thrombectomy"], lvo: ["large", "vessel", "occlusion"],
    ich: ["intracerebral", "hemorrhage"], sah: ["subarachnoid", "hemorrhage"],
    cvt: ["cerebral", "venous", "thrombosis"], cvst: ["venous", "sinus", "thrombosis"],
    dapt: ["dual", "antiplatelet"], doac: ["anticoagulant", "apixaban", "rivaroxaban"],
    noac: ["anticoagulant"], af: ["atrial", "fibrillation"], afib: ["atrial", "fibrillation"],
    bp: ["blood", "pressure"], sbp: ["systolic", "blood", "pressure"],
    tia: ["transient", "ischemic", "attack"], ais: ["acute", "ischemic", "stroke"],
    cea: ["endarterectomy"], cas: ["carotid", "stenting"], pfo: ["patent", "foramen", "ovale"],
    nihss: ["nihss"], ldl: ["ldl", "cholesterol"], hemorrhagic: ["hemorrhage"],
    bleed: ["hemorrhage"], bleeding: ["hemorrhage"],
  };

  // Light stemming: enough that "thrombolytics" finds "thrombolysis"-adjacent
  // text without a dictionary.
  function stem(w) {
    if (w.length <= 4 || /\d/.test(w)) return w;
    return w
      .replace(/(ies)$/, "y")
      .replace(/(ations?|ing|ed|ly|es|s)$/, "")
      .replace(/(lytic|lysis)$/, "ly");
  }

  function tokenize(text) {
    return String(text || "")
      // The text layer sometimes drops spaces ("maintainBPatalevel≤180/105");
      // case and digit changes are the only seams left to split on.
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/([A-Za-z])(\d)|(\d)([A-Za-z])/g, (m, a, b, c, d) => (a ? `${a} ${b}` : `${c} ${d}`))
      .toLowerCase()
      .replace(/[‐-―−]/g, "-")
      .replace(/[^a-z0-9-]+/g, " ")
      .split(/\s+|-(?=[a-z])/)
      .map((w) => w.replace(/^-+|-+$/g, ""))
      .filter((w) => w.length > 1 && !STOPWORDS.has(w))
      .map(stem);
  }

  /* One group per word of the question: "tpa on doac" is two ideas, not
     the five terms they expand to, and a passage that covers both ideas
     should beat one that says "apixaban" three times. */
  function expandGroups(query) {
    const raw = String(query || "").toLowerCase().replace(/[^a-z0-9- ]+/g, " ").split(/\s+/).filter(Boolean);
    const groups = [];
    for (const w of raw) {
      const g = [...(SYNONYMS[w] || []).map(stem), ...tokenize(w)];
      if (g.length) groups.push([...new Set(g)]);
    }
    return groups;
  }
  const expand = (query) => [...new Set(expandGroups(query).flat())];

  function buildIndex(library) {
    const postings = new Map();
    const lengths = [];
    library.chunks.forEach((c, i) => {
      const toks = tokenize(`${c.section} ${c.text}`);
      lengths.push(toks.length);
      const tf = new Map();
      for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
      for (const [t, n] of tf) {
        if (!postings.has(t)) postings.set(t, []);
        postings.get(t).push([i, n]);
      }
    });
    const avg = lengths.reduce((a, b) => a + b, 0) / Math.max(lengths.length, 1);
    return { library, postings, lengths, avg, n: lengths.length };
  }

  const COR_BOOST = { "1": 1.15, "2a": 1.08, "2b": 1.0, "3: No Benefit": 1.0, "3: Harm": 1.05, "3": 1.0 };

  /* BM25, then the ordering a clinician would apply anyway: guidance over
     teaching, newer over older, a stronger class over a weaker one, and a
     superseded guideline last among equals. */
  function search(index, query, opts) {
    const o = Object.assign({ limit: 20, topics: [], recsOnly: false, sources: null, withRefs: false }, opts || {});
    const groups = expandGroups(query);
    const terms = [...new Set(groups.flat())];
    if (!terms.length) return { terms, hits: [] };
    const groupsOf = new Map(terms.map((t) => [t, groups.map((g, gi) => (g.includes(t) ? gi : -1)).filter((gi) => gi >= 0)]));
    const k1 = 1.2, b = 0.75;
    const scores = new Map();
    const matched = new Map();
    for (const t of terms) {
      const list = index.postings.get(t);
      if (!list) continue;
      const idf = Math.log(1 + (index.n - list.length + 0.5) / (list.length + 0.5));
      for (const [i, tf] of list) {
        const s = idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * index.lengths[i] / index.avg));
        scores.set(i, (scores.get(i) || 0) + s);
        if (!matched.has(i)) matched.set(i, new Set());
        for (const gi of groupsOf.get(t)) matched.get(i).add(gi);
      }
    }
    const docs = index.library.docs;
    const hits = [];
    for (const [i, raw] of scores) {
      const c = index.library.chunks[i];
      if (o.recsOnly && c.kind !== "rec") continue;
      if (o.topics.length && !o.topics.some((t) => c.topics.includes(t))) continue;
      if (o.sources && !o.sources.includes(c.src)) continue;
      const d = docs[c.src];
      if (c.kind === "refs" && !o.withRefs) continue;
      const cover = matched.get(i).size / groups.length;
      let s = raw * (0.4 + 0.6 * cover * cover);   // reward covering the whole question
      s *= (KIND[d.kind] || KIND.study).rank;
      if (c.kind === "rec") s *= 1.3 * (COR_BOOST[c.cor] || 1);
      if (d.year) s *= 1 + Math.max(0, Math.min(d.year, 2030) - 2010) * 0.01;
      if (d.supersededBy) s *= 0.8;
      hits.push({ i, score: s, chunk: c, doc: d });
    }
    hits.sort((a, b2) => b2.score - a.score);
    return { terms, hits: hits.slice(0, o.limit) };
  }

  /* Where in a passage the query's words are, for highlighting. Ranges,
     not HTML: the page draws them with text nodes. */
  function marks(text, terms) {
    const want = new Set(terms);
    const out = [];
    const re = /[A-Za-z0-9]+/g;
    let m;
    while ((m = re.exec(text))) {
      if (want.has(stem(m[0].toLowerCase()))) out.push([m.index, m.index + m[0].length]);
    }
    return out;
  }

  function cite(chunk, doc) {
    const bits = [doc.short || doc.title];
    if (chunk.section) bits.push(`§${chunk.section}`);
    if (chunk.kind === "rec") bits.push(`COR ${chunk.cor}, LOE ${chunk.loe}`);
    if (doc.supersededBy) bits.push(`superseded by the ${doc.supersededBy}`);
    return bits.join(" · ");
  }

  SR.engine = {
    clean, chunk, describe, tag, supersededBy, buildIndex, search, marks, cite,
    tokenize, expand, expandGroups, isRefs, countRecs, headingOf, TOPICS, KINDS,
  };
})(window.SR);
