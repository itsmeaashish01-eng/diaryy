/* ================================================
   STROKE NOTES — selftest.mjs
   The parts that run without a browser: tag parsing, search, the
   cleaning an imported backup goes through, and the starter topics.
   Run: node stroke/selftest.mjs
   ================================================ */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const ctx = { window: {}, URL };
vm.createContext(ctx);
for (const f of ["js/util.js", "js/seed.js"]) vm.runInContext(readFileSync(join(here, f), "utf8"), ctx, { filename: f });
const { util, seed } = ctx.window.ST;

let n = 0;
const t = (name, fn) => { fn(); n++; };

t("tags are trimmed, lower-cased, de-duplicated", () => {
  assert.deepEqual([...util.parseTags(" Moyamoya, genetic,,MOYAMOYA , livedo ")], ["moyamoya", "genetic", "livedo"]);
});

t("only http(s) links survive", () => {
  assert.equal(util.safeUrl("javascript:alert(1)"), "");
  assert.equal(util.safeUrl("data:text/html,x"), "");
  assert.equal(util.safeUrl("https://example.org/a"), "https://example.org/a");
});

t("search needs every word, anywhere in the topic", () => {
  const topic = { title: "Grange syndrome", category: "Genetic", tags: ["yy1ap1"],
    blocks: [{ type: "text", text: "Renal artery stenosis" }, { type: "image", caption: "Left ICA lateral" }] };
  assert.ok(util.matches(topic, "grange renal"));
  assert.ok(util.matches(topic, "ica"));
  assert.ok(util.matches(topic, ""));
  assert.ok(!util.matches(topic, "grange carotid web"));
});

t("import cleaning drops unknown blocks and unsafe links", () => {
  const c = util.cleanTopic({ id: "x", title: "", blocks: [
    { type: "script", text: "no" },
    { type: "link", text: "bad", url: "javascript:alert(1)" },
    { type: "text", text: "kept" },
  ], extra: "dropped" });
  assert.equal(c.title, "Untitled");
  assert.equal(c.blocks.length, 2);
  assert.equal(c.blocks[0].url, "");
  assert.equal("extra" in c, false);
  assert.equal(util.cleanTopic(null), null);
  assert.equal(util.cleanTopic({ title: "no id" }), null);
});

t("starter topics are well formed and pass import cleaning unchanged in shape", () => {
  const topics = seed.seedTopics();
  assert.ok(topics.length >= 1);
  const ids = new Set();
  for (const s of topics) {
    const c = util.cleanTopic(s);
    assert.ok(c, s.id);
    assert.equal(c.blocks.length, s.blocks.length, s.id + " lost a block");
    for (const b of s.blocks) { assert.ok(!ids.has(b.id), "duplicate block id " + b.id); ids.add(b.id); }
    for (const b of s.blocks.filter((x) => x.type === "link")) assert.ok(util.safeUrl(b.url), "bad link in " + s.id);
  }
});

console.log(`stroke selftest: ${n} passed`);
