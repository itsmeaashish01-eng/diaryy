/* ================================================
   STROKE NOTES — seed.js
   The topics a new notebook starts with. Written as study notes in our
   own words, each with a link to the page it is a companion to — the
   source text itself is not copied in. Everything here can be edited or
   deleted like any other note; the seed is only added once.
   ================================================ */
(function (ST) {
  "use strict";

  const SEED = [
    {
      id: "seed-grange-syndrome",
      title: "Grange syndrome",
      category: "Rare & genetic vasculopathies",
      tags: ["genetic", "yy1ap1", "livedo", "fmd-like", "moyamoya-like", "young stroke"],
      blocks: [
        { type: "link", text: "Stroke Manual — Grange syndrome (source page)",
          url: "https://www.stroke-manual.com/grange-syndrome/" },
        { type: "text",
          text: "Starter notes written from general knowledge, not copied from the page. Check each point against the source and the references before relying on it, then edit freely." },
        { type: "heading", text: "What it is" },
        { type: "text",
          text: "A rare autosomal recessive arteriopathy: stenoses and occlusions of medium-sized arteries (renal, abdominal, coronary, cerebral) in children and young adults, with features outside the vessels — bone fragility, hand anomalies, congenital heart defects and livedo.\n\nFirst described in one family by Grange et al. (1998). Biallelic loss-of-function variants in YY1AP1 were identified as the cause by Guo et al. (2017)." },
        { type: "heading", text: "Clinical picture" },
        { type: "text",
          text: "• Early hypertension, often renovascular (renal artery stenosis)\n• Stroke / TIA at a young age; may be the presenting event\n• Livedo racemosa or reticularis (Sneddon-like skin)\n• Bone: osteopenia, fractures\n• Hands: brachydactyly, syndactyly\n• Congenital heart disease in some\n• Learning difficulties in some" },
        { type: "heading", text: "Imaging and angiography" },
        { type: "text",
          text: "• Multifocal stenosis/occlusion of intracranial and extracranial arteries; can look moyamoya-like with collaterals\n• Fibromuscular dysplasia-like changes in renal and other visceral arteries\n• Aneurysms may coexist\n• Image the whole arterial tree (head-to-pelvis CTA/MRA), not just the symptomatic territory" },
        { type: "heading", text: "When to think of it" },
        { type: "text",
          text: "Young stroke + renovascular hypertension + livedo, especially with fractures or hand anomalies, or consanguinity / an affected sibling.\n\nDifferential: Sneddon syndrome (incl. ADA2 deficiency), fibromuscular dysplasia, moyamoya disease/syndrome, Takayasu and other vasculitis, NF1 vasculopathy, ACTA2 and other monogenic arteriopathies, antiphospholipid syndrome." },
        { type: "heading", text: "Workup" },
        { type: "text",
          text: "• Genetic testing: YY1AP1 (usually within a vasculopathy / young-stroke panel or exome)\n• Whole-body arterial imaging; catheter angiography where it changes management\n• Echo, renal function, BP profile\n• Bone density\n• Exclude mimics: inflammatory markers, antiphospholipid antibodies, ADA2 activity where Sneddon-like" },
        { type: "heading", text: "Management" },
        { type: "text",
          text: "No disease-specific therapy. Treat the consequences:\n• Blood pressure control; renal revascularisation for significant renovascular disease\n• Stroke secondary prevention individualised to the vascular lesion\n• Cerebral revascularisation (e.g. bypass) considered as for moyamoya when there is haemodynamic failure\n• Bone health, cardiac follow-up\n• Genetic counselling for the family" },
        { type: "heading", text: "References to look up" },
        { type: "text",
          text: "• Grange DK et al. Am J Med Genet 1998 — original family description\n• Guo DC et al. Am J Hum Genet 2017 — YY1AP1 loss-of-function variants" },
        { type: "heading", text: "My notes" },
        { type: "text", text: "Add your own cases, angiogram photos and pearls here." },
      ],
    },
  ];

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
