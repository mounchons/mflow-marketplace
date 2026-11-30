#!/usr/bin/env node
// The permission rules that let an agent push by itself (0.68.0, the user's answer 1 a, 2026-11-30): mflow's templates
// say push every commit, but in auto mode Claude Code's classifier may refuse a push to main ("Destructive or Unwanted
// Actions", BanchiDesk 2026-11-26), and a rule an agent wrote into AGENTS.md is not the user's permission. A rule in
// .claude/settings.json is: a matching allow rule is decided without the classifier, and a deny rule beats every allow.
// So the allow rules are the exact pushes mflow makes, and the deny rules shut force, delete, mirror, prune and all
// whatever allows them. A project's allow rules apply once the user has trusted the folder in Claude Code.
//
//   node push-rules.mjs plan  [--root <dir>]   -> JSON: the rules missing from .claude/settings.json
//   node push-rules.mjs write [--root <dir>]   -> add them; every other key and rule stays as it is
//
// /mflow:init asks it as the part `pushRules` (setup.mjs), once, a) yes or b) no.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findRoot, readJsonFile, writeFileAtomic } from "./lib.mjs";

export const FILE = ".claude/settings.json";
// Exact commands only, no `*`: a trailing wildcard let through what the deny rules do not list (`feat/x :main` deletes
// main, `-uf` groups a force; the commit security review of 0.68.0). mflow pushes a branch from its own worktree as
// `git push -u origin HEAD`, so no branch name is needed here; checks.mjs pushes `checks/*` itself, outside these rules.
export const ALLOW = [
  "Bash(git push)",
  "Bash(git push -u origin HEAD)",
  "Bash(git push origin HEAD)",
  "Bash(git push origin main)",
  "Bash(git push -u origin main)",
];
// What the deny rules shut whatever another allow (the project's own, or the user's) lets through: force (`--force*`,
// `-f` alone or grouped with `-u`, a `+` refspec), delete (`--delete`, `-d`, a `:` refspec such as `:main`), mirror, prune
// and all; each short flag both right after `push` and after another word. A deny beats every allow.
export const DENY = [
  "Bash(git push *--force*)",
  "Bash(git push -f*)",
  "Bash(git push * -f*)",
  "Bash(git push -uf*)",
  "Bash(git push * -uf*)",
  "Bash(git push -fu*)",
  "Bash(git push * -fu*)",
  "Bash(git push *+*)",
  "Bash(git push *:*)",
  "Bash(git push *--delete*)",
  "Bash(git push -d*)",
  "Bash(git push * -d*)",
  "Bash(git push *--mirror*)",
  "Bash(git push *--prune*)",
  "Bash(git push *--all*)",
];

function read(root) {
  const file = path.join(root, FILE);
  const json = readJsonFile(file, { allowEmpty: true, label: FILE }) ?? {};
  if (typeof json !== "object" || Array.isArray(json)) throw new Error(`${FILE} must hold a JSON object`);
  const perms = json.permissions ?? {};
  if (typeof perms !== "object" || Array.isArray(perms)) throw new Error(`${FILE}: "permissions" must be an object`);
  for (const k of ["allow", "deny"]) if (perms[k] !== undefined && !Array.isArray(perms[k])) throw new Error(`${FILE}: "permissions.${k}" must be a list`);
  return { file, json, perms };
}

export function plan(root) {
  const { perms } = read(root);
  const allow = ALLOW.filter((r) => !(perms.allow || []).includes(r));
  const deny = DENY.filter((r) => !(perms.deny || []).includes(r));
  // The whole set is in when nothing is missing; some of it (an allow kept, a deny removed by hand) is the project's.
  const present = ALLOW.some((r) => (perms.allow || []).includes(r));
  return { file: FILE, present, allow, deny, changes: allow.length + deny.length };
}

export function write(root) {
  const { file, json, perms } = read(root);
  const p = plan(root);
  if (!p.changes) return { ...p, written: false };
  json.permissions = { ...perms, allow: [...(perms.allow || []), ...p.allow], deny: [...(perms.deny || []), ...p.deny] };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomic(file, JSON.stringify(json, null, 2) + "\n");
  return { ...p, written: true };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--root");
  const start = i >= 0 && args[i + 1] ? path.resolve(args[i + 1]) : process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const root = (i >= 0 && args[i + 1] ? start : findRoot(start)) || start;
  const cmd = args.filter((x, j) => x !== "--root" && args[j - 1] !== "--root")[0] || "plan";
  try {
    let out;
    if (cmd === "plan") out = plan(root);
    else if (cmd === "write") out = write(root);
    else throw new Error("usage: push-rules.mjs plan | write [--root <dir>]");
    process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exit(1);
  }
}
