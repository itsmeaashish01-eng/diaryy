# Stroke Notes

An editable notebook for stroke and neuro-angiography topics. Each topic
is a list of blocks: text, headings, photos and links. Edit, reorder or
delete any of them. Open `index.html`; there's no build step.

## Using it

- **New topic** on the list page; **✎ Edit** on a topic to change it.
  Edits save as you type.
- **Photos:** the 📷 button (more than one at a time is fine), paste a
  screenshot with ⌘V / Ctrl+V while editing, or drag image files onto
  the page. Tap a photo while reading to see it full size.
- **Search** covers titles, text, captions and tags.
- **⇩ / ⇧ in the top bar** export and import a backup (one JSON file,
  photos included). Import merges: a topic with the same id is replaced.

## Decisions that look odd

- **IndexedDB, not localStorage.** The diary uses localStorage, but that
  holds about 5 MB of strings, a few photos at most. IndexedDB keeps
  photos as Blobs. It is still one browser on one device, so the backup
  is how you move notes to another device or keep them safe.
- **Photos are shrunk to 1800 px** on the long side when added. That's
  still sharp on a laptop and saves a lot of space.
- **No rich text.** Notes are plain text with line breaks kept; use "•"
  for bullets. Everything is shown with `textContent`, so pasted markup
  can't run, and only http(s) links are clickable.
- **Starter topics are written in our own words** with a link to the
  source page, rather than copying the source text. They're added once;
  deleting one doesn't bring it back.

## Adding a starter topic

Add a `topic(...)` entry to `SEED` in `js/seed.js` with a new id. Each
notebook remembers which starter ids it has received, so a new one shows
up next time the page opens, and one you deleted stays deleted. Don't
reuse or rename an id: renaming would bring the topic back as a copy.

## Checks

```bash
node stroke/selftest.mjs
```
