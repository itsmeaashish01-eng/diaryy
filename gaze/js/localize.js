/* ================================================
   GAZE LAB — localize.js
   From findings to a site. Pure, so the selftest can hold it to the
   textbook.

   The method is the one taught at the bedside: first the PATTERN of
   the eye movements says which nerve (or that it is not a nerve), then
   the COMPANY it keeps — pupil, pain, other cranial nerves, long-tract
   signs — says where along that nerve.

   Each site lists the findings it NEEDS (all must be ticked for it to
   be offered at all), findings that SUPPORT it, and findings that
   argue AGAINST it. The score is only for ordering; the reasons are
   shown, because a ranked list without its reasons teaches nothing.

   Laterality: "ipsilateral" and "contralateral" are relative to the
   eye with the movement problem.
   ================================================ */
(function (GZ) {
  "use strict";

  const FINDINGS = [
    { group: "Movement pattern — what the eyes do", items: [
      { id: "pat_iii", label: "Ptosis + eye down & out; cannot adduct, elevate or depress (III)" },
      { id: "pat_iii_sup", label: "Ptosis + elevation deficit only (III superior division)" },
      { id: "pat_iii_inf", label: "Cannot adduct or depress; lid normal (III inferior division)" },
      { id: "pat_iv", label: "Vertical diplopia worse looking down & in; hypertropia (IV)" },
      { id: "pat_vi", label: "One eye cannot abduct; horizontal diplopia worse at distance (VI)" },
      { id: "pat_vi_bi", label: "Neither eye abducts fully (bilateral VI)" },
      { id: "pat_gaze", label: "Neither eye can look to one side (horizontal gaze palsy)" },
      { id: "pat_ino", label: "One eye fails to adduct on side gaze; abducting eye has nystagmus" },
      { id: "pat_onehalf", label: "Gaze palsy one way + INO the other way" },
      { id: "pat_up", label: "Both eyes cannot look up" },
      { id: "pat_down", label: "Both eyes cannot look down" },
      { id: "pat_multi", label: "III + IV + VI on the same side (near-frozen eye)" },
      { id: "pat_variable", label: "Fits no single nerve, or changes between examinations" },
      { id: "pat_restrict", label: "Limited in opposite directions, or forced duction positive" },
      { id: "pat_normal", label: "Eye movements full" },
    ] },
    { group: "Lids & pupils", items: [
      { id: "pupil_big", label: "Ipsilateral pupil dilated, poorly reactive" },
      { id: "pupil_spared", label: "Pupils equal and reactive" },
      { id: "pupil_small", label: "Ipsilateral pupil small (worse in the dark)" },
      { id: "light_near", label: "Pupils react to near but not to light" },
      { id: "ptosis_bi", label: "Bilateral ptosis" },
      { id: "ptosis_mild", label: "Mild ptosis (1–2 mm) only" },
      { id: "lid_retract", label: "Lid retraction / lid lag" },
      { id: "fatigable", label: "Fatigable — worse with sustained gaze or late in the day" },
      { id: "contra_sr", label: "The OTHER eye cannot elevate either" },
      { id: "horner_contra", label: "Horner syndrome on the OPPOSITE side" },
    ] },
    { group: "Brainstem & long-tract signs", items: [
      { id: "contra_hemi", label: "Contralateral hemiparesis" },
      { id: "contra_ataxia", label: "Contralateral tremor or ataxia" },
      { id: "ipsi_vii", label: "Ipsilateral LMN facial palsy" },
      { id: "conv_spared", label: "Adduction returns on convergence" },
      { id: "conv_retract", label: "Convergence-retraction nystagmus on upgaze" },
      { id: "dolls_ok", label: "Doll's-eye manoeuvre overcomes the limitation" },
      { id: "axial", label: "Axial rigidity, early falls" },
      { id: "gcs_down", label: "Reduced level of consciousness" },
    ] },
    { group: "Skull base, orbit & history", items: [
      { id: "v1v2", label: "Numb forehead / cheek (V1 ± V2)" },
      { id: "vision_loss", label: "Visual loss in that eye (optic nerve)" },
      { id: "proptosis", label: "Proptosis / chemosis" },
      { id: "ear", label: "Ear infection with deep facial pain" },
      { id: "papilloedema", label: "Papilloedema / headache worse lying down" },
      { id: "thunderclap", label: "Sudden severe headache" },
      { id: "pain", label: "Periorbital pain" },
      { id: "vascular", label: "Age >50 with diabetes / hypertension" },
      { id: "trauma", label: "Recent head or orbital trauma" },
      { id: "thyroid", label: "Thyroid disease" },
      { id: "young_ms", label: "Young adult, previous neurological episode" },
      { id: "old_photos", label: "Old photos show a head tilt" },
      { id: "cheek_numb", label: "Numb cheek after a blow to the orbit" },
    ] },
  ];

  /* The sites. `needs`: every one must be present. `any`: at least one
     of these must be present (for sites with several entry patterns). */
  const SITES = [
    // ---- III
    { id: "iii_aneurysm", nerve: "III", where: "Subarachnoid III — compressed (PComm aneurysm)",
      needs: ["pat_iii", "pupil_big"], plus: ["thunderclap", "pain"], minus: ["gcs_down", "contra_hemi", "v1v2"],
      why: "Pupil fibres run on the outside of the nerve, so compression takes the pupil early.",
      next: "Emergency CTA/MRA. Do not wait.", case: "cn3" },
    { id: "iii_uncal", nerve: "III", where: "Subarachnoid III — uncal herniation",
      needs: ["pupil_big", "gcs_down"], plus: ["pat_iii", "trauma", "contra_hemi"], minus: [],
      why: "The uncus pushes the nerve against the tentorium; the pupil goes first.",
      next: "Emergency CT head and neurosurgery.", case: "uncal" },
    { id: "iii_micro", nerve: "III", where: "III — microvascular (ischaemic) palsy",
      needs: ["pat_iii", "pupil_spared"], plus: ["vascular", "pain"], minus: ["contra_hemi", "contra_ataxia", "v1v2", "thunderclap", "ptosis_bi"],
      why: "Ischaemia hits the core of the nerve and spares the superficial pupil fibres — only reassuring when the palsy is COMPLETE.",
      next: "Glucose, BP, ESR/CRP; most centres also image. Expect recovery in 3 months.", case: "cn3spare" },
    { id: "iii_weber", nerve: "III", where: "Midbrain — III fascicle + cerebral peduncle (Weber)",
      needs: ["pat_iii", "contra_hemi"], plus: ["pupil_big"], minus: ["gcs_down"],
      why: "The fascicle passes through the cerebral peduncle on its way out.",
      next: "MRI with DWI; stroke pathway.", case: "weber" },
    { id: "iii_benedikt", nerve: "III", where: "Midbrain — III fascicle + red nucleus (Benedikt / Claude)",
      needs: ["pat_iii", "contra_ataxia"], plus: ["contra_hemi"], minus: [],
      why: "The fascicle passes through the red nucleus and the crossed cerebellar fibres.",
      next: "MRI with DWI." },
    { id: "iii_nuclear", nerve: "III", where: "Midbrain — III nucleus",
      needs: ["pat_iii", "ptosis_bi"], plus: ["contra_sr"], minus: ["contra_hemi"],
      why: "One midline subnucleus serves both levators and the SR subnucleus crosses: bilateral ptosis and the other eye's elevation weak.",
      next: "MRI with DWI.", case: "cn3nuc" },
    { id: "iii_division", nerve: "III", where: "Anterior cavernous sinus / orbit — divisional III",
      needs: [], any: ["pat_iii_sup", "pat_iii_inf"], plus: ["proptosis", "pain"], minus: [],
      why: "The nerve splits into superior and inferior divisions in the anterior cavernous sinus.",
      next: "MRI orbits and cavernous sinus with contrast.", case: "cn3sup" },
    // ---- IV
    { id: "iv_trauma", nerve: "IV", where: "IV — subarachnoid / dorsal midbrain (trauma)",
      needs: ["pat_iv", "trauma"], plus: [], minus: ["contra_hemi"],
      why: "The longest, thinnest intracranial nerve, and the only one to leave the back of the brainstem — easily sheared.",
      next: "CT/MRI; often bilateral — check for alternating hypertropia.", case: "cn4" },
    { id: "iv_congenital", nerve: "IV", where: "IV — decompensated congenital palsy",
      needs: ["pat_iv", "old_photos"], plus: [], minus: ["trauma", "contra_hemi"],
      why: "A lifelong palsy compensated by a head tilt and large vertical fusional amplitudes, until it isn't.",
      next: "Measure vertical fusional range; no imaging if typical." },
    { id: "iv_micro", nerve: "IV", where: "IV — microvascular",
      needs: ["pat_iv", "vascular"], plus: ["pupil_spared"], minus: ["trauma", "contra_hemi", "ptosis_mild"],
      why: "Ischaemic mononeuropathy, as for III and VI.",
      next: "Vascular risk work-up; image if no recovery." },
    { id: "iv_fascicular", nerve: "IV", where: "Midbrain — IV nucleus/fascicle (contralateral eye affected)",
      needs: ["pat_iv", "horner_contra"], plus: [], minus: ["trauma"],
      why: "The descending sympathetics pass next to the IV nucleus; IV fibres then cross — so a Horner on one side with a IV palsy of the OTHER eye.",
      next: "MRI with DWI." },
    // ---- VI
    { id: "vi_micro", nerve: "VI", where: "VI — microvascular",
      needs: ["pat_vi", "vascular"], plus: ["pupil_spared"], minus: ["ipsi_vii", "contra_hemi", "ear", "papilloedema", "pupil_small"],
      why: "The commonest cause of an isolated VI palsy over 50.",
      next: "Vascular risk work-up, fundi; MRI if no recovery in 3 months.", case: "cn6" },
    { id: "vi_millard", nerve: "VI", where: "Ventral pons — VI + VII fascicles + corticospinal (Millard-Gubler)",
      needs: ["pat_vi", "ipsi_vii", "contra_hemi"], plus: [], minus: [],
      why: "The VI and VII fascicles cross the corticospinal tract on their way to the front of the pons.",
      next: "MRI with DWI.", case: "millard" },
    { id: "vi_raymond", nerve: "VI", where: "Ventral pons — VI fascicle + corticospinal (Raymond)",
      needs: ["pat_vi", "contra_hemi"], plus: [], minus: ["ipsi_vii"],
      why: "VI fascicle and pyramidal tract without the facial fascicle.",
      next: "MRI with DWI." },
    { id: "vi_gradenigo", nerve: "VI", where: "Petrous apex (Gradenigo)",
      needs: ["pat_vi", "ear"], plus: ["v1v2", "pain"], minus: [],
      why: "VI runs under the petroclinoid ligament beside the trigeminal ganglion, next to an infected petrous apex.",
      next: "CT temporal bones / MRI; ENT and antibiotics.", case: "gradenigo" },
    { id: "vi_icp", nerve: "VI", where: "Clivus — stretched by raised ICP (false localising)",
      needs: ["papilloedema"], any: ["pat_vi", "pat_vi_bi"], plus: ["pat_vi_bi"], minus: ["ipsi_vii", "contra_hemi"],
      why: "The long vertical course up the clivus and tethering at Dorello's canal make VI the nerve that stretches.",
      next: "Urgent MRI + MRV, then LP with opening pressure.", case: "cn6bi" },
    { id: "vi_cavernous", nerve: "VI", where: "Cavernous sinus — VI + sympathetic (Parkinson's sign)",
      needs: ["pat_vi", "pupil_small"], plus: ["v1v2", "proptosis", "pain"], minus: ["ipsi_vii"],
      why: "For a few millimetres in the cavernous sinus the sympathetic fibres travel with VI.",
      next: "MRI with contrast, MRA/CTA." },
    { id: "vi_nucleus", nerve: "VI", where: "Dorsal pons — VI nucleus",
      needs: ["pat_gaze", "ipsi_vii"], plus: [], minus: ["dolls_ok"],
      why: "The nucleus holds the interneurons for the other eye's MR, so a nuclear lesion is a gaze palsy; the VII fascicle wraps round it.",
      next: "MRI with DWI.", case: "cn6nuc" },
    // ---- several nerves
    { id: "cavernous", nerve: "III/IV/VI", where: "Cavernous sinus",
      needs: ["pat_multi"], plus: ["v1v2", "proptosis", "pain", "pupil_small", "pupil_spared"], minus: ["vision_loss", "contra_hemi"],
      why: "The only place where III, IV, V1, V2 and VI lie together.",
      next: "MRI with contrast + vascular imaging; consider apoplexy, fistula, thrombosis.", case: "cavernous" },
    { id: "apex", nerve: "II/III/IV/VI", where: "Orbital apex",
      needs: ["pat_multi", "vision_loss"], plus: ["proptosis", "v1v2", "pain"], minus: [],
      why: "The optic canal joins the superior orbital fissure here.",
      next: "MRI orbits with contrast urgently — vision is at stake." },
    // ---- supranuclear
    { id: "mlf", nerve: "Internuclear", where: "MLF — internuclear ophthalmoplegia",
      needs: ["pat_ino"], plus: ["conv_spared", "young_ms"], minus: ["fatigable", "dolls_ok"],
      why: "The MLF carries the VI interneuron signal to the opposite MR subnucleus; convergence uses another route.",
      next: "MRI brain with DWI.", case: "ino" },
    { id: "onehalf", nerve: "Nuclear + internuclear", where: "Dorsal pons — VI nucleus/PPRF + MLF (one-and-a-half)",
      needs: ["pat_onehalf"], plus: ["ipsi_vii"], minus: [],
      why: "Gaze centre and the adjacent MLF on the same side.",
      next: "MRI with DWI.", case: "onehalf" },
    { id: "frontal", nerve: "Supranuclear", where: "Frontal eye field (hemisphere)",
      needs: ["pat_gaze", "dolls_ok"], plus: ["contra_hemi"], minus: ["ipsi_vii"],
      why: "The brainstem gaze centres are intact, so a reflex drive moves the eyes.",
      next: "Stroke pathway.", case: "frontal" },
    { id: "parinaud", nerve: "Supranuclear", where: "Dorsal midbrain (Parinaud)",
      needs: ["pat_up"], plus: ["light_near", "conv_retract", "lid_retract", "papilloedema"], minus: ["fatigable", "pat_restrict"],
      why: "Upgaze pathways cross in the posterior commissure beside the pupillary light pathway.",
      next: "MRI with contrast — pineal region.", case: "parinaud" },
    { id: "psp", nerve: "Supranuclear", where: "Rostral midbrain (PSP)",
      needs: ["pat_down"], plus: ["axial", "dolls_ok"], minus: [],
      why: "Supranuclear vertical gaze palsy, downgaze first.",
      next: "Clinical; MRI for midbrain atrophy.", case: "psp" },
    // ---- not a nerve
    { id: "mg", nerve: "Neuromuscular junction", where: "Myasthenia gravis",
      needs: [], any: ["fatigable", "pat_variable"], plus: ["fatigable", "pat_variable", "pupil_spared", "ptosis_bi", "pat_ino"], minus: ["pupil_big", "pupil_small", "contra_hemi", "pain"],
      why: "Fatigable, pupil-sparing, and obeys no anatomy — it can mimic any palsy.",
      next: "AChR/MuSK antibodies, ice-pack test, SFEMG, CT chest.", case: "mg" },
    { id: "ted", nerve: "Muscle (restrictive)", where: "Thyroid eye disease",
      needs: ["pat_restrict"], any: ["thyroid", "lid_retract", "proptosis"], plus: ["thyroid", "lid_retract", "proptosis"], minus: ["trauma", "pupil_big"],
      why: "Enlarged, stiff muscles (inferior and medial recti first) tether the eye.",
      next: "Thyroid function and antibodies, CT/MRI orbits, check optic nerve.", case: "ted" },
    { id: "blowout", nerve: "Muscle (restrictive)", where: "Orbital floor fracture",
      needs: ["pat_restrict", "trauma"], plus: ["cheek_numb"], minus: ["thyroid"],
      why: "Inferior rectus or its fascia trapped in the floor.",
      next: "CT orbits; urgent repair if entrapped with oculocardiac reflex.", case: "blowout" },
    { id: "horner", nerve: "Sympathetic (not a motor nerve)", where: "Horner syndrome",
      needs: ["pupil_small", "ptosis_mild"], plus: ["pat_normal"], minus: ["pat_iii", "pat_vi", "pat_iv", "pat_multi"],
      why: "The sympathetic Müller's muscle lifts the lid 1–2 mm; the dilator widens the pupil. Eye movements are normal.",
      next: "Painful and acute: CTA/MRA neck for dissection.", case: "horner" },
  ];

  /* Rank the sites for a set of finding ids. */
  function rank(findings) {
    const have = findings instanceof Set ? findings : new Set(findings || []);
    const out = [];
    for (const s of SITES) {
      if (!s.needs.every((f) => have.has(f))) continue;
      if (s.any && !s.any.some((f) => have.has(f))) continue;
      const matched = s.needs.concat((s.any || []).filter((f) => have.has(f) && !s.needs.includes(f)));
      const support = s.plus.filter((f) => have.has(f) && !matched.includes(f));
      const against = s.minus.filter((f) => have.has(f));
      const score = 2 * matched.length + support.length - 3 * against.length;
      out.push({ site: s, score, matched, support, against });
    }
    out.sort((a, b) => b.score - a.score || b.matched.length - a.matched.length);
    return out;
  }

  const label = (id) => {
    for (const g of FINDINGS) for (const i of g.items) if (i.id === id) return i.label;
    return id;
  };

  GZ.localize = { FINDINGS, SITES, rank, label };
})(window.GZ);
