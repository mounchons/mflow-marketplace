# mflow in Antigravity

This folder is mflow, a workflow plugin written for Claude Code, copied into the project for the Antigravity CLI (`agy`) by `/mflow:init`. The user switches between Claude Code and `agy` on the same project, so do every step the way the skill says, with these translations. Where a skill says "Claude", it means you.

## Commands

- `/mflow:<name>` is this plugin's skill `mflow:<name>`, with the same arguments. Where a skill's text says `$ARGUMENTS`, it means the text the user typed after the command.
- `/opsx:propose`, `/opsx:apply`, `/opsx:archive` and `/opsx:explore` are this plugin's skills of those names, which run the project's OpenSpec skills (`openspec-propose`, `openspec-apply-change`, `openspec-archive-change`, `openspec-explore` in `.agents/skills/`). `openspec instructions apply` hands you the project's apply rules from `openspec/config.yaml` as `operationGuidance`: follow them.
- `/mflow:test`, `/mflow:review`, `/mflow:e2e` and `/mflow:test-pr` run the skills `.agents/skills/mflow-test`, `mflow-review`, `mflow-e2e` and `mflow-test-pr`, which `/mflow:init` writes for Codex, OpenCode and you.
- `/clear` means: tell the user to start a new `agy` session.
- `CLAUDE.md`: the project's file holds the rules mflow wrote for Claude Code, and they are yours too: the mflow briefing at the start of each session ends with them under "The project's CLAUDE.md: your rules too" (or read the file at the repository root). Where a skill or AGENTS.md says "as CLAUDE.md says", follow those rules.
- A request to change what the system does (a new or changed button, column, filter, endpoint, state or rule that the specs describe, or do not describe yet) is an OpenSpec change: `/opsx:propose`, then `/opsx:apply`, which works on its own branch `feat/<change>` in its own worktree, never on main. Only a fix that changes no behaviour the specs describe (the code brought back to the specs, a label, a style, a text) goes on without a change, and it too works in its own worktree, on `fix/<name>`. When you are not sure, look for the behaviour in `openspec/specs/` first.
- In the main checkout, every request the user types gets its own worktree before you write its first file, without being asked: Claude Code may be working in the same folder at the same time. The briefing's `## Worktree per request` gives the commands (`node .agents/plugins/mflow/scripts/worktree.mjs new <name>`, `--fix` for a fix, `land <name>` to merge a fix). Do every edit, build, test and commit in that folder, and say which folder and branch the work is on.

## Paths

- `${CLAUDE_PLUGIN_ROOT}` in the original skills is `.agents/plugins/mflow` here, relative to the repository root (or the worktree's root when you work in a worktree, which holds its own committed copy). Run every `node .agents/plugins/mflow/scripts/…` command from that root.
- Never edit files under `.agents/plugins/mflow/`: `/mflow:init` writes them again from the plugin.

## What Claude Code has that you do without

- **Questions with options**: ask in plain text. Number the questions, label each one's options `a)`, `b)`, `c)`, put the recommended option first with "(แนะนำ)" or "(recommended)", and wait for the answer, which reads like `1 a, 2 b`.
- **Subagents** (the Agent or Task tool, `mflow:dev`, `fork`, `general-purpose`, `Explore`): do that work yourself in this session. `/mflow:subagent` is Claude Code only.
- **Plan mode**: never enter it. design.md and tasks.md are the plan.
- **Hooks**: this plugin runs mflow's hooks for you. At the start of a session you get the "mflow briefing" (STATUS.md, open work, what to do next). Before a command runs, mflow's guards may refuse it: a Playwright run without `--workers`, or a `git commit` before STATUS.md says what was done. Do what the refusal's reason says and run the command again; never get around a guard.
- **Running other tools**: where a skill says Claude runs Codex and `agy` itself (`/mflow:delegate`, `/mflow:discuss <NN> consult`, `/mflow:analyze --to`), run Codex as it says and never start `agy` from inside `agy`: you are the lead. Say in one line that the Antigravity view is yours.
- **Memory**: Claude Code's memory is not here. What carries over between sessions and between the two tools is STATUS.md, the docs and the commits.
- **Background commands**: run tests and builds in the foreground, as the skills say.

## Switching between Claude Code and agy

STATUS.md is the handoff. Before you end a piece of work, write it as AGENTS.md "Session ritual" says (in a linked worktree leave it to the main checkout), and commit your work, so the next session in either tool starts from the same state. Commit and push the way AGENTS.md says for every commit, except while you follow one of the `.agents/skills/mflow-*` skills (`/mflow:test`, `/mflow:review`, `/mflow:e2e`, `/mflow:test-pr`): what it says about committing and pushing wins for that command.

## Upgrading

This copy is mflow at the version in `.agents/plugins/mflow/plugin.json`. Only `/mflow:init` in Claude Code, with a newer mflow installed, writes a newer copy; `/mflow:init` and `/mflow:subagent` run only in Claude Code. Never run `agent-skills.mjs`, `agy-plugin.mjs` or `vendor.mjs` from this copy: they refuse, because its skills are already generated.
