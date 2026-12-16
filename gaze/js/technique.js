/* ================================================
   GAZE LAB — technique.js
   How to examine eye movements on a real patient, in the order you
   would do it at the bedside. Data only; ui.js draws it.

   Each step can carry a `try`: a lesion and an action that set the
   simulator up to show the step on a patient who has something to
   find. Reading how to do a cover test is not the same as watching an
   eye move when the other is covered.
   ================================================ */
(function (GZ) {
  "use strict";

  const STEPS = [
    {
      title: "1. Ask the right questions",
      how: [
        "Close one eye — does the double vision go? If not, it is MONOCULAR: an eye problem, not a nerve.",
        "Side by side (horizontal), one above the other (vertical), or tilted (torsional)?",
        "Worse at distance (VI, divergence) or near (III, convergence)?",
        "Worse looking which way? The images separate most in the direction of the weak muscle.",
        "Worse by evening or after effort (myasthenia)? Pain? Headache? Trauma? Diabetes, hypertension, age >50? Jaw claudication?",
      ],
      pitfall: "A patient with a complete ptosis often has no diplopia — the lid covers the eye.",
    },
    {
      title: "2. Look before you touch",
      how: [
        "Head posture: tilt (IV — away from the palsied side), face turn (VI — towards it), chin up/down (vertical).",
        "Lids: ptosis (III, Horner, MG), retraction (thyroid, dorsal midbrain).",
        "Proptosis, chemosis, red eye (orbit, cavernous sinus, fistula).",
        "Pupils in BRIGHT and DIM light: anisocoria worse in bright = big pupil abnormal (III); worse in dim = small pupil abnormal (Horner).",
      ],
      pitfall: "Old photographs (driving licence) settle whether a head tilt is new.",
      try: { lesion: "cn3", side: "R", action: "pupils", label: "Compare pupils in bright and dim light" },
    },
    {
      title: "3. Alignment in primary position — corneal light reflex (Hirschberg)",
      how: [
        "Hold a pen torch at arm's length in the midline and ask the patient to look at it.",
        "Compare where the reflex sits on each cornea. Normal: same place in both, just nasal of centre.",
        "Reflex displaced TEMPORALLY = eye turned in (eso). NASALLY = turned out (exo). Down = eye turned up (hyper).",
        "Roughly 1 mm of decentration ≈ 7° ≈ 15Δ.",
      ],
      pitfall: "It catches the big squints, not the small ones — the cover test is more sensitive.",
      try: { lesion: "cn6", side: "R", action: "centre", label: "Find the displaced reflex in a right VI palsy" },
    },
    {
      title: "4. Cover–uncover test (is there a manifest squint — a tropia?)",
      how: [
        "Patient fixes a target. Cover ONE eye and watch the OTHER, uncovered eye.",
        "If the uncovered eye moves to take up fixation, it was deviated: a tropia. Moves OUT = was turned in (esotropia); IN = exotropia; DOWN = hypertropia.",
        "Repeat covering the other eye.",
        "On uncovering, watch the eye that was covered: if it moves back to straight, it was a latent squint (phoria).",
      ],
      pitfall: "Use an accommodative target (small letters), at distance and near.",
      try: { lesion: "cn6p", side: "R", action: "coverL", label: "Cover the left eye of a right VI palsy" },
    },
    {
      title: "5. Alternate cover test (the total deviation)",
      how: [
        "Move the occluder straight from one eye to the other without letting the patient see with both eyes.",
        "Each eye takes up fixation when it is uncovered; the size of the refixation movement is the total (tropia + phoria) deviation.",
        "Measure it with prisms in the nine positions to map incomitance.",
      ],
      pitfall: "In a paretic squint the movement is bigger when the paretic eye is made to fix — that is the secondary deviation (Hering's law).",
      try: { lesion: "cn6p", side: "R", action: "alternate", label: "Alternate cover — watch the two movements differ" },
    },
    {
      title: "6. Pursuit — the H pattern (versions)",
      how: [
        "Target at 50 cm. Both eyes open. Move slowly: right, up-right, down-right; back through the centre; left, up-left, down-left.",
        "These six cardinal positions each isolate one muscle in each eye (see Learn).",
        "Ask at each position: 'Is it double? Are the images further apart here or there?'",
        "Hold at the extremes for a few seconds: gaze-evoked nystagmus, fatigue.",
        "Gently lift the lids to see the eyes in downgaze.",
      ],
      pitfall: "Don't go so far that the nose blocks the view of one eye — a few beats of end-point nystagmus at the extreme are normal.",
      try: { lesion: "cn4", side: "R", action: "hpattern", label: "H pattern in a right IV palsy" },
    },
    {
      title: "7. Ductions — one eye at a time",
      how: [
        "If versions are limited, cover one eye and test the other alone.",
        "A movement that is full with the other eye covered but limited in versions suggests an INO or supranuclear problem.",
      ],
      pitfall: "Compare like with like: ductions of both eyes, then versions.",
    },
    {
      title: "8. Identify the false image",
      how: [
        "With diplopia in a position, cover one eye and ask which image disappears — or put a red glass over the right eye.",
        "The OUTER (peripheral) image belongs to the eye with the weak muscle.",
        "Uncrossed diplopia (right eye's image on the right) = eso; crossed = exo.",
      ],
      pitfall: "Ask in the position of maximum separation, not in primary position.",
      try: { lesion: "cn6", side: "L", action: "gazeL", label: "Look left in a left VI palsy — read the diplopia panel" },
    },
    {
      title: "9. Saccades",
      how: [
        "Two targets (your fist and your finger) apart; 'look at my fist… now my finger'. Horizontally and vertically.",
        "Watch speed and accuracy. A slow adducting saccade is the most sensitive sign of an INO.",
        "Slow vertical saccades: PSP. Hypometric/hypermetric: cerebellar.",
      ],
      pitfall: "Mild INOs look normal on pursuit and only show on fast saccades.",
      try: { lesion: "ino", side: "R", action: "saccade", label: "Saccades in a right INO" },
    },
    {
      title: "10. Convergence and the near pupil response",
      how: [
        "Bring a target in towards the nose. Both eyes adduct and the pupils constrict.",
        "Adduction that returns on convergence spares the MR and III — think MLF (INO).",
        "Pupils better to near than light: light-near dissociation (dorsal midbrain, Argyll Robertson, Adie's, diabetes).",
      ],
      try: { lesion: "ino", side: "R", action: "near", label: "Near target in a right INO" },
    },
    {
      title: "11. Vertical diplopia: the Park–Bielschowsky three-step test",
      how: [
        "Step 1: which eye is HIGHER in primary position? (Four candidate muscles.)",
        "Step 2: is the hypertropia worse looking RIGHT or LEFT? (Two remain.)",
        "Step 3: is it worse with the head tilted to the RIGHT or LEFT shoulder? (One remains.)",
        "Then check torsion (double Maddox rod; fundus — the fovea sits low in excyclotorsion). >10° of excyclotorsion suggests bilateral IV.",
      ],
      pitfall: "It assumes one paretic muscle. Restriction (thyroid, fracture), skew deviation and myasthenia fool it. An upright–supine test helps spot skew (the deviation falls by ≥50% lying down).",
      try: { lesion: "cn4", side: "R", action: "tiltR", label: "Tilt the head of a right IV palsy" },
    },
    {
      title: "12. In a III palsy, test IV",
      how: [
        "The eye cannot adduct, so you can't test SO in its usual position.",
        "Ask the patient to look down. If IV works the eye INTORTS — watch a conjunctival vessel or iris crypt rotate.",
        "III + no intorsion = III + IV: think cavernous sinus or SOF.",
      ],
      try: { lesion: "cn3", side: "R", action: "down", label: "Look down in a right III palsy — watch the iris mark" },
    },
    {
      title: "13. Doll's eyes (oculocephalic) when gaze is limited",
      how: [
        "Ask the patient to fix on your nose and turn their head briskly side to side, then up and down.",
        "If the eyes now move fully: the limitation is SUPRANUCLEAR (frontal, PSP, Parinaud).",
        "If not: nuclear or infranuclear (VI nucleus, nerve, muscle), or the MLF.",
      ],
      pitfall: "Clear the cervical spine first in trauma.",
      try: { lesion: "frontal", side: "R", action: "dolls", label: "Doll's eyes in a frontal gaze palsy" },
    },
    {
      title: "14. Fatigability",
      how: [
        "Sustained upgaze for 60 seconds: ptosis increases (MG).",
        "Cogan's lid twitch: after downgaze, look back up — the lid overshoots and twitches.",
        "Ice-pack on the closed lid for 2 minutes: ptosis improves by ≥2 mm in MG.",
      ],
      try: { lesion: "mg", side: null, action: "fatigue", label: "Hold upgaze in myasthenia" },
    },
    {
      title: "15. Then examine the neighbours",
      how: [
        "Acuity, colour, fields, RAPD (optic nerve — orbital apex).",
        "V1/V2 sensation and corneal reflex (cavernous sinus, petrous apex).",
        "VII — UMN or LMN (pons).",
        "Hearing (cerebellopontine angle).",
        "Limbs: hemiparesis, ataxia, tremor (midbrain, pons).",
        "Fundi: papilloedema (raised ICP — false localising VI).",
      ],
      pitfall: "The eye movements tell you WHICH nerve. The neighbours tell you WHERE.",
    },
  ];

  GZ.technique = { STEPS };
})(window.GZ);
