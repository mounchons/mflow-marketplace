#!/usr/bin/env node
// Read-only health check of an mflow project and the tools it relies on. It writes nothing.
//   node doctor.mjs   -> JSON: the plugin version, what it was tested with, and one entry per check:
//                        { id, status: ok | info | warn | fail, detail, fix? }
// fail: mflow cannot work as intended until it is fixed (a broken settings file, a missing tool).
// warn: it works, but something is out of date, untested or likely wrong. Every warn and fail has a fix.
// Tool versions are compared with compat.json, what this plugin version was tested with: a newer tool is
// not wrong, only untested. A tool whose JSON output mflow cannot read is reported here, where the
// briefing can only say "unavailable".
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compareVersions as cmp, findRoot, loadConfig, readJsonFile, readText, run } from "./lib.mjs";
import { fileHash, scan, trackedIgnoredCaches } from "./source-index.mjs";
import { list as listConsultations } from "./consult.mjs";
import { projectDir, status as subagentStatus } from "./apply-subagent.mjs";
import { plan as openspecConfigPlan } from "./openspec-config.mjs";
import { status as agentSkillsStatus } from "./agent-skills.mjs";
import { status as agyPluginStatus } from "./agy-plugin.mjs";
import { vendorStatus } from "./vendor.mjs";

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const plugin = JSON.parse(fs.readFileSync(path.join(PLUGIN, ".claude-plugin", "plugin.json"), "utf8")).version;
const compat = JSON.parse(fs.readFileSync(path.join(PLUGIN, "compat.json"), "utf8"));
const today = new Date().toISOString().slice(0, 10);
const STATUS_WARN_BYTES = 100 * 1024;
// Codex loads only the first `project_doc_max_bytes` of a project's AGENTS.md and never reads the rest: 32 KiB
// unless the machine's ~/.codex/config.toml raises it. Checked with codex-cli 0.174.0 on 2026-12-06: three of four
// mflow projects were over it (43, 49 and 63 KB), and the sections cut off were the ones written for other tools.
const CODEX_DOC_BYTES = 32 * 1024;
const CODEX_DOC_NEAR = 0.9;
// Every top-level key loadConfig (lib.mjs) or a script reads; statusGuard, packs, applyBy, setup and checks were missing
// until 0.72.2, so doctor called them unused in BanchiDesk (2026-12-04).
const KNOWN_SETTINGS = ["version", "hotspotsDir", "sourceDir", "inboxDir", "discussDir", "statusLogEntriesInContext", "statusGuard", "stopGuard", "applySubagent", "tools", "e2eMaxWorkers", "asBuilt", "packs", "applyBy", "setup", "checks"];

const checks = [];
const add = (id, status, detail, fix) => checks.push({ id, status, detail, ...(fix ? { fix } : {}) });
const parts = (v) => String(v).replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
const versionIn = (text) => /(\d+\.\d+\.\d+)/.exec(text || "")?.[1] || null;
const exists = (...p) => fs.existsSync(path.join(...p));

const root = findRoot(process.env.CLAUDE_PROJECT_DIR || process.cwd());
const cwd = root || process.cwd();

// Runtime and tools.
const node = process.versions.node;
const eol = compat.nodeEndOfLife[parts(node)[0]];
if (cmp(node, compat.minimum.node) < 0) add("node", "fail", `Node ${node}; mflow needs ${compat.minimum.node} or newer`, "Install Node 24 or 26 LTS");
else if (eol && today > eol) add("node", "warn", `Node ${node} works, but Node ${parts(node)[0]} reached end of life on ${eol}`, "Move to Node 24 or 26 LTS");
else add("node", "ok", `Node ${node}`);

const git = versionIn(run("git --version", cwd, 8000));
if (git) add("git", "ok", `git ${git}`);
else add("git", "warn", "git not found: the STATUS.md check at a commit, the briefing's work not yet in STATUS.md and `discuss.mjs cited` work without it only in part", "Install git");

function tool(id, cmd, install) {
  const tested = compat.testedWith[id];
  const found = versionIn(run(`${cmd} --version`, cwd, 15000));
  if (!found) return add(id, "fail", `${cmd} not found`, install), null;
  if (cmp(found, compat.minimum[id]) < 0) return add(id, "fail", `${cmd} ${found} is older than the ${compat.minimum[id]} mflow needs`, install), found;
  const [f, t] = [parts(found), parts(tested)];
  if (f[0] === t[0] && f[1] === t[1]) add(id, "ok", `${cmd} ${found} (tested with ${tested})`);
  else if (cmp(found, tested) > 0) add(id, "warn", `${cmd} ${found} is newer than the ${tested} this mflow was tested with`, `Usually fine. If the briefing or a command misbehaves, compare \`${cmd} --help\` with the mflow skills, or install ${tested}`);
  else add(id, "warn", `${cmd} ${found} is older than the ${tested} this mflow was tested with`, install);
  return found;
}
const openspec = tool("openspec", "openspec", "npm i -g @fission-ai/openspec@latest");
const backlog = tool("backlog", "backlog", "npm i -g backlog.md");
const claude = versionIn(run("claude --version", cwd, 15000));
if (claude) {
  const tested = compat.testedWith["claude-code"];
  add("claude-code", cmp(claude, tested) === 0 ? "ok" : "info", `Claude Code ${claude} (tested with ${tested})`);
}

if (!root) {
  add("project", "fail", "no .mflow/config.json here or above", "Run /mflow:init in the project folder");
} else {
  projectChecks();
}

function projectChecks() {
  // Settings.
  let cfg = null;
  try {
    cfg = loadConfig(root);
    const raw = readJsonFile(path.join(root, ".mflow", "config.json"), { allowEmpty: true }) ?? {};
    const unknown = Object.keys(raw).filter((k) => !KNOWN_SETTINGS.includes(k));
    if (raw.version !== undefined && raw.version !== 1) add("config", "warn", `.mflow/config.json has version ${raw.version}; this mflow reads version 1`, "Update the plugin, or check the file by hand");
    else if (unknown.length) add("config", "warn", `.mflow/config.json has settings mflow does not use: ${unknown.join(", ")}`, `Check for a typo; the known ones are ${KNOWN_SETTINGS.join(", ")}`);
    else add("config", "ok", ".mflow/config.json reads");
  } catch (err) {
    add("config", "fail", err.message, "Fix .mflow/config.json by hand; look for a merge conflict or a stray comma");
  }
  if (cfg) {
    const missing = ["sourceDir", "hotspotsDir", "inboxDir", "discussDir"].filter((k) => !exists(root, cfg[k]));
    if (missing.length) add("folders", "warn", `folders from the settings do not exist: ${missing.map((k) => `${k} (${cfg[k]})`).join(", ")}`, "Run /mflow:init to create them, or fix the path in .mflow/config.json");
    else add("folders", "ok", "every configured folder exists");
    try {
      const s = scan(root);
      const todo = s.new.length + s.changed.length;
      add("sources", todo ? "info" : "ok", `source registry reads: ${s.unchanged.length} processed, ${s.new.length} new, ${s.changed.length} changed`, todo ? "/mflow:capture" : undefined);
    } catch (err) {
      add("sources", "fail", err.message, "Fix .mflow/sources.json by hand or restore it from git; never delete it");
    }
  }
  const leaked = trackedIgnoredCaches(root);
  if (leaked.length) {
    // The fix names no file: a name from the repository pasted into a shell command could run as one.
    add("source-cache", "warn", `git tracks ${leaked.length} text version(s) in .mflow/cache of customer files git ignores, such as ${JSON.stringify(leaked[0])}: their text is in the repository`, "Run source-index.mjs untrack-ignored (git rm --cached, files stay on disk) and commit; source-index.mjs cache keeps new ones out (.mflow/cache/.gitignore). Text already pushed stays in the history");
  }

  try {
    const sa = subagentStatus(root, projectDir(root));
    if (sa.warnings.length) add("subagent", "warn", sa.warnings.join(" "), "See /mflow:subagent status");
    else add("subagent", "ok", `apply subagent mflow:dev is ${sa.state} (${sa.source} setting)`);
  } catch (err) {
    add("subagent", "fail", err.message, "Fix .mflow/local.json or .mflow/config.json; until then mflow:dev is denied");
  }

  // Project files the skills and hooks read.
  const agents = readText(path.join(root, "AGENTS.md"));
  if (agents === null) add("agents", "fail", "AGENTS.md is missing", "Run /mflow:init");
  else {
    const gaps = [];
    if (!/^## Stack\b/m.test(agents) || /^Profile:\s*TODO\s*$/m.test(agents)) gaps.push("no stack profile in ## Stack");
    if (gaps.length) add("agents", "warn", `AGENTS.md: ${gaps.join("; ")}`, "Run /mflow:init: it keeps your text and merges the missing parts");
    else add("agents", "ok", "AGENTS.md has a stack profile and the current sections");
    agentsSize(path.join(root, "AGENTS.md"));
  }
  const status = readText(path.join(root, "STATUS.md"));
  if (status === null || !/^##\s*Now\b/m.test(status)) add("status", "warn", status === null ? "STATUS.md is missing" : "STATUS.md has no ## Now section", "Run /mflow:init, or add ## Now from the template");
  else if (Buffer.byteLength(status) > STATUS_WARN_BYTES) {
    // StemHub 2026-10-31: at 565 KB an edit to STATUS.md took about a minute, against about 5 s under 200 KB.
    add("status", "warn", `STATUS.md is ${Math.round(Buffer.byteLength(status) / 1024)} KB; each edit to it slows down past about 200 KB`, "Run /mflow:handoff: it moves the earlier ## Now blocks and the older log entries to docs/status-log.md, word for word");
  } else add("status", "ok", "STATUS.md has ## Now");

  // JSON that the briefing reads from the CLIs.
  if (openspec) {
    if (!exists(root, "openspec")) add("openspec-project", "warn", "OpenSpec is not initialised in this project", "Run /mflow:init (step 4)");
    else {
      const list = parseJson(run("openspec list --json", root, 15000));
      if (list && Array.isArray(list.changes)) add("openspec-project", "ok", `openspec list --json reads: ${list.changes.length} change(s)`);
      else add("openspec-project", "warn", "openspec list --json gave output mflow cannot read, so the briefing shows OpenSpec as unavailable", `Compare openspec ${openspec} with the tested ${compat.testedWith.openspec}`);
    }
  }
  // The lines /mflow:init writes into openspec/config.yaml (openspec-config.mjs); reading them needs no CLI.
  if (exists(root, "openspec")) {
    const merge = `node "${path.join(PLUGIN, "scripts", "openspec-config.mjs")}" --dry-run, then without --dry-run`;
    try {
      const p = openspecConfigPlan(root);
      const name = p.file;
      if (p.problems.length) add("openspec-guidance", "warn", `${name}: ${p.problems.join("; ")}`, `Fix those lines by hand, then run /mflow:init, or ${merge}`);
      else if (p.created) add("openspec-guidance", "warn", `${name} is missing, so /opsx:* runs without mflow's context, rules and apply guidance`, `Run /mflow:init, or ${merge}`);
      else if (p.removed.length) add("openspec-guidance", "warn", `${name} still has ${p.removed.length} line(s) an earlier mflow wrote, such as "${p.removed[0].slice(0, 80)}"${p.added.length ? `, and lacks ${p.added.length} of mflow ${plugin}'s` : ""}`, `Run /mflow:init: it replaces them and keeps your own lines. Or ${merge}`);
      else if (p.added.length) add("openspec-guidance", "warn", `${name} lacks ${p.added.length} of mflow ${plugin}'s lines, such as "${p.added[0].slice(0, 80)}"`, `Run /mflow:init, or ${merge}`);
      else if (p.changed) add("openspec-guidance", "warn", `${name} has mflow's lines without the # mflow:begin / # mflow:end markers, so a later mflow cannot replace them exactly`, `Run /mflow:init, or ${merge}`);
      else add("openspec-guidance", "ok", `${name} has mflow ${plugin}'s context, rules and apply guidance`);
    } catch (err) {
      add("openspec-guidance", "warn", `openspec/config.yaml could not be checked: ${err.message}`, "Fix it by hand, then run /mflow:help check setup again");
    }
  }

  // E2E with no cap on browsers: Playwright then starts one per two CPU threads.
  for (const file of codeFiles(root, "").filter((f) => /(^|\/)playwright\.config\.[cm]?[jt]s$/.test(f))) {
    const workers = topLevelWorkers(readText(path.join(root, file)) || "");
    if (workers === null) add("e2e-workers", "warn", `${file} sets no workers, so Playwright starts a browser per two CPU threads (10 on a 20-thread laptop); a whole run like that has crashed a laptop's graphics driver`, "Add `workers: 2` at the top level of the config. mflow passes --workers=2 itself; a run by hand or by another tool does not");
    else add("e2e-workers", "ok", `${file} caps workers at ${workers}`);
  }
  if (backlog) {
    if (!exists(root, "backlog")) add("backlog-project", "warn", "Backlog.md is not initialised in this project", "Run /mflow:init (step 4)");
    else {
      const list = parseJson(run("backlog task list --json", root, 15000));
      if (list && Array.isArray(list.tasks)) add("backlog-project", "ok", `backlog task list --json reads: ${list.tasks.length} task(s)`);
      else add("backlog-project", "warn", "backlog task list --json gave output mflow cannot read, so the briefing shows Backlog as unavailable", `Compare backlog ${backlog} with the tested ${compat.testedWith.backlog}`);
    }
  }

  // Upgrades: which plugin version last offered its templates.
  let record = null;
  try { record = readJsonFile(path.join(root, ".mflow", "templates.json")); } catch { /* reported below as missing */ }
  if (!record?.pluginVersion) add("templates", "warn", ".mflow/templates.json is missing, so mflow cannot tell which templates this project took", "Run /mflow:init: it offers the templates that differ, once");
  else if (cmp(record.pluginVersion, plugin) < 0) add("templates", "warn", `templates last offered by mflow ${record.pluginVersion}; this is ${plugin}`, "Run /mflow:init: it offers only the templates that changed");
  else add("templates", "ok", `templates offered by mflow ${record.pluginVersion}`);
  if (exists(root, ".mflow", "suggested")) add("suggested", "warn", ".mflow/suggested/ still holds templates to merge", "Finish /mflow:init step 3: merge each one, show the diff, then delete the folder");

  // Skills for Codex and OpenCode (optional, from /mflow:init): only an old copy needs doing something.
  const { skills: agentSkills, hook: agentHook } = agentSkillsStatus(root);
  const outdated = agentSkills.filter((s) => s.state === "outdated");
  const foreign = agentSkills.filter((s) => s.state === "foreign");
  const e2eSkill = agentSkills.find((s) => s.name === "mflow-e2e");
  if (outdated.length) add("agent-skills", "warn", `${outdated.map((s) => `${s.name} ${s.version}`).join(", ")} in .agents/skills: generated by an older mflow than ${plugin}`, "Run /mflow:init: it writes the skills for Codex and OpenCode again");
  else if (foreign.length) add("agent-skills", "info", `${foreign.map((s) => s.name).join(", ")} in .agents/skills is not mflow's, so mflow leaves it alone and does not generate that skill`);
  else if (agentSkills.some((s) => s.state === "current")) add("agent-skills", "ok", `skills for Codex and OpenCode from mflow ${plugin}`);
  else add("agent-skills", "info", "no skills for Codex and OpenCode yet (.agents/skills/mflow-test, mflow-review, mflow-e2e); /mflow:init can write them");
  // The E2E guard for Codex: without it, $mflow-e2e and $mflow-test e2e refuse to start Playwright.
  if (["current", "outdated"].includes(e2eSkill?.state) && agentHook.state !== "current") {
    add("codex-e2e-guard", "warn", `.codex/hooks.json ${agentHook.state === "missing" ? "has no entry for mflow's E2E guard" : agentHook.state === "outdated" ? "has an older entry for mflow's E2E guard" : `cannot be read (${agentHook.note})`}, so Codex runs no Playwright under mflow`, agentHook.state === "unreadable" ? "Fix the file, then run /mflow:init" : "Run /mflow:init: it writes the entry; then approve it in Codex's /hooks");
  }

  // The plugin for the Antigravity CLI (agy), written with the skills above: every /mflow:* command in agy.
  const agy = agyPluginStatus(root);
  if (agy.state === "foreign") add("agy-plugin", "info", `${agy.path} is not mflow's (no .mflow-agy.json), so mflow leaves it alone and writes none there`);
  else if (agy.state === "outdated") add("agy-plugin", "warn", `${agy.path} is mflow ${agy.installed}, the plugin is ${plugin}`, "Run /mflow:init in Claude Code: it writes the Antigravity plugin again");
  else if (agy.state === "current") add("agy-plugin", "ok", `plugin for the Antigravity CLI: mflow ${plugin}`);
  else if (agentSkills.some((s) => s.state === "current" || s.state === "outdated")) add("agy-plugin", "info", `no plugin for the Antigravity CLI yet (${agy.path}); /mflow:init writes it with the skills for Codex and OpenCode`);

  // The copy for Claude Code on the web: the web installs no plugins, so a session there loads mflow only from it.
  const copy = vendorStatus(root);
  if (copy.foreign) add("cloud-copy", "info", ".claude/skills/mflow is not mflow's copy (no .mflow-vendor.json), so mflow leaves it alone and writes none there");
  else if (copy.present && !copy.current) add("cloud-copy", "warn", copy.version === plugin ? `.claude/skills/mflow is mflow ${copy.version} like the plugin, but its files differ from the plugin's` : `.claude/skills/mflow is mflow ${copy.version}, the plugin is ${plugin}`, "Run /mflow:init, which refreshes the copy (vendor.mjs write)");
  else if (copy.present) add("cloud-copy", "ok", `copy for Claude Code on the web: mflow ${plugin}`);

  // Consultations (optional): a session file that cannot be read hides nothing, but should be fixed.
  try {
    const sessions = listConsultations(root).sessions;
    if (sessions.length) add("consultations", "ok", `${sessions.length} consultation session(s) read`);
  } catch (err) {
    add("consultations", "warn", err.message, "Fix the session file by hand; until then its reports are listed with the waiting work");
  }

  // Golden data made from a customer file that has changed since: its expected values may be old.
  for (const meta of codeFiles(root, ".source.json").filter((f) => /(^|\/)Golden\/[^/]+\.source\.json$/i.test(f))) {
    let info;
    try { info = JSON.parse(readText(path.join(root, meta)) || ""); } catch { info = null; }
    const rel = typeof info?.source === "string" ? path.relative(root, path.resolve(root, info.source)) : "";
    if (!info?.source || !info?.sourceHash) {
      add("golden", "warn", `${meta} does not name its source and sourceHash`, "Regenerate it with /mflow:golden");
    } else if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
      add("golden", "warn", `${meta} names a source outside the project, which is not read`, "Regenerate it with /mflow:golden from a file under the source folder");
    } else if (!exists(root, info.source)) {
      add("golden", "warn", `${meta}: its source ${info.source} is gone`, "Find the file's new name (source-index.mjs scan) and regenerate with /mflow:golden");
    } else if (fileHash(path.join(root, info.source)) !== info.sourceHash) {
      add("golden", "warn", `${meta} was made from an older version of ${info.source}`, `Regenerate: /mflow:golden @${info.source} ${path.basename(meta, ".source.json")}`);
    } else add("golden", "ok", `${meta} matches the current ${info.source}`);
  }

  // Prototype mode that production could turn on: the flag is read, but no startup check refuses it.
  const cs = codeFiles(root, ".cs");
  const flagged = cs.filter((f) => (readText(path.join(root, f)) || "").includes("Prototype:UseFakeData"));
  if (flagged.length) {
    const guarded = cs.some((f) => /IsEnvironment\(\s*"Prototype"\s*\)/.test(readText(path.join(root, f)) || ""));
    if (guarded) add("prototype-mode", "ok", "the prototype-mode flag has its startup check");
    else add("prototype-mode", "warn", `Prototype:UseFakeData is read (${flagged.slice(0, 3).join(", ")}) but no startup check refuses it outside Development or Prototype: production could turn on fake users`, "/mflow:theme update access");
  }
}

/** `project_doc_max_bytes` of this machine's Codex: the top-level line of its config.toml, else Codex's default. */
function codexDocLimit() {
  const file = path.join(process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), "config.toml");
  const top = (readText(file) || "").replace(/\r\n/g, "\n").split(/^[ \t]*\[/m)[0];
  const set = /^[ \t]*project_doc_max_bytes[ \t]*=[ \t]*(\d[\d_]*)/m.exec(top);
  const value = set ? parseInt(set[1].replaceAll("_", ""), 10) : 0;
  return value > 0 ? { limit: value, raised: true } : { limit: CODEX_DOC_BYTES, raised: false };
}

/** What a reader that stops after `cut` bytes loses: the `## ` section the cut falls in, and those after it. */
function cutSections(buf, cut) {
  const heads = [];
  let at = 0;
  for (const line of buf.toString("utf8").split("\n")) {
    if (/^## \S/.test(line)) heads.push({ at, name: line.replace(/\r$/, "") });
    at += Buffer.byteLength(line) + 1;
  }
  const inside = heads.filter((h) => h.at < cut).pop();
  const never = heads.filter((h) => h.at >= cut).map((h) => "`" + h.name + "`");
  return `it stops ${inside ? "inside `" + inside.name + "`" : "before the first section"} and never reads ${never.length ? never.join(", ") : "the end of it"}`;
}

/** AGENTS.md against what Codex loads of it, in bytes as the file is on disk (Thai is 3 bytes a letter). */
function agentsSize(file) {
  let buf;
  try { buf = fs.readFileSync(file); } catch { return; }
  const size = buf.length;
  const n = (v) => v.toLocaleString("en-US");
  const { limit, raised } = codexDocLimit();
  const setting = raised ? `project_doc_max_bytes = ${limit} in this machine's Codex config.toml` : "Codex's default project_doc_max_bytes";
  const shorten = "move text out of AGENTS.md into the documents it points to, and keep its rule sections before the reference tables (## Architecture, ## Domain vocabulary), as the template orders them";
  if (size > limit) {
    const wanted = [65536, 131072, 262144, 524288].find((v) => v >= size * 1.25) || Math.ceil(size * 1.25);
    add("agents-size", "warn", `AGENTS.md is ${n(size)} bytes and Codex loads only the first ${n(limit)} (${setting}): ${cutSections(buf, limit)}`,
      "Set `project_doc_max_bytes = " + wanted + "` at the top of ~/.codex/config.toml, above the first [table], on each machine that runs Codex here; or " + shorten);
  } else if (size > CODEX_DOC_BYTES) {
    add("agents-size", "info", `AGENTS.md is ${n(size)} bytes: Codex loads it whole here (${setting}), but with Codex's default of ${n(CODEX_DOC_BYTES)} on another machine ${cutSections(buf, CODEX_DOC_BYTES)}`,
      "Set the same line in ~/.codex/config.toml on each machine that runs Codex here; or " + shorten);
  } else if (size > limit * CODEX_DOC_NEAR) {
    add("agents-size", "info", `AGENTS.md is ${n(size)} bytes, ${n(limit - size)} short of what Codex loads (${setting}): text added to it soon falls off the end`,
      "Before it grows: " + shorten);
  } else add("agents-size", "ok", `AGENTS.md is ${n(size)} bytes, inside the ${n(limit)} Codex loads`);
}

function parseJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

/** The `workers` a Playwright config sets for the whole run, or null. A project's own `workers` caps only that project. */
function topLevelWorkers(source) {
  let text = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
  for (let m; (m = /\bprojects\s*:\s*\[/.exec(text)); ) {
    let depth = 0;
    let end = m.index + m[0].length - 1;
    for (; end < text.length; end++) {
      if (text[end] === "[") depth++;
      else if (text[end] === "]" && --depth === 0) break;
    }
    text = text.slice(0, m.index) + text.slice(end + 1);
  }
  return /\bworkers\s*:\s*([^,}\n]+)/.exec(text)?.[1].trim() ?? null;
}

/** Project files with one extension, from git's list (tracked and not ignored) or a bounded walk. */
function codeFiles(dir, ext) {
  const listed = run("git ls-files -co --exclude-standard -z -- .", dir, 15000);
  // The copy of mflow for the web (.claude/skills/mflow/) is the plugin, not the project.
  if (listed !== null) return listed.split("\0").filter((f) => f.endsWith(ext) && !f.startsWith(".claude/skills/mflow/"));
  const out = [];
  const walk = (rel) => {
    if (out.length > 20000) return;
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      if (/^(\.git|node_modules|bin|obj|dist|\.mflow)$/.test(e.name)) continue;
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(child);
      else if (child.endsWith(ext)) out.push(child);
    }
  };
  walk("");
  return out;
}

const summary = Object.fromEntries(["fail", "warn", "info", "ok"].map((s) => [s, checks.filter((c) => c.status === s).length]));
process.stdout.write(JSON.stringify({ plugin, testedWith: compat.testedWith, testedAt: compat.testedAt, root, summary, checks }, null, 2) + "\n");
