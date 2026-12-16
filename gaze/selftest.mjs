#!/usr/bin/env node
/* ================================================
   GAZE LAB — selftest.mjs
   The parts that can be checked without a browser.

     node gaze/selftest.mjs

   The modules are plain scripts that hang off a global, so this runs
   them in a sandbox with a `window` and nothing else.

   What is being protected is the clinical teaching. A IV palsy whose
   hypertropia got worse on the wrong head tilt, or a localiser that put
   a painful pupil-involving III anywhere but an aneurysm, would look
   right on screen and teach the wrong thing — so those are pinned here.

   face.js, ui.js and app.js are left out: they need a DOM, and only
   draw what the modules below decide.
   ================================================ */

import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

const win = {};
const ctx = createContext({ window: win, console, JSON, Math, Date, Object, Array, Set });
for (const name of ["util", "anatomy", "lesions", "model", "localize", "cases", "technique"]) {
  runInContext(readFileSync(join(HERE, "js", `${name}.js`), "utf8"), ctx, { filename: `gaze/js/${name}.js` });
}
const { anatomy, lesions, model, localize, cases, technique } = win.GZ;

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed++;
  else failures.push(detail ? `${name} — ${detail}` : name);
}
const eq = (name, got, want) =>
  check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);

const P = { x: 0, y: 0 };
const RIGHT = { x: -0.8, y: 0 }, LEFT = { x: 0.8, y: 0 };
const solve = (p, t, o) => model.solve(p, t, Object.assign({ fusion: false }, o || {}));
const custom = (side, muscle, v = 0) => lesions.build("custom", null, { muscles: { [side]: { [muscle]: v } } });

/* ---- the healthy patient ----------------------------------------- */

{
  const p = lesions.build("normal");
  for (const pos of anatomy.POSITIONS) {
    const t = { x: pos.x * 0.8, y: pos.y * 0.75 };
    const s = solve(p, t);
    check(`normal: aligned in ${pos.label}`, Math.abs(s.dev.h) < 1e-6 && Math.abs(s.dev.v) < 1e-6, model.describe(s.dev));
    check(`normal: fixing eye reaches ${pos.label}`, s.reached);
  }
  const near = solve(p, P, { near: true });
  check("normal: converges for near", near.R.x > 0.3 && near.L.x < -0.3 && Math.abs(near.dev.h) < 1e-6);
  const pu = model.pupils(p, { ambient: "bright" }), lit = model.pupils(p, { light: true });
  check("normal: pupils equal", pu.R === pu.L);
  check("normal: light constricts", lit.R < pu.R);
  for (const tilt of [-1, 1]) check(`normal: no vertical deviation on tilt ${tilt}`, Math.abs(solve(p, P, { tilt }).dev.v) < 1e-6);
}

/* ---- the frame: patient's right is x < 0 -------------------------- */

{
  const s = solve(lesions.build("normal"), RIGHT);
  check("frame: looking to the patient's right moves both eyes to x < 0", s.R.x < 0 && s.L.x < 0);
  check("frame: the right eye abducts on right gaze", model.eye(lesions.build("normal"), "R", RIGHT).x < -0.7);
}

/* ---- VI ------------------------------------------------------------ */

{
  const p = lesions.build("cn6", "R");
  const p0 = solve(p, P), r = solve(p, RIGHT), l = solve(p, LEFT);
  check("R VI: esotropia in primary", p0.dev.h > 0.1, model.describe(p0.dev));
  check("R VI: worse on right gaze than left", r.dev.h > l.dev.h);
  check("R VI: right eye cannot abduct past midline", r.R.x > -0.02);
  check("R VI: no vertical deviation", Math.abs(p0.dev.v) < 1e-6);
  const d = model.diplopia(p0, P, {});
  check("R VI: uncrossed diplopia (right eye's image to the patient's right)", !d.single && d.R.x < d.L.x);

  // Hering: secondary deviation > primary deviation.
  const q = lesions.build("cn6p", "R");
  const prim = solve(q, P, { fix: "L" }), sec = solve(q, P, { fix: "R" });
  check("partial R VI: patient fixes with the good eye", model.betterEye(q) === "L");
  check("Hering: secondary deviation larger than primary", Math.abs(sec.dev.h) > Math.abs(prim.dev.h) * 1.5,
    `primary ${model.describe(prim.dev)}, secondary ${model.describe(sec.dev)}`);

  const bi = lesions.build("cn6bi");
  check("bilateral VI: eso on both side gazes", solve(bi, RIGHT).dev.h > 0.1 && solve(bi, LEFT).dev.h > 0.1);
}

/* ---- III ----------------------------------------------------------- */

{
  const p = lesions.build("cn3", "R");
  const s = solve(p, P, { liftLids: true });
  check("R III: exotropia", s.dev.h < -0.1, model.describe(s.dev));
  check("R III: right eye lower (down and out)", s.R.y < -0.05);
  check("R III: right eye out (abducted, x < 0)", s.R.x < -0.1);
  check("R III: cannot adduct", solve(p, LEFT, { fix: "L" }).R.x < 0);
  check("R III: ptosis", p.ptosis.R > 0.85 && p.ptosis.L === 0);
  const pu = model.pupils(p, { ambient: "bright", light: true });
  check("R III: dilated, unreactive pupil", pu.R > 6 && pu.L < 3);
  const bright = model.pupils(p, { ambient: "bright" }), dim = model.pupils(p, { ambient: "dim" });
  check("R III: anisocoria worse in bright light", bright.R - bright.L > dim.R - dim.L);
  const down = solve(p, { x: 0, y: -0.8 }, { fix: "L" });
  check("R III: IV intact — intorsion on attempted downgaze", down.R.tor < s.R.tor - 2, `${down.R.tor} vs ${s.R.tor}`);
  check("R III: complete ptosis makes the patient fix with the left eye", model.betterEye(p, false) === "L");
  const d = model.diplopia(solve(p, P), P, { lidClosed: { R: true, L: false } });
  check("R III: no diplopia while the lid is down", d.single);

  const spare = lesions.build("cn3spare", "R");
  check("pupil-sparing III: pupils equal", model.pupils(spare, {}).R === model.pupils(spare, {}).L);
  const nuc = lesions.build("cn3nuc", "R");
  check("nuclear III: bilateral ptosis", nuc.ptosis.R > 0.5 && nuc.ptosis.L > 0.5);
  check("nuclear III: contralateral SR weak", nuc.m.L.SR < 0.5);
}

/* ---- IV and the three-step test ------------------------------------ */

{
  const p = lesions.build("cn4", "R");
  const s = solve(p, P);
  check("R IV: right hypertropia", s.dev.v > 0.03, model.describe(s.dev));
  check("R IV: worse on left gaze", solve(p, LEFT).dev.v > solve(p, RIGHT).dev.v);
  check("R IV: worse down and left than up and left", solve(p, { x: 0.8, y: -0.75 }).dev.v > solve(p, { x: 0.8, y: 0.75 }).dev.v);
  check("R IV: worse on right head tilt", solve(p, P, { tilt: 1 }).dev.v > solve(p, P, { tilt: -1 }).dev.v);
  check("R IV: excyclotorsion of the right eye", s.R.tor > 1);
  eq("R IV: three-step names RSO", model.measureThreeStep(p).muscle, "RSO");
  eq("L IV: three-step names LSO", model.measureThreeStep(lesions.build("cn4", "L")).muscle, "LSO");
  check("R IV: compensatory tilt to the left", p.headTilt < 0);

  // Every single vertical muscle, weakened alone, must come back out of
  // the three-step test as itself. This is the test of the model.
  for (const side of ["R", "L"]) {
    for (const m of ["SR", "IR", "IO", "SO"]) {
      eq(`three-step round trip: ${side}${m}`, model.measureThreeStep(custom(side, m)).muscle, side + m);
    }
  }
  // And the table itself, by the textbook.
  eq("table: R hyper, L gaze, R tilt", model.threeStep("R", "L", "R"), "RSO");
  eq("table: R hyper, L gaze, L tilt", model.threeStep("R", "L", "L"), "LSR");
  eq("table: R hyper, R gaze, R tilt", model.threeStep("R", "R", "R"), "LIO");
  eq("table: R hyper, R gaze, L tilt", model.threeStep("R", "R", "L"), "RIR");
  eq("table: L hyper, R gaze, L tilt", model.threeStep("L", "R", "L"), "LSO");
  eq("table: L hyper, R gaze, R tilt", model.threeStep("L", "R", "R"), "RSR");
  eq("table: L hyper, L gaze, L tilt", model.threeStep("L", "L", "L"), "RIO");
  eq("table: L hyper, L gaze, R tilt", model.threeStep("L", "L", "R"), "LIR");

  const bi = lesions.build("cn4bi");
  check("bilateral IV: R hyper on left gaze, L hyper on right gaze", solve(bi, LEFT).dev.v > 0.03 && solve(bi, RIGHT).dev.v < -0.03);
}

/* ---- single horizontal muscles: deviation in the right direction --- */

{
  check("R MR weak: exotropia, worse on left gaze", solve(custom("R", "MR"), LEFT).dev.h < solve(custom("R", "MR"), RIGHT).dev.h && solve(custom("R", "MR"), P).dev.h < 0);
  check("L LR weak: esotropia, worse on left gaze", solve(custom("L", "LR"), LEFT).dev.h > solve(custom("L", "LR"), RIGHT).dev.h && solve(custom("L", "LR"), P).dev.h > 0);
}

/* ---- supranuclear --------------------------------------------------- */

{
  const ino = lesions.build("ino", "R");
  check("R INO: aligned in primary", Math.abs(solve(ino, P).dev.h) < 0.01);
  const l = solve(ino, LEFT);
  check("R INO: right eye fails to adduct on left gaze", l.R.x < 0.2 && l.L.x > 0.7);
  check("R INO: right gaze normal", Math.abs(solve(ino, RIGHT).dev.h) < 0.01);
  check("R INO: adducts on convergence", solve(ino, P, { near: true }).R.x > 0.3);
  check("R INO: doll's eyes do not rescue it", solve(ino, LEFT, { reflex: true }).R.x < 0.2);
  check("R INO: abducting nystagmus in the left eye", ino.nystagmus.abducting.L && !ino.nystagmus.abducting.R);

  const oh = lesions.build("onehalf", "R");
  const r = solve(oh, RIGHT), lf = solve(oh, LEFT);
  check("R one-and-a-half: neither eye looks right", r.R.x > -0.05 && r.L.x > -0.05);
  check("R one-and-a-half: only the left eye abducts on left gaze", lf.L.x > 0.7 && lf.R.x < 0.2);

  const nuc = lesions.build("cn6nuc", "R");
  check("R VI nucleus: gaze palsy (both eyes) not an abduction deficit", solve(nuc, RIGHT).L.x > -0.05);
  check("R VI nucleus: doll's eyes do not help", solve(nuc, RIGHT, { reflex: true }).R.x > -0.05);

  const fr = lesions.build("frontal", "R");
  check("R frontal: eyes deviated to the right at rest", solve(fr, P, { fix: "R" }).R.x < -0.1);
  check("R frontal: cannot look left voluntarily", solve(fr, LEFT).L.x < 0.3);
  check("R frontal: doll's eyes overcome it", solve(fr, LEFT, { reflex: true }).L.x > 0.7);

  const pa = lesions.build("parinaud");
  const up = solve(pa, { x: 0, y: 0.8 });
  check("Parinaud: upgaze limited", up.R.y < 0.25 && up.L.y < 0.25);
  check("Parinaud: downgaze normal", solve(pa, { x: 0, y: -0.8 }).R.y < -0.7);
  const dim = model.pupils(pa, { ambient: "dim" });
  check("Parinaud: light-near dissociation", dim.R - model.pupils(pa, { ambient: "dim", near: true }).R > 2 * (dim.R - model.pupils(pa, { ambient: "dim", light: true }).R));
}

/* ---- mimics -------------------------------------------------------- */

{
  const h = lesions.build("horner", "R");
  const b = model.pupils(h, { ambient: "bright" }), d = model.pupils(h, { ambient: "dim" });
  check("R Horner: small pupil, anisocoria worse in dim light", b.R < b.L && (d.L - d.R) > (b.L - b.R));
  check("R Horner: eye movements normal", Math.abs(solve(h, LEFT).dev.h) < 1e-6 && Math.abs(solve(h, RIGHT).dev.h) < 1e-6);

  const t = lesions.build("ted", "R");
  check("R TED: right eye cannot elevate", solve(t, { x: 0, y: 0.75 }).R.y < 0.25);
  const mg = lesions.build("mg");
  check("MG: pupils normal", model.pupils(mg, { light: true }).R === model.pupils(lesions.build("normal"), { light: true }).R);
  const tired = model.fatigued(mg, 1);
  check("MG: fatigue worsens ptosis", tired.ptosis.R > mg.ptosis.R);
  check("MG: fatigue leaves the original untouched", mg.ptosis.R === 0.35);
  const bo = lesions.build("blowout", "L");
  const lim = solve(bo, { x: 0, y: 0.75 }), lim2 = solve(bo, { x: 0, y: -0.75 });
  check("L blowout: limited up AND down", lim.L.y < 0.3 && lim2.L.y > -0.4);
}

/* ---- describe ------------------------------------------------------ */

eq("describe: aligned", model.describe({ h: 0, v: 0 }), "Aligned");
check("describe: eso and right hyper", /^ET \d+Δ \+ RHT \d+Δ$/.test(model.describe({ h: 0.2, v: 0.1 })), model.describe({ h: 0.2, v: 0.1 }));
eq("describe: huge deviations are capped", model.describe({ h: -1.5, v: 0 }), "XT >50Δ");

/* ---- the localiser ------------------------------------------------- */

const top = (f) => { const r = localize.rank(f); return r.length ? r[0].site.id : null; };
eq("localise: painful pupil-involving III → aneurysm", top(["pat_iii", "pupil_big", "thunderclap"]), "iii_aneurysm");
eq("localise: pupil-sparing III in a diabetic → microvascular", top(["pat_iii", "pupil_spared", "vascular"]), "iii_micro");
eq("localise: III + contralateral hemiparesis → Weber", top(["pat_iii", "pupil_big", "contra_hemi"]), "iii_weber");
eq("localise: III + bilateral ptosis → nuclear", top(["pat_iii", "ptosis_bi", "contra_sr"]), "iii_nuclear");
eq("localise: dilated pupil + coma → uncal", top(["pupil_big", "gcs_down", "pat_iii"]), "iii_uncal");
eq("localise: VI + VII + hemiparesis → Millard-Gubler", top(["pat_vi", "ipsi_vii", "contra_hemi"]), "vi_millard");
eq("localise: VI + ear → Gradenigo", top(["pat_vi", "ear", "v1v2"]), "vi_gradenigo");
eq("localise: bilateral VI + papilloedema → raised ICP", top(["pat_vi_bi", "papilloedema"]), "vi_icp");
eq("localise: VI + Horner → cavernous sinus", top(["pat_vi", "pupil_small"]), "vi_cavernous");
eq("localise: VI in a vascular patient → microvascular", top(["pat_vi", "vascular", "pupil_spared"]), "vi_micro");
eq("localise: gaze palsy + VII → VI nucleus", top(["pat_gaze", "ipsi_vii"]), "vi_nucleus");
eq("localise: gaze palsy + doll's OK → frontal", top(["pat_gaze", "dolls_ok", "contra_hemi"]), "frontal");
eq("localise: III+IV+VI + V1 → cavernous sinus", top(["pat_multi", "v1v2"]), "cavernous");
eq("localise: III+IV+VI + visual loss → orbital apex", top(["pat_multi", "vision_loss"]), "apex");
eq("localise: INO with convergence spared → MLF", top(["pat_ino", "conv_spared", "young_ms"]), "mlf");
eq("localise: upgaze palsy + light-near → Parinaud", top(["pat_up", "light_near", "conv_retract"]), "parinaud");
eq("localise: fatigable, variable → MG", top(["pat_variable", "fatigable", "pupil_spared"]), "mg");
eq("localise: restriction + thyroid → TED", top(["pat_restrict", "thyroid", "proptosis"]), "ted");
eq("localise: restriction + trauma → blowout", top(["pat_restrict", "trauma", "cheek_numb"]), "blowout");
eq("localise: small pupil + mild ptosis, full movements → Horner", top(["pupil_small", "ptosis_mild", "pat_normal"]), "horner");
eq("localise: IV after trauma", top(["pat_iv", "trauma"]), "iv_trauma");
eq("localise: IV + Horner on the other side → fascicular", top(["pat_iv", "horner_contra"]), "iv_fascicular");
eq("localise: nothing ticked → nothing", localize.rank([]).length, 0);

{
  const ids = new Set();
  const findingIds = new Set(localize.FINDINGS.flatMap((g) => g.items.map((i) => i.id)));
  for (const s of localize.SITES) {
    check(`site ${s.id}: unique id`, !ids.has(s.id)); ids.add(s.id);
    for (const f of [...s.needs, ...(s.any || []), ...s.plus, ...s.minus]) check(`site ${s.id}: finding ${f} exists`, findingIds.has(f));
    if (s.case) check(`site ${s.id}: example lesion ${s.case} exists`, Boolean(lesions.byId(s.case)));
    check(`site ${s.id}: has why and next`, Boolean(s.why && s.next));
  }
}

/* ---- the library ------------------------------------------------- */

{
  const ids = new Set();
  for (const l of lesions.LIB) {
    check(`lesion ${l.id}: unique id`, !ids.has(l.id)); ids.add(l.id);
    for (const side of l.sided ? ["R", "L"] : ["R"]) {
      const p = lesions.build(l.id, side);
      for (const s of ["R", "L"]) for (const [m, v] of Object.entries(p.m[s])) {
        check(`lesion ${l.id} ${side}: ${s}${m} in [0,1]`, v >= 0 && v <= 1);
      }
      check(`lesion ${l.id} ${side}: has notes`, Array.isArray(l.notes.see) && l.notes.see.length > 0);
      const s = solve(p, P);
      check(`lesion ${l.id} ${side}: solves to numbers`, Number.isFinite(s.dev.h) && Number.isFinite(s.dev.v));
    }
  }
  // Sides mirror: a left lesion is the right one reflected.
  for (const l of lesions.LIB.filter((x) => x.sided)) {
    const r = solve(lesions.build(l.id, "R"), RIGHT, { fix: "L" }), lf = solve(lesions.build(l.id, "L"), LEFT, { fix: "R" });
    check(`lesion ${l.id}: left is the mirror of right`, Math.abs(r.dev.h - lf.dev.h) < 1e-6 && Math.abs(r.dev.v + lf.dev.v) < 1e-6,
      `R ${model.describe(r.dev)} vs L ${model.describe(lf.dev)}`);
  }
}

/* ---- cases -------------------------------------------------------- */

{
  const ids = new Set();
  for (const c of cases.CASES) {
    check(`case ${c.id}: unique`, !ids.has(c.id)); ids.add(c.id);
    check(`case ${c.id}: tier`, c.tier === "primary" || c.tier === "secondary");
    const l = lesions.byId(c.lesion);
    check(`case ${c.id}: lesion ${c.lesion} exists`, Boolean(l));
    if (l) check(`case ${c.id}: side given iff lesion is sided`, l.sided ? (c.side === "R" || c.side === "L") : !c.side);
    check(`case ${c.id}: at least two questions`, c.questions.length >= 2);
    c.questions.forEach((q, i) => {
      check(`case ${c.id} q${i + 1}: answer in range`, Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length);
      check(`case ${c.id} q${i + 1}: explained`, Boolean(q.explain));
    });
  }
  check("cases: both tiers present", cases.CASES.some((c) => c.tier === "primary") && cases.CASES.some((c) => c.tier === "secondary"));
}

for (const st of technique.STEPS) {
  if (st.try) check(`technique "${st.title}": lesion ${st.try.lesion} exists`, Boolean(lesions.byId(st.try.lesion)));
}

/* ---- report ---------------------------------------------------------- */

if (failures.length) {
  console.error(`✗ ${failures.length} failed, ${passed} passed`);
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log(`✓ Gaze Lab: ${passed} checks passed`);
