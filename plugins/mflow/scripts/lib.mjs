// Shared helpers for mflow scripts. Node >= 20, no dependencies, cross-platform (Windows and Linux).
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const MARKER = path.join(".mflow", "config.json");
// An E2E folder: a path segment that is `e2e`, or has it as a word set off by `.`, `-` or `_` (tests/e2e/,
// tests/BanchiDesk.E2E/, web-e2e/), any case. Before 0.68.4 only `e2e/` counted, and done refused BanchiDesk's E2
// record because its tests live in tests/BanchiDesk.E2E/ (2026-11-30).
export const E2E_DIR = /(^|\/)(?:[^/]*[._-])?e2e(?:[._-][^/]*)?\//i;
export const isE2ETestFile = (f) => E2E_DIR.test(f) && /\.[cm]?[jt]sx?$/.test(f);

/** Read all of stdin (hook input JSON). Returns {} when empty or invalid. */
export function readStdinJson() {
  try {
    const raw = fs.readFileSync(0, "utf8");
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Walk up from `start` until a folder containing .mflow/config.json is found. */
export function findRoot(start) {
  let dir = path.resolve(start || process.cwd());
  for (;;) {
    if (fs.existsSync(path.join(dir, MARKER))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * Command templates for other AI tools, per mode and shell.
 * Placeholders: {brief} brief file, {out} report file, {worktree} worktree dir, {plugin:<file>} a file
 * shipped in this plugin (relative to its root). delegate-cmd.mjs puts each in as an absolute path
 * quoted for that shell, so templates never quote them; PowerShell cmdlets take them through
 * -LiteralPath, where [ and ] are not wildcards.
 * Projects override or add tools under "tools" in .mflow/config.json.
 * `verified` = checked against the tool's documentation when this plugin version was written;
 * flags change between releases, so unverified entries tell the user to check --help.
 */
// $OutputEncoding: text piped INTO a native command. [Console]::OutputEncoding: how PowerShell decodes
// a native command's OUTPUT. Both must be UTF-8, or Thai text becomes '?' or mojibake (PS 5.1 and 7).
const PWSH_UTF8 = "$OutputEncoding = [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new(); ";
// The brief travels by stdin or as an attached file, never as a command-line argument:
// PS 5.1 strips embedded quotes from arguments, and npm .cmd shims cut them at the first newline.
// Plain ASCII without quotes or $ so the same text is safe in bash and PowerShell.
const ASK = "\"Follow the mflow brief provided with this message. Your final message is the report in the format of its Output section.\"";
// agy-hook.mjs knows a run started from a brief by these opening words (BRIEF_RUN) and gives it no session
// briefing: keep them when rewording.
// agy reads no stdin, so its prompt names the brief's path: the quoted path joins the text around it,
// by adjacent words in Bash and by + in PowerShell. The text has no quotes or $ of its own.
const AGY_ASK_BASH = "\"Read the mflow brief at \"{brief}\" and follow it. Your final message is the report in the format of its Output section.\"";
const AGY_ASK_PWSH = "(\"Read the mflow brief at \" + {brief} + \" and follow it. Your final message is the report in the format of its Output section.\")";
const AGY_READ_ONLY = "--mode plan --sandbox --settings {plugin:scripts/tools/antigravity-readonly.json}";
export const DEFAULT_TOOLS = {
  codex: {
    verified: true,
    notes: "Checked against codex-cli 0.156.1. Read-only sandbox for analyze/review; -o saves the final message. Code mode uses the workspace-write sandbox (--full-auto no longer exists); steps that need network, such as a NuGet restore, may be blocked, see --approve-for-me in `codex exec --help`. Interactive: run `codex`, then ask it to read the brief.",
    analyze: {
      bash: "codex exec -s read-only -o {out} - < {brief}",
      pwsh: PWSH_UTF8 + "Get-Content -LiteralPath {brief} -Raw -Encoding utf8 | codex exec -s read-only -o {out} -",
    },
    review: {
      bash: "codex exec -s read-only -o {out} - < {brief}",
      pwsh: PWSH_UTF8 + "Get-Content -LiteralPath {brief} -Raw -Encoding utf8 | codex exec -s read-only -o {out} -",
    },
    code: {
      bash: "codex exec -s workspace-write -C {worktree} -o {out} - < {brief}",
      pwsh: PWSH_UTF8 + "Get-Content -LiteralPath {brief} -Raw -Encoding utf8 | codex exec -s workspace-write -C {worktree} -o {out} -",
    },
  },
  opencode: {
    verified: false,
    notes: "Not run against a real install. Uses `opencode run` with the brief attached by -f (flags from the online CLI docs); the `plan` agent is meant for read-only work. Check `opencode run --help` for your version.",
    analyze: {
      bash: `opencode run --agent plan ${ASK} -f {brief} > {out}`,
      pwsh: PWSH_UTF8 + `opencode run --agent plan ${ASK} -f {brief} | Out-File -Encoding utf8 -LiteralPath {out}`,
    },
    review: {
      bash: `opencode run --agent plan ${ASK} -f {brief} > {out}`,
      pwsh: PWSH_UTF8 + `opencode run --agent plan ${ASK} -f {brief} | Out-File -Encoding utf8 -LiteralPath {out}`,
    },
    code: {
      bash: `cd {worktree} && opencode run ${ASK} -f {brief} > {out}`,
      pwsh: PWSH_UTF8 + `Push-Location -LiteralPath {worktree}; opencode run ${ASK} -f {brief} | Out-File -Encoding utf8 -LiteralPath {out}; Pop-Location`,
    },
  },
  antigravity: {
    verified: true,
    notes: "Checked against the Antigravity CLI `agy` 1.5.16 on Windows, and the read-only settings again with 1.5.18 (2026-11-26): plan mode held a file-writing command (`git status > file`) for approval and ran nothing, the sandbox gave no network (`curl` got no answer), and a review that needs `git diff` ran and found the planted bug; without `command(*)`, or with `command(git …*)` rules instead, that review exited 0 with an empty report, so the allow rule stays. agy reads no stdin, so the prompt gives the brief's path. Analyze/review: plan mode, the sandbox, and a settings file that allows commands and file reads and denies agy's file writes. The deny rule stops agy's own edits; commands are held back by plan mode, which in the probe stopped to ask before any command that changes files, and not by the sandbox: with a settings file, agy can rerun a command outside it. That is weaker than Codex's read-only sandbox, so keep these briefs to reading. Code: --dangerously-skip-permissions in the worktree, so every command and edit runs without asking. A tool agy still has to ask about is refused without a prompt: the run exits 0, the report file stays empty and the terminal shows 'no output produced'. Interactive: `agy -i` in the repo or worktree, then ask it to read the brief.",
    analyze: {
      bash: `agy -p ${AGY_ASK_BASH} ${AGY_READ_ONLY} > {out}`,
      pwsh: PWSH_UTF8 + `agy -p ${AGY_ASK_PWSH} ${AGY_READ_ONLY} | Out-File -Encoding utf8 -LiteralPath {out}`,
    },
    review: {
      bash: `agy -p ${AGY_ASK_BASH} ${AGY_READ_ONLY} > {out}`,
      pwsh: PWSH_UTF8 + `agy -p ${AGY_ASK_PWSH} ${AGY_READ_ONLY} | Out-File -Encoding utf8 -LiteralPath {out}`,
    },
    code: {
      bash: `cd {worktree} && agy -p ${AGY_ASK_BASH} --dangerously-skip-permissions > {out}`,
      pwsh: PWSH_UTF8 + `Push-Location -LiteralPath {worktree}; agy -p ${AGY_ASK_PWSH} --dangerously-skip-permissions | Out-File -Encoding utf8 -LiteralPath {out}; Pop-Location`,
    },
  },
  gemini: {
    verified: false,
    notes: "Checked against gemini-cli 0.19.1 source, not run end to end: piped stdin is prepended to the -p prompt. -p is marked deprecated, but the positional prompt fails with piped stdin when gemini's sandbox is on. Check `gemini --help` for sandbox/approval flags before code mode.",
    analyze: {
      bash: `gemini -p ${ASK} < {brief} > {out}`,
      pwsh: PWSH_UTF8 + `Get-Content -LiteralPath {brief} -Raw -Encoding utf8 | gemini -p ${ASK} | Out-File -Encoding utf8 -LiteralPath {out}`,
    },
    review: {
      bash: `gemini -p ${ASK} < {brief} > {out}`,
      pwsh: PWSH_UTF8 + `Get-Content -LiteralPath {brief} -Raw -Encoding utf8 | gemini -p ${ASK} | Out-File -Encoding utf8 -LiteralPath {out}`,
    },
  },
  chat: {
    verified: true,
    notes: "Any chat UI without repo access (ChatGPT, Gemini web, Claude.ai).",
    manual:
      "Paste the brief, attach the files listed under 'Attach these files' (or the context pack), then save the answer as {out}.",
  },
};

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** Whether a relative folder setting stays inside the project root, on any platform. */
export function insideProject(rel) {
  const p = String(rel).trim().replaceAll("\\", "/");
  if (path.posix.isAbsolute(p) || path.win32.isAbsolute(p) || /^[A-Za-z]:/.test(p)) return false;
  const n = path.posix.normalize(p);
  return n !== ".." && !n.startsWith("../");
}

/**
 * Whether `target` (relative to root or absolute; it need not exist yet) really lies inside root once
 * symlinks and junctions are followed. A cloned repository can carry links, so a path that reads as
 * inside may lead out: the nearest entry that exists, a link included, must resolve inside root, and a
 * dangling link, which a write would follow to create its target, counts as outside.
 */
export function realInside(root, target) {
  let realRoot;
  try { realRoot = fs.realpathSync(root); } catch { return false; }
  let at = path.resolve(root, target);
  for (;;) {
    try { fs.lstatSync(at); break; } catch { /* not there: look at its parent */ }
    const up = path.dirname(at);
    if (up === at) return false;
    at = up;
  }
  let real;
  try { real = fs.realpathSync(at); } catch { return false; }
  const rel = path.relative(realRoot, real);
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}

/**
 * Project settings: .mflow/config.json over the defaults, or the defaults alone when the file is
 * missing or empty. Throws when it exists but cannot be read, is not valid JSON, or a setting has the
 * wrong type: every folder could then be wrong, so callers stop or say so instead of guessing.
 */
export function loadConfig(root) {
  // Documents are grouped under docs/decisions, docs/ai and docs/reviews; config.json may name other folders.
  const defaults = {
    version: 1,
    hotspotsDir: "docs/decisions/hotspots",
    sourceDir: "docs/source",
    inboxDir: "docs/ai/inbox",
    discussDir: "docs/decisions/discuss",
    statusLogEntriesInContext: 2,
    // The STATUS.md check at a git commit (status-guard.mjs): every commit holding work the log does not
    // cover asks once. `stopGuard`, its name before 0.39 when a Stop hook asked after every answer, still
    // switches it on or off; its timings were tuned for asking every turn and no longer apply.
    statusGuard: { enabled: true, repeatMinutes: 0 },
    // The apply subagent (mflow:dev) is off until switched on; .mflow/local.json overrides per machine.
    applySubagent: { enabled: false },
    // Browsers a Playwright run may start at once (e2e-guard.mjs); more has crashed a laptop's graphics driver.
    e2eMaxWorkers: 2,
    // The plugin's packs this project uses (packs.mjs use); /mflow:discuss reads only these.
    packs: [],
  };
  const label = MARKER.split(path.sep).join("/");
  const stop = (what) => new Error(`${what}; fix it by hand, mflow stops until it does`);
  // .mflow holds what the scripts write; a link that takes it outside the project is refused before
  // anything is read through it.
  if (!realInside(root, ".mflow")) throw stop(".mflow leads outside the project through a link");
  let user;
  try {
    user = readJsonFile(path.join(root, MARKER), { allowEmpty: true, label }) ?? {};
  } catch (err) {
    throw stop(err.message);
  }
  const wrong = (key, want) => { throw stop(`${label}: "${key}" must be ${want}`); };
  for (const key of ["hotspotsDir", "sourceDir", "inboxDir", "discussDir"]) {
    if (key in user && (typeof user[key] !== "string" || !user[key].trim())) wrong(key, "a folder path");
    // config.json and any links come with the repository, and scripts write into these folders: one that
    // leaves the project (absolute, climbing out with .., or through a link) would let a cloned repo write
    // files elsewhere. The defaults are checked too, since a linked docs/ would carry them out.
    const value = key in user ? user[key] : defaults[key];
    if (!insideProject(value)) wrong(key, "a folder inside the project, relative to it (no leading / or drive, no ..)");
    if (!realInside(root, value)) wrong(key, `a folder inside the project; ${value}, or a folder above it, is a link that leads outside`);
  }
  if ("statusLogEntriesInContext" in user && !Number.isInteger(user.statusLogEntriesInContext)) {
    wrong("statusLogEntriesInContext", "a whole number");
  }
  if ("e2eMaxWorkers" in user && (!Number.isInteger(user.e2eMaxWorkers) || user.e2eMaxWorkers < 1)) {
    wrong("e2eMaxWorkers", "a whole number of 1 or more");
  }
  for (const key of ["statusGuard", "stopGuard"]) {
    if (key in user && typeof user[key] !== "boolean" && !isObject(user[key])) wrong(key, "true, false or an object");
  }
  if ("packs" in user && !(Array.isArray(user.packs) && user.packs.every((n) => typeof n === "string" && /^[a-z][a-z0-9-]*$/.test(n)))) {
    wrong("packs", "a list of pack names in kebab-case");
  }
  // applyBy: who writes the code of an applied change by default (0.60.0); "codex" has Codex write it and Claude check it.
  if ("applyBy" in user && !["claude", "codex"].includes(user.applyBy)) wrong("applyBy", "\"claude\" or \"codex\"");
  // setup: the user's answers to /mflow:init's optional parts (setup.mjs record), so a rerun does not ask again.
  if ("setup" in user && !(isObject(user.setup) && Object.values(user.setup).every((v) => typeof v === "boolean"))) {
    wrong("setup", "an object of true/false answers, such as { \"webCopy\": false }");
  }
  for (const key of ["applySubagent", "tools", "asBuilt"]) if (key in user && !isObject(user[key])) wrong(key, "an object");
  // asBuilt: what review-units.mjs facts reads besides its own patterns (an exported OpenAPI file, extra
  // regular expressions, each with one capture group for the test name or route).
  if (user.asBuilt) {
    const ab = user.asBuilt;
    if ("openapi" in ab && (typeof ab.openapi !== "string" || !insideProject(ab.openapi))) wrong("asBuilt.openapi", "a file path inside the project, relative to it");
    if ("facts" in ab && !isObject(ab.facts)) wrong("asBuilt.facts", "an object");
    for (const k of ["tests", "routes"]) {
      const v = ab.facts?.[k];
      if (v !== undefined && !(Array.isArray(v) && v.every((s) => typeof s === "string"))) wrong(`asBuilt.facts.${k}`, "a list of regular expressions as strings");
    }
  }
  const asObject = (v) => (typeof v === "boolean" ? { enabled: v } : v || {});
  const old = asObject(user.stopGuard);
  const sg = "statusGuard" in user ? asObject(user.statusGuard) : "enabled" in old ? { enabled: old.enabled } : {};
  return {
    ...defaults,
    ...user,
    statusGuard: { ...defaults.statusGuard, ...sg },
    applySubagent: { ...defaults.applySubagent, ...(user.applySubagent || {}) },
    tools: { ...DEFAULT_TOOLS, ...(user.tools || {}) },
  };
}

/** Run a shell command; return stdout string or null on any failure. Never throws. */
export function run(cmd, cwd, timeout = 8000) {
  try {
    return execSync(cmd, {
      cwd,
      timeout,
      shell: true,
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, OPENSPEC_TELEMETRY: "0", NO_COLOR: "1", FORCE_COLOR: "0" },
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    });
  } catch {
    return null;
  }
}

/**
 * Uncommitted changes under `root`, from `git status --porcelain -z` (NUL-separated, so no path is
 * quoted or escaped): `{ top, prefix, entries: [{ key, code, rel, abs }] }` with `rel` relative to
 * `root` and `key` = "<XY> <rel>". A rename or copy lists its new path. `prefix` is where `root` sits
 * below the top level, as git writes it ("" or "sub/dir/"). Null when git is missing or not a repo.
 */
export function gitStatus(root) {
  const [top, prefix = ""] = (run("git rev-parse --show-toplevel --show-prefix", root, 8000) || "").split("\n").map((l) => l.trim());
  if (!top) return null;
  const out = run("git -c core.quotePath=false status --porcelain=v1 -z -uall -- .", root, 8000);
  if (out === null) return null;
  const git = { top, prefix, entries: [] };
  const items = out.split("\0");
  for (let i = 0; i < items.length; i++) {
    if (items[i].length < 4) continue;
    const code = items[i].slice(0, 2);
    const abs = path.join(top, items[i].slice(3));
    const rel = projectRel(git, root, items[i].slice(3));
    if (code[0] === "R" || code[0] === "C") i++; // the next item is the old path
    git.entries.push({ key: `${code} ${rel}`, code, rel, abs });
  }
  return git;
}

/**
 * A path as git writes it (from the top level) made relative to `root`, by dropping git's own prefix
 * rather than comparing file system paths: those differ when one is an 8.3 short name (RUNNER~1) or
 * goes through a link, and `path.relative` then climbs out with `../`.
 */
export function projectRel(git, root, gitPath) {
  if (gitPath.startsWith(git.prefix)) return gitPath.slice(git.prefix.length);
  return path.relative(root, path.join(git.top, gitPath)).split(path.sep).join("/");
}

export function runJson(cmd, cwd, timeout) {
  const out = run(cmd, cwd, timeout);
  if (!out) return null;
  try {
    return JSON.parse(out);
  } catch {
    return null;
  }
}

export function readText(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

/**
 * Text of a file, null when it does not exist. Unlike readText, any other failure throws, so a file
 * that exists but cannot be read never passes for a missing one. A UTF-8 BOM, which Windows Notepad
 * adds, is dropped. `label` names the file in messages (default: its path).
 */
export function readTextFile(file, label = file) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw new Error(`${label} could not be read (${err.code || err.message})`);
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** One JSON object from text; throws when the text is empty (unless `allowEmpty`: null), not JSON or not an object. */
export function parseJsonObject(text, label, { allowEmpty = false } = {}) {
  if (!text.trim()) {
    if (allowEmpty) return null;
    throw new Error(`${label} is empty`);
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch (err) {
    const hint = /^<{7}(?: |$)/m.test(text) ? ", it still has git merge conflict markers" : "";
    throw new Error(`${label} is not valid JSON (${err.message}${hint})`);
  }
  if (!isObject(json)) throw new Error(`${label} does not hold a JSON object`);
  return json;
}

/**
 * Parse a file that holds one JSON object. Returns null when the file does not exist (with
 * `allowEmpty`, also when it is empty). Throws when it exists but cannot be read, is empty, is not
 * valid JSON or is not an object: a broken file must never pass for a missing one, or the next write
 * replaces it.
 */
export function readJsonFile(file, { allowEmpty = false, label = file } = {}) {
  const text = readTextFile(file, label);
  return text === null ? null : parseJsonObject(text, label, { allowEmpty });
}

/**
 * Run `fn` while holding `<file>.lock`, so two sessions never read, change and write the same file at
 * once (the second would drop what the first added). Waits up to `waitMs` for another holder; a lock
 * older than `staleMs` was left by a process that died, and is taken over.
 */
export function withFileLock(file, fn, { waitMs = 5000, staleMs = 30_000 } = {}) {
  const lock = `${file}.lock`;
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  const until = Date.now() + waitMs;
  for (;;) {
    try {
      fs.closeSync(fs.openSync(lock, "wx"));
      break;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      const since = mtimeMs(lock); // 0: released meanwhile, try again
      if (since && Date.now() - since > staleMs) fs.rmSync(lock, { force: true });
      else if (Date.now() > until) throw new Error(`${path.basename(file)} is in use by another session; try again`);
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try {
    return fn();
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

/**
 * Write a file whole or not at all: write a temp file beside it, then rename it over the target, so
 * an interrupted write never leaves half a file. The temp name starts with a dot, which the source
 * scan skips.
 */
export function writeFileAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  try {
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

export function mtimeMs(file) {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}

/**
 * The project's files changed since STATUS.md was last written (`since`, in ms), which its log does not
 * cover yet. Uncommitted: a file edited after `since` (its mtime), or deleted or renamed and not in
 * `baseline`, the `git status` keys a session started from (a deleted file has no mtime and a renamed one
 * keeps its old one; no baseline counts them all, which can ask once too often but never misses one).
 * Committed: the files of the commits after it, walked back along HEAD's first parents to `head` (the
 * commit a session started from) or, without one, over the last 200. The count starts after the newest
 * commit that is older than `since` or carries STATUS.md itself (the entry's commit, or work committed
 * with its entry), so committing the entry settles what came before it, and work brought in by a merge
 * before it is not counted again. Commit times have whole seconds, so a commit in the same second counts.
 * Paths are limited to this project (`-- .`), which may sit below the git top level in a monorepo.
 */
export function unloggedWork(root, git, { since, head = null, baseline = null }) {
  const ignored = (p) =>
    p === "STATUS.md" || p === "docs/status-log.md" || p.startsWith(".mflow/") || p.startsWith(".claude/") || p.startsWith(".agents/");
  const files = new Set();
  const started = new Set(baseline || []);
  for (const e of git.entries) {
    if (ignored(e.rel)) continue;
    if (mtimeMs(e.abs) > since || (/[DRC]/.test(e.code) && !started.has(e.key))) files.add(e.rel);
  }
  let commits = 0;
  const sha = /^[0-9a-f]{40,64}$/;
  const now = run("git rev-parse HEAD", root, 8000)?.trim();
  const from0 = sha.test(head || "") ? head : null;
  if (sha.test(now || "") && now !== from0) {
    const range = from0 ? `${from0}..HEAD` : "-n 200 HEAD";
    const lines = (out) => (out || "").split("\n").map((l) => l.trim()).filter(Boolean);
    const chain = lines(run(`git log --first-parent "--format=%H %ct" ${range}`, root, 8000));
    const carried = new Set(lines(run(`git log --first-parent --format=%H ${range} -- STATUS.md`, root, 8000)));
    let from = from0 ?? chain.at(-1)?.split(" ")[0] ?? now;
    for (const line of chain) {
      const [c, ct] = line.split(" ");
      if (carried.has(c) || Number(ct) < Math.floor(since / 1000)) {
        from = c;
        break;
      }
      commits++;
    }
    if (from !== now) {
      const names = run(`git -c core.quotePath=false diff --name-only -z ${from} HEAD -- .`, root, 8000) || "";
      for (const p of names.split("\0").filter(Boolean)) {
        const rel = projectRel(git, root, p);
        if (!ignored(rel)) files.add(rel);
      }
    }
  }
  return { files: [...files], commits };
}

/** Per-session scratch state lives in the OS temp dir, so nothing needs gitignoring. */
/**
 * Stop a script that generates copies when it runs from mflow's copy for the Antigravity CLI
 * (.agents/plugins/mflow, marked by .mflow-agy.json): its skills are already generated, so building from them
 * again would wrap them twice. Only the installed plugin, through /mflow:init in Claude Code, writes copies.
 */
export function refuseInAgyCopy(pluginRoot) {
  if (fs.existsSync(path.join(pluginRoot, ".mflow-agy.json"))) {
    throw new Error("This is mflow's copy for the Antigravity CLI, which cannot write copies of itself: run /mflow:init in Claude Code, where the installed plugin writes them.");
  }
}

export function sessionStateFile(sessionId) {
  const dir = path.join(os.tmpdir(), "mflow-sessions");
  fs.mkdirSync(dir, { recursive: true });
  const safe = String(sessionId || "unknown").replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(dir, `${safe}.json`);
}

/** Minimal frontmatter reader: returns {key: value} for simple `key: value` lines. */
export function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text || "");
  if (!m) return {};
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]] = kv[2].trim();
  }
  return out;
}

/** Compare dotted versions by number: negative when `a` is older than `b`, 0 when equal, positive when newer. */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => String(v).replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

export function truncate(text, max) {
  if (!text || text.length <= max) return text || "";
  return text.slice(0, max) + "\n…(truncated)";
}

/**
 * Where this checkout sits among the repository's worktrees: `linked` is true in a worktree made with
 * `git worktree add` (Claude Code's --worktree, an Orca workspace, /mflow:worktree), whose STATUS.md and
 * Backlog ids are left to the main checkout. `main` is the main checkout's folder, `branch` the branch
 * checked out ("" when detached). Null outside git.
 */
export function worktreeInfo(dir) {
  const out = run("git rev-parse --path-format=absolute --git-dir --git-common-dir --show-toplevel", dir, 8000);
  if (!out) return null;
  const [gitDir, commonDir, top] = out.split("\n").map((l) => l.trim());
  if (!gitDir || !commonDir || !top) return null;
  const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  const linked = !same(gitDir, commonDir);
  const main = path.basename(commonDir) === ".git" ? path.dirname(path.resolve(commonDir)) : linked ? null : path.resolve(top);
  const branch = (run("git branch --show-current", dir, 8000) || "").trim();
  return { linked, main, top: path.resolve(top), branch };
}
