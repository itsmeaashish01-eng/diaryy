/* ================================================
   GAZE LAB — model.js
   Where the eyes go. Pure functions, no DOM — the selftest runs it.

   Frame: positions are in the patient's frame. x + is the patient's
   LEFT, y + is up, and 1.0 is a full excursion (about 40°). An examiner
   facing the patient sees x + as a movement to the examiner's RIGHT.

   The model, in four rules a clinician would recognise:

   1. Each eye's movement in a direction is the command times the
      strength of the muscle that makes it — LR for abduction, MR for
      adduction; for vertical movement the recti do the work when the
      eye is abducted and the obliques when it is adducted, blending in
      between. That blend is why the cardinal positions isolate one
      muscle per eye.
   2. A weak muscle leaves its antagonist unopposed, so the eye rests
      deviated away from the weak muscle's action (the tonic terms).
   3. Hering: both eyes get the same command. The command is whatever
      the FIXING eye needs to reach the target. If the paretic eye
      fixes, it needs a bigger command, and the good eye overshoots —
      secondary deviation > primary deviation.
   4. Head tilt rolls the eyes (counter-roll): the eye on the side of
      the tilt intorts with SR + SO, the other extorts with IR + IO.
      The vertical actions of each pair cancel only if both work —
      Bielschowsky's head-tilt test.

   It is a teaching model, not a biomechanical one: the sizes of the
   deviations are plausible, the directions and patterns are the point.
   ================================================ */
(function (GZ) {
  "use strict";

  const { clamp } = GZ.util;

  const DEG_PER_UNIT = 40;
  const NEAR = 0.45;             // convergence demand of a near target
  const TONIC_H = 0.32;          // resting deviation from a dead horizontal muscle
  const TONIC_V = 0.35;          // resting deviation from vertical imbalance
  const TILT_V = 0.3;            // vertical effect of counter-roll imbalance
  const CMD_MAX = 1.7;           // the most innervation the brain will send
  const FUSE_H = 0.045, FUSE_V = 0.02;   // fusional range: smaller deviations are held straight

  /* One eye, given a command. Returns its direction in the patient's
     frame, and torsion in degrees (+ = extorsion). */
  function eye(p, s, cmd, o) {
    o = o || {};
    const m = p.m[s], r = p.restrict[s], t = p.tether[s];
    const sign = s === "R" ? -1 : 1;   // world x → abduction of this eye
    const reflex = Boolean(o.reflex);

    // Supranuclear gates act on the command, before it reaches either eye.
    let cx = cmd.x, cy = cmd.y;
    const towards = cx < 0 ? "R" : "L";
    cx = cx * (reflex && p.gazeReflex ? 1 : p.gaze[towards]) + (reflex && p.gazeReflex ? 0 : p.conj);
    if (cy > 0) cy *= reflex && p.vertReflex ? 1 : p.up;
    else cy *= reflex && p.vertReflex ? 1 : p.down;

    // Horizontal. The MLF carries vestibular signals too, so doll's
    // eyes do not rescue an INO. Convergence comes by its own route.
    const aCmd = sign * cx;
    const ino = p.ino[s] ? 0.1 : 1;
    let a = aCmd >= 0 ? aCmd * m.LR : aCmd * m.MR * ino;
    if (o.near) a -= NEAR * p.convergence * m.MR;
    a += TONIC_H * (m.LR - m.MR) + t.x;
    a = clamp(clamp(a, -r.add, r.abd), -1, 1);

    // Vertical: w = 1 fully abducted (recti), 0 fully adducted (obliques).
    // Neither pair ever does all the work — the recti still lift and
    // lower a little in adduction — so the weights have a floor.
    const w = (a + 1) / 2;
    const wr = 0.3 + 0.7 * w, wo = 0.3 + 0.7 * (1 - w), sum = wr + wo;
    const elev = (wr * m.SR + wo * m.IO) / sum;
    const dep = (wr * m.IR + wo * m.SO) / sum;
    let e = cy >= 0 ? cy * elev : cy * dep;
    e += TONIC_V * (elev - dep) + t.y;

    // Torsion at rest, from any imbalance of the torsional pairs.
    let tor = 8 * ((m.IO - m.SO) + (m.IR - m.SR)) / 2;
    const up = Math.max(0, cy), down = Math.max(0, -cy);
    tor += 6 * down * (m.IR - m.SO) + 6 * up * (m.IO - m.SR);

    // Head tilt: + is towards the patient's right shoulder.
    const ts = (s === "R" ? 1 : -1) * (o.tilt || 0);
    if (ts > 0) {            // tilt towards this eye: it intorts (SR + SO)
      e += ts * TILT_V * (m.SR - m.SO);
      tor -= ts * 10 * (m.SR + m.SO) / 2;
    } else if (ts < 0) {     // tilt away: it extorts (IR + IO)
      e += -ts * TILT_V * (m.IO - m.IR);
      tor += -ts * 10 * (m.IR + m.IO) / 2;
    }

    e = clamp(clamp(e, -r.down, r.up), -1, 1);
    return { x: sign * a, y: e, tor };
  }

  /* Where each eye should point for a target. A near target asks both
     eyes to converge. */
  function aim(target, s, near) {
    const k = near ? NEAR : 0;
    return { x: target.x + (s === "R" ? k : -k), y: target.y };
  }

  /* The eye a patient fixes with when nobody tells them: the one that
     works better, which is not always the one with the lesion's name on
     it (a ptotic eye cannot fix at all). */
  function betterEye(p, liftLids) {
    const strength = (s) => Object.values(p.m[s]).reduce((a, b) => a + b, 0) -
      (!liftLids && p.ptosis[s] >= 0.85 ? 10 : 0);
    return strength("L") > strength("R") ? "L" : "R";
  }

  /* Both eyes, for a target, with one eye fixing. Hering's law: one
     command for both, found by asking what the fixing eye needs. */
  function solve(p, target, o) {
    o = o || {};
    const fix = o.fix === "L" ? "L" : o.fix === "R" ? "R" : betterEye(p, o.liftLids);
    const non = fix === "R" ? "L" : "R";
    const want = aim(target, fix, o.near);

    let cmd = { x: target.x, y: target.y };
    for (let i = 0; i < 60; i++) {
      const pos = eye(p, fix, cmd, o);
      cmd = {
        x: clamp(cmd.x + 0.9 * (want.x - pos.x), -CMD_MAX, CMD_MAX),
        y: clamp(cmd.y + 0.9 * (want.y - pos.y), -CMD_MAX, CMD_MAX),
      };
    }
    const eyes = {};
    eyes[fix] = eye(p, fix, cmd, o);
    eyes[non] = eye(p, non, cmd, o);

    // Fusion: a small deviation is held straight while both eyes see.
    let fused = false;
    if (o.fusion !== false) {
      const w = aim(target, non, o.near);
      if (Math.abs(eyes[non].x - w.x) < FUSE_H && Math.abs(eyes[non].y - w.y) < FUSE_V) {
        eyes[non] = { x: w.x, y: w.y, tor: eyes[non].tor };
        fused = true;
      }
    }
    const reached = Math.abs(eyes[fix].x - want.x) < 0.02 && Math.abs(eyes[fix].y - want.y) < 0.02;
    return { R: eyes.R, L: eyes.L, fix, cmd, fused, reached, dev: deviation(eyes, target, o.near) };
  }

  /* h + = eso (eyes crossed), h − = exo; v + = right hyper. */
  function deviation(eyes, target, near) {
    const aR = aim(target, "R", near), aL = aim(target, "L", near);
    return {
      h: (eyes.R.x - aR.x) - (eyes.L.x - aL.x),
      v: eyes.R.y - eyes.L.y,
      tor: { R: eyes.R.tor, L: eyes.L.tor },
    };
  }

  const prism = (units) => Math.round(100 * Math.tan((Math.min(Math.abs(units), 2) * DEG_PER_UNIT * Math.PI) / 180));
  const fmtPrism = (n) => (n > 50 ? ">50Δ" : `${n}Δ`);

  /* The way it would be written in the notes. Past 50Δ a prism number
     stops meaning much, at the bedside and here. */
  function describe(dev) {
    const parts = [];
    const h = prism(dev.h), v = prism(dev.v);
    if (h >= 2) parts.push(`${dev.h > 0 ? "ET" : "XT"} ${fmtPrism(h)}`);
    if (v >= 2) parts.push(`${dev.v > 0 ? "RHT" : "LHT"} ${fmtPrism(v)}`);
    return parts.length ? parts.join(" + ") : "Aligned";
  }

  /* What the patient sees. The fixing eye's image is where the target
     is; the other eye's image is displaced opposite to that eye's
     deviation. An eye that is covered, or shut by a complete ptosis,
     sees nothing — which is why a complete III rarely complains of
     double vision until you lift the lid. */
  function diplopia(state, target, o) {
    o = o || {};
    const seeing = { R: true, L: true };
    for (const s of ["R", "L"]) {
      if (o.cover === s) seeing[s] = false;
      if (o.lidClosed && o.lidClosed[s]) seeing[s] = false;
    }
    const img = {};
    for (const s of ["R", "L"]) {
      const want = aim(target, s, o.near);
      const off = { x: state[s].x - want.x, y: state[s].y - want.y };
      img[s] = { x: target.x - off.x, y: target.y - off.y, tor: state[s].tor };
    }
    // Re-centre on the fixing eye, whose image is by definition on target.
    const f = img[state.fix];
    const shift = { x: target.x - f.x, y: target.y - f.y };
    for (const s of ["R", "L"]) img[s] = { x: img[s].x + shift.x, y: img[s].y + shift.y, tor: img[s].tor };

    const both = seeing.R && seeing.L;
    const single = !both || state.fused ||
      (Math.abs(img.R.x - img.L.x) < FUSE_H && Math.abs(img.R.y - img.L.y) < FUSE_V);
    return { single, seeing, R: img.R, L: img.L };
  }

  /* Pupil diameters in mm. Light in either eye drives both pupils (the
     consensual response) — the afferent side is always intact here, so
     every pupil difference in this app is efferent. */
  function pupils(p, o) {
    o = o || {};
    const out = {};
    for (const s of ["R", "L"]) {
      const pp = p.pupil[s];
      const base = o.ambient === "dim" ? pp.dim : pp.bright;
      const light = o.light ? pp.light * Math.max(0, base - 2) : 0;
      const near = o.near ? pp.near * Math.max(0, base - 2.6) : 0;
      out[s] = Math.max(1.5, base - Math.max(light, near));
    }
    return out;
  }

  /* MG: the muscles tire and the lids droop with sustained effort. */
  function fatigued(p, f) {
    if (!p.fatigable || !f) return p;
    const q = JSON.parse(JSON.stringify(p));
    for (const s of ["R", "L"]) {
      for (const k of Object.keys(q.m[s])) q.m[s][k] = q.m[s][k] * (1 - 0.45 * f * (1.2 - q.m[s][k]));
      q.ptosis[s] = clamp(q.ptosis[s] + 0.55 * f, 0, 0.95);
    }
    return q;
  }

  /* Park–Bielschowsky, by table. Returns the one muscle that explains
     a vertical deviation, e.g. "RSO". */
  function threeStep(hyper, worseGaze, worseTilt) {
    const T = {
      R: { L: { R: "RSO", L: "LSR" }, R: { R: "LIO", L: "RIR" } },
      L: { R: { L: "LSO", R: "RSR" }, L: { L: "RIO", R: "LIR" } },
    };
    return T[hyper] && T[hyper][worseGaze] ? T[hyper][worseGaze][worseTilt] : null;
  }

  /* Do the three steps on a patient, the way you would at the bedside:
     look, compare gazes, compare tilts. */
  function measureThreeStep(p) {
    const at = (x, y, tilt) => solve(p, { x, y }, { tilt, fusion: false }).dev.v;
    const v0 = at(0, 0, 0);
    if (Math.abs(v0) < 0.01) return { hyper: null };
    const hyper = v0 > 0 ? "R" : "L";
    const size = (v) => (hyper === "R" ? v : -v);
    const worseGaze = size(at(-0.8, 0, 0)) > size(at(0.8, 0, 0)) ? "R" : "L";
    const worseTilt = size(at(0, 0, 1)) > size(at(0, 0, -1)) ? "R" : "L";
    return { hyper, worseGaze, worseTilt, muscle: threeStep(hyper, worseGaze, worseTilt) };
  }

  GZ.model = {
    DEG_PER_UNIT, NEAR, eye, aim, solve, deviation, describe, prism, diplopia,
    pupils, fatigued, betterEye, threeStep, measureThreeStep,
  };
})(window.GZ);
