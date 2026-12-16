/* ================================================
   GAZE LAB — lesions.js
   The library of patients the simulator can become.

   A lesion is not a picture of a palsy. It is a set of muscle
   strengths, supranuclear gates and pupil/lid settings, and the model
   (model.js) works out what the eyes do from those. So the cover test,
   the three-step test, the diplopia pattern and the difference between
   primary and secondary deviation are not drawn by hand for each
   lesion — they fall out of the physiology, the way they do in a
   patient. If a lesion here looks wrong in the simulator, the fix
   belongs in its settings, not in a special case in the drawing.

   Sides are the patient's: "R" is the patient's right eye.
   ================================================ */
(function (GZ) {
  "use strict";

  const SIDES = ["R", "L"];
  const other = (s) => (s === "R" ? "L" : "R");
  const sideWord = (s) => (s === "R" ? "right" : "left");

  /* A healthy patient. Every lesion starts here and changes only what
     it damages. */
  function healthy() {
    const muscles = () => ({ LR: 1, MR: 1, SR: 1, IR: 1, IO: 1, SO: 1 });
    const pupil = () => ({ bright: 3, dim: 5.5, light: 1, near: 1 });
    return {
      m: { R: muscles(), L: muscles() },
      // How far each eye can be moved at all, whatever the drive: a
      // tethered or trapped muscle limits the range (restriction).
      restrict: { R: { abd: 1, add: 1, up: 1, down: 1 }, L: { abd: 1, add: 1, up: 1, down: 1 } },
      // A fixed offset of the resting position, in eye-local units
      // (x + abducts, y + elevates). Used for restriction, not paresis.
      tether: { R: { x: 0, y: 0 }, L: { x: 0, y: 0 } },
      ptosis: { R: 0, L: 0 },
      lidRetract: { R: 0, L: 0 },
      lowerLidUp: { R: 0, L: 0 },
      proptosis: { R: 0, L: 0 },
      pupil: { R: pupil(), L: pupil() },
      // MLF lesion on that side: that eye cannot adduct on side gaze.
      ino: { R: false, L: false },
      // Conjugate horizontal gaze gain towards the patient's R / L.
      gaze: { R: 1, L: 1 },
      gazeReflex: true,      // do doll's eyes overcome the gaze palsy?
      conj: 0,               // tonic conjugate deviation (world x)
      up: 1, down: 1,
      vertReflex: true,
      convergence: 1,
      nystagmus: { abducting: { R: false, L: false }, convRetraction: false },
      fatigable: false,
      headTilt: 0,           // compensatory tilt, degrees, + = to the patient's right shoulder
      posture: "",
      other: [],
    };
  }

  const LIB = [];
  const def = (o) => LIB.push(o);

  /* ---- normal ------------------------------------------------------ */

  def({
    id: "normal", group: "Normal", name: "Normal eye movements", sided: false,
    build() {},
    notes: {
      see: ["Eyes aligned in all nine positions — the corneal light reflex sits in the same place in each pupil.",
        "No movement on cover–uncover or alternate cover.",
        "Pupils equal and reactive to light and near."],
      where: "Nothing to localise. Use this to learn what normal looks like before you look for abnormal.",
      causes: "", next: "",
    },
  });

  /* ---- III --------------------------------------------------------- */

  const iii = (p, s) => { Object.assign(p.m[s], { MR: 0, SR: 0, IR: 0, IO: 0 }); };
  const blownPupil = (p, s) => { p.pupil[s] = { bright: 7, dim: 7.5, light: 0, near: 0 }; };

  def({
    id: "cn3", group: "Oculomotor (III)", name: "Complete III — pupil involved", sided: true,
    build(p, s) { iii(p, s); p.ptosis[s] = 0.95; blownPupil(p, s); p.posture = "Usually none — the ptosis hides the diplopia."; },
    notes: {
      see: ["Complete ptosis — lift the lid to examine (and to give the patient diplopia).",
        "Eye 'down and out': exotropia and mild hypotropia in primary position (LR and SO unopposed).",
        "Cannot adduct, elevate or depress.",
        "Pupil dilated and unreactive to light and near — anisocoria worse in BRIGHT light.",
        "IV is intact: on attempted downgaze the eye intorts (watch the iris mark rotate)."],
      where: "Anywhere along the nerve, but a painful pupil-involving III localises the urgent cause: compression in the subarachnoid space, where the pupil fibres run on the outside of the nerve.",
      causes: "Posterior communicating artery aneurysm (until proven otherwise), uncal herniation, tumour, trauma.",
      next: "Emergency CT angiogram (or MRA) the same day. A ruptured or expanding aneurysm kills.",
    },
  });

  def({
    id: "cn3spare", group: "Oculomotor (III)", name: "Complete III — pupil spared", sided: true,
    build(p, s) { iii(p, s); p.ptosis[s] = 0.9; },
    notes: {
      see: ["Ptosis, eye down and out, no adduction, elevation or depression.",
        "Pupil normal size and reactive — compare in bright light.",
        "Often painful (periorbital ache) — pain does not exclude a microvascular cause."],
      where: "Ischaemia of the core of the nerve (vasa nervorum); the superficial pupillomotor fibres survive. The pupil-sparing rule applies only when the motor palsy is COMPLETE.",
      causes: "Diabetes, hypertension, age >50 (microvascular). Giant cell arteritis in the elderly.",
      next: "Glucose/HbA1c, BP, lipids; ESR/CRP if over 50. Many centres now image every III (CTA/MRA) — a partial palsy with a spared pupil is NOT reassuring. Recovery expected in 8–12 weeks; no recovery or aberrant regeneration means imaging.",
    },
  });

  def({
    id: "cn3sup", group: "Oculomotor (III)", name: "III — superior division", sided: true,
    build(p, s) { p.m[s].SR = 0; p.ptosis[s] = 0.75; },
    notes: {
      see: ["Ptosis and an elevation deficit, worst up and out.", "Adduction, depression and the pupil are normal."],
      where: "Superior division of III: anterior cavernous sinus, superior orbital fissure or orbit — occasionally from a more proximal lesion.",
      causes: "Orbital or cavernous mass, inflammation, aneurysm, microvascular.",
      next: "MRI of orbits and cavernous sinus with contrast.",
    },
  });

  def({
    id: "cn3inf", group: "Oculomotor (III)", name: "III — inferior division", sided: true,
    build(p, s) { Object.assign(p.m[s], { MR: 0, IR: 0, IO: 0 }); blownPupil(p, s); },
    notes: {
      see: ["No ptosis.", "Cannot adduct or depress; elevation in adduction weak (IO).", "Dilated pupil — the parasympathetic fibres travel with the branch to IO."],
      where: "Inferior division: anterior cavernous sinus or orbit.",
      causes: "Orbital or cavernous mass, trauma, aneurysm.",
      next: "MRI orbits/cavernous sinus with contrast; vascular imaging if the pupil is involved.",
    },
  });

  def({
    id: "cn3nuc", group: "Oculomotor (III)", name: "III — nuclear", sided: true,
    build(p, s, o) {
      Object.assign(p.m[s], { MR: 0, IR: 0, IO: 0, SR: 0 });
      p.m[o].SR = 0.2;                       // the crossed SR subnucleus
      p.ptosis[s] = 0.8; p.ptosis[o] = 0.8;  // one central caudal subnucleus for both lids
      blownPupil(p, s);
    },
    notes: {
      see: ["Ipsilateral III palsy.", "BILATERAL ptosis.", "The OTHER eye cannot elevate well either (contralateral SR)."],
      where: "Oculomotor nucleus in the dorsal midbrain. The rules: a unilateral III with normal elevation of the other eye is not nuclear; bilateral ptosis with unilateral III points to the nucleus.",
      causes: "Midbrain infarct (top of basilar), haemorrhage, demyelination, tumour.",
      next: "MRI brain with DWI.",
    },
  });

  /* ---- IV ---------------------------------------------------------- */

  def({
    id: "cn4", group: "Trochlear (IV)", name: "IV palsy", sided: true,
    build(p, s, o) {
      // Most acquired IV palsies are paretic, not paralytic.
      p.m[s].SO = 0.2;
      p.headTilt = s === "R" ? -12 : 12;
      p.posture = `Head tilted to the ${sideWord(o)} shoulder, chin down.`;
    },
    notes: {
      see: ["Hypertropia of the affected eye in primary position — small.",
        "Worse looking down and to the OPPOSITE side (eye adducted and depressed).",
        "Worse with the head tilted TOWARDS the affected side (Bielschowsky).",
        "Excyclotorsion — the patient may describe tilted images.",
        "Compensatory head tilt away from the affected side."],
      where: "Use the Park–Bielschowsky three-step test to name the muscle. Nuclear or fascicular lesions give a palsy of the OPPOSITE eye.",
      causes: "Head trauma (often bilateral), microvascular, decompensated congenital palsy (old photos show the head tilt; large vertical fusional range).",
      next: "Microvascular work-up if over 50; MRI if there are other neurological signs, no improvement, or no clear cause.",
    },
  });

  def({
    id: "cn4bi", group: "Trochlear (IV)", name: "Bilateral IV palsy", sided: false,
    build(p) { p.m.R.SO = 0.1; p.m.L.SO = 0.1; p.posture = "Chin down."; },
    notes: {
      see: ["Alternating hypertropia: right hyper on left gaze, left hyper on right gaze.",
        "Right hyper on right head tilt AND left hyper on left tilt.",
        "Large excyclotorsion (>10°) and a V-pattern (more eso looking down)."],
      where: "Both trochlear nerves — at the anterior medullary velum where they decussate together.",
      causes: "Severe closed head injury.",
      next: "CT/MRI after trauma; prisms or surgery once stable.",
    },
  });

  /* ---- VI ---------------------------------------------------------- */

  const faceTurn = (p, s) => { p.posture = `Face turned to the ${sideWord(s)} (eyes held in the opposite field, where they are aligned).`; };

  def({
    id: "cn6", group: "Abducens (VI)", name: "VI palsy — complete", sided: true,
    build(p, s) { p.m[s].LR = 0; faceTurn(p, s); },
    notes: {
      see: ["Esotropia in primary position.", "The eye cannot abduct past the midline.",
        "Horizontal uncrossed diplopia, worse at DISTANCE and looking TOWARDS the affected side.",
        "Compensatory face turn towards the affected side."],
      where: "Isolated: microvascular (subarachnoid/cavernous) or raised ICP. Add the neighbours: VII + hemiparesis = pons; ear pain + V = petrous apex; Horner = cavernous sinus; bilateral + papilloedema = raised ICP.",
      causes: "Microvascular, raised intracranial pressure, tumour (clivus, nasopharynx), trauma, Wernicke's, MS in the young.",
      next: "Check fundi for papilloedema. Microvascular work-up if over 50 with risk factors; MRI if young, other signs, or no recovery in 3 months.",
    },
  });

  def({
    id: "cn6p", group: "Abducens (VI)", name: "VI palsy — partial", sided: true,
    build(p, s) { p.m[s].LR = 0.45; faceTurn(p, s); },
    notes: {
      see: ["Small esotropia in primary position, increasing on gaze towards the affected side.",
        "Abduction is slow and incomplete.",
        "Compare primary deviation (good eye fixing) with secondary deviation (make the paretic eye fix) — the secondary is larger (Hering)."],
      where: "As for complete VI palsy.", causes: "As for complete VI palsy.",
      next: "As for complete VI palsy.",
    },
  });

  def({
    id: "cn6bi", group: "Abducens (VI)", name: "Bilateral VI palsy", sided: false,
    build(p) { p.m.R.LR = 0.3; p.m.L.LR = 0.3; p.other = ["Papilloedema on fundoscopy", "Headache worse lying down / on waking"]; },
    notes: {
      see: ["Esotropia in primary position, worse at distance.", "Neither eye abducts fully.", "Look at the fundi."],
      where: "Both VI nerves on their long course up the clivus — raised ICP stretches them (a 'false localising' sign), or a clival lesion.",
      causes: "Raised ICP (IIH, tumour, venous sinus thrombosis), clival chordoma, meningitis, Wernicke's, trauma.",
      next: "Urgent MRI with MR venogram; lumbar puncture with opening pressure once a mass is excluded.",
    },
  });

  def({
    id: "cn6nuc", group: "Abducens (VI)", name: "VI nucleus (horizontal gaze palsy)", sided: true,
    build(p, s) { p.gaze[s] = 0; p.gazeReflex = false; p.other = [`${s === "R" ? "Right" : "Left"} lower motor neurone facial weakness`]; },
    notes: {
      see: ["Neither eye can look to the affected side.", "Doll's-eye manoeuvre does NOT overcome it.", "Usually with an ipsilateral LMN VII (the facial fascicle loops round the nucleus)."],
      where: "The VI nucleus contains the interneurons that drive the other eye's MR — so a nuclear lesion is a GAZE palsy, never an isolated abduction deficit.",
      causes: "Pontine infarct, demyelination, tumour, Wernicke's, Möbius (congenital).",
      next: "MRI brain with DWI.",
    },
  });

  /* ---- supranuclear / internuclear --------------------------------- */

  def({
    id: "ino", group: "Supranuclear & internuclear", name: "Internuclear ophthalmoplegia (INO)", sided: true,
    build(p, s, o) { p.ino[s] = true; p.nystagmus.abducting[o] = true; },
    notes: {
      see: ["Primary position usually aligned.",
        "On gaze AWAY from the lesion the eye on the lesion side fails to adduct (or adducts slowly — best seen with saccades).",
        "The abducting (other) eye has nystagmus.",
        "Convergence is preserved — try a near target.",
        "Doll's eyes do not help: the MLF carries the vestibular signal too."],
      where: "MLF on the side of the adduction deficit (named for the eye that fails to adduct).",
      causes: "Young: multiple sclerosis (often bilateral). Older: brainstem infarct. Also Wernicke's, tumour, trauma. MG can mimic a 'pseudo-INO'.",
      next: "MRI brain with DWI; in the young, look for other demyelinating lesions.",
    },
  });

  def({
    id: "inobi", group: "Supranuclear & internuclear", name: "Bilateral INO", sided: false,
    build(p) { p.ino.R = true; p.ino.L = true; p.nystagmus.abducting.R = true; p.nystagmus.abducting.L = true; },
    notes: {
      see: ["Neither eye adducts on side gaze; abducting nystagmus both ways.", "Convergence may be preserved or lost.", "Vertical gaze-evoked nystagmus is common."],
      where: "Both MLFs — they lie side by side near the midline.",
      causes: "Multiple sclerosis (classically), brainstem infarct.",
      next: "MRI brain.",
    },
  });

  def({
    id: "onehalf", group: "Supranuclear & internuclear", name: "One-and-a-half syndrome", sided: true,
    build(p, s, o) {
      p.gaze[s] = 0; p.gazeReflex = false; p.ino[s] = true; p.nystagmus.abducting[o] = true;
      p.other = ["Often an ipsilateral LMN facial palsy ('eight-and-a-half' syndrome)"];
    },
    notes: {
      see: ["Gaze palsy to the side of the lesion (the 'one').", "INO on gaze to the other side (the 'half').",
        "The only horizontal movement left: abduction of the opposite eye, with nystagmus."],
      where: "Dorsal pons: the VI nucleus or PPRF plus the adjacent MLF on the same side.",
      causes: "Pontine infarct or haemorrhage, MS, tumour.",
      next: "MRI brain with DWI.",
    },
  });

  def({
    id: "frontal", group: "Supranuclear & internuclear", name: "Frontal gaze palsy (acute)", sided: true,
    build(p, s, o) {
      p.gaze[o] = 0.15; p.gazeReflex = true; p.conj = s === "R" ? -0.45 : 0.45;
      p.other = [`${o === "R" ? "Right" : "Left"} hemiparesis`];
      p.posture = `Eyes deviated to the ${sideWord(s)} — 'looking at the lesion'.`;
    },
    notes: {
      see: ["Both eyes deviated towards the side of the lesion, away from the hemiparesis.",
        "Cannot look voluntarily to the other side.",
        "Doll's-eye manoeuvre DOES overcome it — the brainstem is intact."],
      where: "Frontal eye field (or its descending pathway) on the side the eyes look towards.",
      causes: "Hemispheric stroke, haemorrhage. (An irritative focus — a seizure — drives the eyes the other way.)",
      next: "Stroke pathway: urgent CT/CTA.",
    },
  });

  def({
    id: "parinaud", group: "Supranuclear & internuclear", name: "Dorsal midbrain (Parinaud)", sided: false,
    build(p) {
      p.up = 0.1; p.vertReflex = true; p.nystagmus.convRetraction = true;
      p.pupil.R = { bright: 5, dim: 6, light: 0.15, near: 1 };
      p.pupil.L = { bright: 5, dim: 6, light: 0.15, near: 1 };
      p.lidRetract.R = 0.6; p.lidRetract.L = 0.6;
      p.other = ["Headache; papilloedema if hydrocephalus"];
    },
    notes: {
      see: ["Upgaze palsy (voluntary); doll's eyes may still elevate the eyes.",
        "Convergence-retraction nystagmus on attempted upgaze.",
        "Light-near dissociation: pupils poor to light, brisk to near.",
        "Lid retraction (Collier's sign)."],
      where: "Dorsal midbrain / posterior commissure.",
      causes: "Pineal tumour (young), hydrocephalus/shunt failure, midbrain infarct, MS.",
      next: "MRI brain with contrast.",
    },
  });

  def({
    id: "psp", group: "Supranuclear & internuclear", name: "Progressive supranuclear palsy", sided: false,
    build(p) { p.down = 0.15; p.up = 0.45; p.vertReflex = true; p.other = ["Axial rigidity, early backward falls", "Slow vertical saccades, square-wave jerks", "Reduced blink rate, 'surprised' stare"]; },
    notes: {
      see: ["Voluntary DOWNgaze limited early (and slow vertical saccades).", "Doll's eyes overcome it — supranuclear."],
      where: "Rostral midbrain (riMLF) as part of a tauopathy.",
      causes: "Progressive supranuclear palsy.",
      next: "Clinical diagnosis; MRI may show midbrain atrophy ('hummingbird').",
    },
  });

  /* ---- neighbours: same eyes, different company -------------------- */

  def({
    id: "weber", group: "Brainstem & skull base syndromes", name: "Weber (III + contralateral hemiparesis)", sided: true,
    build(p, s, o) { iii(p, s); p.ptosis[s] = 0.9; blownPupil(p, s); p.other = [`${o === "R" ? "Right" : "Left"} hemiparesis including the lower face`]; },
    notes: {
      see: ["A complete III on one side…", "…and a hemiparesis on the other."],
      where: "Ventral midbrain: III fascicle + cerebral peduncle.",
      causes: "Paramedian branch of the PCA / top-of-basilar infarct; haemorrhage; tumour.",
      next: "Stroke pathway — MRI with DWI, CTA.",
    },
  });

  def({
    id: "millard", group: "Brainstem & skull base syndromes", name: "Millard-Gubler (VI + VII + hemiparesis)", sided: true,
    build(p, s, o) { p.m[s].LR = 0; faceTurn(p, s); p.other = [`${s === "R" ? "Right" : "Left"} LMN facial palsy (forehead involved)`, `${o === "R" ? "Right" : "Left"} hemiparesis`]; },
    notes: {
      see: ["An abduction deficit of one eye (not a gaze palsy)…", "…an LMN facial palsy on the same side…", "…and a hemiparesis on the other."],
      where: "Ventral pons: VI and VII fascicles + corticospinal tract.",
      causes: "Pontine infarct (basilar perforators), demyelination, tumour.",
      next: "MRI with DWI.",
    },
  });

  def({
    id: "gradenigo", group: "Brainstem & skull base syndromes", name: "Gradenigo (petrous apex)", sided: true,
    build(p, s) { p.m[s].LR = 0.1; faceTurn(p, s); p.other = ["Deep retro-orbital / facial pain (V)", "Recent otitis media, ear discharge", "Fever"]; },
    notes: {
      see: ["VI palsy", "with facial pain in the trigeminal territory", "after a middle-ear infection."],
      where: "Petrous apex, where VI passes under the petroclinoid ligament beside the Gasserian ganglion.",
      causes: "Petrous apicitis from otitis media/mastoiditis; tumour.",
      next: "CT temporal bones / MRI; ENT; IV antibiotics.",
    },
  });

  def({
    id: "cavernous", group: "Brainstem & skull base syndromes", name: "Cavernous sinus syndrome", sided: true,
    build(p, s) {
      Object.assign(p.m[s], { MR: 0.1, SR: 0.1, IR: 0.1, IO: 0.1, SO: 0.1, LR: 0 });
      p.ptosis[s] = 0.85;
      // Sympathetic AND parasympathetic both damaged: a mid-size, poorly
      // reactive pupil — neither the big pupil of a III nor a Horner's.
      p.pupil[s] = { bright: 4, dim: 4.3, light: 0.1, near: 0.1 };
      p.proptosis[s] = 0.5;
      p.other = ["Numbness of forehead (V1) ± cheek (V2); reduced corneal reflex", "Chemosis, proptosis, orbital bruit if a carotid-cavernous fistula"];
    },
    notes: {
      see: ["Ophthalmoplegia from III, IV and VI together — the eye barely moves.",
        "Ptosis; a mid-sized, sluggish pupil (Horner + III cancel out).",
        "V1 ± V2 sensory loss."],
      where: "Cavernous sinus — the only place III, IV, V1, V2 and VI lie together. Add visual loss and it is the orbital apex.",
      causes: "Pituitary apoplexy, carotid aneurysm, carotid-cavernous fistula, meningioma, metastasis, Tolosa-Hunt, thrombosis (sinusitis, facial infection), zoster.",
      next: "MRI with contrast + MRA/CTA; blood cultures if septic thrombosis is possible.",
    },
  });

  def({
    id: "uncal", group: "Brainstem & skull base syndromes", name: "Uncal herniation (early)", sided: true,
    build(p, s) {
      Object.assign(p.m[s], { MR: 0.65, SR: 0.7, IR: 0.75, IO: 0.75 });
      p.ptosis[s] = 0.3; blownPupil(p, s);
      p.other = ["Falling level of consciousness", "Hemiparesis (usually contralateral; ipsilateral with Kernohan's notch)", "Known mass, subdural or head injury"];
    },
    notes: {
      see: ["Pupil dilates FIRST — eye movements may still look near-normal.", "In a drowsy patient a new unilateral fixed dilated pupil is herniation until proven otherwise."],
      where: "III compressed against the tentorial edge by the herniating uncus.",
      causes: "Expanding supratentorial mass: haematoma, tumour, oedema.",
      next: "Emergency: airway, CT head, neurosurgery, osmotherapy.",
    },
  });

  /* ---- neuromuscular, orbit and mimics ----------------------------- */

  def({
    id: "mg", group: "Neuromuscular, orbit & mimics", name: "Ocular myasthenia gravis", sided: false,
    build(p) {
      Object.assign(p.m.R, { MR: 0.55, SR: 0.75 });
      Object.assign(p.m.L, { LR: 0.65, IO: 0.7 });
      p.ptosis.R = 0.35; p.ptosis.L = 0.15;
      p.fatigable = true;
      p.other = ["Symptoms worse in the evening, better after rest", "Cogan's lid twitch"];
    },
    notes: {
      see: ["A pattern that fits no single nerve (here: right MR + SR, left LR + IO).",
        "Ptosis that worsens with sustained upgaze — hold the target up and watch it fatigue.",
        "Pupils ALWAYS normal.",
        "Ice-pack test improves the ptosis."],
      where: "Neuromuscular junction. Think of MG whenever a 'palsy' is pupil-sparing, variable, or doesn't obey anatomy — it can mimic III, IV, VI and INO.",
      causes: "Autoimmune (AChR or MuSK antibodies); thymoma in some.",
      next: "AChR/MuSK antibodies, single-fibre EMG, CT chest for thymoma, thyroid function. Ask about bulbar and breathing symptoms.",
    },
  });

  def({
    id: "ted", group: "Neuromuscular, orbit & mimics", name: "Thyroid eye disease (tight IR)", sided: true,
    build(p, s) {
      p.restrict[s].up = 0.2; p.tether[s].y = -0.08;
      p.proptosis[s] = 1; p.lidRetract[s] = 0.7;
      p.posture = "Chin up.";
      p.other = ["Lid lag on downgaze", "Thyroid history (often hyperthyroid Graves)", "Forced duction test positive (restrictive)"];
    },
    notes: {
      see: ["Hypotropia, and elevation limited — the tight inferior rectus will not let the eye go up.",
        "Proptosis and lid retraction (scleral show above the iris).",
        "The deviation is restrictive: forced duction is positive and IOP rises on attempted upgaze."],
      where: "Orbit — the muscles themselves. Not a nerve at all.",
      causes: "Graves' disease (can occur euthyroid or hypothyroid). Smoking worsens it.",
      next: "Thyroid function and antibodies; CT/MRI orbits (muscle bellies enlarged, tendons spared); check optic nerve function for compressive neuropathy.",
    },
  });

  def({
    id: "blowout", group: "Neuromuscular, orbit & mimics", name: "Orbital floor fracture", sided: true,
    build(p, s) {
      p.restrict[s].up = 0.2; p.restrict[s].down = 0.35;
      p.lowerLidUp[s] = 0; p.proptosis[s] = -0.6;
      p.other = ["Blunt injury to the orbit", "Numb cheek and upper lip (infraorbital nerve, V2)", "Enophthalmos", "Nausea / bradycardia on upgaze (oculocardiac reflex) — entrapment"];
    },
    notes: {
      see: ["Limited upgaze AND downgaze of one eye — a 'paresis' in opposite directions means restriction.", "Infraorbital numbness."],
      where: "Orbital floor — inferior rectus or its fascia trapped in the fracture.",
      causes: "Blunt trauma (ball, fist).",
      next: "CT orbits (coronal). Urgent surgery if entrapped with an oculocardiac reflex (the 'white-eyed blowout' of children).",
    },
  });

  def({
    id: "horner", group: "Neuromuscular, orbit & mimics", name: "Horner syndrome (ptosis mimic)", sided: true,
    build(p, s) {
      p.ptosis[s] = 0.3; p.lowerLidUp[s] = 0.5;
      p.pupil[s] = { bright: 2.6, dim: 3.6, light: 1, near: 1 };
      p.other = ["Anhidrosis (in pre-ganglionic lesions)", "Dilation lag in the dark"];
    },
    notes: {
      see: ["Mild ptosis (1–2 mm) with the lower lid slightly raised.",
        "SMALL pupil — anisocoria worse in DIM light.",
        "Eye movements are NORMAL."],
      where: "Sympathetic chain: central (hypothalamus–brainstem–cord), pre-ganglionic (apex of lung, neck), post-ganglionic (carotid, cavernous sinus).",
      causes: "Carotid dissection (painful Horner — urgent), Pancoast tumour, lateral medullary infarct, cluster headache.",
      next: "Painful acute Horner: urgent CTA/MRA head and neck for dissection. Apraclonidine test confirms.",
    },
  });

  /* ---- custom ------------------------------------------------------ */

  def({
    id: "custom", group: "Build your own", name: "Custom — set each muscle", sided: false,
    build(p, s, o, extra) {
      const c = (extra && extra.muscles) || {};
      for (const side of SIDES) Object.assign(p.m[side], c[side] || {});
    },
    notes: {
      see: ["Weaken any of the twelve muscles and watch what happens in each position of gaze."],
      where: "Try a single muscle at a time and predict the deviation before you look.",
      causes: "", next: "",
    },
  });

  function byId(id) {
    return LIB.find((l) => l.id === id) || null;
  }

  /* Build the patient for a lesion. `extra` carries the custom muscles. */
  function build(id, side, extra) {
    const lesion = byId(id) || byId("normal");
    const s = lesion.sided ? (side === "L" ? "L" : "R") : "R";
    const p = healthy();
    lesion.build(p, s, other(s), extra);
    p.id = lesion.id;
    p.side = lesion.sided ? s : null;
    return p;
  }

  function groups() {
    const out = [];
    for (const l of LIB) {
      let g = out.find((x) => x.name === l.group);
      if (!g) out.push((g = { name: l.group, items: [] }));
      g.items.push(l);
    }
    return out;
  }

  GZ.lesions = { LIB, SIDES, other, sideWord, healthy, byId, build, groups };
})(window.GZ);
