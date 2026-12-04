// Parallel work (0.53): /opsx:apply on main moves the change to feat/<change>, and each session or tool that
// works at the same time takes its own worktree (worktree.mjs, /mflow:worktree), where mflow still works:
// the briefing says it is a worktree, the STATUS.md check leaves it to the main checkout, and rows added to
// docs/reviews/pending.md on parallel branches all land when they merge.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";
import { git, hasGit, project, run, SCRIPTS } from "./helpers.mjs";
import { LINES, yamlItem } from "../plugins/mflow/scripts/openspec-config.mjs";

let p;
afterEach(() => p?.cleanup());
const needsGit = { skip: !hasGit && "git not installed" };
// A Windows checkout may hold CRLF; temp folders may come as 8.3 short names (RUNNER~1) while git gives long ones.
const read = (rel) => fs.readFileSync(path.join(SCRIPTS, "..", rel), "utf8").replace(/\r\n/g, "\n");
const real = (dir) => fs.realpathSync.native(dir).toLowerCase();

/** A git project on main with STATUS.md, a git-ignored .env and the review list, committed. */
function repo() {
  p = project();
  p.write("STATUS.md", "# STATUS\n\n## Now\n- start\n\n## Log\n");
  p.write(".gitignore", ".env\n");
  p.write(".env", "SECRET=1\n");
  p.write("src/a.txt", "a\n");
  git(p, "init", "-q", "-b", "main");
  git(p, "add", ".");
  git(p, "commit", "-q", "-m", "baseline");
}
// land makes the merge commit itself: give it an identity, as a machine without one has none (CI, a fresh box).
const IDENTITY = { GIT_AUTHOR_NAME: "mflow-test", GIT_AUTHOR_EMAIL: "test@example.invalid", GIT_COMMITTER_NAME: "mflow-test", GIT_COMMITTER_EMAIL: "test@example.invalid" };
const wt = (args, opts = {}) => run(p, "worktree.mjs", args, { ...opts, env: { ...IDENTITY, ...(opts.env || {}) } });
const inTree = (change) => path.join(p.root, ".claude", "worktrees", change);
const gitIn = (dir, ...args) => git({ ...p, root: dir }, ...args);

test("setup ignores .claude/worktrees/, merges the review list by line and lists the ignored settings; a rerun adds nothing", needsGit, () => {
  repo();
  p.write("deploy/.env", "A=1\n");
  p.write(".gitignore", ".env\ndeploy/.env\nnode_modules/\n");
  p.write("web/node_modules/x/.env", "not this one\n");
  const dry = wt(["setup", "--dry-run"]);
  assert.equal(dry.status, 0, dry.stderr);
  assert.deepEqual(dry.json.gitignore, [".claude/worktrees/"]);
  assert.deepEqual(dry.json.gitattributes, ["docs/reviews/pending.md merge=union"]);
  assert.deepEqual(dry.json.worktreeinclude, ["/.env", "/deploy/.env"]);
  assert.ok(!p.exists(".worktreeinclude"), "a dry run writes nothing");
  const done = wt(["setup"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(p.read(".gitignore"), /^\.claude\/worktrees\/$/m);
  assert.match(p.read(".gitattributes"), /^docs\/reviews\/pending\.md merge=union$/m);
  assert.match(p.read(".worktreeinclude"), /^\/deploy\/\.env$/m);
  const again = wt(["setup"]);
  assert.deepEqual([again.json.gitignore, again.json.gitattributes, again.json.worktreeinclude], [[], [], null]);
});

test("new makes .claude/worktrees/<change> on feat/<change> from main, copies what .worktreeinclude names, and refuses a second one", needsGit, () => {
  repo();
  p.write(".worktreeinclude", ".env\n");
  p.write("openspec/changes/add-x/proposal.md", "## Why\n");
  const r = wt(["new", "add-x"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.branch, "feat/add-x");
  assert.equal(real(r.json.dir), real(inTree("add-x")));
  assert.deepEqual(r.json.copied, [".env"]);
  assert.match(r.json.gitignored, /added to \.gitignore/);
  assert.ok(r.json.warnings.some((w) => /openspec\/changes\/add-x\/ has uncommitted files/.test(w)), "an uncommitted proposal is named");
  assert.equal(fs.readFileSync(path.join(inTree("add-x"), ".env"), "utf8"), "SECRET=1\n");
  assert.equal(gitIn(inTree("add-x"), "branch", "--show-current").trim(), "feat/add-x");
  for (const tool of ["claude", "codex", "antigravity", "opencode"]) assert.ok(r.json.start[tool].includes(r.json.dir), tool);
  assert.equal(git(p, "status", "--porcelain", "--", ".claude").trim(), "", "the worktree is not untracked work of the main checkout");
  const twice = wt(["new", "add-x"]);
  assert.notEqual(twice.status, 0);
  assert.match(twice.stderr, /already exists|already checked out/);
  assert.notEqual(wt(["new", "Bad Name"]).status, 0, "a change name is kebab-case");
});

test("where and list tell a worktree from the main checkout", needsGit, () => {
  repo();
  wt(["new", "add-x"]);
  const here = wt(["where"], { cwd: inTree("add-x"), env: { CLAUDE_PROJECT_DIR: inTree("add-x") } });
  assert.equal(here.json.linked, true);
  assert.equal(here.json.branch, "feat/add-x");
  assert.equal(real(here.json.main), real(p.root));
  const all = wt(["list"]).json;
  assert.equal(all.linked, false);
  assert.deepEqual(all.worktrees.map((w) => [w.branch, w.main, w.change]), [["main", true, null], ["feat/add-x", false, "add-x"]]);
});

test("the briefing names the worktree and its rules there, and the other worktrees in the main checkout", needsGit, () => {
  repo();
  wt(["new", "add-x"]);
  const brief = (dir) => run(p, "session-start.mjs", [], { cwd: dir, env: { CLAUDE_PROJECT_DIR: dir }, input: { session_id: "t-wt", cwd: dir, source: "startup" } }).json?.hookSpecificOutput?.additionalContext ?? "";
  const there = brief(inTree("add-x"));
  assert.match(there, /## Worktree\n- This session works in a worktree on `feat\/add-x`/);
  assert.match(there, /Leave STATUS\.md to the main checkout/);
  assert.match(there, /Create Backlog tasks and decisions with the `backlog` CLI run in the main checkout/);
  assert.match(there, /In this worktree STATUS\.md is not written/);
  fs.writeFileSync(path.join(inTree("add-x"), "src", "a.txt"), "changed\n");
  assert.ok(!/## Not yet in STATUS\.md/.test(brief(inTree("add-x"))), "no STATUS.md reminder in a worktree");
  const main = brief(p.root);
  assert.match(main, /## Other worktrees \(parallel work\)\n- `feat\/add-x` in /);
  assert.ok(!/## Worktree\n/.test(main));
});

test("the STATUS.md check at a commit lets a worktree through: the main checkout writes STATUS.md at the merge", needsGit, () => {
  repo();
  wt(["new", "add-x"]);
  const dir = inTree("add-x");
  const env = { CLAUDE_PROJECT_DIR: dir, MFLOW_DEBUG: "1" };
  run(p, "session-start.mjs", [], { cwd: dir, env, input: { session_id: "t-wt2", cwd: dir, source: "startup" } });
  fs.writeFileSync(path.join(dir, "src", "a.txt"), "changed\n");
  const r = run(p, "status-guard.mjs", [], { cwd: dir, env, input: { session_id: "t-wt2", cwd: dir, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "git commit -m work" } } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json, null, "no deny");
  assert.match(r.stderr, /linked worktree/);
});

test("rows added to the review list on two parallel branches both land when they merge", needsGit, () => {
  repo();
  wt(["setup"]);
  git(p, "add", ".gitignore", ".gitattributes", ".worktreeinclude");
  git(p, "commit", "-q", "-m", "setup");
  for (const c of ["add-x", "add-y"]) {
    wt(["new", c]);
    const dir = inTree(c);
    const r = run(p, "pending.mjs", ["add", c, "--level", "short", "--why", "test", "--branch", `feat/${c}`], { cwd: dir, env: { CLAUDE_PROJECT_DIR: dir } });
    assert.equal(r.status, 0, r.stderr);
    gitIn(dir, "add", "docs/reviews/pending.md");
    gitIn(dir, "commit", "-q", "-m", `apply ${c}`);
  }
  git(p, "merge", "-q", "--no-ff", "feat/add-x", "-m", "Merge feat/add-x");
  git(p, "merge", "-q", "--no-ff", "feat/add-y", "-m", "Merge feat/add-y");
  const rows = run(p, "pending.mjs", ["status"]).json.rows.map((r) => [r.change, r.branch]);
  assert.deepEqual(rows, [["add-x", "feat/add-x"], ["add-y", "feat/add-y"]]);
});

test("remove keeps unmerged work and removes a merged worktree with its branch", needsGit, () => {
  repo();
  wt(["new", "add-x"]);
  fs.writeFileSync(path.join(inTree("add-x"), "src", "a.txt"), "x\n");
  assert.match(wt(["remove", "add-x"]).stderr, /uncommitted changes/);
  gitIn(inTree("add-x"), "commit", "-q", "-am", "work");
  assert.match(wt(["remove", "add-x"]).stderr, /not merged into main/);
  git(p, "merge", "-q", "--no-ff", "feat/add-x", "-m", "Merge feat/add-x");
  const r = wt(["remove", "add-x"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.branchDeleted, true);
  assert.ok(!fs.existsSync(inTree("add-x")));
  assert.equal(git(p, "branch", "--list", "feat/add-x").trim(), "");
});

// The user, 2026-11-25 ("1 a, 2 a, 3 a"): a branch first, as StemHub did, named feat/<change>, and the merge asked in
// one line after apply. StemHub's branches had come from a tasks.md line copied from change to change; now the guidance
// does it, for every tool that reads `openspec instructions apply` (Codex and Antigravity through .agents/skills).
test("apply on main moves the change to feat/<change>, stays on any other branch, and asks to merge at the end", () => {
  const apply = LINES["operations.apply.guidance"];
  const branch = apply[1];
  assert.match(branch, /^Before the first task, check the branch with `git branch --show-current`\. On any branch other than `main` \(a worktree's own `feat\/<change>`, `change\/<change>` of \/mflow:apply-all, one the user made\) stay on it/);
  // 0.73.0 (the user, 2026-12-04): every project, not only one with checks, keeps the main checkout on main: other
  // sessions and tools work there at the same time.
  assert.match(branch, /On `main` in the main checkout, never switch it, since other sessions and tools work beside you there; work in the change's worktree on `feat\/<change>`/);
  assert.ok(!/git switch -c/.test(branch), "apply never switches the main checkout");
  assert.ok(!/checks` key/.test(branch), "with or without checks");
  assert.equal(yamlItem(branch), branch, "a plain YAML item");
  assert.match(apply.at(-1), /On a `feat\/<change>` branch, then ask in one line which way, a\) first `\/mflow:test` and `\/mflow:review feat\/<change>` on this branch/);
  assert.match(apply.at(-1), /or b\) merge it into main and push main now, tested and reviewed later on main with the other waiting changes, so the question reads as merge and push/);
  // 0.74.0 (the user, 2026-12-04): the question after apply names the push of main with the merge.
  assert.match(apply.at(-1), /merged into main and main pushed once the review approves/);
  assert.match(read("templates/CLAUDE.md"), /ask in one line about the merge and the push of main together \(merge และ push\)/);
  assert.equal(yamlItem(apply.at(-1)), apply.at(-1), "a plain YAML item");
  // The user, 2026-11-25 ("a และรองรับ b"): a change reviewed on its branch fills its row, so /mflow:review pending
  // does not review it again after the merge.
  const review = read("skills/review/SKILL.md");
  assert.match(review, /for a change's own branch before it is merged \(`feat\/<change>`, or the branch a row of `docs\/reviews\/pending\.md` names in its Branch column\), name the change in the report \(`Change: <change>`\) and run `node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/pending\.mjs" tick-review <change>/);
  assert.match(review, /A change reviewed on its branch is then not reviewed again by `\/mflow:review pending` after the merge/);
  assert.ok(LINES["rules.tasks"].includes("No task creates or switches a git branch; /opsx:apply puts the change on its branch before the first task."));
  const agents = read("templates/AGENTS.md");
  assert.match(agents, /^## Branches and worktrees\n- A worktree per request, the standard for every tool/m);
  assert.match(agents, /^- `\/opsx:apply` works in the change's worktree on `feat\/<change>`/m);
  assert.match(agents, /running the `backlog` CLI in the main checkout/);
  assert.match(agents, /`git -C <main checkout> merge --no-ff feat\/<change>`/);
  const skill = read("skills/worktree/SKILL.md");
  assert.match(skill, /^disable-model-invocation: true$/m);
  assert.match(skill, /worktree\.mjs new <change>/);
  // 0.59.0: setup.mjs plan reports the part; init runs the setup on a yes kept from before or given in step 2.
  assert.match(read("skills/init/SKILL.md"), /when `setup\.mjs plan` gave `worktree` the state `write`, or the user said yes in step 2, run `node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/worktree\.mjs" setup`/);
  assert.match(read("skills/delegate/SKILL.md"), /git worktree add \.claude\/worktrees\/agent-/);
  assert.ok(!/\.\.\/<repo>-agent-<id>/.test(read("skills/delegate/SKILL.md")), "no worktree outside the main checkout by default");
});

// Line-by-line merging brings back the old copy of a row that one side changed next to a row the other added.
test("a row ticked on main while a branch adds its own is read once, with the tick, after the merge", needsGit, () => {
  repo();
  wt(["setup"]);
  assert.equal(run(p, "pending.mjs", ["add", "old-one", "--level", "skip", "--why", "label"]).status, 0);
  git(p, "add", ".");
  git(p, "commit", "-q", "-m", "old row");
  wt(["new", "add-x"]);
  const dir = inTree("add-x");
  run(p, "pending.mjs", ["add", "add-x", "--level", "short", "--why", "test", "--branch", "feat/add-x"], { cwd: dir, env: { CLAUDE_PROJECT_DIR: dir } });
  gitIn(dir, "commit", "-q", "-am", "apply add-x");
  p.write("docs/reviews/pending.md", p.read("docs/reviews/pending.md").replace(/(\| old-one \|[^\n]*?)\| — \| — \| — \|/, "$1| pass 2026-11-25 | — | — |"));
  git(p, "commit", "-q", "-am", "tick old-one");
  git(p, "merge", "-q", "--no-ff", "feat/add-x", "-m", "Merge feat/add-x");
  assert.equal(p.read("docs/reviews/pending.md").match(/^\| old-one \|/gm).length, 2, "the union merge leaves both copies in the file");
  const rows = run(p, "pending.mjs", ["status"]).json.rows;
  assert.deepEqual(rows.map((r) => [r.change, r.test]), [["old-one", "pass 2026-11-25"], ["add-x", "—"]]);
  assert.equal(run(p, "pending.mjs", ["add", "add-z", "--level", "skip", "--why", "x"]).status, 0);
  assert.equal(p.read("docs/reviews/pending.md").match(/^\| old-one \|/gm).length, 1, "the next write keeps one");
});

test("a change merged from its worktree is still found by pending.mjs range after the worktree and branch are removed", needsGit, () => {
  repo();
  wt(["new", "add-x"]);
  const dir = inTree("add-x");
  fs.mkdirSync(path.join(dir, "openspec", "changes", "archive", "2026-11-25-add-x"), { recursive: true });
  fs.writeFileSync(path.join(dir, "openspec", "changes", "archive", "2026-11-25-add-x", "tasks.md"), "- [x] 1.1 do\n");
  fs.writeFileSync(path.join(dir, "src", "a.txt"), "x\n");
  run(p, "pending.mjs", ["add", "add-x", "--level", "short", "--why", "test", "--branch", "feat/add-x"], { cwd: dir, env: { CLAUDE_PROJECT_DIR: dir } });
  gitIn(dir, "add", ".");
  gitIn(dir, "commit", "-q", "-m", "apply add-x");
  git(p, "merge", "-q", "--no-ff", "feat/add-x", "-m", "Merge feat/add-x");
  assert.equal(wt(["remove", "add-x"]).status, 0);
  const r = run(p, "pending.mjs", ["range", "add-x"]);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.json.codeFiles.includes("src/a.txt"), JSON.stringify(r.json));
  assert.equal(run(p, "pending.mjs", ["status"]).json.rows[0].landed, true);
});

// The user, 2026-11-25 ("a"): asked in words, Claude makes the worktree itself; the worktrees are for development,
// so test, review and E2E keep running in the main checkout on main.
test("parallel work asked in words: CLAUDE.md lets Claude make the worktree, and the briefing names the steps and the plugin folder", needsGit, () => {
  const claude = read("templates/CLAUDE.md");
  assert.match(claude, /^- Every request to build or fix something, typed in words in the main checkout on `main`, gets its own worktree before its first file, without `\/mflow:worktree` and without asking/m);
  assert.match(claude, /follow the steps the mflow briefing names under `## Worktree per request`/);
  assert.match(claude, /A fix lands in main without asking once its tests pass; a `feat\/<change>` merge is still asked\./);
  repo();
  const text = run(p, "session-start.mjs", [], { input: { session_id: "t-pw", cwd: p.root, source: "startup" } }).json.hookSpecificOutput.additionalContext;
  const skill = path.join(SCRIPTS, "..", "skills", "worktree", "SKILL.md");
  assert.ok(text.includes(`## Worktree per request\n- This session is in the main checkout`), text.slice(0, 400));
  assert.ok(text.includes(`${path.join(SCRIPTS, "worktree.mjs")}" new <name> --fix`), "the briefing gives the fix command with the script's path");
  assert.ok(text.includes(`${path.join(SCRIPTS, "worktree.mjs")}" land <name>`));
  assert.ok(text.includes(skill), "the briefing names the skill file");
  assert.ok(fs.existsSync(skill));
  const agents = read("templates/AGENTS.md");
  assert.match(agents, /keep the main checkout on `main` for `\/mflow:test`, `\/mflow:review pending` and `\/mflow:e2e`/);
  assert.match(agents, /not while a test, review or E2E run is going in the main checkout/);
});

// Way a): test and review on feat/<change> before the merge; the row is Done when the branch lands, and the other
// rows of way b) still wait for the run on main.
test("a change tested and reviewed on its branch lands in Done with the merge; a change merged first still waits", needsGit, () => {
  repo();
  wt(["setup"]);
  git(p, "add", ".");
  git(p, "commit", "-q", "-m", "setup");
  // Way b): merged first, tested later on main.
  assert.equal(run(p, "pending.mjs", ["add", "label-fix", "--level", "short", "--why", "label", "--branch", "feat/label-fix"]).status, 0);
  git(p, "add", ".");
  git(p, "commit", "-q", "-m", "apply label-fix");
  // Way a): on its own branch in a worktree.
  wt(["new", "add-x"]);
  const dir = inTree("add-x");
  const inX = (script, args) => run(p, script, args, { cwd: dir, env: { CLAUDE_PROJECT_DIR: dir } });
  fs.mkdirSync(path.join(dir, "openspec", "changes", "archive", "2026-11-25-add-x"), { recursive: true });
  fs.writeFileSync(path.join(dir, "openspec", "changes", "archive", "2026-11-25-add-x", "tasks.md"), "- [x] 1.1 do\n");
  fs.writeFileSync(path.join(dir, "src", "a.txt"), "x\n");
  assert.equal(inX("pending.mjs", ["add", "add-x", "--level", "full", "--why", "rules", "--branch", "feat/add-x"]).status, 0);
  gitIn(dir, "add", ".");
  gitIn(dir, "commit", "-q", "-m", "apply add-x");
  const head = gitIn(dir, "rev-parse", "HEAD").trim();
  fs.mkdirSync(path.join(dir, "docs", "reviews", "tests"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs", "reviews", "tests", "2026-11-25-x.md"), `Tested: feat/add-x at ${head}\nBy: claude\nScope: whole suite\nResult: pass\n`);
  const t = inX("pending.mjs", ["tick-test", "docs/reviews/tests/2026-11-25-x.md"]);
  assert.equal(t.status, 0, t.stderr);
  assert.ok(t.json.ticked.includes("add-x"));
  fs.mkdirSync(path.join(dir, "docs", "reviews", "code"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs", "reviews", "code", "2026-11-25-feat-add-x.md"), `Reviewed: feat/add-x at ${head}\nChange: add-x\nVerdict: approve\n`);
  const rv = inX("pending.mjs", ["tick-review", "add-x", "--report", "docs/reviews/code/2026-11-25-feat-add-x.md", "--verdict", "approve"]);
  assert.equal(rv.status, 0, rv.stderr);
  assert.ok(rv.json.done, "Test and Review filled: the row moves to Done on the branch");
  gitIn(dir, "add", "docs");
  gitIn(dir, "commit", "-q", "-m", "test and review add-x on its branch");
  git(p, "merge", "-q", "--no-ff", "feat/add-x", "-m", "Merge feat/add-x");
  const s = run(p, "pending.mjs", ["status"]).json;
  assert.deepEqual(s.done, ["add-x"]);
  assert.deepEqual(s.rows.map((r) => r.change), ["label-fix"], "the change merged first still waits for /mflow:test and /mflow:review pending");
});

// 0.73.0, the user's word 2026-12-04: Claude Code and agy take requests for different screens at once in the same
// folder; every request gets its own worktree, and a fix on fix/<name> lands in main without asking.
test("a fix gets fix/<name> with --fix, and land merges it into main and removes its worktree and branch", needsGit, () => {
  repo();
  const r = wt(["new", "label-fix", "--fix"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.branch, "fix/label-fix");
  const dir = inTree("label-fix");
  fs.writeFileSync(path.join(dir, "src", "a.txt"), "fixed\n");
  gitIn(dir, "commit", "-q", "-am", "fix label");
  const listed = wt(["list"]).json.worktrees.find((w) => w.branch === "fix/label-fix");
  assert.deepEqual([listed.change, listed.kind], ["label-fix", "fix"]);
  // main moved after the worktree was made: land asks for `git merge main` there first.
  p.write("src/b.txt", "b\n");
  git(p, "add", "src/b.txt");
  git(p, "commit", "-q", "-m", "other work");
  const early = wt(["land", "label-fix"]);
  assert.notEqual(early.status, 0);
  assert.match(early.stderr, /does not hold main yet: run `git merge main`/);
  gitIn(dir, "merge", "-q", "--no-edit", "main");
  const done = wt(["land", "label-fix"]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.read("src/a.txt").replace(/\r\n/g, "\n"), "fixed\n");
  assert.match(git(p, "log", "-1", "--format=%s"), /^Merge fix\/label-fix/);
  assert.equal(done.json.removed, true);
  assert.equal(done.json.branchDeleted, true);
  assert.ok(!fs.existsSync(dir));
  assert.equal(git(p, "branch", "--list", "fix/label-fix").trim(), "");
});

test("land refuses a dirty fix, a main checkout off main or busy, and a fix that no longer holds main, merging nothing", needsGit, () => {
  repo();
  wt(["new", "f1", "--fix"]);
  const dir = inTree("f1");
  fs.writeFileSync(path.join(dir, "src", "a.txt"), "from fix\n");
  const dirty = wt(["land", "f1"]);
  assert.notEqual(dirty.status, 0);
  assert.match(dirty.stderr, /uncommitted changes/);
  gitIn(dir, "commit", "-q", "-am", "fix");
  // The main checkout busy: a lock git left there.
  const lock = path.join(p.root, ".git", "index.lock");
  fs.writeFileSync(lock, "");
  const busy = wt(["land", "f1"]);
  fs.rmSync(lock);
  assert.notEqual(busy.status, 0);
  assert.match(busy.stderr, /busy \(index\.lock\)/);
  git(p, "switch", "-q", "-c", "other");
  const off = wt(["land", "f1"]);
  assert.notEqual(off.status, 0);
  assert.match(off.stderr, /is on other, not main/);
  git(p, "switch", "-q", "main");
  assert.equal(git(p, "log", "-1", "--format=%s").trim(), "baseline", "nothing merged so far");
  // Main moved again on the same line after the fix took it: refused before any merge, so no conflict reaches main.
  fs.writeFileSync(path.join(p.root, "src", "a.txt"), "from main\n");
  git(p, "commit", "-q", "-am", "main edit");
  gitIn(dir, "merge", "-q", "--no-edit", "-s", "ours", "main");
  fs.writeFileSync(path.join(dir, "src", "a.txt"), "from fix again\n");
  gitIn(dir, "commit", "-q", "-am", "fix again");
  fs.writeFileSync(path.join(p.root, "src", "a.txt"), "main again\n");
  git(p, "commit", "-q", "-am", "main again");
  // fix/f1 no longer holds main: refused before any merge.
  assert.match(wt(["land", "f1"]).stderr, /does not hold main yet/);
  assert.ok(fs.existsSync(dir), "the worktree stays");
  assert.equal(git(p, "status", "--porcelain").trim(), "", "the main checkout is left clean");
});

test("the commit guard of a session in the main checkout judges the worktree a commit goes to, not the main checkout", needsGit, () => {
  repo();
  const env = { CLAUDE_PROJECT_DIR: p.root, MFLOW_DEBUG: "1" };
  run(p, "session-start.mjs", [], { env, input: { session_id: "t-wt3", cwd: p.root, source: "startup" } });
  wt(["new", "f2", "--fix"]);
  const dir = inTree("f2");
  // The main checkout has unlogged work (the .gitignore line the first worktree added, and another tool's file).
  p.write("src/other.txt", "another tool's work\n");
  fs.writeFileSync(path.join(dir, "src", "a.txt"), "changed\n");
  const guard = (command) => run(p, "status-guard.mjs", [], { env, input: { session_id: "t-wt3", cwd: p.root, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } } });
  for (const command of [`git -C "${dir}" commit -am fix`, `cd "${dir}" && git add src/a.txt && git commit -m fix`, `git -C .claude/worktrees/f2 commit -am fix`]) {
    const r = guard(command);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.json, null, command);
    assert.match(r.stderr, /commit in a linked worktree/, command);
  }
  const here = guard("git commit -am work");
  assert.equal(here.json?.hookSpecificOutput?.permissionDecision, "deny", "a commit in the main checkout is still asked for its entry");
});

test("the rule reaches every tool: AGENTS.md, agy's AGENTS.md and agy's briefing name a worktree per request and fix/<name>", () => {
  const agents = read("templates/AGENTS.md");
  assert.match(agents, /^- A worktree per request, the standard for every tool: a session in the main checkout on `main` asked in words to build or fix something makes the work's own worktree before it writes the first file/m);
  assert.match(agents, /^- A fix on `fix\/<name>` lands without asking, the user's standing word: .*`worktree\.mjs land <name>`/m);
  assert.match(agents, /make it with its unit test on `fix\/<name>` in its own worktree and land it/);
  assert.ok(!/A proposal is committed on main/.test(agents));
  const agy = read("agy/AGENTS.md");
  assert.match(agy, /In the main checkout, every request the user types gets its own worktree before you write its first file/);
  assert.match(agy, /node \.agents\/plugins\/mflow\/scripts\/worktree\.mjs new <name>/);
  assert.match(read("scripts/agy-hook.mjs"), /in its own worktree on fix\/<name>\. In the main checkout every request gets its worktree before its first file/);
  assert.match(read("skills/delegate/SKILL.md"), /The proposal is committed on `feat\/<change>`\*\* in the change's worktree/);
  assert.match(read("skills/worktree/SKILL.md"), /^## `land <name>`: a fix into main, without asking$/m);
});

test("a proposal that lives only on feat/<change> is found by discuss checks from the main checkout, and land is refused from inside the fix", needsGit, () => {
  repo();
  wt(["new", "add-x"]);
  const dir = inTree("add-x");
  fs.mkdirSync(path.join(dir, "openspec", "changes", "add-x"), { recursive: true });
  fs.writeFileSync(path.join(dir, "openspec", "changes", "add-x", "proposal.md"), "## Why\nFrom docs/decisions/discuss/03-x.md\n");
  const found = run(p, "discuss.mjs", ["checks", "--change", "add-x"]);
  assert.equal(found.status, 0, found.stderr);
  assert.deepEqual(found.json.docs, ["docs/decisions/discuss/03-x.md"]);
  assert.match(run(p, "discuss.mjs", ["checks", "--change", "nothing-here"]).stderr, /here or in the worktree of feat\/nothing-here/);
  wt(["new", "f3", "--fix"]);
  const inside = wt(["land", "f3"], { cwd: inTree("f3"), env: { CLAUDE_PROJECT_DIR: inTree("f3") } });
  assert.notEqual(inside.status, 0);
  assert.match(inside.stderr, /run land from the main checkout/);
});
