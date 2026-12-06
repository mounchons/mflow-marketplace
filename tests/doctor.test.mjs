// Doctor: a read-only report that names what is broken, out of date or untested, each with a fix.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";
import { git, hasGit, project, run, SCRIPTS } from "./helpers.mjs";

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

// 2026-12-06, codex-cli 0.174.0: Codex held BanchiDesk's AGENTS.md (43,326 bytes) only up to the middle of
// `## Session ritual`, and never read the sections written for it; three of four projects were over the limit.
const padded = (bytes) => {
  const head = "# demo\n\n## Stack\nProfile: mvc-htmx\n\n## Rules of this project\n";
  const tail = "\n## Boundaries\n- Edit Backlog.md files only through the backlog CLI.\n";
  const line = "- กฎข้อหนึ่งของโปรเจกต์นี้ที่ยาวพอสมควร\n"; // Thai: 3 bytes a letter, counted as bytes
  const room = bytes - Buffer.byteLength(head) - Buffer.byteLength(tail);
  const body = line.repeat(Math.floor(room / Buffer.byteLength(line)));
  return head + body + "x".repeat(room - Buffer.byteLength(body)) + tail;
};

test("an AGENTS.md past the 32,768 bytes Codex loads is a warn that names the sections Codex never reads", () => {
  initialised();
  assert.equal(doctor()["agents-size"].status, "ok", "the template itself fits");
  p.write("AGENTS.md", padded(40_000));
  assert.equal(fs.statSync(p.file("AGENTS.md")).size, 40_000);
  const c = doctor()["agents-size"];
  assert.equal(c.status, "warn");
  assert.match(c.detail, /40,000 bytes and Codex loads only the first 32,768/);
  assert.match(c.detail, /stops inside `## Rules of this project` and never reads `## Boundaries`/);
  assert.match(c.fix, /project_doc_max_bytes = 65536/);
  assert.match(c.fix, /config\.toml/);
});

test("the limit is this machine's project_doc_max_bytes, read only from the top of Codex's config.toml", () => {
  initialised();
  p.write("AGENTS.md", padded(40_000));
  const home = path.join(p.base, "codex");
  fs.mkdirSync(home);
  const env = { CODEX_HOME: home };
  // Inside a table the line is another setting: Codex's default still holds.
  fs.writeFileSync(path.join(home, "config.toml"), 'model = "x"\n\n[desktop]\nproject_doc_max_bytes = 131072\n');
  assert.equal(doctor(env)["agents-size"].status, "warn");
  fs.writeFileSync(path.join(home, "config.toml"), 'model = "x"\r\nproject_doc_max_bytes = 131_072\r\n\r\n[desktop]\r\n');
  const raised = doctor(env)["agents-size"];
  assert.equal(raised.status, "info", "whole here, cut on a machine with the default");
  assert.match(raised.detail, /loads it whole here \(project_doc_max_bytes = 131072/);
  assert.match(raised.detail, /default of 32,768 on another machine it stops inside `## Rules of this project`/);
  // A limit set lower than the file is the one that cuts.
  fs.writeFileSync(path.join(home, "config.toml"), "project_doc_max_bytes = 20000\n");
  assert.match(doctor(env)["agents-size"].detail, /only the first 20,000/);
});

test("an AGENTS.md within a tenth of the limit is an info, before anything is cut", () => {
  initialised();
  p.write("AGENTS.md", padded(31_000));
  const c = doctor()["agents-size"];
  assert.equal(c.status, "info");
  assert.match(c.detail, /31,000 bytes, 1,768 short of what Codex loads/);
});

test("the AGENTS.md template stays under 18,500 of the 32,768 bytes Codex loads, and its tables come after its rules", () => {
  const template = fs.readFileSync(path.join(SCRIPTS, "..", "templates", "AGENTS.md"), "utf8").replace(/\r\n/g, "\n");
  assert.ok(Buffer.byteLength(template) < 18_500, `the template is ${Buffer.byteLength(template)} bytes: move text out before adding to it`);
  const heads = template.split("\n").filter((l) => l.startsWith("## ")).map((l) => l.slice(3));
  const at = (name) => {
    const i = heads.indexOf(name);
    assert.ok(i >= 0, `no ## ${name}`);
    return i;
  };
  for (const rules of ["Who decides", "Commands", "Session ritual", "Working as a tool other than Claude Code", "Boundaries", "Definition of done", "Conventions"]) {
    assert.ok(at(rules) < at("Branches and worktrees"), `## ${rules} comes before the long ## Branches and worktrees`);
  }
  assert.deepEqual(heads.slice(-2), ["Architecture", "Domain vocabulary"], "the tables a project fills are the last to load");
});
