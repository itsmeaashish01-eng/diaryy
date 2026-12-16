/* ================================================
   GAZE LAB — cases.js
   Patients to examine and localise.

   Primary cases are the classic single lesions: one nerve or one
   pathway, signs confined to the eyes. Secondary cases are where
   localisation earns its keep — the same eye findings with different
   company, more than one nerve, and the mimics that are not a nerve at
   all.

   Every case names a lesion from lesions.js, so "Examine" opens the
   simulator as that patient, with the diagnosis hidden. The answers
   are in the questions, never in the simulator, so examining comes
   before guessing.
   ================================================ */
(function (GZ) {
  "use strict";

  const q = (text, options, answer, explain) => ({ text, options, answer, explain });

  const CASES = [
    // ================= PRIMARY =================
    {
      id: "p-vi", tier: "primary", lesion: "cn6", side: "L",
      title: "Double at distance",
      vignette: "A 66-year-old man with type 2 diabetes and hypertension has had horizontal double vision for three days. It is worse watching television across the room and when he looks to his left. No headache, no other symptoms. Fundi normal.",
      questions: [
        q("Examine him. Which movement is limited?", ["Left eye abduction", "Left eye adduction", "Right eye abduction", "Both eyes looking left"], 0,
          "The left eye stops at the midline on left gaze while the right eye adducts normally — a left LR deficit, not a gaze palsy (the right eye moves fine)."),
        q("Which nerve?", ["Left VI", "Left III", "Right VI", "Left MLF"], 0,
          "Abduction is the LR, and the LR is VI. Diplopia is uncrossed, horizontal, worse at distance and towards the left — the direction of the weak muscle."),
        q("Most appropriate next step?", ["Vascular risk work-up, BP and glucose, ESR/CRP; review — image if not recovering by 3 months or other signs appear", "Emergency CT angiogram", "Lumbar puncture", "Edrophonium test"], 0,
          "Isolated VI palsy over 50 with vascular risk is usually microvascular and recovers in 8–12 weeks. Check fundi (raised ICP) and ask about GCA symptoms. Image early if young, any other sign, or progression."),
      ],
    },
    {
      id: "p-iii-pupil", tier: "primary", lesion: "cn3", side: "R",
      title: "The worst headache",
      vignette: "A 44-year-old woman woke with the worst headache of her life and her right eyelid has dropped. When you lift it she sees double. She is alert.",
      questions: [
        q("Examine her (lift the lids, then check the pupils in bright light). What is the pupil doing?", ["Right pupil dilated and unreactive", "Right pupil small", "Pupils equal and reactive", "Left pupil dilated"], 0,
          "Anisocoria worse in bright light means the big pupil cannot constrict — a parasympathetic (III) problem on that side."),
        q("Where is the lesion?", ["Right III in the subarachnoid space — compression", "Right III microvascular", "Right cavernous sinus", "Right midbrain fascicle"], 0,
          "Painful, pupil-involving, isolated III: compression from outside the nerve, where the pupil fibres lie. Classic for a posterior communicating artery aneurysm."),
        q("What now?", ["CT angiogram today", "Outpatient MRI", "Check HbA1c and review in 6 weeks", "Ice-pack test"], 0,
          "This is a neurosurgical emergency: an expanding or leaking aneurysm. CT + CTA immediately; LP if CT is negative and SAH still suspected."),
      ],
    },
    {
      id: "p-iii-spare", tier: "primary", lesion: "cn3spare", side: "L",
      title: "Droop and ache",
      vignette: "A 71-year-old man with long-standing diabetes has a dull ache over his left eye and his left lid has closed over two days. He is otherwise well.",
      questions: [
        q("Examine him. Which statement fits?", ["Complete left III with a normal pupil", "Left III with a dilated pupil", "Left Horner syndrome", "Left VI palsy"], 0,
          "Complete ptosis, eye down and out, no adduction/elevation/depression — but the pupils are equal and react."),
        q("Why is the pupil spared?", ["Ischaemia affects the core of the nerve; pupil fibres run on the surface", "The pupil is supplied by IV", "Diabetes protects the pupil", "The lesion is in the orbit"], 0,
          "Microvascular infarction of the nerve core spares the superficial pupillomotor fibres. The rule only reassures when the motor palsy is complete; a partial III with a normal pupil still needs imaging."),
        q("He has jaw pain when chewing and scalp tenderness. What must you add?", ["Same-day ESR/CRP and consider steroids for giant cell arteritis", "Nothing — it is diabetic", "Botulinum toxin", "Prism glasses only"], 0,
          "GCA can cause ocular motor palsies and blindness follows. Treat on suspicion."),
      ],
    },
    {
      id: "p-iv", tier: "primary", lesion: "cn4", side: "R",
      title: "Trouble on the stairs",
      vignette: "A 23-year-old was thrown from a motorbike a week ago. Since then he sees one image above the other, worst reading and walking downstairs. His mother says he keeps tilting his head.",
      questions: [
        q("Do the three-step test. Which eye is higher in primary position?", ["Right", "Left", "Neither"], 0,
          "Step 1: right hypertropia. That means a weak right depressor (RIR, RSO) or a weak left elevator (LSR, LIO)."),
        q("Step 2: the hypertropia is worse looking…", ["To the left", "To the right"], 0,
          "Worse on left gaze — the right eye is adducted there, where its vertical mover is the SO (and the left eye abducted, where it is the SR). Candidates now: RSO or LSR."),
        q("Step 3: worse with the head tilted to…, and so the muscle is…", ["Right shoulder — right superior oblique", "Left shoulder — left superior rectus", "Right shoulder — left inferior oblique", "Left shoulder — right inferior rectus"], 0,
          "Tilting right makes the right eye intort with SR + SO; with SO weak the SR's elevation is unopposed and the right eye rises. Right IV palsy — trauma is the commonest cause. Check for a bilateral palsy (alternating hypertropia)."),
      ],
    },
    {
      id: "p-ino", tier: "primary", lesion: "ino", side: "R",
      title: "Blurred when she turns",
      vignette: "A 27-year-old woman has blurred, sometimes double vision when she looks quickly to the left. Two years ago she had an episode of numb legs that recovered.",
      questions: [
        q("Examine her: H-pattern, then near. What do you find?", ["Right eye fails to adduct on left gaze; left eye has abducting nystagmus; convergence normal", "Left eye fails to abduct", "Neither eye looks left", "Right eye cannot elevate"], 0,
          "Adduction fails on version but works on convergence — the MR and III are fine; the signal between the VI nucleus and the III nucleus is not."),
        q("Where is the lesion?", ["Right MLF", "Left MLF", "Left VI nucleus", "Right III nerve"], 0,
          "An INO is named for the side of the adduction deficit — the MLF on that side (it carries the left VI interneurons' signal up to the right MR subnucleus)."),
        q("Most likely cause?", ["Multiple sclerosis", "Microvascular infarct", "PComm aneurysm", "Thyroid eye disease"], 0,
          "In a young adult with a previous episode, demyelination. In an older vascular patient, brainstem infarction."),
      ],
    },
    {
      id: "p-vi-secondary-dev", tier: "primary", lesion: "cn6p", side: "R",
      title: "Primary vs secondary deviation",
      vignette: "A 58-year-old woman has a partial right VI palsy. You want to show your student Hering's law.",
      questions: [
        q("With the LEFT (good) eye fixing, measure the deviation. Now cover the left eye so the RIGHT eye fixes. The deviation…", ["Gets bigger", "Gets smaller", "Stays the same"], 0,
          "Switch the fixing eye in the simulator and compare. The paretic eye needs extra innervation to fix; the same extra command reaches the left MR (Hering), which overshoots."),
        q("What is each called?", ["Good eye fixing = primary deviation; paretic eye fixing = secondary deviation", "The other way round", "Both are 'secondary' in a paralytic squint"], 0,
          "Secondary deviation > primary deviation is the hallmark of a recent paralytic (incomitant) squint. In a long-standing concomitant squint they are equal."),
      ],
    },
    {
      id: "p-iii-sup", tier: "primary", lesion: "cn3sup", side: "L",
      title: "Lid and upgaze only",
      vignette: "A 52-year-old woman has a drooping left lid and cannot look up with the left eye. Adduction is normal.",
      questions: [
        q("Which branch is involved?", ["Superior division of left III", "Inferior division of left III", "Left IV", "Left Horner"], 0,
          "SR and levator travel in the superior division."),
        q("Where does III divide?", ["Anterior cavernous sinus / superior orbital fissure", "In the midbrain", "At the PComm junction"], 0,
          "Divisional palsies point to the anterior cavernous sinus or orbit, although fascicular lesions can occasionally mimic them."),
      ],
    },

    // ================= SECONDARY =================
    {
      id: "s-weber", tier: "secondary", lesion: "weber", side: "R",
      title: "Eye and arm",
      vignette: "A 68-year-old smoker suddenly cannot lift his right eyelid, and his left arm and leg are weak. Speech is normal.",
      questions: [
        q("Examine him. The eye findings are…", ["A complete right III with a dilated pupil", "A right VI palsy", "A right gaze palsy", "Normal"], 0,
          "Ptosis, down and out, no adduction/elevation/depression, pupil large."),
        q("Put the eye and the limbs together. Where is the lesion?", ["Right ventral midbrain (Weber)", "Left internal capsule", "Right cavernous sinus", "Right pons (Millard-Gubler)"], 0,
          "Ipsilateral III + contralateral hemiparesis = III fascicle + cerebral peduncle. A lesion's cranial nerve is on its own side; its long-tract signs are on the other."),
      ],
    },
    {
      id: "s-millard", tier: "secondary", lesion: "millard", side: "L",
      title: "Face, eye, limbs",
      vignette: "A 61-year-old woman cannot close her left eye or wrinkle the left forehead, sees double looking left, and her right side is weak.",
      questions: [
        q("Examine her. Is this a VI palsy or a gaze palsy?", ["VI palsy — only the left eye fails; the right eye adducts on left gaze", "Gaze palsy — neither eye goes left"], 0,
          "The right eye moves fully to the left. A nuclear VI lesion would stop both eyes."),
        q("Localise.", ["Left ventral pons: VI + VII fascicles + corticospinal tract (Millard-Gubler)", "Left VI nucleus", "Left petrous apex", "Right pons"], 0,
          "LMN VII (forehead involved) and VI on one side, hemiparesis on the other: ventral pons."),
      ],
    },
    {
      id: "s-gradenigo", tier: "secondary", lesion: "gradenigo", side: "R",
      title: "After the earache",
      vignette: "A 9-year-old had a discharging right ear two weeks ago. Now she has deep pain behind the right eye, a temperature, and sees double looking right.",
      questions: [
        q("Examine her: which nerve?", ["Right VI", "Right III", "Right IV", "Right MLF"], 0, "Right abduction deficit."),
        q("Name the syndrome and site.", ["Gradenigo — petrous apex", "Tolosa-Hunt — cavernous sinus", "Foville — dorsal pons", "Raised ICP — false localising"], 0,
          "Otitis + VI + trigeminal pain = petrous apicitis. VI passes under the petroclinoid ligament next to the Gasserian ganglion."),
      ],
    },
    {
      id: "s-iih", tier: "secondary", lesion: "cn6bi", side: null,
      title: "Headache and double vision",
      vignette: "A 26-year-old woman with a BMI of 38 has had headaches for two months, worse on waking and on bending, with seconds-long greying of vision. Now she sees double at distance.",
      questions: [
        q("Examine her. What is the eye-movement pattern?", ["Bilateral abduction deficits", "Right VI only", "Bilateral INO", "Upgaze palsy"], 0,
          "Neither eye abducts fully; esotropia worse at distance."),
        q("Why are VI nerves the ones affected?", ["Long course up the clivus, tethered at Dorello's canal — stretched by raised ICP", "VI is the thinnest nerve", "VI is supplied by the PComm"], 0,
          "A 'false localising' sign: it tells you the pressure is up, not where a lesion is."),
        q("Next steps?", ["Fundoscopy (papilloedema), urgent MRI + MR venogram, then LP with opening pressure", "LP first", "Microvascular work-up", "Prisms"], 0,
          "Exclude a mass and venous sinus thrombosis before calling it idiopathic intracranial hypertension. Vision is at risk."),
      ],
    },
    {
      id: "s-cavernous", tier: "secondary", lesion: "cavernous", side: "L",
      title: "The frozen eye",
      vignette: "A 49-year-old man has a severe left frontal headache, his left lid is closed, and his left forehead feels numb. Vision is normal.",
      questions: [
        q("Examine him. Which nerves are involved?", ["Left III, IV and VI", "Left III only", "Left VI only", "None — it is myasthenia"], 0,
          "The eye barely moves in any direction and does not intort on attempted downgaze (IV gone too)."),
        q("Why is the pupil mid-sized rather than large?", ["Sympathetic and parasympathetic fibres are both damaged", "The pupil is spared", "He has a Horner only"], 0,
          "The sympathetics run with VI in the sinus. Both pupil muscles weak: a mid-dilated, poorly reactive pupil."),
        q("Where is the lesion?", ["Left cavernous sinus", "Left orbital apex", "Left midbrain", "Left petrous apex"], 0,
          "III + IV + VI + V1 with normal vision. Add optic nerve loss and it is the orbital apex. Think apoplexy, aneurysm, fistula, tumour, Tolosa-Hunt."),
      ],
    },
    {
      id: "s-onehalf", tier: "secondary", lesion: "onehalf", side: "R",
      title: "Only one eye moves",
      vignette: "A 34-year-old with multiple sclerosis has a new problem: she cannot look to the right, and looking to the left only the left eye moves.",
      questions: [
        q("Examine her. Which is the only horizontal movement left?", ["Left eye abduction", "Right eye abduction", "Right eye adduction", "Both eyes left"], 0,
          "Right gaze palsy (the 'one') + right INO (the 'half')."),
        q("Where is the lesion?", ["Right dorsal pons: VI nucleus/PPRF + right MLF", "Left dorsal pons", "Right midbrain", "Both MLFs"], 0,
          "Add a right LMN facial palsy and it is the 'eight-and-a-half' syndrome."),
      ],
    },
    {
      id: "s-parinaud", tier: "secondary", lesion: "parinaud", side: null,
      title: "Can't look up",
      vignette: "A 15-year-old boy has headaches and morning vomiting. His mother notices his eyes 'jump' when he tries to look up.",
      questions: [
        q("Examine him (upgaze, pupils with torch and with near). What do you find?", ["Upgaze palsy, convergence-retraction nystagmus, light-near dissociation, lid retraction", "Bilateral VI palsy", "Bilateral INO", "Bilateral ptosis"], 0,
          "Try upgaze: the eyes jerk inward. Torch: sluggish. Near: brisk."),
        q("Where, and what is the likely cause?", ["Dorsal midbrain — pineal region tumour with hydrocephalus", "Pons — demyelination", "Orbit — thyroid", "Neuromuscular junction"], 0,
          "Parinaud syndrome. In a teenager with raised ICP symptoms: pineal germinoma until proven otherwise. MRI with contrast."),
      ],
    },
    {
      id: "s-mg", tier: "secondary", lesion: "mg", side: null,
      title: "Worse by evening",
      vignette: "A 33-year-old teacher has drooping lids and double vision that are absent in the morning and bad by the end of the school day.",
      questions: [
        q("Examine her: hold the target up for a while. What happens?", ["Ptosis and the deviation increase", "Nothing", "Pupils dilate"], 0,
          "Fatigability is the clue. Then the ice-pack test improves the ptosis."),
        q("The pattern of weak muscles…", ["Fits no single nerve, and the pupils are normal", "Is a right III", "Is a bilateral VI"], 0,
          "Right MR and SR, left LR and IO: no nerve does that. MG can mimic anything — but never touches the pupil."),
        q("What else must you ask about today?", ["Swallowing, speech and breathing", "Hearing", "Bowel habit"], 0,
          "Bulbar and respiratory weakness make it generalised MG and potentially an emergency. Then AChR/MuSK antibodies and CT chest for thymoma."),
      ],
    },
    {
      id: "s-ted", tier: "secondary", lesion: "ted", side: "R",
      title: "Staring and double",
      vignette: "A 47-year-old smoker treated for an overactive thyroid last year now sees double looking up. Her family say she 'stares'.",
      questions: [
        q("Examine her. Which eye, which movement?", ["Right eye fails to elevate; it sits slightly low", "Right IV palsy", "Left III palsy"], 0,
          "Right hypotropia, worse on upgaze, with proptosis and lid retraction."),
        q("Run the three-step test on her: it names a weak elevator. Why is that misleading?", ["The three-step test assumes a paretic muscle; here a tight IR restricts the eye", "The test only works on the left eye", "It is not misleading"], 0,
          "Restriction mimics weakness of the antagonist. Forced duction (or raised IOP on upgaze) separates restrictive from paretic."),
        q("What must you check at every visit?", ["Optic nerve function — acuity, colour, fields, RAPD", "Hearing", "Corneal sensation only"], 0,
          "Apical crowding can compress the optic nerve: sight-threatening, needs urgent treatment."),
      ],
    },
    {
      id: "s-blowout", tier: "secondary", lesion: "blowout", side: "L",
      title: "Hit by a ball",
      vignette: "A 13-year-old was hit in the left eye by a cricket ball. He feels sick when he looks up and his left cheek is numb.",
      questions: [
        q("Examine him. The left eye is limited…", ["Up AND down", "Only in abduction", "Only in adduction"], 0,
          "A limitation in opposite directions does not fit a paresis — it fits a tether."),
        q("Diagnosis and urgency?", ["Orbital floor fracture with entrapment — urgent surgery (oculocardiac reflex)", "Left IV palsy — observe", "Left III — CTA"], 0,
          "Nausea, bradycardia on upgaze = entrapped muscle. The 'white-eyed blowout' of children can look deceptively quiet."),
      ],
    },
    {
      id: "s-horner", tier: "secondary", lesion: "horner", side: "R",
      title: "A small droop after a neck pain",
      vignette: "A 39-year-old developed right neck pain after a chiropractic manipulation. Her right lid droops slightly.",
      questions: [
        q("Examine her in bright and dim light. Which pupil is abnormal?", ["The right, smaller one — anisocoria worse in the dark", "The left, larger one", "Neither"], 0,
          "A small pupil that fails to dilate in the dark is a sympathetic (Horner) problem. Eye movements are normal — it is not a III."),
        q("What next?", ["Urgent CTA or MRA of the head and neck for carotid dissection", "HbA1c", "Reassure"], 0,
          "Painful acute Horner = carotid dissection until proven otherwise: stroke risk."),
      ],
    },
    {
      id: "s-uncal", tier: "secondary", lesion: "uncal", side: "L",
      title: "On the trauma unit",
      vignette: "A 58-year-old fell down stairs on warfarin. An hour ago he was talking; now he opens his eyes only to pain.",
      questions: [
        q("Check the pupils with a torch. What do you see?", ["Left pupil dilated and unreactive; eye movements still nearly full", "Pinpoint pupils", "Normal pupils"], 0,
          "The pupil goes first because its fibres lie on the outside of the nerve, against the tentorium."),
        q("What does it mean?", ["Left uncal herniation from an expanding haematoma — neurosurgical emergency", "Left microvascular III", "Pharmacological mydriasis"], 0,
          "Falling consciousness + new unilateral fixed dilated pupil. Airway, CT, reverse anticoagulation, neurosurgery."),
      ],
    },
    {
      id: "s-nuclear", tier: "secondary", lesion: "cn3nuc", side: "R",
      title: "Both lids",
      vignette: "A 70-year-old with atrial fibrillation woke with both lids drooping and double vision.",
      questions: [
        q("Examine him. Besides the right III, what do you notice?", ["Both lids droop and the left eye cannot elevate well", "Only the right lid droops", "The left eye cannot abduct"], 0,
          "Bilateral ptosis and a contralateral elevation deficit."),
        q("Where is the lesion?", ["Right III nucleus in the midbrain", "Both III nerves in the cavernous sinuses", "Right PComm aneurysm"], 0,
          "One central caudal subnucleus supplies both levators; the SR subnucleus supplies the opposite SR. Top-of-basilar embolism fits."),
      ],
    },
    {
      id: "s-frontal", tier: "secondary", lesion: "frontal", side: "R",
      title: "Looking at the lesion",
      vignette: "A 76-year-old has a sudden left hemiparesis. His eyes are turned to the right and he will not look to the left.",
      questions: [
        q("Try the doll's-eye manoeuvre. Do the eyes cross to the left?", ["Yes — the reflex overcomes it", "No"], 0,
          "Switch on 'Doll's eye' in the simulator and move the target left: the eyes follow."),
        q("Where is the lesion?", ["Right frontal eye field", "Right pons", "Left frontal eye field", "Left MLF"], 0,
          "Hemispheric lesions: eyes look TOWARDS the lesion, away from the hemiparesis, and doll's eyes work. Pontine lesions: eyes look away from the lesion, towards the hemiparesis, and doll's eyes do not."),
      ],
    },
  ];

  const byId = (id) => CASES.find((c) => c.id === id) || null;

  GZ.cases = { CASES, byId };
})(window.GZ);
