/* ================================================
   GAZE LAB — ui.js
   Draws the five tabs. Everything outside text goes in as text (el()).

   The simulator runs as one animation loop while the Examine tab is
   open and stops when it isn't — a phone in a pocket should not be
   animating a pair of eyes nobody is looking at.
   ================================================ */
(function (GZ) {
  "use strict";

  const { el, svg, clamp, toast, load, save } = GZ.util;
  const { lesions, model, face, anatomy, localize, cases, technique } = GZ;

  const saved = load();

  const S = {
    view: "examine",
    sim: {
      lesion: "normal", side: "R",
      custom: { R: {}, L: {} },
      target: { x: 0, y: 0 }, near: false, tilt: 0,
      fix: "auto", cover: null, seeThrough: false, alt: false,
      ambient: "bright", lightOn: false, liftLids: false, reflex: false,
      fatigue: 0, iceUntil: 0,
      hidden: false, caseId: null,
      anim: null,
    },
    disp: { R: { x: 0, y: 0, tor: 0 }, L: { x: 0, y: 0, tor: 0 } },
    findings: new Set(),
    openCase: null,
    answers: saved.answers || {},
  };

  let view = null, raf = 0, sim = null;

  /* ================= the simulator ================= */

  function patient() {
    const s = S.sim;
    let p = lesions.build(s.lesion, s.side, { muscles: s.custom });
    p = model.fatigued(p, s.fatigue);
    if (p.fatigable && Date.now() < s.iceUntil) {
      for (const k of ["R", "L"]) p.ptosis[k] *= 0.3;
    }
    return p;
  }

  function lidClosed(p) {
    const s = S.sim;
    return { R: !s.liftLids && p.ptosis.R >= 0.85, L: !s.liftLids && p.ptosis.L >= 0.85 };
  }

  function fixingEye(p) {
    const s = S.sim, closed = lidClosed(p);
    if (s.cover) return s.cover === "R" ? "L" : "R";
    let f = s.fix === "auto" ? model.betterEye(p, s.liftLids) : s.fix;
    if (closed[f] && !closed[f === "R" ? "L" : "R"]) f = f === "R" ? "L" : "R";
    return f;
  }

  function compute() {
    const s = S.sim, p = patient(), closed = lidClosed(p);
    const fix = fixingEye(p);
    const target = s.near ? { x: 0, y: 0 } : s.target;
    const opts = {
      fix, near: s.near, tilt: s.tilt, reflex: s.reflex, liftLids: s.liftLids,
      fusion: !s.cover && !closed.R && !closed.L,
    };
    const sol = model.solve(p, target, opts);
    return { p, sol, target, closed, fix, opts };
  }

  /* Animated target paths. Each is a list of [x, y, holdMs]. */
  const H_PATH = [[0, 0, 300], [-0.8, 0, 700], [-0.8, 0.75, 700], [-0.8, -0.75, 700], [-0.8, 0, 300], [0, 0, 300],
    [0.8, 0, 700], [0.8, 0.75, 700], [0.8, -0.75, 700], [0.8, 0, 300], [0, 0, 400]];
  const SACCADE_PATH = [[-0.7, 0, 900], [0.7, 0, 900], [-0.7, 0, 900], [0.7, 0, 900], [0, 0, 400]];

  function startPath(points, jump) {
    S.sim.near = false;
    S.sim.anim = { points, i: 0, t: 0, from: Object.assign({}, S.sim.target), jump: Boolean(jump) };
  }

  function stepAnim(dt) {
    const a = S.sim.anim;
    if (!a) return;
    const [x, y, hold] = a.points[a.i];
    const travel = a.jump ? 1 : 650;
    a.t += dt;
    const k = clamp(a.t / travel, 0, 1);
    const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    S.sim.target = { x: a.from.x + (x - a.from.x) * ease, y: a.from.y + (y - a.from.y) * ease };
    if (a.t >= travel + hold) {
      a.i++; a.t = 0; a.from = { x, y };
      if (a.i >= a.points.length) S.sim.anim = null;
    }
  }

  let altTimer = 0;
  let lastReadout = 0;
  let last = 0;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (!sim) return;
    const dt = Math.min(64, now - (last || now));
    last = now;
    stepAnim(dt);

    const s = S.sim;
    if (s.alt) {
      altTimer += dt;
      if (altTimer > 1400) { altTimer = 0; s.cover = s.cover === "R" ? "L" : "R"; }
    }

    const { p, sol, target, closed, fix } = compute();

    if (p.fatigable) {
      if (!s.near && s.target.y > 0.4) s.fatigue = Math.min(1, s.fatigue + dt / 9000);
      else s.fatigue = Math.max(0, s.fatigue - dt / 25000);
    }

    // Smooth the eyes towards where the model says they go. An eye
    // with an MLF lesion adducts slowly — the INO's slow saccade.
    const t = now / 1000;
    let retract = false;
    const shown = {};
    for (const side of ["R", "L"]) {
      const goal = sol[side], cur = S.disp[side];
      const adducting = side === "R" ? goal.x > cur.x + 0.01 : goal.x < cur.x - 0.01;
      const rate = p.ino[side] && adducting && !s.near ? 0.035 : 0.22;
      cur.x += (goal.x - cur.x) * rate;
      cur.y += (goal.y - cur.y) * 0.22;
      cur.tor += (goal.tor - cur.tor) * 0.2;
      shown[side] = { x: cur.x, y: cur.y, tor: cur.tor };

      // Abducting nystagmus: slow drift back to the midline, quick
      // flick out again — the fast phase is in the direction of gaze.
      const abd = side === "R" ? -cur.x : cur.x;
      if (p.nystagmus.abducting[side] && abd > 0.3) {
        const ph = (t * 3) % 1;
        shown[side].x += (side === "R" ? 1 : -1) * 0.09 * ph;
      }
    }
    // Convergence-retraction nystagmus on attempted upgaze.
    if (p.nystagmus.convRetraction && !s.reflex && s.target.y > 0.35 && !s.near) {
      const ph = (t * 2.4) % 1;
      const jerk = 0.13 * Math.max(0, 1 - ph * 3);
      shown.R.x += jerk; shown.L.x -= jerk;
      retract = ph < 0.25;
    }

    const pupils = model.pupils(p, { ambient: s.ambient, light: s.lightOn, near: s.near });
    const reflex = {};
    for (const side of ["R", "L"]) {
      if (s.near || s.cover === side || closed[side]) continue;
      const aim = model.aim(target, side, false);
      reflex[side] = { x: aim.x - shown[side].x, y: aim.y - shown[side].y };
    }

    sim.face.update({
      eyes: shown, pupils, retract,
      ptosis: s.liftLids ? { R: Math.min(p.ptosis.R, 0.05), L: Math.min(p.ptosis.L, 0.05) } : p.ptosis,
      lidRetract: p.lidRetract, lowerLidUp: p.lowerLidUp, proptosis: p.proptosis,
      tiltDeg: s.tilt * 25,
      cover: s.cover, seeThrough: s.seeThrough,
      target: { x: s.target.x, y: s.target.y, near: s.near }, torch: s.lightOn,
      reflex,
    });

    if (now - lastReadout > 160) {
      lastReadout = now;
      readout(p, sol, target, closed, fix);
    }
  }

  function readout(p, sol, target, closed, fix) {
    const s = S.sim;
    const r = sim.readout;
    const better = model.betterEye(p, s.liftLids);
    const sided = lesions.byId(s.lesion).sided || s.lesion === "custom" || s.lesion === "mg";
    const which = fix === "R" ? "right" : "left";
    let fixNote = `fixing with the ${which} eye`;
    if (sided && !sol.fused && Math.abs(sol.dev.h) + Math.abs(sol.dev.v) > 0.03) {
      fixNote += fix === better ? " → primary deviation" : " → secondary deviation (paretic eye fixing)";
    }
    r.dev.textContent = sol.fused ? "Aligned (fused)" : model.describe(sol.dev);
    r.fix.textContent = fixNote;

    // What the patient sees.
    const d = model.diplopia(sol, target, { cover: s.cover, lidClosed: closed, near: s.near });
    drawDiplopia(r.dip, d, target);
    let txt;
    if (!d.seeing.R || !d.seeing.L) txt = `Single — only the ${d.seeing.R ? "right" : "left"} eye can see`;
    else if (d.single) txt = "Single";
    else {
      const bits = [];
      const dx = d.R.x - d.L.x, dy = d.R.y - d.L.y;
      if (Math.abs(dx) > 0.04) bits.push(dx < 0 ? "uncrossed (red on the right)" : "crossed (red on the left)");
      if (Math.abs(dy) > 0.02) bits.push(dy > 0 ? "red image higher" : "red image lower");
      txt = "Double — " + bits.join(", ");
    }
    r.dipText.textContent = txt;

    const pupils = model.pupils(p, { ambient: s.ambient, light: s.lightOn, near: s.near });
    r.pupils.textContent = `Pupils R ${pupils.R.toFixed(1)} mm · L ${pupils.L.toFixed(1)} mm`;
    r.tor.textContent = `Torsion R ${fmtTor(sol.R.tor)} · L ${fmtTor(sol.L.tor)}`;
    r.posture.textContent = p.posture ? `Head posture: ${p.posture}` : "";
    r.fatigue.textContent = p.fatigable ? `Fatigue ${Math.round(s.fatigue * 100)}%` : "";
  }

  const fmtTor = (t) => (Math.abs(t) < 0.5 ? "0°" : `${Math.abs(t).toFixed(0)}° ${t > 0 ? "ex" : "in"}`);

  function drawDiplopia(root, d, target) {
    root.replaceChildren();
    root.append(
      svg("rect", { x: 0, y: 0, width: 160, height: 100, rx: 10, class: "dip-bg" }),
      svg("line", { x1: 80, y1: 6, x2: 80, y2: 94, class: "dip-axis" }),
      svg("line", { x1: 6, y1: 50, x2: 154, y2: 50, class: "dip-axis" }),
      svg("text", { x: 8, y: 94, class: "dip-label", text: "pt's L" }),
      svg("text", { x: 152, y: 94, "text-anchor": "end", class: "dip-label", text: "pt's R" }));
    // The patient's own view: their right is on the right.
    const pt = (v) => ({ x: 80 - (v.x - target.x) * 60, y: 50 - (v.y - target.y) * 60 });
    const draw = (v, cls, tor) => {
      const q = pt(v);
      const x = clamp(q.x, 10, 150), y = clamp(q.y, 10, 90);
      root.append(svg("g", { transform: `translate(${x} ${y}) rotate(${-(tor || 0) * 2})` },
        svg("rect", { x: -11, y: -2, width: 22, height: 4, rx: 2, class: cls })));
    };
    if (d.seeing.L) draw(d.L, "dip-white", d.L.tor);
    if (d.seeing.R && !(d.single && d.seeing.L)) draw(d.R, "dip-red", d.R.tor);
  }

  /* Set the simulator up for a lesson or a case, and go there. */
  function loadSim(o) {
    const s = S.sim;
    Object.assign(s, {
      lesion: o.lesion || "normal", side: o.side || "R",
      target: { x: 0, y: 0 }, near: false, tilt: 0, fix: "auto", cover: null, alt: false,
      ambient: "bright", lightOn: false, liftLids: false, reflex: false, fatigue: 0, iceUntil: 0,
      hidden: Boolean(o.hidden), caseId: o.caseId || null, anim: null,
    });
    if (o.custom) s.custom = o.custom;
    go("examine");
    if (o.action) setTimeout(() => act(o.action), 350);
  }

  function act(a) {
    const s = S.sim;
    const p = patient();
    switch (a) {
      case "pupils": s.liftLids = true; s.ambient = "bright"; toast("Compare the pupils, then switch the room light to Dim"); break;
      case "centre": s.target = { x: 0, y: 0 }; s.lightOn = true; break;
      case "coverL": s.cover = "L"; toast("Watch the RIGHT eye move to take up fixation"); break;
      case "alternate": s.alt = true; toast("Watch each eye as it is uncovered"); break;
      case "hpattern": startPath(H_PATH); break;
      case "gazeL": s.target = { x: 0.8, y: 0 }; break;
      case "saccade": startPath(SACCADE_PATH, true); break;
      case "near": s.near = true; break;
      case "tiltR": s.tilt = 1; toast("Head tilted to the right shoulder"); break;
      case "down": s.liftLids = true; s.target = { x: 0, y: -0.8 }; break;
      case "dolls": s.reflex = true; s.target = { x: 0.8, y: 0 }; toast("Doll's eye on: head turned, eyes driven by reflex"); break;
      case "fatigue": s.target = { x: 0, y: 0.8 }; toast("Hold the target up and watch the lids"); break;
      default: break;
    }
    if (p) renderControls();
  }

  /* ================= views ================= */

  function go(v) {
    S.view = v;
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("is-on", b.dataset.view === v));
    render();
    window.scrollTo(0, 0);
  }

  function render() {
    view = document.getElementById("view");
    cancelAnimationFrame(raf);
    sim = null;
    view.replaceChildren();
    const fn = { examine: renderExamine, learn: renderLearn, technique: renderTechnique, localize: renderLocalize, cases: renderCases }[S.view];
    (fn || renderExamine)();
  }

  /* ---------- Examine ---------- */

  function renderExamine() {
    const s = S.sim;
    const wrap = el("section", { class: "examine" });

    if (s.hidden) {
      const c = cases.byId(s.caseId);
      wrap.append(el("div", { class: "case-banner" },
        el("span", { text: `Examining: ${c ? c.title : "case"} — diagnosis hidden` }),
        el("div", { class: "btns" },
          el("button", { class: "btn small", text: "Back to questions", onclick: () => { S.openCase = s.caseId; go("cases"); } }),
          el("button", { class: "btn small", text: "Leave case", onclick: () => loadSim({ lesion: "normal" }) }))));
    }

    const stage = svg("svg", { class: "stage", "aria-label": "The patient's eyes. Drag to move the target." });
    const faceObj = face.create(stage);
    const left = el("div", { class: "ex-left" });
    const right = el("div", { class: "ex-right" });
    left.append(el("div", { class: "stage-wrap" }, stage,
      el("p", { class: "stage-hint", text: "Drag anywhere to move the pen torch. You are facing the patient." })));

    // Dragging the target. Pointer events cover mouse, pen and touch.
    let dragging = false;
    const move = (e) => {
      const r = stage.getBoundingClientRect();
      const vb = stage.viewBox.baseVal;
      const x = vb.x + ((e.clientX - r.left) / r.width) * vb.width;
      const y = vb.y + ((e.clientY - r.top) / r.height) * vb.height;
      s.target = face.fromStage(x, y);
    };
    stage.addEventListener("pointerdown", (e) => {
      dragging = true; s.anim = null; s.near = false;
      stage.setPointerCapture(e.pointerId); move(e);
    });
    stage.addEventListener("pointermove", (e) => { if (dragging) move(e); });
    const stop = () => { dragging = false; };
    stage.addEventListener("pointerup", stop);
    stage.addEventListener("pointercancel", stop);

    // Readout
    const dip = svg("svg", { class: "dip", viewBox: "0 0 160 100", "aria-label": "What the patient sees" });
    const r = {
      dev: el("strong", { class: "ro-dev" }), fix: el("span", { class: "ro-fix" }),
      dip, dipText: el("span", { class: "ro-dip" }),
      pupils: el("span"), tor: el("span"), posture: el("span", { class: "ro-posture" }), fatigue: el("span"),
    };
    left.append(el("div", { class: "readout card" },
      el("div", { class: "ro-main" }, el("div", { class: "ro-label", text: "Deviation" }), r.dev, r.fix,
        el("div", { class: "ro-small" }, r.pupils, r.tor, r.fatigue), r.posture),
      el("div", { class: "ro-dipbox" }, el("div", { class: "ro-label", text: "What the patient sees (red glass on R)" }), dip, r.dipText)));

    right.append(el("div", { id: "controls" }), el("div", { id: "notes" }));
    wrap.append(el("div", { class: "ex-cols" }, left, right), el("div", { id: "nine" }));
    view.append(wrap);

    sim = { face: faceObj, readout: r };
    renderControls();
    S.disp = { R: { x: 0, y: 0, tor: 0 }, L: { x: 0, y: 0, tor: 0 } };
    last = 0;
    raf = requestAnimationFrame(tick);
  }

  function seg(options, current, onPick, label) {
    return el("div", { class: "seg", role: "group", "aria-label": label || "" },
      options.map(([v, t]) => el("button", {
        class: "seg-btn" + (current === v ? " is-on" : ""), text: t, "aria-pressed": current === v ? "true" : "false",
        onclick: () => { onPick(v); renderControls(); },
      })));
  }

  function renderControls() {
    const box = document.getElementById("controls");
    if (!box) return;
    const s = S.sim;
    const lesion = lesions.byId(s.lesion);
    const p = patient();

    const rows = [];

    // Lesion picker (hidden for cases, which would give the answer away).
    if (!s.hidden) {
      const select = el("select", { class: "select", "aria-label": "Lesion",
        onchange: (e) => { s.lesion = e.target.value; s.fatigue = 0; s.cover = null; s.alt = false; renderControls(); } });
      for (const g of lesions.groups()) {
        const og = el("optgroup", { label: g.name });
        for (const l of g.items) og.append(el("option", { value: l.id, text: l.name, selected: l.id === s.lesion ? "selected" : null }));
        select.append(og);
      }
      rows.push(el("div", { class: "ctl-row" }, el("label", { class: "ctl-label", text: "Patient" }), select,
        lesion.sided ? seg([["R", "Right"], ["L", "Left"]], s.side, (v) => { s.side = v; }, "Side") : null));
    }

    rows.push(el("div", { class: "ctl-row" }, el("span", { class: "ctl-label", text: "Target" }),
      el("div", { class: "btns" },
        btn("Centre", () => { s.anim = null; s.near = false; s.target = { x: 0, y: 0 }; renderControls(); }),
        btn("H pattern ▸", () => { startPath(H_PATH); renderControls(); }),
        btn("Saccades ▸", () => { startPath(SACCADE_PATH, true); renderControls(); }),
        btn(s.near ? "Near ✓" : "Near (converge)", () => { s.anim = null; s.near = !s.near; renderControls(); }, s.near),
        btn("Up", () => { s.anim = null; s.near = false; s.target = { x: 0, y: 0.8 }; renderControls(); }),
        btn("Down", () => { s.anim = null; s.near = false; s.target = { x: 0, y: -0.8 }; renderControls(); }))));

    rows.push(el("div", { class: "ctl-row" }, el("span", { class: "ctl-label", text: "Cover test" }),
      el("div", { class: "btns" },
        btn("Cover R", () => { s.alt = false; s.cover = "R"; renderControls(); }, s.cover === "R" && !s.alt),
        btn("Cover L", () => { s.alt = false; s.cover = "L"; renderControls(); }, s.cover === "L" && !s.alt),
        btn("Uncover", () => { s.alt = false; s.cover = null; renderControls(); }),
        btn(s.alt ? "Alternate ■" : "Alternate ▸", () => { s.alt = !s.alt; if (!s.alt) s.cover = null; renderControls(); }, s.alt),
        check("See through occluder", s.seeThrough, (v) => { s.seeThrough = v; }))));

    rows.push(el("div", { class: "ctl-row" }, el("span", { class: "ctl-label", text: "Fixing eye" }),
      seg([["auto", "Patient's choice"], ["R", "Right"], ["L", "Left"]], s.fix, (v) => { s.fix = v; }, "Fixing eye")));

    rows.push(el("div", { class: "ctl-row" }, el("span", { class: "ctl-label", text: "Pupils & lids" }),
      seg([["bright", "Bright room"], ["dim", "Dim room"]], s.ambient, (v) => { s.ambient = v; }, "Room light"),
      el("div", { class: "btns" },
        btn(s.lightOn ? "Torch on ✓" : "Shine torch", () => { s.lightOn = !s.lightOn; renderControls(); }, s.lightOn),
        btn(s.liftLids ? "Lids lifted ✓" : "Lift the lids", () => { s.liftLids = !s.liftLids; renderControls(); }, s.liftLids),
        p.fatigable ? btn("Ice pack", () => { s.fatigue = 0; s.iceUntil = Date.now() + 20000; toast("Ice pack for 2 minutes — watch the ptosis"); }) : null)));

    // Facing the patient, their right shoulder is on your left — so the
    // slider runs the same way, and its value is the tilt negated.
    const tilt = el("input", { type: "range", min: -1, max: 1, step: 0.05, value: -s.tilt, class: "range", "aria-label": "Head tilt",
      oninput: (e) => { s.tilt = -Number(e.target.value); tiltOut.textContent = tiltText(s.tilt); } });
    const tiltOut = el("span", { class: "ctl-val", text: tiltText(s.tilt) });
    rows.push(el("div", { class: "ctl-row" }, el("span", { class: "ctl-label", text: "Head" }),
      el("div", { class: "tilt" }, el("span", { class: "tiny", text: "R shoulder" }), tilt, el("span", { class: "tiny", text: "L shoulder" })), tiltOut,
      el("div", { class: "btns" },
        btn("Tilt R", () => { s.tilt = 1; renderControls(); }), btn("Level", () => { s.tilt = 0; renderControls(); }), btn("Tilt L", () => { s.tilt = -1; renderControls(); }),
        check("Doll's eye (reflex)", s.reflex, (v) => { s.reflex = v; }))));

    if (s.lesion === "custom" && !s.hidden) rows.push(customPanel());

    box.replaceChildren(el("div", { class: "controls card" }, rows));
    renderNotes(p);
    renderNine();
  }

  const tiltText = (t) => (Math.abs(t) < 0.05 ? "level" : `${Math.round(Math.abs(t) * 25)}° to ${t > 0 ? "R" : "L"}`);

  function btn(text, onclick, on) {
    return el("button", { class: "btn" + (on ? " is-on" : ""), text, onclick });
  }
  function check(text, on, onchange) {
    return el("label", { class: "check" },
      el("input", { type: "checkbox", checked: on, onchange: (e) => { onchange(e.target.checked); } }), text);
  }

  function customPanel() {
    const s = S.sim;
    const grid = el("div", { class: "custom-grid" });
    for (const side of ["R", "L"]) {
      const col = el("div", { class: "custom-col" }, el("h4", { text: side === "R" ? "Right eye" : "Left eye" }));
      for (const m of ["LR", "MR", "SR", "IR", "IO", "SO"]) {
        const val = s.custom[side][m] == null ? 1 : s.custom[side][m];
        const out = el("span", { class: "ctl-val", text: `${Math.round(val * 100)}%` });
        col.append(el("label", { class: "custom-row" }, el("span", { class: "mono", text: m }),
          el("input", { type: "range", min: 0, max: 1, step: 0.05, value: val, class: "range",
            oninput: (e) => { s.custom[side][m] = Number(e.target.value); out.textContent = `${Math.round(Number(e.target.value) * 100)}%`; },
            onchange: () => renderNine() }), out));
      }
      grid.append(col);
    }
    return el("div", { class: "ctl-row column" }, el("span", { class: "ctl-label", text: "Muscle strength" }), grid,
      btn("Reset all to 100%", () => { s.custom = { R: {}, L: {} }; renderControls(); }));
  }

  function renderNotes(p) {
    const box = document.getElementById("notes");
    if (!box) return;
    const s = S.sim;
    const lesion = lesions.byId(s.lesion);
    const kids = [];
    if (p.other && p.other.length) {
      kids.push(el("h3", { text: "Other findings on examination" }), el("ul", {}, p.other.map((t) => el("li", { text: t }))));
    }
    if (!s.hidden && lesion.notes) {
      const n = lesion.notes;
      const name = lesion.sided ? `${lesion.name} — ${lesions.sideWord(s.side)}` : lesion.name;
      kids.unshift(el("h2", { text: name }));
      kids.push(el("h3", { text: "What to look for" }), el("ul", {}, n.see.map((t) => el("li", { text: t }))));
      if (n.where) kids.push(el("h3", { text: "Where is it?" }), el("p", { text: n.where }));
      if (n.causes) kids.push(el("h3", { text: "Causes" }), el("p", { text: n.causes }));
      if (n.next) kids.push(el("h3", { text: "Next" }), el("p", { text: n.next }));
    }
    box.replaceChildren(kids.length ? el("div", { class: "card notes" }, kids) : "");
  }

  /* The nine positions, as a clinical photograph montage. */
  function renderNine() {
    const box = document.getElementById("nine");
    if (!box) return;
    const s = S.sim;
    const p = patient();
    const fix = fixingEye(p);
    const closed = lidClosed(p);
    const grid = el("div", { class: "nine-grid" });
    for (const pos of anatomy.POSITIONS) {
      const target = { x: pos.x * 0.8, y: pos.y * 0.75 };
      const sol = model.solve(p, target, { fix, tilt: s.tilt, liftLids: true, fusion: !closed.R && !closed.L });
      const mini = svg("svg", { class: "mini" });
      face.create(mini, { mini: true }).update({
        eyes: { R: sol.R, L: sol.L }, pupils: model.pupils(p, { ambient: s.ambient }),
        ptosis: { R: Math.min(p.ptosis.R, 0.2), L: Math.min(p.ptosis.L, 0.2) }, lidRetract: p.lidRetract,
        lowerLidUp: p.lowerLidUp, proptosis: p.proptosis, tiltDeg: 0, cover: null,
      });
      grid.append(el("div", { class: "nine-cell kind-" + pos.kind },
        el("div", { class: "nine-head" }, el("span", { text: pos.label }),
          pos.tests.length ? el("span", { class: "mono tiny", text: pos.tests.join(" · ") }) : null),
        mini,
        el("div", { class: "nine-dev", text: sol.fused ? "Aligned" : model.describe(sol.dev) })));
    }
    const kids = [
      el("h2", { text: "Nine positions of gaze" }),
      el("p", { class: "muted", text: "As photographed in clinic, facing the patient: their right gaze is in YOUR left column. Lids lifted. Yoke muscles shown in the six cardinal positions." }),
      grid,
    ];

    // The three-step test, checked against the model.
    if (!s.hidden) {
      const ts = model.measureThreeStep(p);
      if (ts.hyper) {
        const reveal = el("div", { class: "threestep is-hidden" },
          el("ol", {},
            el("li", { text: `Hypertropia in primary position: ${ts.hyper === "R" ? "right" : "left"} eye is higher.` }),
            el("li", { text: `Worse on gaze to the patient's ${ts.worseGaze === "R" ? "right" : "left"}.` }),
            el("li", { text: `Worse with the head tilted to the ${ts.worseTilt === "R" ? "right" : "left"} shoulder.` })),
          el("p", {}, "The three steps point to: ", el("strong", { text: muscleName(ts.muscle) })),
          ["ted", "blowout", "mg", "cn3", "cn3spare", "cavernous", "cn3nuc", "weber", "uncal", "cn3inf", "cn3sup"].includes(s.lesion)
            ? el("p", { class: "warn", text: "Careful: this patient does not have a single paretic vertical muscle, so the three-step answer is misleading — the test assumes one." })
            : null);
        kids.push(el("div", { class: "card" }, el("h3", { text: "Three-step test" }),
          el("p", { class: "muted", text: "Do it yourself on the face above (tilt slider, gaze right and left), then check." }),
          btn("Show the three steps", (e) => { reveal.classList.remove("is-hidden"); e.target.remove(); }), reveal));
      }
    }
    box.replaceChildren(el("div", { class: "card" }, kids));
  }

  function muscleName(code) {
    if (!code) return "—";
    const side = code[0] === "R" ? "Right" : "Left";
    const m = anatomy.MUSCLES[code.slice(1)];
    return `${side} ${m ? m.name.toLowerCase() : code} (${code})`;
  }

  /* ---------- Learn ---------- */

  function renderLearn() {
    const wrap = el("section", { class: "learn" });
    wrap.append(el("h1", { text: "Learn" }),
      el("p", { class: "lede", text: "Six muscles, three nerves, and a handful of rules. Each muscle card can be weakened in the simulator." }));

    // Muscles
    const mg = el("div", { class: "muscle-grid" });
    for (const [code, m] of Object.entries(anatomy.MUSCLES)) {
      mg.append(el("div", { class: "card muscle" },
        el("div", { class: "muscle-head" }, el("span", { class: "mono badge", text: code }), el("h3", { text: m.name })),
        el("p", { class: "tiny muted", text: `Nerve: ${m.nerve}` }),
        el("dl", {},
          el("dt", { text: "Primary" }), el("dd", { text: m.primary }),
          el("dt", { text: "Secondary" }), el("dd", { text: m.secondary }),
          el("dt", { text: "Tertiary" }), el("dd", { text: m.tertiary }),
          el("dt", { text: "Test it" }), el("dd", { text: m.testedIn })),
        el("p", { class: "tiny", text: m.note }),
        btn("Weaken right " + code + " ▸", () => loadSim({ lesion: "custom", custom: { R: { [code]: 0 }, L: {} }, action: "hpattern" }))));
    }
    wrap.append(el("h2", { text: "The six muscles" }), mg);

    // Positions
    const pg = el("div", { class: "pos-grid" });
    for (const pos of anatomy.POSITIONS) {
      pg.append(el("div", { class: "pos-cell kind-" + pos.kind },
        el("strong", { text: pos.label }), el("span", { class: "tiny", text: pos.kind }),
        el("span", { class: "mono", text: pos.tests.join(" + ") || "—" })));
    }
    wrap.append(el("h2", { text: "Positions of gaze" }),
      el("p", { class: "muted", text: "Drawn as you face the patient: the patient's right gaze is on your left. In the six cardinal positions one muscle of each eye is the main mover — the 'yoke' pair." }),
      pg,
      el("div", { class: "card" }, el("h3", { text: "The memory aid" }),
        el("p", { text: "Recti act vertically when the eye is ABducted; obliques act vertically when it is ADducted. Obliques do the opposite of their name: the SUPERIOR oblique moves the eye DOWN (in adduction), the INFERIOR oblique UP. LR6 SO4 — everything else III." })));

    // Laws
    wrap.append(el("h2", { text: "Rules you will use" }),
      anatomy.LAWS.map((l) => el("div", { class: "card" }, el("h3", { text: l.name }), el("p", { text: l.text }))));

    // Nerves
    wrap.append(el("h2", { text: "The nerves, segment by segment" }),
      el("p", { class: "muted", text: "The pattern of weakness says which nerve. The company it keeps says where." }));
    for (const n of anatomy.NERVES) {
      const d = el("details", { class: "card nerve" }, el("summary", {}, el("strong", { text: n.name }), el("span", { class: "tiny muted", text: " — " + n.supplies })));
      for (const sg of n.segments) {
        d.append(el("div", { class: "segment" }, el("h4", { text: sg.where }),
          el("p", { class: "tiny muted", text: "Neighbours: " + sg.company }), el("p", { text: sg.sign })));
      }
      wrap.append(d);
    }

    wrap.append(el("h2", { text: "Supranuclear control" }),
      el("p", { class: "muted", text: "Above the nuclei, the brain moves both eyes together. Lesions here give GAZE palsies (both eyes) — no diplopia, except in skew and INO — and reflex movements (doll's eyes) can often get past them." }),
      anatomy.SUPRANUCLEAR.map((x) => el("div", { class: "card" }, el("h3", { text: x.name }), el("p", { class: "tiny muted", text: x.role }), el("p", { text: x.lesion }))));

    view.append(wrap);
  }

  /* ---------- Technique ---------- */

  function renderTechnique() {
    const wrap = el("section", { class: "technique" });
    wrap.append(el("h1", { text: "Examining a real patient" }),
      el("p", { class: "lede", text: "In the order you would do it. Where a step has something to see, 'Show me' sets up the simulator on a patient who has it." }));
    for (const st of technique.STEPS) {
      const card = el("div", { class: "card step" }, el("h3", { text: st.title }),
        el("ul", {}, st.how.map((t) => el("li", { text: t }))));
      if (st.pitfall) card.append(el("p", { class: "pitfall" }, el("strong", { text: "Pitfall: " }), st.pitfall));
      if (st.try) card.append(btn("Show me: " + st.try.label + " ▸", () => loadSim(st.try)));
      wrap.append(card);
    }
    view.append(wrap);
  }

  /* ---------- Localize ---------- */

  function renderLocalize() {
    const wrap = el("section", { class: "localize" });
    const results = el("div", { class: "results" });
    wrap.append(el("h1", { text: "Localise the lesion" }),
      el("p", { class: "lede", text: "Tick what you found. First the pattern (which nerve), then the company it keeps (where along it). 'Ipsilateral' means the side of the eye with the problem." }));

    const update = () => {
      const ranked = localize.rank(S.findings);
      results.replaceChildren();
      if (!S.findings.size) {
        results.append(el("p", { class: "muted", text: "Nothing ticked yet. Start with the movement pattern." }));
        return;
      }
      if (!ranked.length) {
        results.append(el("p", { class: "muted", text: "No site fits all of those. Check the pattern — or think of myasthenia, which fits nothing." }));
        return;
      }
      ranked.slice(0, 5).forEach((r, i) => {
        const site = r.site;
        results.append(el("div", { class: "card result" + (i === 0 ? " is-top" : "") },
          el("div", { class: "result-head" }, el("span", { class: "badge", text: site.nerve }), el("h3", { text: site.where })),
          el("p", { text: site.why }),
          el("p", { class: "tiny" }, el("strong", { text: "Fits: " }), r.matched.concat(r.support).map(localize.label).join("; ")),
          r.against.length ? el("p", { class: "tiny warn" }, el("strong", { text: "Against: " }), r.against.map(localize.label).join("; ")) : null,
          el("p", { class: "tiny" }, el("strong", { text: "Next: " }), site.next),
          site.case ? btn("Examine a patient like this ▸", () => loadSim({ lesion: site.case, side: "R" })) : null));
      });
    };

    for (const g of localize.FINDINGS) {
      const fs = el("fieldset", { class: "card findings" }, el("legend", { text: g.group }));
      for (const it of g.items) {
        fs.append(el("label", { class: "chip" + (S.findings.has(it.id) ? " is-on" : "") },
          el("input", { type: "checkbox", checked: S.findings.has(it.id), onchange: (e) => {
            if (e.target.checked) S.findings.add(it.id); else S.findings.delete(it.id);
            e.target.parentNode.classList.toggle("is-on", e.target.checked);
            update();
          } }), it.label));
      }
      wrap.append(fs);
    }
    wrap.append(el("div", { class: "results-head" }, el("h2", { text: "Where is it?" }),
      btn("Clear", () => { S.findings.clear(); render(); })), results);
    update();
    view.append(wrap);
  }

  /* ---------- Cases ---------- */

  /* Shuffle the options of a question the same way every time, so the
     right answer is not always first and a revisit looks the same. */
  function order(caseId, qi, n) {
    let h = 0;
    for (const ch of caseId + ":" + qi) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const idx = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      h = (h * 1103515245 + 12345) >>> 0;
      const j = h % (i + 1);
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
  }

  function caseScore(c) {
    const a = S.answers[c.id] || [];
    const done = c.questions.filter((_, i) => a[i] != null).length;
    const right = c.questions.filter((qq, i) => a[i] === qq.answer).length;
    return { done, right, total: c.questions.length };
  }

  function renderCases() {
    const wrap = el("section", { class: "cases" });
    if (S.openCase) { renderCase(wrap, cases.byId(S.openCase)); view.append(wrap); return; }

    wrap.append(el("h1", { text: "Cases" }),
      el("p", { class: "lede", text: "Read, examine the patient in the simulator with the diagnosis hidden, then answer. Primary cases are single, classic lesions. Secondary cases make you use the company a palsy keeps — and include the mimics." }));
    for (const [tier, title] of [["primary", "Primary cases"], ["secondary", "Secondary cases"]]) {
      wrap.append(el("h2", { text: title }));
      const list = el("div", { class: "case-list" });
      for (const c of cases.CASES.filter((x) => x.tier === tier)) {
        const sc = caseScore(c);
        list.append(el("button", { class: "card case-item", onclick: () => { S.openCase = c.id; render(); } },
          el("strong", { text: c.title }),
          el("span", { class: "tiny muted", text: c.vignette.slice(0, 90) + "…" }),
          el("span", { class: "score" + (sc.done === sc.total ? (sc.right === sc.total ? " is-good" : " is-mixed") : ""),
            text: sc.done ? `${sc.right}/${sc.total}` : "new" })));
      }
      wrap.append(list);
    }
    const all = cases.CASES.reduce((a, c) => { const s = caseScore(c); return { r: a.r + s.right, t: a.t + s.total }; }, { r: 0, t: 0 });
    wrap.append(el("p", { class: "muted" }, `Score so far: ${all.r} of ${all.t}. `,
      btn("Reset scores", () => { S.answers = {}; save({ answers: {} }); render(); })));
    view.append(wrap);
  }

  function renderCase(wrap, c) {
    if (!c) { S.openCase = null; return renderCases(); }
    const lesion = lesions.byId(c.lesion);
    const answers = S.answers[c.id] || [];
    const sc = caseScore(c);

    wrap.append(
      btn("‹ All cases", () => { S.openCase = null; render(); }),
      el("div", { class: "card case" },
        el("span", { class: "badge", text: c.tier === "primary" ? "Primary case" : "Secondary case" }),
        el("h1", { text: c.title }),
        el("p", { class: "vignette", text: c.vignette }),
        btn("Examine this patient ▸", () => loadSim({ lesion: c.lesion, side: c.side, hidden: true, caseId: c.id }))));

    c.questions.forEach((qq, qi) => {
      const chosen = answers[qi];
      const card = el("div", { class: "card question" }, el("h3", { text: `${qi + 1}. ${qq.text}` }));
      const opts = el("div", { class: "options" });
      for (const oi of order(c.id, qi, qq.options.length)) {
        let cls = "option";
        if (chosen != null) {
          if (oi === qq.answer) cls += " is-right";
          else if (oi === chosen) cls += " is-wrong";
        }
        opts.append(el("button", { class: cls, text: qq.options[oi], disabled: chosen != null ? "disabled" : null,
          onclick: () => {
            const a = (S.answers[c.id] = (S.answers[c.id] || []).slice());
            a[qi] = oi;
            save({ answers: S.answers });
            render();
          } }));
      }
      card.append(opts);
      if (chosen != null) {
        card.append(el("p", { class: "explain" },
          el("strong", { text: chosen === qq.answer ? "Correct. " : "Not quite. " }), qq.explain));
      }
      wrap.append(card);
    });

    if (sc.done === sc.total) {
      const name = lesion.sided ? `${lesion.name} — ${lesions.sideWord(c.side)}` : lesion.name;
      wrap.append(el("div", { class: "card reveal" },
        el("h3", { text: `Diagnosis: ${name}` }),
        el("p", { text: `You scored ${sc.right} of ${sc.total}.` }),
        el("div", { class: "btns" },
          btn("Open in the simulator with notes ▸", () => loadSim({ lesion: c.lesion, side: c.side })),
          btn("Try again", () => { delete S.answers[c.id]; save({ answers: S.answers }); render(); }))));
    }
  }

  GZ.ui = { go, render, loadSim, state: S };
})(window.GZ);
