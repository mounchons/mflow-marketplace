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
  return { injectSteps: [{ systemMessage: { systemMessage: context } }] };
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
