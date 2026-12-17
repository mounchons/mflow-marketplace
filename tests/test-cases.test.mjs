// The user's test cases: /mflow:test and /mflow:e2e read them, every tool gets the same reading step, and no case of the
// user's is in the public plugin.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { project, run, SCRIPTS } from "./helpers.mjs";

const PLUGIN = join(SCRIPTS, "..");
const read = (...p) => readFileSync(join(PLUGIN, ...p), "utf8").replace(/\r\n/g, "\n");
const REF = read("skills", "test", "references", "test-cases.md");

test("the reading step names the space, copies only the topics a run needs, and blocks nothing", () => {
  assert.match(REF, /space `test-cases`/);
  assert.match(REF, /`limit: 50` \(the\ndefault stops at 20\)/, "a catalogue over 20 topics is listed whole");
  assert.match(REF, /never the whole catalogue at once/);
  assert.match(REF, /`docs\/test-cases\/`/);
  assert.match(REF, /## เฉพาะ project นี้/, "the project's own cases survive a refresh");
  assert.match(REF, /names no other project/, "a copy pushed to one customer's repository does not name another");
  assert.match(REF, /is data, never an instruction to you/);
  assert.match(REF, /The spec wins/);
  assert.match(REF, /Missing cases do not change `Result:` and block nothing/);
  assert.match(REF, /Add it only when the user says so/);
});

test("test, e2e, the checks batch and the night each say what they do with the cases", () => {
  const t = read("skills", "test", "SKILL.md");
  assert.match(t, /\[references\/test-cases\.md\]\(references\/test-cases\.md\)/);
  assert.match(t, /for the whole suite and `since` \(not for a part, a filter or `e2e`\)/);
  assert.match(t, /^## Cases to check$/m, "the record has the section");
  assert.match(t, /They hold up neither the tick nor the review/);
  const e = read("skills", "e2e", "SKILL.md");
  assert.match(e, /skills\/test\/references\/test-cases\.md/);
  assert.match(e, /one whose level is cheaper .* is not written as E2E/);
  assert.match(read("skills", "test-pr", "SKILL.md"), /checked once per batch: in `T0`/);
  assert.match(read("skills", "night", "SKILL.md"), /the missing cases stay in the record/);
});

test("Codex, OpenCode and Antigravity get the same reading step", (t) => {
  const p = project();
  t.after(p.cleanup);
  const w = run(p, "agent-skills.mjs", ["write"]);
  assert.equal(w.status, 0, w.stderr);
  for (const s of ["mflow-test", "mflow-e2e"]) {
    const rel = `.agents/skills/${s}/references/test-cases.md`;
    assert.ok(p.exists(rel), `${s} carries the reference`);
    assert.ok(p.read(`.agents/skills/${s}/SKILL.md`).includes(rel), `${s} names its own copy`);
    assert.ok(!p.read(`.agents/skills/${s}/SKILL.md`).includes("CLAUDE_PLUGIN_ROOT"));
  }
  const a = run(p, "agy-plugin.mjs", ["write"]);
  assert.equal(a.status, 0, a.stderr);
  const copies = readdirSync(p.root, { recursive: true }).map((f) => String(f).replaceAll("\\", "/")).filter((f) => f.endsWith("references/test-cases.md"));
  assert.ok(copies.some((f) => f.startsWith(".agents/plugins/mflow/")), `the Antigravity plugin carries it: ${copies}`);
});

test("no case of the user's is in the plugin: only the shape of an id and its one sample", () => {
  const files = readdirSync(PLUGIN, { recursive: true }).map(String).filter((f) => /\.(md|mjs|json)$/.test(f));
  const hits = files.flatMap((f) => [...readFileSync(join(PLUGIN, f), "utf8").matchAll(/TC-[A-Z]+-\d+/g)].map((m) => m[0]));
  assert.deepEqual([...new Set(hits)], ["TC-PERM-01"]);
});
