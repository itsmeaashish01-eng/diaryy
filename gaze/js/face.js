/* ================================================
   GAZE LAB — face.js
   Draws the patient, as the examiner sees them: facing you, so the
   patient's RIGHT eye is on YOUR left. Labels say so on screen.

   Built once, then moved by changing attributes — the simulator
   redraws every animation frame, and rebuilding an SVG sixty times a
   second on a phone is how a page gets warm in the hand.

   What it shows, and why each is there:
     - iris and pupil, moved by the model;
     - the upper lid, which follows the eye down (and doesn't, in lid
       lag), droops in ptosis and retracts in thyroid eye disease and
       Collier's sign;
     - the corneal light reflex from the pen torch, for Hirschberg;
     - a mark at 12 o'clock on each iris, turned by torsion (drawn at
       double size — real torsion is hard to see, which is the point
       of teaching it);
     - an occluder for the cover tests.
   ================================================ */
(function (GZ) {
  "use strict";

  const { svg, clamp } = GZ.util;
  let uid = 0;

  const CENTRE = { R: { x: 118, y: 140 }, L: { x: 242, y: 140 } };
  const IRIS_R = 17;
  const H_RANGE = 30, V_RANGE = 20;     // px per unit of gaze
  const REFLEX = 16;                    // px of reflex shift per unit of deviation

  /* Map the patient-frame target to the stage, and back. */
  const toStage = (t) => ({ x: 180 + t.x * 160, y: 140 - t.y * 120 });
  const fromStage = (x, y) => ({ x: clamp((x - 180) / 160, -1, 1), y: clamp((140 - y) / 120, -1, 1) });

  function create(root, opts) {
    opts = opts || {};
    const id = `gz${++uid}`;
    root.setAttribute("viewBox", opts.mini ? "34 92 292 96" : "0 0 360 280");
    root.setAttribute("class", (root.getAttribute("class") || "") + " face");
    root.setAttribute("role", "img");

    const defs = svg("defs");
    const head = svg("g");
    root.append(defs, head);

    head.append(
      svg("ellipse", { cx: 180, cy: 180, rx: 168, ry: 200, class: "skin" }),
      svg("path", { d: "M180 150 C172 190 166 214 160 232 Q180 244 200 232 C194 214 188 190 180 150", class: "nose" })
    );

    const parts = {};
    for (const s of ["R", "L"]) {
      const c = CENTRE[s];
      const almond = `M${c.x - 44} ${c.y} Q${c.x} ${c.y - 46} ${c.x + 44} ${c.y} Q${c.x} ${c.y + 40} ${c.x - 44} ${c.y} Z`;
      const clip = svg("clipPath", { id: `${id}-clip-${s}` }, svg("path", { d: almond }));
      defs.append(clip);

      const g = svg("g");
      const globe = svg("g");
      const sclera = svg("path", { d: almond, class: "sclera" });
      const inner = svg("g", { "clip-path": `url(#${id}-clip-${s})` });
      const iris = svg("circle", { r: IRIS_R, class: "iris" });
      const ring = svg("circle", { r: IRIS_R, class: "iris-ring" });
      const mark = svg("line", { class: "iris-mark" });
      const pupil = svg("circle", { class: "pupil" });
      const reflex = svg("circle", { r: 2.6, class: "reflex" });
      inner.append(iris, mark, ring, pupil, reflex);
      globe.append(sclera, inner);

      const lower = svg("path", { class: "skin lid" });
      const upper = svg("path", { class: "skin lid" });
      const margin = svg("path", { class: "lid-margin" });
      const crease = svg("path", { class: "crease" });
      const brow = svg("path", {
        d: `M${c.x - 50} ${c.y - 44} Q${c.x} ${c.y - 66} ${c.x + 50} ${c.y - 46}`,
        class: "brow",
      });
      const occluder = svg("g", { class: "occluder" },
        svg("rect", { x: c.x - 60, y: c.y - 44, width: 120, height: 88, rx: 16 }),
        svg("rect", { x: c.x - 7, y: c.y + 40, width: 14, height: 60, rx: 5 }));
      g.append(globe, lower, upper, margin, crease, brow, occluder);
      head.append(g);
      parts[s] = { globe, iris, ring, mark, pupil, reflex, upper, lower, margin, crease, occluder };
    }

    // The target: a pen torch, drawn bigger when it is brought near.
    const target = svg("g", { class: "target" },
      svg("circle", { r: 14, class: "target-glow" }),
      svg("circle", { r: 6, class: "target-bulb" }));
    let labels = null;
    if (!opts.mini) {
      labels = svg("g", { class: "side-labels" },
        svg("text", { x: 12, y: 270, text: "Patient's RIGHT" }),
        svg("text", { x: 348, y: 270, "text-anchor": "end", text: "Patient's LEFT" }));
      root.append(labels, target);
    }

    function update(v) {
      head.setAttribute("transform", `rotate(${-(v.tiltDeg || 0)} 180 160)`);

      for (const s of ["R", "L"]) {
        const P = parts[s], c = CENTRE[s];
        const e = v.eyes[s] || { x: 0, y: 0, tor: 0 };
        const prop = (v.proptosis && v.proptosis[s]) || 0;
        const k = 1 + 0.06 * prop;
        P.globe.setAttribute("transform",
          `translate(${c.x} ${c.y}) scale(${k * (v.retract ? 0.97 : 1)}) translate(${-c.x} ${-c.y})`);

        const ix = c.x + clamp(e.x, -1.2, 1.2) * H_RANGE;
        const iy = c.y - clamp(e.y, -1.2, 1.2) * V_RANGE;
        for (const el of [P.iris, P.ring]) { el.setAttribute("cx", ix); el.setAttribute("cy", iy); }
        const mm = (v.pupils && v.pupils[s]) || 3;
        P.pupil.setAttribute("cx", ix); P.pupil.setAttribute("cy", iy);
        P.pupil.setAttribute("r", clamp(mm * 1.9, 2.5, IRIS_R - 2));

        const ang = (s === "R" ? -1 : 1) * 2 * (e.tor || 0);
        P.mark.setAttribute("x1", ix); P.mark.setAttribute("x2", ix);
        P.mark.setAttribute("y1", iy - IRIS_R + 1); P.mark.setAttribute("y2", iy - IRIS_R + 7);
        P.mark.setAttribute("transform", `rotate(${ang} ${ix} ${iy})`);

        const rf = v.reflex && v.reflex[s];
        P.reflex.style.display = rf ? "" : "none";
        if (rf) {
          P.reflex.setAttribute("cx", ix + clamp(rf.x, -1.5, 1.5) * REFLEX);
          P.reflex.setAttribute("cy", iy - clamp(rf.y, -1.5, 1.5) * REFLEX);
        }

        // Upper lid margin height at the centre of the eye.
        const ptosis = (v.ptosis && v.ptosis[s]) || 0;
        const retract = (v.lidRetract && v.lidRetract[s]) || 0;
        const follow = e.y < 0 ? (retract > 0 ? 3 : 12) : 7;   // lid lag: it doesn't follow down
        let m = c.y - 15 - e.y * follow + ptosis * 27 - retract * 8 - prop * 3;
        m = clamp(m, c.y - 30, c.y + 19);
        const up = `M${c.x - 60} ${c.y - 70} L${c.x - 60} ${c.y + 2} L${c.x - 44} ${c.y} ` +
          `Q${c.x} ${2 * m - c.y} ${c.x + 44} ${c.y} L${c.x + 60} ${c.y + 2} L${c.x + 60} ${c.y - 70} Z`;
        P.upper.setAttribute("d", up);
        P.margin.setAttribute("d", `M${c.x - 44} ${c.y} Q${c.x} ${2 * m - c.y} ${c.x + 44} ${c.y}`);
        P.crease.setAttribute("d", `M${c.x - 40} ${c.y - 10} Q${c.x} ${2 * (m - 14 - ptosis * 4) - c.y + 10} ${c.x + 40} ${c.y - 10}`);

        const lowUp = (v.lowerLidUp && v.lowerLidUp[s]) || 0;
        const ml = c.y + 19 - lowUp * 5 + (e.y < 0 ? e.y * 3 : 0);
        P.lower.setAttribute("d", `M${c.x - 60} ${c.y + 70} L${c.x - 60} ${c.y - 2} L${c.x - 44} ${c.y} ` +
          `Q${c.x} ${2 * ml - c.y} ${c.x + 44} ${c.y} L${c.x + 60} ${c.y - 2} L${c.x + 60} ${c.y + 70} Z`);

        const covered = v.cover === s;
        P.occluder.style.display = covered ? "" : "none";
        P.occluder.setAttribute("class", "occluder" + (v.seeThrough ? " is-clear" : ""));
      }

      if (labels) {
        target.style.display = v.target ? "" : "none";
        if (v.target) {
          const p = v.target.near ? { x: 180, y: 160 } : toStage(v.target);
          const k = v.target.near ? 1.7 : 1;
          target.setAttribute("transform", `translate(${p.x} ${p.y}) scale(${k})`);
          target.setAttribute("class", "target" + (v.torch ? " is-lit" : ""));
        }
      }
    }

    return { update };
  }

  GZ.face = { create, toStage, fromStage };
})(window.GZ);
