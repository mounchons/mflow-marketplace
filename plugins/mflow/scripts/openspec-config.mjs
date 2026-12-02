#!/usr/bin/env node
// The lines mflow writes into openspec/config.yaml, and the merge that puts them there. OpenSpec hands this
// file to the AI on every /opsx:* run (the context, rules per artifact and the apply and archive guidance), and
// `openspec update` never rewrites it, so these lines are the only way mflow steers OpenSpec: it never edits
// OpenSpec's skills, commands or schema.
//
// mflow's list items sit between `# mflow:begin <version>` and `# mflow:end`, so a later version replaces
// exactly them and leaves the project's own items alone; an item with mflow's exact wording outside them is
// taken in too. The context is one YAML string, where a comment would be text, so its lines are recognised
// by their text. Folder names follow .mflow/config.json.
// A line of the project's own that says one of mflow's lines in its own words (its own path to the data
// dictionary, a note in brackets) stands in for it: mflow's wording is then left out, never set beside it.
//
// OpenSpec ignores the whole file when it cannot parse it, so an item YAML would misread (a ": " or " #"
// inside, a leading indicator) is written in double quotes, and such an item of the project's own is
// reported. A form this line-based merge does not handle (a context on one line, a key that is not a list)
// is reported and left as it is; the rest is still merged.
//
//   node openspec-config.mjs [--root <dir>] [--dry-run]
//     -> JSON { file, created, changed, removed, added, problems }
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findRoot, loadConfig, readText, realInside, writeFileAtomic } from "./lib.mjs";

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const VERSION = JSON.parse(fs.readFileSync(path.join(PLUGIN, ".claude-plugin", "plugin.json"), "utf8")).version;

// {hotspots} and {discuss} stand for the folders in .mflow/config.json.
export const LINES = {
  context: [
    "Read AGENTS.md for stack, commands, architecture and domain vocabulary.",
    "The user's answers and instructions are the customer's: build first, test in use, then refine through follow-up changes.",
    "Business rules for fuzzy areas are worked out first in {hotspots}/<slug>/rules.md.",
    "Designs agreed before building (roles, data models, ...) are in {discuss}/NN-*.md with status approved.",
    "The current data dictionary is PrototypeData/README.md until a change builds the entity.",
    "Before a proposal, design or spec says the current system does something only, always or never one way (a status reached through one answer only, a field changed by one save only, a guard that can never reject a valid write), find every caller or writer of it by search, or say where you looked instead.",
  ],
  "rules.proposal": [
    "If the change implements a hotspot, link {hotspots}/<slug>/rules.md in the proposal.",
    "If the change adds or alters tables, link the approved data-model doc in {discuss}/ and follow PrototypeData/README.md; state any difference.",
    "If an approved doc in {discuss}/ wrote a filled pack for the capability (packs/<name>.md beside the discussion folder), start the change from it: its requirements are the specs, its tables the data model and its checks the scenarios. Do not ask again what it settled, and list any departure from it with the reason.",
    "In the proposal, list every choice that the user's request, the customer documents, the approved designs in {discuss}/ and the hotspots leave open, with the option taken and why. Mark each one where a wrong choice changes a table or key, a permission or data scope, a write to an external system or something sent to the customer (an e-mail, an account, a password), or where the choice departs from a customer document. To find the departures, look up each case the choice decides in the customer documents themselves (an error code or answer from another system, a status, a retry or resend, a limit), not only their part on the screen or feature the change is about. Ask the user about the marked ones before the proposal is final; the rest stay as questions for testing in use. Number the questions and label each one's options a), b), c), never ก ข ค, so the user answers in one line such as `1 a, 2 b, 3 a` without switching keyboard language.",
    "When docs/style/ exists, it is the user's design style for screens and flows (layout, linking pages, lists, forms, master data, permissions, approvals, reports). Follow it for every screen the change adds as the user's own answer, without asking, picking the topic files from docs/style/README.md, and name the rules taken in design.md by id (`DST-PAT-3 G2`). Before listing questions for the user, drop every one it answers (roles and permissions, master data, reports and row actions included) and name them in one line of the proposal, such as `ตามแนวทาง: DST-PAT-6 G10, DST-PAT-5 G12`; ask only what it does not cover. A customer document or an approved doc in {discuss}/ that says otherwise wins, listed as a departure with its reason. A screen that exists keeps its own way unless the user asked to bring it to the style. Without docs/style/, new and changed screens follow the project's existing screens.",
    "One change holds one feature whole, its server side and its screens together, so it can be tried in use once it is applied. Split a change only when it would need more than about 25 tasks, or when the user says so, and then by feature, each part with its own server side and screens; a part with only the server side comes first only when the screens of every later part need it. List the parts not proposed now under Later changes in the proposal, one line each, for the user to propose next. A long apply needs no split, because /opsx:apply continues in a new session from the first unticked task.",
  ],
  "rules.specs": [
    "Every requirement has at least one Scenario; for rule tables, one Scenario per distinct outcome row.",
    "A delta spec that creates a capability (no spec of that name under openspec/specs yet) starts with `## Purpose`, one or two sentences of at least 50 characters on what the capability does and for whom. OpenSpec 2 copies it into the new spec at archive; without it the spec gets a TBD placeholder, which `openspec validate --specs --strict` fails.",
    "When one role sets or sends something that another role or an outside party then sees or answers (an invitation, a questionnaire, a returned form, a decision such as approve, reject or withdraw), add a Scenario for what the receiving side sees, matching what was set, including what a setting hides; when the receiving side is an outside party (a supplier, a customer), add a Scenario that a second party of that kind sees none of it, in its lists, by direct link, in files and in notifications.",
    "When a role sets something once on one screen or web (a system setting, a master list, a switch, a template, a required field, a limit) that changes what another role or web shows, add a Scenario on the receiving side for each of its states (set and cleared, on and off, each value that shows differently), one for whom it reaches when it reaches only some (and that the others do not see it), and say when the change takes effect (at once, at the next sign-in, after a cache's time), either in a Scenario per setting or in one requirement with a table of when each setting applies and a Scenario for each kind of timing.",
  ],
  "rules.tasks": [
    "Every task that changes code ends with the unit test that proves it (framework as in AGENTS.md Stack); a user flow is proven by unit tests of the rules and services behind it. A task that changes only documents needs no test. No task writes, changes or runs E2E tests; /mflow:e2e <screen> does that one screen at a time when the user calls it.",
    "A task runs the build, the unit tests and the tests it added or changed (the test command filtered to them); the other integration classes run in /mflow:test, and the shared checks of AGENTS.md once at the end of an apply that touched the data model, startup, permissions or seed data. tasks.md has no gate task that runs the whole suite, format, lint or validate; /mflow:test runs those when the user calls it, once for every change waiting in docs/reviews/pending.md, and /mflow:review reuses its run.",
    "A change that builds an aggregate ends by replacing its section in PrototypeData/README.md with a pointer to the entity and migration.",
    "No task creates or switches a git branch; /opsx:apply puts the change on its branch before the first task.",
    "When docs/style/ exists, a task that builds or changes a screen names the docs/style/ rules it follows by id (`DST-PAT-1 G5`), so that any tool applying it, Codex too, builds to them.",
    "No task asks for plan mode; design.md and tasks.md are the plan, and /opsx:apply does not enter it.",
  ],
  "operations.apply.guidance": [
    "Do not enter plan mode, even when CLAUDE.md or tasks.md asks for it; this change's design.md and tasks.md are the plan the user approved. Before a task that touches a hotspot or an aggregate's invariants, reread its part of design.md and the hotspot's rules.md, then write the code.",
    "Before the first task, check the branch with `git branch --show-current`. On `main`, first move the change to its own branch with `git switch -c feat/<change>`, or `git switch feat/<change>` when that branch exists, and its uncommitted files come along. On any other branch (a worktree's own, `change/<change>` of /mflow:apply-all, one the user made) stay on it. The work, its tests and the archive commit go on that branch. But when this is the main checkout on `main` and `.mflow/config.json` has a `checks` key, the checks bots need this folder on a clean `main`, so never switch it; make the change's worktree instead, as AGENTS.md `## Branches and worktrees` says (`git worktree add .claude/worktrees/<change> -b feat/<change> main`, or the existing `feat/<change>` without `-b`, then copy the git-ignored files `.worktreeinclude` names), move the change's uncommitted files there, and do every task, test and commit in that folder, its path in every command and edit, never in the main checkout.",
    "Before the first task, read docs/standards/coding.md when it exists, the project's coding standard, and write every task's code to it; a departure goes in tasks.md with the rule id and the reason, never silently.",
    "Before a task that builds or changes a screen, read docs/style/README.md when it exists and then the topic files for that screen, the user's design style, and follow the rules the task names and any other that applies; a departure goes in tasks.md with the rule id and the reason. Use the copy as committed and never refresh it from Tamra during an apply. A screen that exists keeps its own way unless the task says to bring it to the style, and without docs/style/ a screen follows the project's existing screens.",
    "Only when this session's mflow briefing says the apply subagent mflow:dev is ON, hand the code changes of each task to a fresh `mflow:dev` subagent, which runs on Sonnet 5.5, one task at a time in tasks.md order. Give it the change name, the task text, the contextFiles paths and the reports of the tasks already done in this session (files changed, tests). It is off until switched on with /mflow:subagent on; decide from this session only, never from notes or memories of earlier sessions. When it is off, not available, or the call is denied, implement every task yourself without pausing to ask.",
    "When the subagent did a task, before marking it `- [x]` and starting the next one, check its diff against the task and its specs, and confirm the task's test passes (rerun it when the report shows no passing run).",
    "After each task, run the build when the task touched compiled code, every unit test (they take seconds) and the integration test classes the task added or changed, in one command filtered to them; never the whole suite, and no other integration class. Leave a gate task (one whose only work is running the build, the suites or the checks) unticked; /mflow:test ticks it when the whole suite passes.",
    "Once, after the last task, when the change touched a migration or the data model, startup or dependency wiring, permissions or seed data, run the `- Shared checks:` command under `## Commands` in AGENTS.md (the integration classes that read every table, every migration, the startup and the seeds) and fix what it finds before the change is ready to archive. A line that says `none` leaves nothing to run. When AGENTS.md has no such line, or only `TODO`, say so in one line of the reply, because those checks then wait for /mflow:test. Every other integration class waits for /mflow:test, which runs the whole suite once on main for every change waiting in docs/reviews/pending.md.",
    "When the other tasks are done and the shared checks have passed or were not needed, add a row for the change to docs/reviews/pending.md, and create the file with the table header `| Change | Branch | Applied | Review level | Test | Review | E2E screens |` when it is missing. The row holds the change name, its branch, today's date, the review level from the files the change touched (full for business rules, permissions or data scope, queries, migrations, integrations or startup wiring; skip for documents, styles or label text only; short for anything else) with the reason in a few words, `—` under Test and Review, and the screens it touched, whose E2E tests /mflow:e2e can write or update. Tell the user nothing about tests or review. Do not give /mflow:test, /mflow:review or /mflow:e2e as the next step, in the reply or in STATUS.md; the user runs them later, once for every change in that list.",
    "Run tests in the foreground, one command at a time, each expected to end within about 8 minutes, and split a longer filtered run into parts by class. Never send a test run to the background, because a background run is stopped when the machine runs low on memory and then proves nothing.",
    "Never run E2E tests or the build only they need (Playwright, an E2E build script), and never write or change E2E test files, even when a task's text asks for it. Do the rest of the task, prove it with unit tests and the build, and add `E2E on request (/mflow:e2e <screen>)` to the task. A task whose only work is E2E stays unticked. When the change touched screens, write them under E2E screens in its row of docs/reviews/pending.md, not in the reply.",
    "Then archive the change in this same turn, the way /opsx:archive does (its delta specs merged into openspec/specs, its folder moved to the archive), unless the user said to stop after apply. Commit the change's work and its archive together, in one commit on the branch checked out, without asking (the files this apply and the archive changed, such as code, tests, tasks.md, docs/reviews/pending.md, openspec/ and STATUS.md, added by name and never with `git add -A`; in a linked worktree STATUS.md is left to the main checkout), with a message that names the change. Report the change as applied and archived. Push the branch right after that commit without asking (`git push -u origin HEAD`, never `--force`), as AGENTS.md says for every commit, so the work is kept off this machine before any merge; open no pull request, and when there is no `origin` or the push is refused, say so in one line. When the change has a deploy to decide (a migration or seed for a shared or live database, a running stack to rebuild), hold that push and ask in one line whether to a) push only or b) push and deploy, and a push to a branch that deploys by itself (a workflow or hosting service that deploys on a push to it) is asked before it. When this reply asks about a deploy and about the merge below, number the two questions so the answer reads `1 a, 2 b`. On a `feat/<change>` branch, then ask in one line which way, a) first `/mflow:test` and `/mflow:review feat/<change>` on this branch, merged once the review approves, recommended for business rules, permissions or data scope, queries, migrations, integrations or startup wiring, or b) merge it into main now, tested and reviewed later on main with the other waiting changes; never merge while a test, review or E2E run is going in the main checkout, and on a merge follow AGENTS.md `## Branches and worktrees`; on any other branch merge only on the user's word. After a merge into main, push main the same way.",
  ],
  "operations.archive.guidance": [
    "A task left unticked on purpose (a gate task, which /mflow:test ticks, or an E2E-only task, which /mflow:e2e settles) does not stop the archive. Archive, and name it in one line of the reply instead of asking.",
    "After the archive, commit it on the branch checked out without asking (the moved change folder, the specs it updated under openspec/specs and STATUS.md, added by name), with a message that names the change; when /opsx:apply ran the archive in its turn, its one commit holds both. Push it after that commit as /opsx:apply does; merge only on the user's word, asked once in one line.",
  ],
};

const BEGIN = /^\s*#\s*mflow:begin\b/;
const END = /^\s*#\s*mflow:end\b/;
const indentOf = (l) => l.length - l.trimStart().length;
const blank = (l) => !l.trim();
const comment = (l) => l.trimStart().startsWith("#");
const content = (l) => !blank(l) && !comment(l);

/** A YAML plain scalar that reads back as this text, or the text in double quotes. */
export function yamlItem(text) {
  const plain = !/: |:$| #|^[-?:,[\]{}#&*!|>'"%@`]|^\s|\s$/.test(text);
  return plain ? text : JSON.stringify(text);
}

function unquote(text) {
  const t = text.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
    try { return JSON.parse(t); } catch { return t.slice(1, -1); }
  }
  if (t.length >= 2 && t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replaceAll("''", "'");
  return t;
}

function folders(cfg) {
  const clean = (v) => String(v).replace(/\\/g, "/").replace(/\/+$/, "");
  return { hotspots: clean(cfg.hotspotsDir), discuss: clean(cfg.discussDir) };
}

/** The text as mflow compares it: whitespace collapsed, folder names as {hotspots} and {discuss}. */
function normalise(text, dirs) {
  let t = unquote(text).replace(/\s+/g, " ").trim();
  for (const [key, names] of [["hotspots", [dirs.hotspots, "docs/decisions/hotspots"]], ["discuss", [dirs.discuss, "docs/decisions/discuss"]]]) {
    for (const name of [...new Set(names)].sort((a, b) => b.length - a.length)) t = t.split(name).join(`{${key}}`);
  }
  return t;
}

/** Two lines that differ only in the data dictionary's path or in notes in brackets say the same thing. */
function variantKey(text, dirs) {
  return normalise(text, dirs)
    .replace(/(?:[\w.-]+\/)*PrototypeData\/README\.md/g, "{data}")
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/[.\s]+$/, "");
}

const render = (line, dirs) => line.replaceAll("{hotspots}", dirs.hotspots).replaceAll("{discuss}", dirs.discuss);

/** The line of `key:` at this indent between from and to, or -1. */
function findKey(lines, from, to, indent, key) {
  const re = new RegExp(`^ {${indent}}${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:(\\s|$)`);
  for (let i = from; i < to; i++) {
    if (content(lines[i]) && indentOf(lines[i]) < indent) return -1;
    if (re.test(lines[i])) return i;
  }
  return -1;
}

/** Where the block under the key at line k ends (exclusive), and its last line of content. */
function blockOf(lines, k, to) {
  const indent = indentOf(lines[k]);
  let end = to;
  for (let i = k + 1; i < to; i++) if (content(lines[i]) && indentOf(lines[i]) <= indent) { end = i; break; }
  let last = k;
  for (let i = k + 1; i < end; i++) if (!blank(lines[i]) && indentOf(lines[i]) > indent) last = i;
  return { end, last };
}

const valueOf = (line) => line.slice(line.indexOf(":") + 1).replace(/\s+#.*$/, "").trim();

/** Find or create the mapping path; returns the line of the last key, or a problem. */
function ensurePath(lines, keys) {
  let from = 0;
  let to = lines.length;
  let indent = 0;
  let k = -1;
  for (let depth = 0; depth < keys.length; depth++) {
    const key = keys[depth];
    k = findKey(lines, from, to, indent, key);
    if (k < 0) {
      // Create it, with whatever keys below it are still missing, after the parent's last line of content.
      // A new top-level key goes after the last line of content, before a trailing block of comments.
      let at;
      if (depth === 0) {
        at = 0;
        for (let i = lines.length - 1; i >= 0; i--) if (content(lines[i]) || (!blank(lines[i]) && indentOf(lines[i]) > 0)) { at = i + 1; break; }
      } else {
        at = blockOf(lines, from - 1, lines.length).last + 1;
      }
      const made = keys.slice(depth).map((name, j) => `${" ".repeat(indent + 2 * j)}${name}:`);
      if (depth === 0 && at > 0 && !blank(lines[at - 1])) made.unshift("");
      lines.splice(at, 0, ...made);
      return { line: at + made.length - 1 };
    }
    const value = valueOf(lines[k]);
    if (depth < keys.length - 1 && value) return { problem: `${keys.slice(0, depth + 1).join(".")} has a value on its own line (${value}), not keys below it` };
    const block = blockOf(lines, k, to);
    from = k + 1;
    to = block.end;
    const child = lines.slice(from, to).find(content);
    indent = child ? indentOf(child) : indent + 2;
  }
  return { line: k };
}

/** Merge one managed list. */
function mergeList(lines, key, dirs, report) {
  const keys = key.split(".");
  const found = ensurePath(lines, keys);
  if (found.problem) return report.problems.push(found.problem);
  const k = found.line;
  const value = valueOf(lines[k]);
  if (value && value !== "[]") return report.problems.push(`${key} is not a list (${value}); merge mflow's lines by hand`);
  if (value === "[]") lines[k] = lines[k].replace(/:\s*\[\]/, ":");
  const after = lines.slice(k + 1).find(content);
  if (after && indentOf(after) === indentOf(lines[k]) && after.trimStart().startsWith("-")) return report.problems.push(`${key} has its items at the key's own indent; merge mflow's lines by hand`);
  const { end } = blockOf(lines, k, lines.length);
  const first = lines.slice(k + 1, end).find(content);
  if (first && !first.trimStart().startsWith("- ") && first.trim() !== "-") return report.problems.push(`${key} is not a list; merge mflow's lines by hand`);
  const pad = " ".repeat(first ? indentOf(first) : indentOf(lines[k]) + 2);
  const itemIndent = pad.length;

  // Elements of the list in order: marker comments and items with their line ranges.
  const elements = [];
  for (let i = k + 1; i < end; ) {
    const line = lines[i];
    if (comment(line) && (BEGIN.test(line) || END.test(line))) { elements.push({ kind: BEGIN.test(line) ? "begin" : "end", from: i, to: i + 1 }); i++; continue; }
    if (content(line) && indentOf(line) === itemIndent && line.trimStart().startsWith("-")) {
      let j = i + 1;
      while (j < end) {
        if (blank(lines[j])) {
          const next = lines.slice(j, end).find((l) => !blank(l));
          if (next !== undefined && indentOf(next) > itemIndent && !BEGIN.test(next) && !END.test(next)) { j++; continue; }
          break;
        }
        if (indentOf(lines[j]) > itemIndent && !BEGIN.test(lines[j]) && !END.test(lines[j])) { j++; continue; }
        break;
      }
      const text = [line.trimStart().replace(/^-\s?/, ""), ...lines.slice(i + 1, j).map((l) => l.trim())].join(" ").trim();
      elements.push({ kind: "item", from: i, to: j, text });
      i = j;
      continue;
    }
    i++;
  }

  const known = new Set(LINES[key].map((l) => normalise(l, dirs)));
  const remove = [];
  let open = null;
  for (const el of elements) {
    if (el.kind === "begin") open = el;
    else if (el.kind === "end" && open) {
      remove.push(open, el, ...elements.filter((x) => x.kind === "item" && x.from > open.from && x.from < el.from));
      open = null;
    }
  }
  for (const el of elements) {
    if (el.kind !== "item" || remove.includes(el)) continue;
    if (known.has(normalise(el.text, dirs))) remove.push(el);
    else if (!/^["']/.test(el.text) && /: | #/.test(el.text)) report.problems.push(`${key}: YAML reads this item as a mapping or cuts it at a comment, so OpenSpec may ignore the whole file; put it in double quotes: ${el.text.slice(0, 90)}`);
  }
  if (open) report.problems.push(`${key}: "# mflow:begin" without "# mflow:end"; only mflow's known lines were replaced`);

  const removedText = remove.filter((el) => el.kind === "item").map((el) => unquote(el.text));
  const own = elements.filter((el) => el.kind === "item" && !remove.includes(el)).map((el) => variantKey(el.text, dirs));
  const fresh = LINES[key].filter((l) => !own.includes(variantKey(l, dirs))).map((l) => render(l, dirs));
  const block = fresh.length ? [`${pad}# mflow:begin ${VERSION}`, ...fresh.map((l) => `${pad}- ${yamlItem(l)}`), `${pad}# mflow:end`] : [];
  const drop = new Set(remove.flatMap((el) => Array.from({ length: el.to - el.from }, (_, n) => el.from + n)));
  const at = remove.length ? Math.min(...remove.map((el) => el.from)) : k + 1;
  const out = [];
  for (let i = 0; i <= lines.length; i++) {
    if (i === at) out.push(...block);
    if (i < lines.length && !drop.has(i)) out.push(lines[i]);
  }
  lines.splice(0, lines.length, ...out);
  note(report, removedText, fresh, dirs);
}

/** Merge the context block: mflow's lines first, the project's own kept. */
function mergeContext(lines, dirs, report) {
  let fresh = LINES.context.map((l) => render(l, dirs));
  const k = findKey(lines, 0, lines.length, 0, "context");
  if (k < 0) {
    const schema = findKey(lines, 0, lines.length, 0, "schema");
    const at = schema >= 0 ? blockOf(lines, schema, lines.length).last + 1 : 0;
    lines.splice(at, 0, ...(at > 0 ? [""] : []), "context: |", ...fresh.map((l) => `  ${l}`));
    return note(report, [], fresh, dirs);
  }
  const value = valueOf(lines[k]);
  if (value && !/^[|]/.test(value)) return report.problems.push(`context is written as ${/^>/.test(value) ? "a folded block (>)" : "one line"}, not a literal block (|); add mflow's context lines by hand`);
  if (!value) lines[k] = lines[k].replace(/context:\s*/, "context: |");
  const { end } = blockOf(lines, k, lines.length);
  const firstLine = lines.slice(k + 1, end).find((l) => !blank(l) && indentOf(l) > 0);
  const pad = " ".repeat(firstLine ? indentOf(firstLine) : 2);
  const known = new Set(LINES.context.map((l) => normalise(l, dirs)));
  const own = lines.slice(k + 1, end).filter((l) => !blank(l) && indentOf(l) > 0 && !known.has(normalise(l, dirs))).map((l) => variantKey(l, dirs));
  fresh = LINES.context.filter((l) => !own.includes(variantKey(l, dirs))).map((l) => render(l, dirs));
  const removed = [];
  let at = -1;
  const out = [];
  for (let i = k + 1; i < end; i++) {
    if (!blank(lines[i]) && indentOf(lines[i]) > 0 && known.has(normalise(lines[i], dirs))) {
      removed.push(lines[i].trim());
      if (at < 0) at = out.length;
      continue;
    }
    out.push(lines[i]);
  }
  out.splice(at < 0 ? 0 : at, 0, ...fresh.map((l) => pad + l));
  lines.splice(k + 1, end - (k + 1), ...out);
  note(report, removed, fresh, dirs);
}

function note(report, removed, fresh, dirs) {
  const had = new Set(removed.map((l) => normalise(l, dirs)));
  const now = new Set(fresh.map((l) => normalise(l, dirs)));
  report.removed.push(...removed.filter((l) => !now.has(normalise(l, dirs))));
  report.added.push(...fresh.filter((l) => !had.has(normalise(l, dirs))));
}

/** What the merge would make of the project's config.yaml; writes nothing. */
export function plan(root) {
  const dirs = folders(loadConfig(root));
  if (!fs.existsSync(path.join(root, "openspec"))) throw new Error("OpenSpec is not initialised here (openspec/ is missing); run openspec init first");
  const name = !fs.existsSync(path.join(root, "openspec", "config.yaml")) && fs.existsSync(path.join(root, "openspec", "config.yml")) ? "config.yml" : "config.yaml";
  const file = `openspec/${name}`;
  if (!realInside(root, file)) throw new Error(`${file} leads outside the project through a link`);
  const original = readText(path.join(root, file));
  const eol = original?.includes("\r\n") ? "\r\n" : "\n";
  const lines = original === null ? ["schema: spec-driven"] : original.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
  const report = { file, created: original === null, removed: [], added: [], problems: [] };
  mergeContext(lines, dirs, report);
  for (const key of ["rules.proposal", "rules.specs", "rules.tasks", "operations.apply.guidance", "operations.archive.guidance"]) mergeList(lines, key, dirs, report);
  let text = lines.join(eol) + eol;
  // The version on a marker says which mflow last changed the lines; the same lines from a later one keep it.
  const unversioned = (t) => t.replace(/# mflow:begin \S+/g, "# mflow:begin");
  if (original !== null && unversioned(text) === unversioned(original)) text = original;
  return { ...report, changed: text !== original, original, text };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--root");
  const start = i >= 0 && args[i + 1] ? path.resolve(args[i + 1]) : process.env.CLAUDE_PROJECT_DIR || process.cwd();
  try {
    const root = findRoot(start);
    if (!root) throw new Error("no .mflow/config.json here or above; run /mflow:init first");
    const p = plan(root);
    const dryRun = args.includes("--dry-run");
    if (p.changed && !dryRun) writeFileAtomic(path.join(root, p.file), p.text);
    const { original, text, ...result } = p;
    process.stdout.write(JSON.stringify({ ...result, written: p.changed && !dryRun }, null, 2) + "\n");
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exit(1);
  }
}
