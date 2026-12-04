#!/usr/bin/env node
// mflow's Claude Code hooks, run for the Antigravity CLI (agy) from the plugin copy in .agents/plugins/mflow
// (agy-plugin.mjs writes its hooks.json). agy sends its own payload on stdin and reads its own answer on stdout;
// this script turns one into the other and runs the same hook scripts Claude Code runs, so both tools get the
// same briefing and the same guards.
//
//   node agy-hook.mjs session-start   stdin: agy SessionStart payload -> {"injectSteps":[{systemMessage}]}
//   node agy-hook.mjs pre-tool        stdin: agy PreToolUse payload   -> {"decision":"deny","reason"} or nothing
//
// Checked with agy 1.5.23 (2026-12-03): a PreToolUse hook that prints nothing leaves the call to agy's own
// permissions, while any JSON it prints is a decision: `{}` denies, and `{"decision":"allow"}` would run the
// command without asking the user. So this script prints only a deny, and nothing at all otherwise, also when
// a hook script fails (Claude Code treats a failed hook the same way: the call goes on).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

function readStdin() {
  try {
    return JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  } catch {
    return null;
  }
}

/** Run one of mflow's hook scripts with a Claude Code payload; its parsed stdout, or null. */
export function runHook(script, payload, cwd) {
  const r = spawnSync(process.execPath, [path.join(HERE, script)], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    cwd: cwd && fs.existsSync(cwd) ? cwd : HERE,
    // The project agy works in; Claude Code sets this for its hooks, and the scripts look for the mflow root from it.
    env: { ...process.env, CLAUDE_PROJECT_DIR: cwd || "", MFLOW_TOOL: "antigravity" },
    timeout: 25_000,
    windowsHide: true,
  });
  if (r.status !== 0 || !r.stdout?.trim()) return null;
  try {
    return JSON.parse(r.stdout);
  } catch {
    return null;
  }
}

/** The folder agy works in: its cwd, else its first workspace. */
const workDir = (input) => input?.cwd || input?.workspacePaths?.[0] || "";

/**
 * A run mflow started itself from a brief (delegate, consult, the checks runner and the bots, through the tool
 * registry's agy lines in lib.mjs): the brief is all it should see, and many briefs forbid opening STATUS.md,
 * which the briefing quotes. Its guards still run.
 */
// agy puts its mode before the prompt it hands the hooks: `--mode plan` makes it "/plan Read the mflow brief at …"
// (agy 1.5.23), so a leading slash command is skipped.
export const BRIEF_RUN = /^\s*(?:\/[\w-]+\s+)?"?Read the mflow brief at /;

/** Most of CLAUDE.md the briefing carries: the file stays readable in one look, and a huge one is cut, said so. */
export const CLAUDE_MD_MAX = 16_000;

/**
 * The project's CLAUDE.md for agy, which never reads it: mflow's init puts the routing rules there (new or changed
 * behaviour through /opsx:propose and apply on feat/<change> in its worktree, parallel work, checks, next feature),
 * and BanchiDesk's agy sessions of 2026-12-04 put behaviour changes straight on main without them. The nearest
 * CLAUDE.md from the folder agy works in up to the repository root (a worktree holds its own committed copy), its
 * `@file` import lines dropped (AGENTS.md, which agy reads itself). Null when there is none.
 */
export function claudeRules(cwd) {
  if (!cwd) return null;
  let dir = path.resolve(cwd);
  for (;;) {
    const file = path.join(dir, "CLAUDE.md");
    if (fs.existsSync(file)) {
      let text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").split("\n").filter((l) => !/^@\S+\s*$/.test(l)).join("\n").trim();
      if (!text) return null;
      if (text.length > CLAUDE_MD_MAX) text = `${text.slice(0, CLAUDE_MD_MAX)}\n\n(cut here: read the rest in ${file})`;
      return { file, text };
    }
    if (fs.existsSync(path.join(dir, ".git"))) return null;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

/** The briefing's closing part: the project's Claude Code rules, which are agy's rules too. */
export function claudeRulesPart(cwd) {
  const rules = claudeRules(cwd);
  if (!rules) return "";
  return [
    "",
    "## The project's CLAUDE.md: your rules too",
    `The rules below are ${rules.file}, written for Claude Code. In agy they are yours as well, with the translations of the mflow plugin's rules (questions in plain text, no subagents, no plan mode). Above all: new or changed behaviour that the specs describe, or do not describe yet, goes through /opsx:propose and then /opsx:apply on its own branch feat/<change> in its own worktree, never as a commit on main; only a fix that changes no behaviour the specs describe goes on without a change, in its own worktree on fix/<name>. In the main checkout every request gets its worktree before its first file, as the briefing's Worktree per request says, since Claude Code may be working in the same folder.`,
    "",
    rules.text,
  ].join("\n");
}

/** agy's SessionStart answer, or null when mflow has nothing to say (not an mflow project, or a brief's run). */
export function sessionStart(input) {
  if (BRIEF_RUN.test(String(input?.lastUserInput || ""))) return null;
  const cwd = workDir(input);
  const out = runHook("session-start.mjs", {
    session_id: input?.conversationId || input?.rootConversationId || "agy",
    cwd,
    hook_event_name: "SessionStart",
    source: "startup",
  }, cwd);
  const context = out?.hookSpecificOutput?.additionalContext;
  if (typeof context !== "string" || !context.trim()) return null;
  return { injectSteps: [{ systemMessage: { systemMessage: context + claudeRulesPart(cwd) } }] };
}

/** Guards run before a shell command, in the order Claude Code runs them. */
export const GUARDS = ["e2e-guard.mjs", "status-guard.mjs"];

/** agy's PreToolUse answer: a deny with mflow's reason, or null to leave the call to agy. */
export function preTool(input) {
  if (input?.toolCall?.name !== "run_command") return null;
  const command = input.toolCall.args?.CommandLine;
  if (typeof command !== "string" || !command.trim()) return null;
  const cwd = workDir(input);
  for (const script of GUARDS) {
    const out = runHook(script, {
      session_id: input.conversationId || input.rootConversationId || "agy",
      cwd,
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command },
    }, cwd);
    const h = out?.hookSpecificOutput;
    if (h?.permissionDecision === "deny") return { decision: "deny", reason: String(h.permissionDecisionReason || "mflow refused this command") };
  }
  return null;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const input = readStdin();
  const mode = process.argv[2];
  let answer = null;
  try {
    if (input && mode === "session-start") answer = sessionStart(input);
    else if (input && mode === "pre-tool") answer = preTool(input);
  } catch {
    answer = null;
  }
  // No process.exit after writing: on Windows a pipe write is asynchronous and exit could cut it.
  if (answer) process.stdout.write(JSON.stringify(answer));
  process.exitCode = 0;
}
