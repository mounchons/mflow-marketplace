// Doctor: a read-only report that names what is broken, out of date or untested, each with a fix.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";
import { git, hasGit, project, run } from "./helpers.mjs";

let p;
afterEach(() => p?.cleanup());

const doctor = (env) => {
  const r = run(p, "doctor.mjs", [], { env });
  assert.equal(r.status, 0, r.stderr);
  return Object.fromEntries(r.json.checks.map((c) => [c.id, c]));
};
/** A scaffolded project, as /mflow:init leaves it before OpenSpec and Backlog are wired. */
function initialised() {
  p = project();
  fs.rmSync(path.join(p.root, ".mflow"), { recursive: true });
  assert.equal(run(p, "scaffold.mjs", ["--root", p.root, "--name", "demo"]).status, 0);
}

test("a freshly set up project has no fail in its own files, and every warn carries a fix", () => {
  initialised();
  const c = doctor();
  for (const id of ["config", "folders", "sources", "subagent", "status", "templates"]) {
    assert.ok(c[id], `missing check ${id}`);
    assert.notEqual(c[id].status, "fail", `${id}: ${c[id].detail}`);
  }
  assert.equal(c.agents.status, "warn"); // the stack profile is still TODO
  for (const check of Object.values(c)) if (["warn", "fail"].includes(check.status)) assert.ok(check.fix, `${check.id} has no fix`);
  assert.ok(Object.keys(doctor()).length, "a second run gives the same report");
  assert.equal(p.exists(".mflow/suggested"), false, "doctor wrote nothing");
});

// StemHub 2026-10-31: STATUS.md at 565 KB, and each edit to it took about a minute.
test("a STATUS.md past 100 KB is a warn that points at /mflow:handoff", () => {
  initialised();
  assert.equal(doctor().status.status, "ok");
  p.write("STATUS.md", "# STATUS\n\n## Now\n" + "- an old block that nobody moved out\n".repeat(3000));
  const c = doctor().status;
  assert.equal(c.status, "warn");
  assert.match(c.detail, /STATUS\.md is \d+ KB/);
  assert.match(c.fix, /\/mflow:handoff/);
});

test("a broken config.json is a fail, and the rest of the report still arrives", () => {
  initialised();
  p.write(".mflow/config.json", '{ "sourceDir": "docs/source", }');
  const c = doctor();
  assert.equal(c.config.status, "fail");
  assert.ok(c.subagent && c.agents && c.node);
});

test("an unknown setting is named as a likely typo", () => {
  initialised();
  const cfg = JSON.parse(p.read(".mflow/config.json"));
  p.write(".mflow/config.json", JSON.stringify({ ...cfg, sourcedir: "docs/customer" }));
  const c = doctor();
  assert.equal(c.config.status, "warn");
  assert.match(c.config.detail, /sourcedir/);
});

test("templates from an older plugin and pending merges are upgrade warnings", () => {
  initialised();
  const rec = JSON.parse(p.read(".mflow/templates.json"));
  p.write(".mflow/templates.json", JSON.stringify({ ...rec, pluginVersion: "0.1.0" }));
  p.write(".mflow/suggested/AGENTS.md", "# template\n");
  const c = doctor();
  assert.equal(c.templates.status, "warn");
  assert.match(c.templates.fix, /\/mflow:init/);
  assert.equal(c.suggested.status, "warn");
});

test("a project without the templates record is told to run init", () => {
  initialised();
  fs.rmSync(p.file(".mflow/templates.json"));
  assert.equal(doctor().templates.status, "warn");
  assert.match(doctor().templates.fix, /\/mflow:init/);
});

test("prototype mode without the startup check is a warning; with it, ok", () => {
  initialised();
  p.write("src/App.Web/Program.cs", 'var fake = builder.Configuration.GetValue<bool>("Prototype:UseFakeData");\n');
  assert.equal(doctor()["prototype-mode"].status, "warn");
  p.write("src/App.Web/Program.cs", 'var fake = builder.Configuration.GetValue<bool>("Prototype:UseFakeData");\nif (fake && !builder.Environment.IsDevelopment() && !builder.Environment.IsEnvironment("Prototype")) throw new InvalidOperationException("x");\n');
  assert.equal(doctor()["prototype-mode"].status, "ok");
});

test("config.yaml without mflow's lines is a warning until the merge has run; then ok", () => {
  initialised();
  p.write("openspec/config.yaml", "schema: spec-driven\nrules:\n  tasks:\n    - Keep tasks small.\n");
  const c = doctor();
  assert.equal(c["openspec-guidance"].status, "warn");
  assert.match(c["openspec-guidance"].detail, /lacks \d+ of mflow [\d.]+'s lines/);
  assert.match(c["openspec-guidance"].fix, /\/mflow:init/);
  assert.equal(run(p, "openspec-config.mjs").status, 0);
  assert.equal(doctor()["openspec-guidance"].status, "ok");
  assert.match(p.read("openspec/config.yaml"), /Keep tasks small/);
});

test("config.yaml with mflow's lines but no markers, or an item YAML misreads, is a warning", () => {
  initialised();
  p.write("openspec/config.yaml", "schema: spec-driven\n");
  assert.equal(run(p, "openspec-config.mjs").status, 0);
  p.write("openspec/config.yaml", p.read("openspec/config.yaml").replace(/^[ \t]*# mflow:(begin|end).*\n/gm, ""));
  assert.match(doctor()["openspec-guidance"].detail, /without the # mflow:begin/);
  assert.equal(run(p, "openspec-config.mjs").status, 0);
  p.write("openspec/config.yaml", p.read("openspec/config.yaml").replace("  proposal:\n", "  proposal:\n    - Note: keep it short.\n"));
  assert.match(doctor()["openspec-guidance"].detail, /double quotes/);
});

test("a Playwright config with no top-level workers is a warning; a project's own workers does not count", () => {
  initialised();
  const config = (top) => `import { defineConfig } from "@playwright/test";
// One worker for the stack project; the rest use the default.
export default defineConfig({
  timeout: 30_000,
  fullyParallel: true,${top}
  use: { baseURL: "http://localhost:4173" },
  projects: [
    { name: "buyer", testDir: "./buyer" },
    { name: "stack", testDir: "./stack", dependencies: ["buyer"], fullyParallel: false, workers: 1 },
  ],
});
`;
  p.write("tests/e2e/playwright.config.ts", config(""));
  const c = doctor();
  assert.equal(c["e2e-workers"].status, "warn");
  assert.match(c["e2e-workers"].detail, /tests\/e2e\/playwright\.config\.ts/);
  assert.match(c["e2e-workers"].fix, /workers: 2/);
  p.write("tests/e2e/playwright.config.ts", config("\n  workers: 2,"));
  assert.equal(doctor()["e2e-workers"].status, "ok");
  assert.match(doctor()["e2e-workers"].detail, /at 2$/);
});

test("missing CLIs are failures with the install line, not silence", () => {
  initialised();
  // PATH with only Node on it. Windows spells the variable Path, so both spellings get the same value.
  const nodeOnly = path.dirname(process.execPath);
  const c = doctor({ PATH: nodeOnly, Path: nodeOnly });
  assert.equal(c.openspec.status, "fail");
  assert.match(c.openspec.fix, /npm i -g @fission-ai\/openspec/);
  assert.equal(c.backlog.status, "fail");
  assert.ok(c.config, "the project checks still ran");
});

test("outside an mflow project the report says so", () => {
  p = project();
  fs.rmSync(path.join(p.root, ".mflow"), { recursive: true });
  assert.equal(doctor().project.status, "fail");
});

// 0.38.1: the web installs no plugins, so /mflow:init writes a copy in .claude/skills/mflow/; an old copy is a warn.
test("the copy for Claude Code on the web is ok when current, a warn with a fix when it lags, and left alone when foreign", () => {
  initialised();
  assert.equal(doctor()["cloud-copy"], undefined, "no copy, nothing to say");
  assert.equal(run(p, "vendor.mjs", ["write"]).status, 0);
  assert.equal(doctor()["cloud-copy"].status, "ok");
  const mark = JSON.parse(p.read(".claude/skills/mflow/.mflow-vendor.json"));
  mark.version = "0.1.0";
  p.write(".claude/skills/mflow/.mflow-vendor.json", JSON.stringify(mark));
  const lag = doctor()["cloud-copy"];
  assert.equal(lag.status, "warn");
  assert.match(lag.detail, /is mflow 0\.1\.0/);
  assert.match(lag.fix, /\/mflow:init/);
  fs.rmSync(path.join(p.root, ".claude/skills/mflow/.mflow-vendor.json"));
  assert.equal(doctor()["cloud-copy"].status, "info");
});

test("the settings mflow reads are known to doctor, and a copy differing from the plugin at its version says so", () => {
  initialised();
  const cfg = JSON.parse(p.read(".mflow/config.json"));
  Object.assign(cfg, { statusGuard: { enabled: true }, packs: ["foundation"], applyBy: "codex", setup: { pushRules: true }, checks: {} });
  p.write(".mflow/config.json", JSON.stringify(cfg));
  const c = doctor();
  assert.notEqual(c.config.status, "warn", c.config.detail);
  assert.equal(run(p, "vendor.mjs", ["write"]).status, 0);
  const mark = JSON.parse(p.read(".claude/skills/mflow/.mflow-vendor.json"));
  mark.files["skills/help/SKILL.md"] = "0000000000000000";
  p.write(".claude/skills/mflow/.mflow-vendor.json", JSON.stringify(mark));
  const same = doctor()["cloud-copy"];
  assert.equal(same.status, "warn");
  assert.match(same.detail, /like the plugin, but its files differ/);
});

test("the copy's hashes read text with LF line ends, so a CRLF checkout of the same text matches", () => {
  initialised();
  assert.equal(run(p, "vendor.mjs", ["write"]).status, 0);
  const mark = JSON.parse(p.read(".claude/skills/mflow/.mflow-vendor.json"));
  const text = fs.readFileSync(new URL("../plugins/mflow/skills/help/SKILL.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(mark.files["skills/help/SKILL.md"], crypto.createHash("sha256").update(text).digest("hex").slice(0, 16));
});

// 0.48.1: a text version committed before .mflow/cache/.gitignore existed, of a source git ignores, is a
// warn that names git rm --cached; the cache of a tracked source is not.
test("a tracked text version of an ignored source is a warn with the git rm fix", { skip: !hasGit && "git not installed" }, () => {
  initialised();
  git(p, "init", "-q");
  p.write(".gitignore", "docs/raw/\n");
  // A name that a shell would run as a command: the fix must not carry it.
  const raw = "docs/raw/drivers $(echo x).xlsx";
  const leakedCache = `.mflow/cache/${raw}.0123456789abcdef.md`;
  p.write(raw, "real data");
  p.write("docs/source/tor.docx", "tor");
  p.write(leakedCache, "# text\n");
  p.write(".mflow/cache/docs/source/tor.docx.0123456789abcdef.md", "# text\n");
  git(p, "add", "-A");
  git(p, "commit", "-q", "-m", "x");
  const leak = doctor()["source-cache"];
  assert.equal(leak.status, "warn");
  assert.match(leak.detail, /git tracks 1 text version/);
  assert.match(leak.fix, /source-index\.mjs untrack-ignored/);
  assert.doesNotMatch(leak.fix, /drivers|\$\(/);
  const r = run(p, "source-index.mjs", ["untrack-ignored"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.json.untracked, [leakedCache]);
  assert.equal(p.exists(leakedCache), true, "the file stays on disk");
  assert.equal(git(p, "ls-files", "--", ".mflow/cache").trim(), ".mflow/cache/docs/source/tor.docx.0123456789abcdef.md");
  git(p, "check-ignore", "-q", "--", leakedCache);
  assert.equal(doctor()["source-cache"], undefined);
  assert.deepEqual(run(p, "source-index.mjs", ["untrack-ignored"]).json.untracked, []);
});
