# Inkwell: design

Status: waiting for approval.

## Intent

A handwriting notebook for the iPad, in the spirit of GoodNotes: write with
Apple Pencil, and every note is saved to the Files app on the iPad without
being asked. One user, one iPad. Automatic saving is the requirement that
decided how this is built.

It is an original app with its own name and look. No GoodNotes code, artwork
or branding.

## Goals

- Writing feels like the iPad's own Notes app.
- Pick a folder in Files once. From then on, saving needs no taps.
- Notes outlive the app: deleting or updating Inkwell leaves them in Files.
- Works offline. Nothing is uploaded.
- Installs without a Mac or a paid developer account.

## Not in the first version

Writing on imported PDFs (next in line), handwriting search, audio, typed
text, syncing between devices, App Store release.

## This would be a failure

- A stroke is lost, or a failed save goes unmentioned.
- A resting palm leaves marks.
- A damaged file is overwritten with a blank one.

## Approaches

| Approach | Trade-off | Outcome |
|---|---|---|
| Web app added from Safari | No install step, but iPad Safari has no folder access, so each save needs a tap | Ruled out by the user: saving must be automatic |
| Web app in a Capacitor wrapper, like `guide/ios-app/` | Reuses the web skills here, but needs a Mac, and web drawing lags behind Apple's own ink | Not chosen |
| **SwiftUI and PencilKit app opened in Swift Playground on the iPad** | Best Pencil feel and real Files access with no Mac. Needs iPadOS 18, and opens from inside Swift Playground instead of having its own icon | Proposed; the user has not picked it yet |

The same project opens in Xcode, so its own Home Screen icon remains possible
later through a Mac, or through TestFlight with a paid Apple account.

## What the user sees

- **First launch:** one screen asking for a folder, suggesting a new "Inkwell"
  folder under On My iPad.
- **Shelf:** notebooks with coloured covers. Create, rename, recolour, delete
  (with a confirmation).
- **Notebook:** one page at a time, swipe or tap to turn. Add, reorder and
  delete pages. Paper is plain, lined, grid or dotted, set per page.
- **Tools:** Apple's tool palette: pens, highlighter, eraser, lasso, ruler,
  colours, thickness. Undo and redo.
- **Input:** Pencil draws, fingers scroll and zoom. A setting allows drawing
  with a finger.
- **Save state:** a small "Saved" label, and a clear warning if saving fails.

## Saving

- Each notebook is two files in the chosen folder: `Name.inkwell`, which can be
  edited again, and `Name.pdf`, which any app can read.
- `.inkwell` is saved about a second after the pen lifts, and at once when the
  page turns, the notebook closes or the app goes to the background. The PDF is
  refreshed when the notebook closes or the app goes to the background.
- Writes are atomic, so an interruption leaves the previous version intact.
- A working copy is also kept inside the app. If the folder is unavailable,
  writing continues there, the warning shows, and saving resumes once the
  folder is chosen again.
- A file that cannot be read is shown as damaged and never overwritten.
- `.inkwell` is JSON: format version, id, title, cover, and pages holding a
  paper style and PencilKit drawing data. A newer format version opens as
  "needs a newer Inkwell" and is left alone.
- Two notebooks with one name become `Name` and `Name 2`. Characters not
  allowed in file names are replaced.

## Constraints and risks

- iPadOS 18 or later and the free Swift Playground app.
- **Unproven:** no source confirmed that access to a chosen folder is
  remembered between launches inside Swift Playground. Build this first and
  try it on the user's iPad before the rest. If it fails, tell the user and
  revisit the approach.
- PencilKit does not exist on Linux. A GitHub Actions job on a macOS runner
  builds the app and runs the tests. Pencil feel can only be judged on the iPad.

## Builder's calls

- Lives in `inkwell/`, with a README in the style of the other apps. No
  third-party packages.
- File format, naming and save scheduling stay separate from the screens so
  they can be tested.
- `AGENTS.md` gains a table row and a note that this folder is Swift, an
  exception to the plain-JavaScript rule.
- Reaches the iPad as a zip download that opens in Swift Playground.
