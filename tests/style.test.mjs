// 0.67.0, the user's answer "1 a" (2026-11-29): the user's design style in docs/style/ reaches every step that builds a
// screen (proposal, tasks, apply by any tool, review), init copies it only into a project with no code yet, and an older
// project without docs/style/ keeps its own screens. Synthetic projects only.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";
import { LINES, yamlItem } from "../plugins/mflow/scripts/openspec-config.mjs";
import { project, run, SCRIPTS } from "./helpers.mjs";

let p;
afterEach(() => p?.cleanup());
const read = (rel) => fs.readFileSync(path.join(SCRIPTS, "..", rel), "utf8").replace(/\r\n/g, "\n");
const styleLine = (key) => LINES[key].find((l) => l.includes("docs/style/"));

test("the proposal follows docs/style/ for new screens, names the rules, and keeps existing screens as they are", () => {
  const line = styleLine("rules.proposal");
  assert.ok(line, "a proposal rule on docs/style/");
  assert.match(line, /^When docs\/style\/ exists, it is the user's design style/);
  assert.match(line, /picking the topic files from docs\/style\/README\.md/);
  assert.match(line, /name the rules taken in design\.md by id \(`DST-PAT-3 G2`\)/);
  assert.match(line, /A screen that exists keeps its own way unless the user asked to bring it to the style/);
  assert.match(line, /Without docs\/style\/, new and changed screens follow the project's existing screens/);
});

test("a screen task names its rules, and every tool's apply reads docs/style/ as committed", () => {
  const task = styleLine("rules.tasks");
  assert.match(task, /a task that builds or changes a screen names the docs\/style\/ rules it follows by id/);
  assert.match(task, /Codex too/);
  const g = LINES["operations.apply.guidance"];
  const apply = styleLine("operations.apply.guidance");
  assert.ok(apply, "an apply line on docs/style/");
  assert.equal(yamlItem(apply), apply, "a plain YAML item, as the config test reads it");
  assert.match(apply, /^Before a task that builds or changes a screen, read docs\/style\/README\.md when it exists/);
  assert.match(apply, /never refresh it from Tamra during an apply/);
  assert.match(apply, /without docs\/style\/ a screen follows the project's existing screens/);
  assert.ok(g.indexOf(apply) === g.findIndex((l) => l.includes("docs/standards/coding.md")) + 1, "right after the coding standard line");
  assert.match(g.at(-1), /^Then archive the change in this same turn/, "archive stays the last apply line");
});

test("AGENTS.md of a new project points every tool to docs/style/ and says what no folder means", () => {
  p = project();
  fs.rmSync(p.file(".mflow/config.json"));
  const r = run(p, "scaffold.mjs", ["--root", p.root, "--name", "demo"]);
  assert.equal(r.status, 0, r.stderr);
  const agents = p.read("AGENTS.md");
  assert.match(agents, /\| The user's design style for screens .*no folder means this project follows its own screens \| `docs\/style\/` \(`DST-PAT-<n> G<k>`\), index `docs\/style\/README\.md` \| `\/mflow:style` \|/);
  assert.match(agents, /- Screens follow `docs\/style\/` when it exists: pick the topic files from its README before building a screen, in any tool\./);
  assert.match(agents, /without `docs\/style\/`, follow this project's existing screens/);
  assert.match(agents, /in `code` mode, write the code to `docs\/standards\/coding\.md`, and screens to `docs\/style\/` when it exists/);
  assert.ok(agents.split("\n").length < 200, "AGENTS.md stays under 200 lines");
});

test("init copies the style only into a project with no code, and an older project keeps its own screens", () => {
  const init = read("skills/init/SKILL.md");
  assert.match(init, /- Design style: when the project has no application code yet and no `docs\/style\/`, and Tamra answers/);
  assert.match(init, /A project that already has application code gets no copy on any run, a rerun after an upgrade included/);
  assert.match(init, /whether the design style was copied to `docs\/style\/`/);
  const style = read("skills/style/SKILL.md");
  assert.doesNotMatch(style, /when it does not and Tamra answers, run `use` first/, "no step pulls the style into a project by itself");
  assert.match(style, /Only `use`, and `\/mflow:init` for a project with no application code yet, create it; no other\nstep pulls the style from Tamra/);
  assert.match(style, /A project without `docs\/style\/` does not use the central style/);
  assert.match(style, /an existing screen keeps its own way unless the user asks to bring it to the style/);
  assert.match(style, /A proposal, an apply and a review use the copy as\ncommitted and never refresh it/);
  assert.match(style, /"project นี้ไม่ใช้แนวทางกลาง"\), remove `docs\/style\/`/);
});

test("review checks new screens against docs/style/ by rule id, and Codex writes screens to it", () => {
  const review = read("skills/review/SKILL.md");
  assert.match(review, /9\. \*\*Design style:\*\* when `docs\/style\/` exists, each screen the diff adds against the rules of `docs\/style\/`/);
  assert.match(review, /a finding names the rule \(`DST-PAT-1 G5`\) and is minor/);
  assert.match(review, /nor an existing screen that keeps its own way/);
  assert.match(read("skills/delegate/SKILL.md"), /the screens to `docs\/style\/` when it exists \(the rules each task names\)/);
  for (const skill of ["screen", "theme", "discuss"]) assert.match(read(`skills/${skill}/SKILL.md`), /Without `docs\/style\/`/, skill);
});
