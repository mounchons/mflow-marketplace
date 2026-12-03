#!/usr/bin/env node
// mflow for the Antigravity CLI (agy): a plugin in the project at .agents/plugins/mflow, which agy loads by itself
// from the repository (checked with agy 1.5.23, 2026-12-03). Every mflow command becomes a skill named as in Claude
// Code, so the user types the same `/mflow:discuss 05` in either tool and switches between them on one project:
//
//   skills/<name>/SKILL.md   `mflow:<name>` from the plugin's skill, `${CLAUDE_PLUGIN_ROOT}` pointed at this copy
//                            (test, review, e2e, test-pr point to the .agents/skills/mflow-* agent-skills.mjs writes,
//                            so agy never sees two versions of one command; subagent is Claude Code only)
//   skills/opsx-*/SKILL.md   `opsx:propose`, `opsx:apply`, `opsx:archive`, `opsx:explore`, run through the project's
//                            OpenSpec skills
//   rules/AGENTS.md          how the skills' Claude Code terms map to agy (from agy/AGENTS.md)
//   hooks.json               the briefing at session start and the E2E and STATUS guards, through agy-hook.mjs
//   scripts/ packs/ templates/ compat.json .claude-plugin/plugin.json   one shared copy, as the plugin ships them
//   plugin.json              agy's manifest
//
// The copy carries `.mflow-agy.json` (the version and a hash per file). A folder of that name without it is the
// project's own and is never touched; files mflow wrote before and no longer ships are removed.
//
//   node agy-plugin.mjs plan | write | status [--root <dir>]
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findRoot, frontmatter, readJsonFile, realInside, refuseInAgyCopy, writeFileAtomic } from "./lib.mjs";

export const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEST = ".agents/plugins/mflow";
const MARK = ".mflow-agy.json";
const VERSION = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, ".claude-plugin", "plugin.json"), "utf8")).version;
// Copied as they are: the skills' scripts run from here, and their packs and templates are read from here.
const SHARED_DIRS = ["scripts", "packs", "templates"];
const SHARED_FILES = ["compat.json", ".claude-plugin/plugin.json"];
/** Commands whose skill agent-skills.mjs already writes into .agents/skills for Codex, OpenCode and agy. */
export const POINTERS = { test: "mflow-test", review: "mflow-review", e2e: "mflow-e2e", "test-pr": "mflow-test-pr" };
export const CLAUDE_ONLY = {
  // init writes CLAUDE.md, .claude/ settings and the copies (this plugin among them) from the installed plugin;
  // run from this copy it would build the copies from skills that are already generated.
  init: "It sets the project up from the mflow plugin installed in Claude Code (AGENTS.md, CLAUDE.md, OpenSpec, Backlog.md, the skills for Codex and this plugin for Antigravity), and it is how a newer mflow reaches this copy. Tell the user to run `/mflow:init` in Claude Code, then come back here.",
  subagent: "It switches the Claude Code subagent `mflow:dev` that `/opsx:apply` hands tasks to. Antigravity has no such subagent: an apply here does every task itself, so there is nothing to switch.",
};
export const OPSX = [
  { name: "propose", skill: "openspec-propose", what: "Write an OpenSpec change (proposal, specs, design, tasks) for the feature the user describes." },
  { name: "apply", skill: "openspec-apply-change", what: "Build an OpenSpec change: work through its tasks.md, then archive and commit it as the project's apply rules say." },
  { name: "archive", skill: "openspec-archive-change", what: "Archive a finished OpenSpec change: merge its delta specs into openspec/specs and move it to the archive." },
  { name: "explore", skill: "openspec-explore", what: "Think through an idea or a problem with the user before any change is written." },
];

const toPosix = (p) => String(p).split(path.sep).join("/");
const hash = (text) => crypto.createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex").slice(0, 16);
const yamlString = (s) => JSON.stringify(String(s).replace(/\s+/g, " ").trim());
const PLUGIN_PATH = /\$\{CLAUDE_PLUGIN_ROOT\}/g;

/** Files under a folder of the plugin, plugin-relative, posix. */
function filesUnder(rel) {
  const out = [];
  const walk = (r) => {
    for (const e of fs.readdirSync(path.join(PLUGIN_ROOT, r), { withFileTypes: true })) {
      const child = `${r}/${e.name}`;
      if (e.isDirectory()) walk(child);
      else if (e.isFile()) out.push(child);
    }
  };
  if (fs.existsSync(path.join(PLUGIN_ROOT, rel))) walk(rel);
  return out.sort();
}

const read = (rel) => fs.readFileSync(path.join(PLUGIN_ROOT, rel), "utf8").replace(/\r\n/g, "\n");

/** The head every generated SKILL.md starts with. */
function head(name, description, source) {
  return [
    "---",
    `name: ${name}`,
    `description: ${yamlString(description)}`,
    "metadata:",
    `  mflow/generated: "${VERSION}"`,
    `  mflow/source: "${source}"`,
    "---",
    "",
  ].join("\n");
}

const note = (command, hint) =>
  `> mflow ${VERSION} for Antigravity: this is \`${command}\` of mflow's Claude Code plugin${hint ? `, with the arguments \`${hint}\`` : ""}. ` +
  "Its Claude Code terms map to Antigravity as `.agents/plugins/mflow/rules/AGENTS.md` (mflow in Antigravity) says. " +
  "`/mflow:init` writes this file again from the plugin: a change belongs in the plugin, not here.\n\n";

/** The generated SKILL.md of one mflow skill. */
export function skillFile(name) {
  const src = read(`skills/${name}/SKILL.md`);
  const fm = frontmatter(src);
  const block = /^---\n[\s\S]*?\n---\n/.exec(src);
  const body = (block ? src.slice(block[0].length) : src).replace(/^\n+/, "");
  const description = String(fm.description || "").trim();
  if (!description) throw new Error(`skills/${name}/SKILL.md has no description`);
  const hint = String(fm["argument-hint"] || "").trim().replace(/^(["'])([\s\S]*)\1$/, "$2");
  const command = `/mflow:${name}`;
  if (POINTERS[name]) {
    const dir = `.agents/skills/${POINTERS[name]}`;
    return head(`mflow:${name}`, description, name) + note(command, hint) + [
      `# ${command}`,
      "",
      `Read \`${dir}/SKILL.md\` and follow it, with the arguments the user typed after \`${command}\`. It is this command for Codex, OpenCode and Antigravity: where it speaks of \`$${POINTERS[name]}\`, the user types \`${command}\` here, and where it names a tool, you are Antigravity (\`antigravity\` in its commands and records).`,
      "",
      "In Antigravity mflow's E2E guard runs from this plugin's hooks, so the E2E guard check that skill asks for holds here as it does in Codex: a Playwright run without a cap on browsers is refused, and that refusal means the guard is on.",
      "",
      `When \`${dir}/SKILL.md\` is missing, stop and tell the user to run \`/mflow:init\` in Claude Code: it writes the skills for Codex, OpenCode and Antigravity.`,
      "",
    ].join("\n");
  }
  if (CLAUDE_ONLY[name]) {
    return head(`mflow:${name}`, description, name) + note(command, hint) + [
      `# ${command}`,
      "",
      `This command runs only in Claude Code. ${CLAUDE_ONLY[name]} Tell the user so in one line and stop.`,
      "",
    ].join("\n");
  }
  return head(`mflow:${name}`, description, name) + note(command, hint) + body.replace(PLUGIN_PATH, DEST);
}

/** The generated SKILL.md of one `/opsx:*` command. */
export function opsxFile({ name, skill, what }) {
  const command = `/opsx:${name}`;
  return head(`opsx:${name}`, `${what} The Antigravity form of Claude Code's ${command}, through the OpenSpec skill ${skill}.`, `opsx:${name}`) + [
    `> mflow ${VERSION} for Antigravity: \`${command}\` as the user types it in Claude Code. Its Claude Code terms map to Antigravity as \`.agents/plugins/mflow/rules/AGENTS.md\` says.`,
    "",
    `# ${command}`,
    "",
    `Read \`.agents/skills/${skill}/SKILL.md\` and follow it, with the arguments the user typed after \`${command}\` (a change name, or the feature in words).`,
    "",
    "Follow the project's OpenSpec rules: `openspec instructions <artifact or apply> --json` hands them to you as `rules` and `operationGuidance` from `openspec/config.yaml`, and they come before the skill's own defaults. Where they speak of the subagent `mflow:dev`, plan mode or a question with options, do as the rules file of this plugin says.",
    "",
    `When \`.agents/skills/${skill}/SKILL.md\` is missing, stop and tell the user that OpenSpec's skills are not in this project: \`/mflow:init\` in Claude Code sets them up (\`openspec init --tools claude,codex --scope project\`).`,
    "",
  ].join("\n");
}

/** Every file of the copy: DEST-relative posix path → content. */
export function build() {
  refuseInAgyCopy(PLUGIN_ROOT);
  const files = {};
  for (const dir of SHARED_DIRS) for (const rel of filesUnder(dir)) files[rel] = read(rel);
  for (const rel of SHARED_FILES) files[rel] = read(rel);
  const skills = fs.readdirSync(path.join(PLUGIN_ROOT, "skills"), { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(PLUGIN_ROOT, "skills", e.name, "SKILL.md")))
    .map((e) => e.name).sort();
  for (const name of skills) {
    for (const rel of filesUnder(`skills/${name}`)) {
      if (rel === `skills/${name}/SKILL.md`) files[rel] = skillFile(name);
      else files[rel] = rel.endsWith(".md") ? read(rel).replace(PLUGIN_PATH, DEST) : read(rel);
    }
  }
  for (const o of OPSX) {
    if (skills.includes(`opsx-${o.name}`)) throw new Error(`skills/opsx-${o.name} exists in the plugin; rename it`);
    files[`skills/opsx-${o.name}/SKILL.md`] = opsxFile(o);
  }
  files["rules/AGENTS.md"] = read("agy/AGENTS.md");
  files["plugin.json"] = JSON.stringify({
    name: "mflow",
    version: VERSION,
    description: "mflow for the Antigravity CLI: every /mflow:* command and /opsx:* as skills of the same name, with mflow's session briefing and guards. Generated by /mflow:init; do not edit.",
  }, null, 2) + "\n";
  files["hooks.json"] = JSON.stringify({
    "mflow-briefing": { SessionStart: [{ type: "command", command: "node scripts/agy-hook.mjs session-start", timeout: 30 }] },
    "mflow-guards": { PreToolUse: [{ matcher: "run_command", hooks: [{ type: "command", command: "node scripts/agy-hook.mjs pre-tool", timeout: 30 }] }] },
  }, null, 2) + "\n";
  for (const [rel, text] of Object.entries(files)) {
    if (/SKILL\.md$/.test(rel) && text.includes("${CLAUDE_PLUGIN_ROOT}")) throw new Error(`${rel}: a Claude Code plugin path is left`);
  }
  return files;
}

/** The marker of the copy in the project: its data, null when the folder is not mflow's, undefined when absent. */
function installed(root) {
  const dir = path.join(root, DEST);
  if (!fs.existsSync(dir)) return undefined;
  const mark = readJsonFile(path.join(dir, MARK));
  return mark && mark.plugin === "mflow" && mark.files && typeof mark.files === "object" ? mark : null;
}

/**
 * Whether a file the marker lists may be removed. The marker is a committed file anyone can edit, so a name is
 * removed only when it is a plain relative path inside the copy (no drive, no root, no `..` by either slash), no
 * link leads out of the copy on the way, and the file there still holds what mflow wrote (its hash in the marker):
 * a file someone put or changed there stays.
 */
export function removable(root, rel, sum) {
  if (typeof rel !== "string" || !rel || typeof sum !== "string") return false;
  if (path.isAbsolute(rel) || /^[A-Za-z]:/.test(rel) || /^[\\/]/.test(rel)) return false;
  if (rel.split(/[\\/]/).some((s) => s === ".." || s === "." || s === "")) return false;
  const dest = path.resolve(root, DEST);
  const target = path.resolve(dest, rel);
  const inside = path.relative(dest, target);
  if (!inside || inside.startsWith("..") || path.isAbsolute(inside) || !realInside(dest, target)) return false;
  let now;
  try { now = fs.readFileSync(target, "utf8"); } catch { return false; }
  return hash(now) === sum;
}

export function plan(root) {
  const was = installed(root);
  if (was === null) return { version: VERSION, path: DEST, state: "foreign", note: `${DEST} has no ${MARK}: it is the project's own and stays as it is; rename it to let mflow write the Antigravity plugin` };
  if (!realInside(root, DEST)) return { version: VERSION, path: DEST, state: "refused", note: `${DEST}, or a folder above it, is a link that leads outside the project` };
  const files = build();
  const write = [];
  let unchanged = 0;
  for (const [rel, text] of Object.entries(files)) {
    let now = null;
    try { now = fs.readFileSync(path.join(root, DEST, rel), "utf8"); } catch { /* new */ }
    if (now !== null && hash(now) === hash(text)) unchanged++;
    else write.push(rel);
  }
  const remove = was ? Object.entries(was.files).filter(([rel, sum]) => !(rel in files) && removable(root, rel, sum)).map(([rel]) => rel) : [];
  const state = was === undefined ? "create" : write.length || remove.length ? "update" : "unchanged";
  return { version: VERSION, path: DEST, state, from: was?.version ?? null, to: VERSION, write, unchanged, remove, files };
}

export function write(root) {
  const p = plan(root);
  if (!p.files) return p;
  for (const rel of p.write) {
    const target = path.join(DEST, rel);
    if (!realInside(root, target)) throw new Error(`${toPosix(target)} leads outside the project through a link; nothing more written`);
    writeFileAtomic(path.join(root, target), p.files[rel]);
  }
  for (const rel of p.remove) fs.rmSync(path.resolve(root, DEST, rel), { force: true }); // each one checked by removable()
  const mark = { plugin: "mflow", version: VERSION, files: Object.fromEntries(Object.entries(p.files).map(([rel, text]) => [rel, hash(text)])) };
  writeFileAtomic(path.join(root, DEST, MARK), JSON.stringify(mark, null, 2) + "\n");
  return p;
}

/** Whether the copy matches this plugin: current, outdated, missing or foreign. */
export function status(root) {
  const was = installed(root);
  const state = was === undefined ? "missing" : was === null ? "foreign" : was.version === VERSION ? "current" : "outdated";
  return { version: VERSION, path: DEST, state, installed: was?.version ?? null };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--root");
  const start = at >= 0 ? path.resolve(args[at + 1] || ".") : process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const root = findRoot(start) || start;
  try {
    const cmd = args[0];
    let out;
    if (cmd === "plan" || cmd === "write") {
      const { files, write: w, remove, ...rest } = cmd === "plan" ? plan(root) : write(root);
      out = { ...rest, written: cmd === "write" && Boolean(files), write: w?.length ?? 0, remove: remove ?? [], skills: files ? Object.keys(files).filter((f) => /^skills\/[^/]+\/SKILL\.md$/.test(f)).length : 0 };
    } else if (cmd === "status") out = status(root);
    else throw new Error("usage: agy-plugin.mjs plan | write | status [--root <dir>]");
    process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  } catch (err) {
    process.stderr.write(String(err.message || err) + "\n");
    process.exit(1);
  }
}
