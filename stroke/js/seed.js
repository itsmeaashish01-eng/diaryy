/* ================================================
   STROKE NOTES — seed.js
   The topics a new notebook starts with. Written as study notes in our
   own words, each with a link to the page it is a companion to — the
   source text itself is not copied in. Everything here can be edited or
   deleted like any other note; the seed is only added once.
   ================================================ */
(function (ST) {
  "use strict";

  /* Most topics share one shape: a source link, a "check this" line, then
     heading/text pairs, then room for your own notes. */
  const VERIFY = "Starter notes written from general knowledge, not copied from any source. Check each point against current guidelines and the references before relying on it, then edit freely.";
  function topic(id, title, category, tags, sections) {
    const blocks = [
      { type: "link", text: "Look this up on Stroke Manual", url: "https://www.stroke-manual.com/" },
      { type: "text", text: VERIFY },
    ];
    for (const [h, text] of sections) blocks.push({ type: "heading", text: h }, { type: "text", text });
    blocks.push({ type: "heading", text: "My notes" }, { type: "text", text: "Add your own cases, angiogram photos and pearls here." });
    return { id, title, category, tags, blocks };
  }

  const SEED = [
    {
      id: "seed-grange-syndrome",
      rev: 2, // v2: checked against the Stroke Manual page; livedo removed, cardiac and visceral features added
      title: "Grange syndrome",
      category: "Rare & genetic vasculopathies",
      tags: ["genetic", "yy1ap1", "moyamoya-like", "renovascular", "young stroke"],
      blocks: [
        { type: "link", text: "Stroke Manual — Grange syndrome (source page)",
          url: "https://www.stroke-manual.com/grange-syndrome/" },
        { type: "link", text: "Stroke Manual quiz — genetic stroke disorders",
          url: "https://www.stroke-manual.com/quiz-genetic-stroke-disorders/" },
        { type: "text",
          text: "Study notes in our own words, checked against the source page (Stroke Manual, reviewed May 2026). Read the page for the full text and references." },
        { type: "heading", text: "What it is" },
        { type: "text",
          text: "A very rare autosomal recessive disease with severe occlusive arterial disease starting in childhood or young adulthood. First described in 1998 (Grange et al.).\n\nCause: biallelic (homozygous or compound heterozygous) loss-of-function variants in YY1AP1, on chromosome 1q22. Parents are healthy carriers. The protein matters for smooth muscle cell growth and differentiation in the vessel wall; how that turns into stenosis is not fully worked out." },
        { type: "heading", text: "Clinical picture" },
        { type: "text",
          text: "Vascular:\n• Stroke / TIA, and SAH\n• Renovascular hypertension (one or both renal arteries)\n• Coronary artery disease\n• Coeliac artery stenosis (postprandial abdominal pain)\n\nVariable, may be absent:\n• Brachydactyly, syndactyly\n• Fragile bones\n• Heart defects, ECG abnormalities\n• Migraine, learning difficulties\n\nMilder, later-onset forms (vascular disease without bone or developmental features) are reported." },
        { type: "heading", text: "Imaging and angiography" },
        { type: "text",
          text: "• Intracranial: ICA and MCA stenoses with collaterals, a moyamoya-like pattern\n• Vessel-wall MRI: no inflammatory wall enhancement, which helps against vasculitis\n• Extracranial: renal, coeliac and coronary stenoses (Doppler, CTA, MRA or DSA)\n• Isolated intracranial stenosis can be the only finding, which makes diagnosis hard" },
        { type: "heading", text: "When to think of it" },
        { type: "text",
          text: "Early-onset arterial stenoses, especially with hand anomalies (brachy-/syndactyly) or fractures, or an affected sibling or consanguinity.\n\nDifferential: moyamoya disease/syndrome, FMD, Takayasu and other vasculitis, NF1 vasculopathy, ACTA2 and other monogenic arteriopathies." },
        { type: "heading", text: "Workup" },
        { type: "text",
          text: "• Genetic testing for biallelic YY1AP1 variants\n• Arterial imaging of head, neck, renal, coeliac and coronary beds\n• ECG regularly (prolonged QT reported)\n• Echocardiography for valve disease and cardiomyopathy" },
        { type: "heading", text: "Management" },
        { type: "text",
          text: "No disease-specific treatment.\n• Antiplatelet therapy after ischaemic stroke or TIA\n• Treat vascular risk factors and blood pressure\n• Angioplasty or surgical repair for selected symptomatic extracranial stenoses; renal intervention for hard-to-control renovascular hypertension\n• Moyamoya-like disease: assess perfusion; surgical revascularisation in selected patients\n• Genetic counselling" },
        { type: "heading", text: "References to look up" },
        { type: "text",
          text: "• Grange DK et al. 1998 — original description\n• Guo DC et al. Am J Hum Genet 2017 — YY1AP1 identified\n• Volonghi 2012; Alamo 2019; Karakaya 2023 — cited on the source page" },
        { type: "heading", text: "My notes" },
        { type: "text", text: "Add your own cases, angiogram photos and pearls here." },
      ],
    },
    topic("seed-carotid-web", "Carotid web", "Arteriopathies", ["carotid", "young stroke", "cryptogenic", "fmd"], [
      ["What it is", "A thin, shelf-like intimal flap projecting into the lumen from the posterior wall of the proximal ICA, just above the bulb. Usually regarded as a variant of intimal fibromuscular dysplasia. Blood stagnates in the pocket beneath it and forms thrombus that embolises.\n\nOver-represented in younger patients, women and Black patients, and found more often on the side of an otherwise cryptogenic stroke."],
      ["Imaging and angiography", "• CTA: a thin linear filling defect along the posterior wall of the ICA origin, best on sagittal and oblique reformats; easy to miss on axial images alone\n• Thrombus may sit on or just distal to the web\n• DSA: a smooth shelf, with contrast pooling behind it into the late arterial or venous phase\n• Usually little or no luminal narrowing, so duplex can look normal"],
      ["When to think of it", "Embolic stroke in the ICA territory of a young patient with no other cause. Look specifically at the carotid bulb on CTA when the workup is otherwise negative.\n\nDifferential: dissection flap, atherosclerotic plaque (calcified, irregular, older patients), free-floating thrombus."],
      ["Management", "• Acute stroke: treat as any LVO or minor stroke (thrombolysis, thrombectomy)\n• Secondary prevention: antiplatelet therapy at minimum\n• Recurrence on medical therapy appears high in observational series, so carotid stenting or endarterectomy is often offered for symptomatic webs; randomised evidence is lacking\n• Asymptomatic webs: generally observe"],
      ["References to look up", "• Observational series on carotid web and cryptogenic stroke (search: carotid web recurrence stenting)\n• Systematic reviews of carotid web prevalence in cryptogenic stroke"],
    ]),
    topic("seed-cervical-dissection", "Cervical artery dissection", "Arteriopathies", ["dissection", "young stroke", "horner", "carotid", "vertebral"], [
      ["What it is", "A tear in the arterial wall lets blood into the wall (intramural haematoma). That narrows or occludes the lumen, can bulge outward into a pseudoaneurysm, and sheds emboli. Most strokes are embolic rather than haemodynamic.\n\nA leading cause of stroke under 50. Triggers include minor neck trauma and neck manipulation; associations include FMD, connective tissue disease and recent infection."],
      ["Clinical picture", "• Neck pain or headache, often on the side of the dissection\n• Partial Horner syndrome (ptosis, miosis) with ICA dissection\n• Lower cranial nerve palsies, pulsatile tinnitus\n• Vertebral: occipital or neck pain, posterior circulation TIA or stroke\n• Ischaemic symptoms can follow pain by hours to days"],
      ["Imaging and angiography", "• MRI with fat-suppressed T1: crescent of intramural haematoma (bright in the subacute phase)\n• CTA/MRA: tapered, flame-shaped occlusion; long smooth stenosis (string sign); wall thickening; pseudoaneurysm\n• ICA dissection typically sits above the bulb, sparing the origin; vertebral dissection often at V2–V3\n• DSA when non-invasive imaging is unclear or intervention is planned"],
      ["Management", "• Acute: thrombolysis and thrombectomy as usual; a cervical dissection alone is not a reason to withhold lysis\n• Secondary prevention: antiplatelet or anticoagulation for about 3–6 months; trials have not shown a clear winner\n• Re-image at 3–6 months\n• Intracranial dissection behaves differently (risk of SAH) and is managed separately"],
      ["References to look up", "• CADISS trial — antiplatelet vs anticoagulation (Lancet Neurol 2015)\n• TREAT-CAD trial — aspirin vs vitamin K antagonist (Lancet Neurol 2021)"],
    ]),
    topic("seed-moyamoya", "Moyamoya disease and syndrome", "Arteriopathies", ["moyamoya", "rnf213", "bypass", "children", "puff of smoke"], [
      ["What it is", "Progressive stenosis of the terminal ICAs and proximal ACA/MCA, with a network of fragile basal collaterals (the angiographic \"puff of smoke\").\n\n• Moyamoya disease: idiopathic, usually bilateral; more common in East Asian populations; RNF213 variants (notably p.R4810K) are a major susceptibility factor\n• Moyamoya syndrome: the same picture with an associated condition (NF1, Down syndrome, sickle cell disease, cranial radiation, others)\n\nPeaks in childhood and again in adults around 30–50."],
      ["Clinical picture", "• Children: TIAs and ischaemic stroke, often provoked by crying, hyperventilation or fever; also headache, seizures, cognitive decline\n• Adults: ischaemia, and also haemorrhage from fragile collaterals or associated aneurysms"],
      ["Imaging and angiography", "• MRI: flow voids in the basal ganglia; FLAIR \"ivy sign\" (slow leptomeningeal collateral flow); watershed infarcts\n• MRA/CTA: terminal ICA stenosis with collateral network\n• DSA: gold standard; stage with Suzuki grades I–VI; map external carotid collaterals before surgery\n• Perfusion with vasodilatory challenge (e.g. acetazolamide) to show haemodynamic failure"],
      ["Management", "• Antiplatelet therapy for ischaemic disease (commonly aspirin)\n• Avoid dehydration, hypotension and hyperventilation, including during anaesthesia\n• Revascularisation for symptomatic patients with haemodynamic compromise: direct (STA–MCA bypass), indirect (EDAS, EMS, burr holes) or combined\n• Haemorrhagic adult moyamoya: direct bypass reduced rebleeding in the JAM trial"],
      ["References to look up", "• Japan Adult Moyamoya (JAM) trial (Stroke 2014)\n• Suzuki & Takaku 1969 — original angiographic description and staging"],
    ]),
    topic("seed-cvt", "Cerebral venous thrombosis", "Venous", ["cvt", "venous", "anticoagulation", "pregnancy", "headache"], [
      ["What it is", "Thrombosis of the dural sinuses and/or cerebral veins. Venous outflow obstruction raises venous and intracranial pressure, causing oedema, venous infarcts and haemorrhage.\n\nMore common in younger women. Risk factors: oral contraceptives, pregnancy and the puerperium, thrombophilia, infection (ear, sinus, CNS), cancer, dehydration, inflammatory disease."],
      ["Clinical picture", "• Headache, often progressive over days; can be thunderclap\n• Seizures (more common than in arterial stroke)\n• Focal deficits, sometimes bilateral\n• Raised ICP: papilloedema, sixth nerve palsy\n• Encephalopathy, especially with deep venous thrombosis"],
      ["Imaging", "• Non-contrast CT: hyperdense sinus or cortical vein (dense sinus, cord sign); can be normal\n• Contrast CT: empty delta sign in the superior sagittal sinus\n• CT venography or MR venography to confirm; MRI with susceptibility imaging shows cortical vein thrombus\n• Parenchyma: infarcts that cross arterial territories, often haemorrhagic; bilateral thalamic changes with deep venous thrombosis\n• Pitfalls: arachnoid granulations and sinus hypoplasia mimic thrombus"],
      ["Management", "• Anticoagulate, even when there is haemorrhage: heparin (often LMWH) acutely, then oral anticoagulation, typically for 3–12 months depending on cause\n• DOACs are a reasonable alternative to warfarin based on recent trial and cohort data\n• Treat the cause (stop oestrogens, treat infection)\n• Manage seizures and raised ICP; decompressive surgery for impending herniation\n• Endovascular thrombectomy is not routine; reserve for deterioration despite anticoagulation"],
      ["References to look up", "• RE-SPECT CVT — dabigatran vs warfarin (JAMA Neurol 2019)\n• TO-ACT trial — endovascular treatment (JAMA Neurol 2020)\n• ISCVT cohort — natural history (Stroke 2004)"],
    ]),
    topic("seed-rcvs", "Reversible cerebral vasoconstriction syndrome (RCVS)", "Vasculopathies", ["rcvs", "thunderclap", "vasoconstriction", "postpartum", "csah"], [
      ["What it is", "Multifocal, segmental constriction of the cerebral arteries that resolves within about three months. It presents with recurrent thunderclap headaches over one to two weeks.\n\nMostly affects women aged 20–50. Triggers: the postpartum period and vasoactive substances (SSRIs/SNRIs, decongestants, triptans, cannabis, cocaine); also exertion, sex, Valsalva and bathing."],
      ["Complications", "• Convexity subarachnoid haemorrhage (cSAH): early\n• Intracerebral haemorrhage, PRES, seizures\n• Watershed ischaemic infarcts: often later, in week two, as constriction spreads proximally"],
      ["Imaging and angiography", "• CTA/MRA/DSA: alternating narrowing and dilatation (\"string of beads\") in several territories\n• The first angiogram can be normal; constriction may peak a week or more after headache onset, so repeat imaging if suspicion is high\n• Follow-up angiography showing reversal confirms the diagnosis\n• RCVS2 score helps separate it from other causes of thunderclap headache and from PACNS"],
      ["Main differential", "Primary angiitis of the CNS (PACNS): insidious onset, no thunderclap, abnormal CSF, often multiple infarcts of different ages. Getting this wrong matters because steroids may worsen RCVS.\n\nAlso exclude aneurysmal SAH, dissection, CVT and pituitary apoplexy."],
      ["Management", "• Stop the trigger; avoid further vasoactive drugs, exertion and straining\n• Analgesia and blood pressure control\n• Calcium channel blockers (nimodipine, verapamil) are widely used for headache; they have not been shown to prevent complications\n• Avoid glucocorticoids\n• Intra-arterial vasodilators only for severe progressive cases"],
      ["References to look up", "• Ducros et al. — clinical and radiological spectrum of RCVS (Brain 2007)\n• Calabrese et al. — narrative review of RCVS (Ann Intern Med 2007)\n• Rocha et al. — RCVS2 score (Neurology 2019)"],
    ]),
    topic("seed-fmd", "Fibromuscular dysplasia (FMD)", "Arteriopathies", ["fmd", "string of beads", "renal", "dissection", "aneurysm"], [
      ["What it is", "A non-atherosclerotic, non-inflammatory disease of medium-sized arteries, mainly affecting women in middle age. The most common sites are the renal arteries and the cervical carotid and vertebral arteries.\n\nTwo angiographic forms: multifocal (\"string of beads\") and focal (a single smooth stenosis)."],
      ["Clinical picture", "• Hypertension, from renal artery involvement\n• Headache, pulsatile tinnitus, neck pain\n• Cervical artery dissection, TIA or stroke\n• SAH from an associated intracranial aneurysm\n• Often found incidentally"],
      ["Imaging and angiography", "• Cervical FMD typically affects the mid-to-distal ICA at C1–C2, sparing the bulb; this helps tell it from atherosclerosis\n• CTA, MRA or DSA show beading, focal stenosis, aneurysm, tortuosity or dissection\n• Once FMD is found anywhere, image other territories at least once (head to pelvis), including screening for intracranial aneurysm"],
      ["Management", "• Antiplatelet therapy (commonly aspirin) for cervical or symptomatic FMD, in the absence of contraindications\n• Control blood pressure; renal angioplasty without stent for selected renovascular hypertension\n• Manage dissection and aneurysms on their own terms\n• Long-term imaging follow-up"],
      ["References to look up", "• First international consensus on FMD (Gornik et al., Vasc Med 2019)\n• US Registry for FMD publications"],
    ]),
    topic("seed-sneddon", "Sneddon syndrome", "Vasculopathies", ["sneddon", "livedo", "ada2", "antiphospholipid", "young stroke"], [
      ["What it is", "Livedo racemosa (a broken, net-like violaceous skin pattern) with ischaemic cerebrovascular events, from a non-inflammatory vasculopathy of small and medium arteries. Most often young women.\n\n• Antiphospholipid-positive form: overlaps with antiphospholipid syndrome\n• Antiphospholipid-negative form\n• Deficiency of adenosine deaminase 2 (DADA2, biallelic ADA2 variants) can present the same way, often with childhood lacunar strokes, fever and inflammation"],
      ["Clinical picture", "• Livedo racemosa on the trunk, buttocks and limbs, often years before the stroke\n• Recurrent TIAs and strokes, often small vessel or cortical\n• Headache, cognitive decline, seizures\n• Hypertension, heart valve thickening"],
      ["Workup", "• Antiphospholipid antibodies, repeated at 12 weeks\n• ADA2 enzyme activity or genetic testing, especially if young onset or inflammatory features\n• Deep skin biopsy from the pale centre of a livedo ring (several samples improve the yield)\n• MRI and vascular imaging; echocardiography\n• Exclude vasculitis and other causes of livedo"],
      ["Management", "• Antiphospholipid-positive: anticoagulation as for antiphospholipid syndrome\n• Antiphospholipid-negative: antiplatelet therapy is commonly used\n• DADA2: TNF inhibitors reduce strokes; anticoagulation may raise haemorrhage risk\n• Treat vascular risk factors"],
      ["References to look up", "• Sneddon 1965 — original description (Br J Dermatol)\n• Zhou et al. and Navon Elkan et al. — DADA2 (N Engl J Med 2014)"],
    ]),
    topic("seed-cadasil", "CADASIL", "Rare & genetic vasculopathies", ["cadasil", "notch3", "small vessel", "genetic", "migraine"], [
      ["What it is", "Cerebral autosomal dominant arteriopathy with subcortical infarcts and leukoencephalopathy. It is the most common monogenic cause of stroke, caused by cysteine-altering variants in NOTCH3, which make the protein accumulate in the walls of small arteries."],
      ["Clinical picture", "• Migraine with aura, often the first symptom in early adulthood\n• Recurrent lacunar strokes and TIAs from mid-adulthood\n• Mood disorder and apathy\n• Progressive subcortical cognitive decline\n• Family history may be missing or misread as \"strokes and dementia\""],
      ["Imaging", "• MRI: confluent white matter hyperintensities that involve the anterior temporal poles and external capsules, which helps tell it from hypertensive small vessel disease\n• Lacunes, microbleeds, enlarged perivascular spaces\n• Large-vessel imaging is usually normal; catheter angiography is rarely needed"],
      ["Diagnosis", "• NOTCH3 genetic testing\n• Skin biopsy with electron microscopy showing granular osmiophilic material (GOM) when genetics is inconclusive\n• Genetic counselling before testing relatives"],
      ["Management", "• No disease-specific treatment\n• Control vascular risk factors and stop smoking\n• Antiplatelet therapy after ischaemic events is common practice\n• Treat migraine; vasoconstrictors such as triptans are usually avoided\n• Support for cognitive and psychiatric symptoms"],
      ["References to look up", "• Joutel et al. — NOTCH3 identified (Nature 1996)\n• European Academy of Neurology guideline on CADASIL (2023)"],
    ]),
  ];

  /* Every education subject on Stroke Manual, as a topic of its own with a
     link to the page and space for your notes and images. The titles and
     links are an index; the site's text stays on the site. Listed from its
     home page in December 2026. Two subjects already have full starter
     notes above (dissection, CVT), so they get the link there instead. */
  const SM = "https://www.stroke-manual.com/";
  const INDEX = [
    // Anatomy & physiology
    ["quiz-anatomy-of-cerebral-arteries", "Anatomy of cerebral arteries", "Anatomy & physiology"],
    ["quiz-anatomical-variants-of-cerebral-circulation", "Anatomical variants of cerebral circulation", "Anatomy & physiology"],
    ["quiz-embryology-of-cerebral-circulation", "Embryology of cerebral circulation", "Anatomy & physiology"],
    ["quiz-ischemic-stroke-pathophysiology", "Ischemic stroke pathophysiology", "Anatomy & physiology"],
    ["quiz-penumbra", "Penumbra", "Anatomy & physiology"],
    ["quiz-reperfusion-hyperperfusion-no-reflow", "Reperfusion, hyperperfusion and no-reflow", "Anatomy & physiology"],
    ["core-blood-brain-barrier-disruption-in-acute-ischemic-stroke", "Core blood–brain barrier disruption in acute ischemic stroke", "Anatomy & physiology"],
    ["quiz-afferent-pathways", "Afferent pathways", "Anatomy & physiology"],
    ["quiz-efferent-pathways", "Efferent pathways", "Anatomy & physiology"],
    // Examination & syndromes
    ["quiz-basic-neurological-examination", "Basic neurological examination", "Examination & syndromes"],
    ["quiz-stroke-signs-and-symptoms", "Stroke signs and symptoms", "Examination & syndromes"],
    ["quiz-brainstem-syndromes", "Brainstem syndromes", "Examination & syndromes"],
    ["quiz-brainstem-reflexes", "Brainstem reflexes", "Examination & syndromes"],
    ["quiz-pupillary-light-reflex", "Pupillary light reflex", "Examination & syndromes"],
    ["quiz-oculomotor-nerves", "Oculomotor nerves", "Examination & syndromes"],
    ["quiz-diplopia", "Diplopia", "Examination & syndromes"],
    ["quiz-visual-pathway", "Visual pathway", "Examination & syndromes"],
    ["quiz-visual-impairment", "Visual impairment", "Examination & syndromes"],
    ["quiz-abnormal-posturing", "Abnormal posturing", "Examination & syndromes"],
    ["quiz-spinal-cord-syndromes", "Spinal cord syndromes", "Examination & syndromes"],
    ["quiz-stroke-mimics", "Stroke mimics", "Examination & syndromes"],
    ["quiz-scales-and-scores", "Scales and scores", "Examination & syndromes"],
    ["quiz-intracranial-hypertension", "Intracranial hypertension", "Examination & syndromes"],
    ["quiz-brain-death-death-by-neurologic-criteria", "Brain death / death by neurologic criteria", "Examination & syndromes"],
    // Imaging
    ["quiz-ct-angiography", "CT angiography", "Imaging"],
    ["quiz-ct-perfusion", "CT perfusion", "Imaging"],
    ["quiz-magnetic-resonance-imaging", "Magnetic resonance imaging (MRI)", "Imaging"],
    ["quiz-dwi-in-acute-stroke", "DWI in acute stroke", "Imaging"],
    ["quiz-mri-diagnosis-of-intracerebral-hemorrhage", "MRI diagnosis of intracerebral hemorrhage", "Imaging"],
    ["vessel-wall-mri-in-cerebrovascular-disease", "Vessel-wall MRI in cerebrovascular disease", "Imaging"],
    ["quiz-transcranial-sonography-tccd-tcd", "Transcranial sonography (TCCD/TCD)", "Imaging"],
    ["quiz-physical-principles-of-ultrasound", "Physical principles of ultrasound", "Imaging"],
    ["quiz-physical-principles-of-ultrasound-ii-modes", "Physical principles of ultrasound II (modes)", "Imaging"],
    ["quiz-imaging-cases", "Radiology training cases", "Imaging"],
    // Acute ischemic stroke
    ["quiz-aha-asa-guidelines-acute-stroke", "AHA/ASA acute stroke guidelines 2026", "Acute ischemic stroke"],
    ["quiz-fibrinolytic-drugs", "Fibrinolytic drugs", "Acute ischemic stroke"],
    ["quiz-tenecteplase", "Tenecteplase", "Acute ischemic stroke"],
    ["quiz-contraindications-to-thrombolysis", "Contraindications to thrombolysis", "Acute ischemic stroke"],
    ["quiz-mechanical-recanalization", "Mechanical recanalization", "Acute ischemic stroke"],
    ["stroke-trials-mechanical-recanalization", "Mechanical recanalization trials", "Acute ischemic stroke"],
    ["quiz-recanalization-in-an-extended-time-window", "Recanalization in an extended time window", "Acute ischemic stroke"],
    ["quiz-hemorrhagic-complications-in-acute-ischemic-stroke", "Hemorrhagic complications in acute ischemic stroke", "Acute ischemic stroke"],
    ["quiz-acute-stroke-complications", "Acute stroke complications", "Acute ischemic stroke"],
    ["quiz-post-stroke-recrudescence-stroke-recurrence-and-stroke-in-evolution", "Post-stroke recrudescence, recurrence and stroke in evolution", "Acute ischemic stroke"],
    ["quiz-blood-pressure-management", "Blood pressure management", "Acute ischemic stroke"],
    // Causes of ischemic stroke
    ["quiz-toast-classification", "TOAST classification", "Causes of ischemic stroke"],
    ["quiz-atherosclerosis", "Atherosclerosis", "Causes of ischemic stroke"],
    ["quiz-cardioembolic-stroke", "Cardioembolic stroke", "Causes of ischemic stroke"],
    ["quiz-patent-foramen-ovale-pfo", "Patent foramen ovale (PFO)", "Causes of ischemic stroke"],
    ["quiz-transient-ischemic-attack-tia", "Transient ischemic attack (TIA)", "Causes of ischemic stroke"],
    ["quiz-vasculitides", "Less common vasculitides", "Causes of ischemic stroke"],
    ["quiz-giant-cell-arteritis", "Giant cell arteritis", "Causes of ischemic stroke"],
    ["quiz-connective-tissue-disorders", "Connective tissue disorders", "Causes of ischemic stroke"],
    ["quiz-inherited-thrombophilia", "Inherited thrombophilia", "Causes of ischemic stroke"],
    ["quiz-uncommon-causes-of-ischemic-stroke", "Uncommon causes of ischemic stroke", "Causes of ischemic stroke"],
    ["quiz-cerebrovascular-events-following-cardiac-interventions", "Cerebrovascular events after cardiac interventions", "Causes of ischemic stroke"],
    ["quiz-central-retinal-artery-occlusion-crao", "Central retinal artery occlusion (CRAO)", "Causes of ischemic stroke"],
    ["quiz-vascular-ocular-disorders", "Vascular ocular disorders", "Causes of ischemic stroke"],
    // Prevention & drugs
    ["quiz-antiplatelet-therapy", "Antiplatelet therapy", "Prevention & drugs"],
    ["quiz-direct-oral-anticoagulants-doacs", "Direct oral anticoagulants (DOACs)", "Prevention & drugs"],
    ["quiz-low-molecular-weight-heparin-lmwh", "Low molecular weight heparin (LMWH)", "Prevention & drugs"],
    ["quiz-switching-of-antithrombotic-therapy", "Switching antithrombotic therapy", "Prevention & drugs"],
    ["quiz-factor-xi-xia-inhibitors", "Factor XIa inhibitors in stroke prevention", "Prevention & drugs"],
    ["quiz-management-of-hyperlipidemia", "Management of hyperlipidemia", "Prevention & drugs"],
    ["quiz-inclisiran-leqvio", "Inclisiran (Leqvio)", "Prevention & drugs"],
    ["quiz-peripartum-management", "Peripartum management after prior stroke", "Prevention & drugs"],
    // Revascularisation & interventions
    ["quiz-carotid-endarterectomy", "Carotid endarterectomy (CEA)", "Revascularisation & interventions"],
    ["quiz-angioplasty-and-stenting", "Angioplasty and stenting", "Revascularisation & interventions"],
    ["quiz-ec-ic-bypass", "EC–IC bypass", "Revascularisation & interventions"],
    ["quiz-neurointerventions", "Neurointerventions", "Revascularisation & interventions"],
    // Haemorrhagic stroke
    ["quiz-sources-of-intracerebral-hemorrhage", "Sources of intracerebral hemorrhage", "Haemorrhagic stroke"],
    ["quiz-management-of-an-acute-intracerebral-hemorrhage", "Management of acute ICH", "Haemorrhagic stroke"],
    ["quiz-diagnosis-of-subarachnoid-hemorrhage", "Diagnosis of subarachnoid hemorrhage", "Haemorrhagic stroke"],
    ["quiz-management-of-subarachnoid-hemorrhage", "Management of subarachnoid hemorrhage", "Haemorrhagic stroke"],
    // Recovery
    ["quiz-consequences-of-stroke", "Consequences of stroke", "Recovery"],
    // Practice
    ["quiz-clinical-case-1", "Clinical case #1", "Practice"],
    ["quiz-random-questions-for-quick-training", "Random 10 questions for quick training", "Practice"],
  ];
  for (const [slug, title, category] of INDEX)
    SEED.push({
      id: "sm-" + slug,
      title,
      category,
      tags: ["stroke manual"],
      blocks: [
        { type: "link", text: "Open on Stroke Manual: " + title, url: SM + slug + "/" },
        { type: "text", text: "Read the page on Stroke Manual, then write your own notes, key images and pearls here." },
        { type: "heading", text: "My notes" },
        { type: "text", text: "" },
      ],
    });

  /* Topics with full notes that also have a Stroke Manual page. */
  const EXTRA_LINKS = {
    "seed-cervical-dissection": ["quiz-arterial-dissection", "Stroke Manual quiz — arterial dissection"],
    "seed-cvt": ["quiz-cvst", "Stroke Manual quiz — cerebral venous sinus thrombosis"],
    "seed-cadasil": ["quiz-genetic-stroke-disorders", "Stroke Manual quiz — genetic stroke disorders"],
  };
  for (const t of SEED) {
    const x = EXTRA_LINKS[t.id];
    if (x) t.blocks.splice(1, 0, { type: "link", text: x[1], url: SM + x[0] + "/" });
  }

  function seedTopics() {
    const now = Date.now();
    return SEED.map((t) => ({
      ...t,
      created: now,
      updated: now,
      blocks: t.blocks.map((b, i) => ({ id: t.id + "-b" + i, text: "", caption: "", url: "", imageId: "", ...b })),
    }));
  }

  ST.seed = { seedTopics };
})(window.ST);
