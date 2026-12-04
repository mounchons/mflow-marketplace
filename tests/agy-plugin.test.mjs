// The plugin for the Antigravity CLI (agy) in .agents/plugins/mflow: every mflow command as a skill named as in
// Claude Code, the /opsx:* skills, the rules and hooks agy reads, no Claude Code plugin path left in a skill, the
// project's own folder never touched, a second write changes nothing, and the hooks run from the copy itself with
// agy's payloads: a deny only when mflow's guard refuses, and nothing at all otherwise (agy reads any JSON as a
// decision, `{}` included).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";
import { git, hasGit, project, run } from "./helpers.mjs";

let p;
afterEach(() => p?.cleanup());

const DEST = ".agents/plugins/mflow";
const PLUGIN = new URL("../plugins/mflow/", import.meta.url);
const version = JSON.parse(fs.readFileSync(new URL(".claude-plugin/plugin.json", PLUGIN), "utf8")).version;
const sourceSkills = fs.readdirSync(new URL("skills/", PLUGIN), { withFileTypes: true })
  .filter((e) => e.isDirectory() && fs.existsSync(new URL(`skills/${e.name}/SKILL.md`, PLUGIN))).map((e) => e.name);

const agy = (...args) => {
  const r = run(p, "agy-plugin.mjs", args);
  assert.equal(r.status, 0, r.stderr);
  return r.json;
};

/** Every file under a folder, relative to it. */
function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full, base) : [path.relative(base, full).split(path.sep).join("/")];
  });
}

/** Run the copy's own hook adapter, as agy does: from the plugin folder, agy's payload on stdin. */
function hook(mode, payload) {
  const dir = p.file(DEST);
  const r = spawnSync(process.execPath, ["scripts/agy-hook.mjs", mode], {
    cwd: dir,
    input: JSON.stringify({ conversationId: "agy-test", workspacePaths: [p.root], cwd: p.root, ...payload }),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: "", TEMP: p.temp, TMP: p.temp, TMPDIR: p.temp, GIT_CEILING_DIRECTORIES: p.base },
    timeout: 60_000,
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}
/** The hash the marker keeps for a file: sha256 of its LF text, 16 hex digits. */
const sum = (text) => crypto.createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex").slice(0, 16);
const command = (CommandLine) => ({ hookEventName: "PreToolUse", toolCall: { id: "t1", name: "run_command", args: { CommandLine } } });

test("write makes one skill per mflow command, named as in Claude Code, plus /opsx:*, rules and hooks", () => {
  p = project();
  const w = agy("write");
  assert.equal(w.state, "create");
  assert.equal(w.written, true);
  const dir = p.file(DEST);
  for (const name of sourceSkills) {
    const text = fs.readFileSync(path.join(dir, "skills", name, "SKILL.md"), "utf8");
    assert.match(text, new RegExp(`^---\\nname: mflow:${name}\\n`), name);
    assert.match(text, new RegExp(`mflow/generated: "${version.replace(/\./g, "\\.")}"`), name);
    assert.ok(!text.includes("${CLAUDE_PLUGIN_ROOT}"), `${name}: a Claude Code plugin path is left`);
  }
  for (const o of ["propose", "apply", "archive", "explore"]) {
    assert.match(fs.readFileSync(path.join(dir, "skills", `opsx-${o}`, "SKILL.md"), "utf8"), new RegExp(`^---\\nname: opsx:${o}\\n`));
  }
  for (const f of walk(path.join(dir, "skills")).filter((f) => f.endsWith(".md"))) {
    assert.ok(!fs.readFileSync(path.join(dir, "skills", f), "utf8").includes("${CLAUDE_PLUGIN_ROOT}"), f);
  }
  assert.match(fs.readFileSync(path.join(dir, "skills/discuss/SKILL.md"), "utf8"), /node "\.agents\/plugins\/mflow\/scripts\/discuss\.mjs"/);
  assert.equal(JSON.parse(p.read(`${DEST}/plugin.json`)).version, version);
  assert.ok(p.exists(`${DEST}/rules/AGENTS.md`));
  for (const s of ["agy-hook.mjs", "session-start.mjs", "e2e-guard.mjs", "status-guard.mjs", "lib.mjs"]) assert.ok(p.exists(`${DEST}/scripts/${s}`), s);
  assert.ok(p.exists(`${DEST}/.claude-plugin/plugin.json`), "the scripts read the version from it");
  // agy's format: SessionStart is a flat list of handlers; PreToolUse groups them under a matcher.
  const hooks = JSON.parse(p.read(`${DEST}/hooks.json`));
  assert.deepEqual(hooks["mflow-briefing"].SessionStart, [{ type: "command", command: "node scripts/agy-hook.mjs session-start", timeout: 30 }]);
  assert.equal(hooks["mflow-guards"].PreToolUse[0].matcher, "run_command");
  assert.equal(hooks["mflow-guards"].PreToolUse[0].hooks[0].command, "node scripts/agy-hook.mjs pre-tool");
});

test("test, review, e2e and test-pr point to the agent skills; subagent says it is Claude Code only", () => {
  p = project();
  agy("write");
  for (const [name, skill] of [["test", "mflow-test"], ["review", "mflow-review"], ["e2e", "mflow-e2e"], ["test-pr", "mflow-test-pr"]]) {
    const text = p.read(`${DEST}/skills/${name}/SKILL.md`);
    assert.ok(text.includes(`Read \`.agents/skills/${skill}/SKILL.md\` and follow it`), name);
  }
  assert.match(p.read(`${DEST}/skills/subagent/SKILL.md`), /runs only in Claude Code/);
  assert.match(p.read(`${DEST}/skills/init/SKILL.md`), /runs only in Claude Code/);
  assert.ok(!p.read(`${DEST}/skills/init/SKILL.md`).includes("agent-skills.mjs"), "init's steps are not in the copy");
  assert.match(p.read(`${DEST}/skills/opsx-apply/SKILL.md`), /\.agents\/skills\/openspec-apply-change\/SKILL\.md/);
});

test("a second write changes nothing; a file mflow no longer ships is removed; status follows the version", () => {
  p = project();
  agy("write");
  const again = agy("plan");
  assert.equal(again.state, "unchanged");
  assert.equal(again.write, 0);
  // CRLF from a Windows checkout is not a change.
  const rules = p.file(`${DEST}/rules/AGENTS.md`);
  fs.writeFileSync(rules, fs.readFileSync(rules, "utf8").replace(/\n/g, "\r\n"));
  assert.equal(agy("plan").state, "unchanged");
  // An older copy that shipped a file this version does not.
  const markFile = p.file(`${DEST}/.mflow-agy.json`);
  const mark = JSON.parse(fs.readFileSync(markFile, "utf8"));
  mark.version = "0.0.1";
  mark.files["skills/gone/SKILL.md"] = sum("old");
  fs.writeFileSync(markFile, JSON.stringify(mark));
  p.write(`${DEST}/skills/gone/SKILL.md`, "old");
  assert.equal(agy("status").state, "outdated");
  const w = agy("write");
  assert.equal(w.state, "update");
  assert.deepEqual(w.remove, ["skills/gone/SKILL.md"]);
  assert.ok(!p.exists(`${DEST}/skills/gone/SKILL.md`));
  assert.equal(agy("status").state, "current");
});

test("a marker that names files outside the copy, or files changed since, removes none of them", () => {
  p = project();
  agy("write");
  const keep = "do not delete\n";
  p.write("victim.txt", keep);
  p.write(`${DEST}/skills/edited/SKILL.md`, "someone changed this");
  const markFile = p.file(`${DEST}/.mflow-agy.json`);
  const mark = JSON.parse(fs.readFileSync(markFile, "utf8"));
  for (const rel of ["../../../victim.txt", "..\\..\\..\\victim.txt", "skills\\..\\..\\..\\..\\victim.txt", p.file("victim.txt"), "/victim.txt", "C:victim.txt"]) mark.files[rel] = sum(keep);
  mark.files["skills/edited/SKILL.md"] = sum("what mflow wrote");
  fs.writeFileSync(markFile, JSON.stringify(mark));
  const w = agy("write");
  assert.deepEqual(w.remove, []);
  assert.equal(p.read("victim.txt"), keep);
  assert.equal(p.read(`${DEST}/skills/edited/SKILL.md`), "someone changed this");
});

test("a folder of that name without mflow's marker is the project's own and is not touched", () => {
  p = project();
  p.write(`${DEST}/plugin.json`, '{"name":"mine"}');
  const w = agy("write");
  assert.equal(w.state, "foreign");
  assert.equal(w.written, false);
  assert.equal(p.read(`${DEST}/plugin.json`), '{"name":"mine"}');
  assert.equal(agy("status").state, "foreign");
});

test("the copy's hooks answer agy: deny only when a guard refuses, silent otherwise, and the briefing at start", () => {
  p = project();
  agy("write");
  const deny = JSON.parse(hook("pre-tool", command("npx playwright test")));
  assert.equal(deny.decision, "deny");
  assert.match(deny.reason, /--workers/);
  // The guard check the E2E skills run: refused, which tells them the guard is on.
  assert.equal(JSON.parse(hook("pre-tool", command('node -e "process.exit(1)" && npx playwright test'))).decision, "deny");
  // Anything else: no output, so agy keeps its own permission prompt (never "allow", never "{}").
  assert.equal(hook("pre-tool", command("npx playwright test --workers=2")), "");
  assert.equal(hook("pre-tool", command("dotnet test")), "");
  assert.equal(hook("pre-tool", { toolCall: { id: "t2", name: "view_file", args: { AbsolutePath: "x" } } }), "");
  assert.equal(hook("pre-tool", { toolCall: { id: "t3", name: "run_command", args: {} } }), "");
  const start = JSON.parse(hook("session-start", { hookEventName: "SessionStart" }));
  assert.match(start.injectSteps[0].systemMessage.systemMessage, /^# mflow briefing/);
});

test("the copy refuses to write copies of itself (its skills are generated already)", () => {
  p = project();
  agy("write");
  const before = p.read(`${DEST}/skills/discuss/SKILL.md`);
  for (const script of ["agy-plugin.mjs", "agent-skills.mjs", "vendor.mjs"]) {
    const r = spawnSync(process.execPath, [p.file(`${DEST}/scripts/${script}`), "write", "--root", p.root], {
      cwd: p.root, encoding: "utf8", env: { ...process.env, GIT_CEILING_DIRECTORIES: p.base }, timeout: 60_000,
    });
    assert.notEqual(r.status, 0, script);
    // vendor.mjs answers its errors as JSON on stdout; the others on stderr.
    assert.match(r.stderr + r.stdout, /run \/mflow:init in Claude Code/, script);
  }
  assert.equal(p.read(`${DEST}/skills/discuss/SKILL.md`), before);
  assert.ok(!p.exists(".agents/skills/mflow-test"), "no agent skill built from the copy");
  assert.ok(!p.exists(".claude/skills/mflow"), "no web copy made from the copy");
});

test("the briefing carries the project's CLAUDE.md, its import lines dropped, as agy's rules too", () => {
  p = project();
  agy("write");
  fs.writeFileSync(p.file("CLAUDE.md"), "@AGENTS.md\r\n\r\n## Claude Code specifics\r\n- New or changed behaviour: `/opsx:propose`.\r\n");
  const text = JSON.parse(hook("session-start", { hookEventName: "SessionStart" })).injectSteps[0].systemMessage.systemMessage;
  assert.match(text, /^# mflow briefing/);
  assert.match(text, /## The project's CLAUDE\.md: your rules too/);
  assert.match(text, /New or changed behaviour: `\/opsx:propose`\./);
  assert.match(text, /feat\/<change> in its own worktree, never as a commit on main/);
  assert.doesNotMatch(text, /^@AGENTS\.md/m);
  // From a folder inside the project, the same file.
  fs.mkdirSync(p.file("web/src"), { recursive: true });
  assert.match(hook("session-start", { hookEventName: "SessionStart", cwd: p.file("web/src"), workspacePaths: [p.file("web/src")] }), /New or changed behaviour/);
  // No CLAUDE.md: the briefing alone.
  fs.rmSync(p.file("CLAUDE.md"));
  assert.doesNotMatch(hook("session-start", { hookEventName: "SessionStart" }), /your rules too/);
  // The rules say where to find them.
  assert.match(fs.readFileSync(p.file(`${DEST}/rules/AGENTS.md`), "utf8"), /your rules too/);
});

test("a run mflow started from a brief gets no briefing, and its guards still hold", () => {
  p = project();
  agy("write");
  const lastUserInput = "Read the mflow brief at C:/p/.mflow/briefs/review-1.md and follow it. Your final message is the report in the format of its Output section.";
  assert.equal(hook("session-start", { hookEventName: "SessionStart", lastUserInput }), "");
  // A read-only run (`--mode plan`): agy hands the hooks the prompt behind its mode, "/plan Read the mflow brief at …".
  assert.equal(hook("session-start", { hookEventName: "SessionStart", lastUserInput: `/plan ${lastUserInput}` }), "");
  assert.equal(JSON.parse(hook("pre-tool", { ...command("npx playwright test"), lastUserInput })).decision, "deny");
  // Any other first prompt gets it.
  assert.match(hook("session-start", { hookEventName: "SessionStart", lastUserInput: "/mflow:discuss 05" }), /mflow briefing/);
});

test("the STATUS guard asks for the entry before a commit in agy, once", { skip: !hasGit }, () => {
  p = project({ statusGuard: { enabled: true, repeatMinutes: 0 } });
  p.write("STATUS.md", "# Status\n\n## Now\n- start\n");
  p.write("src/a.txt", "a\n");
  git(p, "init", "-q");
  git(p, "add", ".");
  git(p, "commit", "-q", "-m", "baseline");
  const hourAgo = new Date(Date.now() - 3_600_000);
  fs.utimesSync(p.file("STATUS.md"), hourAgo, hourAgo);
  agy("write");
  git(p, "add", ".");
  git(p, "commit", "-q", "-m", "plugin");
  hook("session-start", { hookEventName: "SessionStart" });
  p.write("src/a.txt", "changed\n");
  const first = JSON.parse(hook("pre-tool", command('git commit -am "work"')));
  assert.equal(first.decision, "deny");
  assert.match(first.reason, /STATUS\.md/);
  assert.equal(hook("pre-tool", command('git commit -am "work"')), "", "asked once for this commit");
});

test("the copy for Claude Code on the web can plan the Antigravity plugin too", () => {
  p = project();
  assert.equal(run(p, "vendor.mjs", ["write"]).status, 0);
  assert.ok(p.exists(".claude/skills/mflow/agy/AGENTS.md"));
  const r = spawnSync(process.execPath, [p.file(".claude/skills/mflow/scripts/setup.mjs"), "plan", "--root", p.root], {
    cwd: p.root, encoding: "utf8", env: { ...process.env, TEMP: p.temp, TMP: p.temp, GIT_CEILING_DIRECTORIES: p.base }, timeout: 60_000,
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).parts.find((x) => x.part === "agentSkills").agy, "create");
});

test("outside an mflow project the hooks say nothing", () => {
  p = project();
  agy("write");
  fs.rmSync(p.file(".mflow"), { recursive: true });
  assert.equal(hook("session-start", { hookEventName: "SessionStart" }), "");
  assert.equal(hook("pre-tool", command("npx playwright test")), "");
});

test("setup plan writes the Antigravity plugin with the agent skills, and doctor reports it", () => {
  p = project();
  const before = run(p, "setup.mjs", ["plan"]).json.parts.find((x) => x.part === "agentSkills");
  assert.equal(before.agy, "create");
  agy("write");
  const after = run(p, "setup.mjs", ["plan"]).json.parts.find((x) => x.part === "agentSkills");
  assert.equal(after.agy, "unchanged");
  const doctor = run(p, "doctor.mjs", []);
  assert.match(doctor.stdout, /agy-plugin/);
});
