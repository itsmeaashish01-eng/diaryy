# Gaze Lab

Learn to examine eye movements, recognise ocular motor palsies, and localise
the lesion — on a live pair of eyes you can examine with your finger.

Open `gaze/index.html`. No build step, no server, no dependencies, no network.

```bash
node gaze/selftest.mjs     # check the model and the teaching
```

## The five tabs

**Examine** — a patient facing you. Drag anywhere to move the pen torch and the
eyes follow it. Choose a patient (normal, III in all its forms, IV, VI,
INO, one-and-a-half, gaze palsies, Parinaud, PSP, Weber, Millard-Gubler,
Gradenigo, cavernous sinus, uncal herniation, myasthenia, thyroid eye disease,
orbital floor fracture, Horner, or build your own from twelve muscle sliders)
and examine them as you would on the ward:

- the **H pattern** and **saccades** (an INO's slow adducting eye shows here);
- **near** — convergence and the near pupil response;
- **cover–uncover** and **alternate cover**, with an optional see-through
  occluder so you can watch the eye behind it;
- **fixing eye** — make the paretic eye fix and the deviation grows:
  primary versus secondary deviation, Hering's law;
- **pupils** in a bright or dim room, with a torch — the III's big pupil
  (worse in bright light), Horner's small one (worse in the dark), Parinaud's
  light-near dissociation;
- **lift the lids** — a complete ptosis hides the diplopia until you do;
- **head tilt** — Bielschowsky;
- **doll's eye** — reflex movements get past supranuclear palsies, not nuclear
  ones or the MLF;
- **ice pack** for the myasthenic, whose lids droop as you hold upgaze.

Alongside: the deviation as it would be written in the notes (`ET 23Δ`,
`RHT 8Δ`), the corneal light reflex on each eye (Hirschberg), a mark on each
iris that turns with torsion, what the patient sees through a red glass, and a
nine-positions montage with the yoke muscles of each cardinal position. A
three-step test panel checks your answer.

**Learn** — the six muscles (primary, secondary and tertiary actions, where to
test each — every card can weaken that muscle in the simulator), positions of
gaze, Hering and Sherrington, the false-image rule, each nerve segment by
segment with the neighbours that localise it there, and the supranuclear
wiring.

**Technique** — fifteen bedside steps in order, from the first question
("does it go with one eye closed?") to examining the neighbours. Each step that
has something to see has a *Show me* button that sets the simulator up on a
patient who has it.

**Localise** — tick findings; get a ranked list of sites with the findings that
fit, those that argue against, and what to do next. Pattern first (which
nerve), company second (where).

**Cases** — 21 patients. *Primary* cases are the classic single lesions.
*Secondary* cases need the company a palsy keeps (Weber, Millard-Gubler,
Gradenigo, raised ICP, cavernous sinus, nuclear III, uncal herniation) or are
mimics (myasthenia, thyroid, blowout, Horner). Examine each in the simulator
with the diagnosis hidden, then answer. Scores stay on the device.

## The model (`js/model.js`)

The eyes are not animated by hand. Each lesion (`js/lesions.js`) is a set of
muscle strengths, supranuclear gates and lid/pupil settings, and four rules
decide where the eyes go:

1. Movement in a direction is command × the strength of the muscle that makes
   it. Vertically, the recti work when the eye is abducted and the obliques
   when it is adducted, blending in between — which is why the cardinal
   positions isolate one muscle per eye.
2. A weak muscle leaves its antagonist unopposed, so the eye rests deviated.
3. Hering: one command for both eyes, set by what the fixing eye needs.
4. Head tilt rolls the eyes; the vertical pulls of SR+SO (intorters) and IR+IO
   (extorters) cancel only if both muscles of the pair work.

So the cover tests, the three-step test, the diplopia pattern and secondary
deviation *emerge*; they are not drawn per lesion. The selftest's strongest
check is a round trip: weaken each of the eight vertical muscles alone, run the
three-step test on the model, and it must name that muscle.

It is a teaching model. Directions and patterns are faithful; the sizes are
plausible but illustrative, and prism readings past 50Δ are shown as `>50Δ`.

## Installing on an iPhone or iPad

It is a progressive web app: from the home screen it opens full screen, with
its own icon, and works with no signal (the service worker caches everything
on first visit — there is no network use at all after that).

1. Host it on https. GitHub Pages does it free from this repository:
   **Settings → Pages → Deploy from a branch → `main` → `/` (root)**. It lands
   at `https://<username>.github.io/<repo>/gaze/`.
2. Open that address **in Safari** (Add to Home Screen only exists in Safari on
   iOS).
3. Tap **Share → Add to Home Screen → Add**.

For the App Store, the same files can go into a Capacitor shell the way
RoamGuide's do (`guide/ios-app/`). That wrapper is the one place in this
repository allowed npm dependencies, so a second one would need the rule in
`AGENTS.md` changing first — not done here.

## Files

| File | What |
|---|---|
| `js/util.js` | `el()`/`svg()` (text only, never HTML), storage |
| `js/anatomy.js` | Muscles, positions of gaze, nerve segments, supranuclear centres, laws |
| `js/lesions.js` | The patients: what each lesion does to muscles, lids, pupils |
| `js/model.js` | Where the eyes go; deviation, diplopia, pupils, three-step |
| `js/localize.js` | Findings → ranked sites |
| `js/cases.js` | The cases and their questions |
| `js/technique.js` | The bedside steps |
| `js/face.js` | Draws the face (SVG) |
| `js/ui.js`, `js/app.js` | The tabs and the simulator loop |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installable, offline |

A teaching aid, not a diagnostic tool.
