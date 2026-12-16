/* ================================================
   GAZE LAB — anatomy.js
   The reference: six muscles, three nerves, the supranuclear wiring,
   and the nine positions of gaze. Data only — the Learn tab draws it
   and the model reads the muscle actions from here.

   Directions are the patient's. "Right gaze" is the patient looking
   to their own right, which an examiner facing them sees as a look to
   the examiner's left. Every screen in the app labels this, because
   it is the commonest way to get a localisation backwards.
   ================================================ */
(function (GZ) {
  "use strict";

  const MUSCLES = {
    LR: {
      name: "Lateral rectus", nerve: "VI (abducens)",
      primary: "Abduction", secondary: "—", tertiary: "—",
      testedIn: "Looking straight out to the same side (abduction).",
      note: "The only abductor. A pure horizontal muscle, so a VI palsy gives pure horizontal diplopia.",
    },
    MR: {
      name: "Medial rectus", nerve: "III (inferior division)",
      primary: "Adduction", secondary: "—", tertiary: "—",
      testedIn: "Looking straight across towards the nose (adduction).",
      note: "Also driven by convergence, through a separate pathway — which is why adduction can return on convergence in an INO.",
    },
    SR: {
      name: "Superior rectus", nerve: "III (superior division) — from the CONTRALATERAL subnucleus",
      primary: "Elevation", secondary: "Intorsion", tertiary: "Adduction",
      testedIn: "Up and out (elevation in abduction).",
      note: "Its fibres cross inside the III nucleus, so a nuclear III lesion weakens the other eye's elevation too.",
    },
    IR: {
      name: "Inferior rectus", nerve: "III (inferior division)",
      primary: "Depression", secondary: "Extorsion", tertiary: "Adduction",
      testedIn: "Down and out (depression in abduction).",
      note: "The muscle most often tethered in thyroid eye disease and trapped in an orbital floor fracture — both limit UPgaze.",
    },
    IO: {
      name: "Inferior oblique", nerve: "III (inferior division)",
      primary: "Extorsion", secondary: "Elevation", tertiary: "Abduction",
      testedIn: "Up and in (elevation in adduction).",
      note: "Rarely palsied alone. Its parasympathetic neighbour — the branch to the ciliary ganglion — is why inferior-division lesions can take the pupil.",
    },
    SO: {
      name: "Superior oblique", nerve: "IV (trochlear) — from the CONTRALATERAL nucleus",
      primary: "Intorsion", secondary: "Depression", tertiary: "Abduction",
      testedIn: "Down and in (depression in adduction) — the reading and stairs position.",
      note: "The trochlear fibres cross in the anterior medullary velum, so a IV nucleus lesion causes a palsy of the opposite eye.",
    },
  };

  /* The nine positions, as (x, y) in the patient's frame: x + is the
     patient's LEFT, y + is up. Kind: primary (straight ahead), secondary
     (straight up/down/left/right) and tertiary (the four obliques).
     `tests` lists the yoke muscles that are the main movers there —
     only the six cardinal positions have a clean pair. */
  const POSITIONS = [
    { id: "upR", x: -1, y: 1, kind: "tertiary", label: "Up & right", tests: ["RSR", "LIO"] },
    { id: "up", x: 0, y: 1, kind: "secondary", label: "Up", tests: [] },
    { id: "upL", x: 1, y: 1, kind: "tertiary", label: "Up & left", tests: ["LSR", "RIO"] },
    { id: "R", x: -1, y: 0, kind: "secondary", label: "Right", tests: ["RLR", "LMR"] },
    { id: "P", x: 0, y: 0, kind: "primary", label: "Primary", tests: [] },
    { id: "L", x: 1, y: 0, kind: "secondary", label: "Left", tests: ["LLR", "RMR"] },
    { id: "dnR", x: -1, y: -1, kind: "tertiary", label: "Down & right", tests: ["RIR", "LSO"] },
    { id: "dn", x: 0, y: -1, kind: "secondary", label: "Down", tests: [] },
    { id: "dnL", x: 1, y: -1, kind: "tertiary", label: "Down & left", tests: ["LIR", "RSO"] },
  ];

  /* The course of each nerve, segment by segment, and what lies next to
     it there. The neighbours are the localisation: an isolated palsy says
     "this nerve", the company it keeps says "here". */
  const NERVES = [
    {
      id: "III", name: "Oculomotor (III)",
      supplies: "MR, SR, IR, IO, levator palpebrae; parasympathetic to the pupil (sphincter) and ciliary muscle.",
      segments: [
        { where: "Nucleus (midbrain, level of the superior colliculus)",
          company: "Single midline central caudal subnucleus to BOTH levators; SR subnucleus crosses.",
          sign: "Ipsilateral III + bilateral ptosis + contralateral SR weakness. A unilateral ptosis-free 'III' with a normal other eye is NOT nuclear." },
        { where: "Fascicle (through red nucleus, cerebral peduncle)",
          company: "Cerebral peduncle (corticospinal), red nucleus, superior cerebellar peduncle.",
          sign: "Weber: III + contralateral hemiparesis. Benedikt: III + contralateral tremor/ataxia (red nucleus). Claude: III + contralateral ataxia. Nothnagel: III + ipsilateral ataxia (superior cerebellar peduncle)." },
        { where: "Subarachnoid space (between PCA and SCA, alongside PComm)",
          company: "Posterior communicating artery; uncus of the temporal lobe. Pupillomotor fibres run superficially (dorsomedial).",
          sign: "Painful pupil-involving III = PComm aneurysm until proven otherwise. Uncal herniation: dilated pupil first, with falling consciousness." },
        { where: "Cavernous sinus (lateral wall)",
          company: "IV, V1, V2 in the wall; VI and sympathetics free in the sinus beside the carotid.",
          sign: "III with IV, VI, V1 ± V2 numbness and Horner. Pupil may be small or mid-size (sympathetic + parasympathetic both hit)." },
        { where: "Superior orbital fissure / orbital apex",
          company: "III, IV, V1, VI through the fissure; at the apex the optic nerve too.",
          sign: "SOF: ophthalmoplegia + V1. Apex: add visual loss (II)." },
        { where: "Orbit (superior and inferior divisions)",
          company: "Superior: SR + levator. Inferior: MR, IR, IO + pupil (via ciliary ganglion).",
          sign: "Divisional palsy usually means anterior cavernous sinus or orbit — but can occur from fascicular or even subarachnoid lesions." },
      ],
    },
    {
      id: "IV", name: "Trochlear (IV)",
      supplies: "Superior oblique.",
      segments: [
        { where: "Nucleus (midbrain, level of inferior colliculus)",
          company: "Descending sympathetics; MLF.",
          sign: "Nuclear/fascicular IV gives a CONTRALATERAL SO palsy (fibres cross dorsally); may come with an ipsilateral Horner." },
        { where: "Dorsal exit and decussation (anterior medullary velum)",
          company: "The only nerve to leave the back of the brainstem; thin and long.",
          sign: "Most vulnerable to head trauma — often bilateral after a severe blow." },
        { where: "Subarachnoid space",
          company: "Tentorial edge.",
          sign: "Trauma, microvascular, rarely tumour." },
        { where: "Cavernous sinus / SOF",
          company: "III, VI, V1, V2, sympathetics.",
          sign: "Rarely alone — look for the neighbours." },
      ],
    },
    {
      id: "VI", name: "Abducens (VI)",
      supplies: "Lateral rectus.",
      segments: [
        { where: "Nucleus (dorsal pons, under the facial colliculus)",
          company: "Contains motoneurons AND interneurons that cross into the opposite MLF; facial (VII) fascicle loops round it.",
          sign: "A nuclear lesion gives an ipsilateral horizontal GAZE palsy (both eyes), not an isolated abduction deficit — often with a LMN VII." },
        { where: "Fascicle (ventral pons)",
          company: "Corticospinal tract, VII fascicle.",
          sign: "Millard-Gubler: VI + VII + contralateral hemiparesis. Raymond: VI + contralateral hemiparesis. Foville (dorsal pons): gaze palsy + VII + V + Horner + contralateral hemiparesis." },
        { where: "Subarachnoid space, up the clivus",
          company: "Long vertical course, tethered at Dorello's canal.",
          sign: "Stretched by raised (or low) intracranial pressure — a 'false localising' sign, often bilateral. Clival tumours (chordoma), nasopharyngeal carcinoma." },
        { where: "Petrous apex",
          company: "Gasserian (trigeminal) ganglion, VII/VIII nearby.",
          sign: "Gradenigo: VI + retro-orbital/facial pain (V) + otitis media (petrous apicitis)." },
        { where: "Cavernous sinus (free in the sinus, next to the carotid)",
          company: "Sympathetic fibres travelling briefly with VI.",
          sign: "VI + ipsilateral Horner (Parkinson's sign) localises to the cavernous sinus. Carotid aneurysm, carotid-cavernous fistula, tumour." },
        { where: "Superior orbital fissure / orbit",
          company: "III, IV, V1.",
          sign: "Rarely isolated here." },
      ],
    },
  ];

  /* The supranuclear wiring, from command to muscle. */
  const SUPRANUCLEAR = [
    { name: "Frontal eye field (FEF)", role: "Voluntary saccades to the OPPOSITE side.",
      lesion: "Acute lesion: eyes deviate TOWARDS the lesion (away from a hemiparesis). Overcome by doll's eyes." },
    { name: "PPRF (paramedian pontine reticular formation)", role: "Horizontal saccade generator; drives the ipsilateral VI nucleus.",
      lesion: "Ipsilateral horizontal gaze palsy; eyes deviate AWAY from the lesion (towards a hemiparesis)." },
    { name: "VI nucleus", role: "Final common horizontal gaze centre: LR of the same eye, and via interneurons + MLF, MR of the other eye.",
      lesion: "Ipsilateral horizontal gaze palsy NOT overcome by doll's eyes or calorics." },
    { name: "MLF (medial longitudinal fasciculus)", role: "Carries the signal from the VI nucleus to the opposite III (MR) subnucleus.",
      lesion: "INO: the eye on the side of the lesion adducts slowly or not at all; the abducting eye has nystagmus; convergence usually preserved. Bilateral in MS ('WEBINO' if exotropic)." },
    { name: "riMLF and interstitial nucleus of Cajal (rostral midbrain)", role: "Vertical and torsional saccades.",
      lesion: "Vertical gaze palsies; downgaze palsy is classic of PSP; skew deviation from INC/utricular pathway lesions." },
    { name: "Posterior commissure (dorsal midbrain)", role: "Upgaze pathways cross here; pupillary light pathway passes nearby.",
      lesion: "Parinaud: upgaze palsy, light-near dissociation, convergence-retraction nystagmus, lid retraction (Collier's sign)." },
  ];

  /* The rules people forget at the bedside. */
  const LAWS = [
    { name: "Hering's law of equal innervation",
      text: "Yoke muscles of the two eyes receive equal innervation. When the paretic eye is made to fix, the extra drive it needs also goes to the good eye's yoke — so the SECONDARY deviation (paretic eye fixing) is larger than the PRIMARY deviation (good eye fixing)." },
    { name: "Sherrington's law of reciprocal innervation",
      text: "When an agonist contracts its antagonist in the same eye relaxes. Over time an unopposed antagonist contracts — why an old VI palsy becomes more comitant." },
    { name: "Positions of gaze",
      text: "Primary: straight ahead. Secondary: straight up, down, right, left. Tertiary: the four obliques. The six cardinal (diagnostic) positions are right, left and the four obliques — each isolates one muscle per eye." },
    { name: "The false-image rule",
      text: "Diplopia is widest in the direction of action of the weak muscle, and the outer (more peripheral) image belongs to the eye that is lagging. Cover each eye in turn and ask which image vanishes." },
    { name: "Monocular vs binocular",
      text: "Diplopia that persists with one eye closed is monocular — an eye problem (refraction, cornea, lens, retina), not a nerve palsy." },
  ];

  GZ.anatomy = { MUSCLES, POSITIONS, NERVES, SUPRANUCLEAR, LAWS };
})(window.GZ);
