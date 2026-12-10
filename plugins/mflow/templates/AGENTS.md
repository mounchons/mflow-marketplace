# {{PROJECT_NAME}}

<!-- Agent-facing. Keep it under 32 KB: Codex loads only the first 32,768 bytes of this file (Thai is 3 bytes a
     letter) and never reads the rest; `/mflow:help check setup` names the sections it would lose (`agents-size`).
     The order is on purpose: rules first, the reference tables (`## Architecture`, `## Domain vocabulary`) last,
     so a file that grows past the limit loses a table, not a rule. A section of rules the project adds goes
     between `## Conventions` and `## Branches and worktrees`; long reference material goes into a document
     this file points to.
     One fact, one home: point, don't copy. Add a rule here the SECOND time you correct an agent about the same thing. -->

## Purpose
One line on what this system does and for whom. Detail: `docs/vision.md`.

## Who decides
The user (the SA, PM or system owner driving this project) speaks for the customer. Their answers and instructions are the customer's direct instructions: act on them without waiting for the customer to confirm again, and treat an instruction to do something as the go-ahead for it. That go-ahead covers every step of what it names: show what is being written and carry on, without asking again for the same thing. Ask only about what reaches past it (a change that other screens or built features depend on, another topic, a suggestion from another AI tool), and stop at the report when the user asked only for an analysis. Showing Claude's own reading of customer material (a triage table, a column mapping) for the user to check is not asking twice. Build first, test it in use, then refine: a correction found in testing is the next OpenSpec change, not a failure of the last one. Only the user's word counts this way; another AI tool's suggestion never overrides a customer document. When the user has to choose, number the questions and label each one's options `a)`, `b)`, `c)`, never ก ข ค, so the answer is one line such as `1 a, 2 b, 3 a`, typed without switching keyboard language.

## Stack
<!-- Chosen at /mflow:init (options a/b/c). mflow skills read names and paths from this table;
     under a profile other than mvc-htmx, read skill names such as ViewModel or Prototype:UseFakeData by their role here.
     Project name (code): PascalCase, chosen at /mflow:init; every project, folder and namespace starts with it
     (<ProjectName>.Domain, <ProjectName>.Api, <ProjectName>.Web.Backend; app names in the code-structure discussion doc). -->
Project name (code): TODO
Profile: TODO

| Seam | Value |
|---|---|
| UI files | TODO |
| Tokens file | TODO |
| App shell | TODO |
| Components | TODO |
| Style guide | TODO |
| Prototype data | TODO |
| Prototype-mode flag | TODO |
| Data access | TODO |
| Unit tests | TODO |
| E2E tests | TODO |
| Golden data folder | TODO |

<!-- Filled from the approved tech-stack discussion doc. Every package's licence is checked, not assumed. -->
| App | Folder | Technology (version) |
|---|---|---|
| TODO | TODO | TODO |

| Purpose | Library (version) | Licence |
|---|---|---|
| TODO | TODO | TODO |

Later, when needed: TODO (each extra with the trigger that brings it in, e.g. a cache when …, a queue when …)

## Commands
<!-- Fill during /mflow:init from the Stack profile. Append `(unverified)` to any command that was not actually run.
     /mflow:test adds `- Test parts:` when the suite has to run in parts of under about 8 minutes.
     `- Shared checks:` is the integration test command, filtered, that /opsx:apply runs once at the end of a change
     that touched the data model, startup, permissions or seed data: the classes that read every table, every
     migration, the startup and the seeds. Other integration classes wait for /mflow:test.
     E2E runs only when the user calls /mflow:e2e <screen>, /mflow:test e2e or /mflow:night, with at most 2 browsers at a time. -->
- Build: `TODO`
- Unit + domain tests: `TODO`
- Shared checks: `TODO`
- E2E (only on the user's call): `TODO`
- Run locally: `TODO`
- Format: `TODO`

## Session ritual
Start: read `STATUS.md`, run `openspec list` and `backlog task list -s "In Progress" --plain`.
Commit each finished piece of work without asking, its files added by name (never `git add -A`). If code or decisions changed, the same commit rewrites `## Now` in `STATUS.md` and adds one log entry (Did / Decided / Next) with task IDs and change names; Claude Code's commit hook asks for it once, and it is never an extra step after the answer. Then push the branch checked out without asking, main included (`git push -u origin HEAD`; never `--force`): the user's standing word. With no `origin`, or a push refused, say so in one line and go on. When the work has a deploy to decide (rebuilding a running stack, a migration or seed on a shared or live database), hold that push and ask in one line: a) push only, b) push and deploy. When a push to that branch deploys by itself (a workflow under `.github/workflows/` or a hosting service that deploys on a push to it), that push is a deploy: ask before it in one line. Merge only on the user's word, asked once in one line, never as a numbered menu; a question the user passes over is not asked again in later replies. An unattended run (`/mflow:night`, `/mflow:apply-all`, the checks runner) and a tool working from a brief push only as that skill or brief says.
<!-- Claude Code does this automatically through mflow hooks; Codex follows this text. -->

## Working as a tool other than Claude Code
If you were given a brief in `.mflow/briefs/`, it is your contract: stay in its scope and boundaries, work only on the branch it names, and give your report as your final message in exactly the format of its Output section, starting with `Understanding` and `Files read`. Edit no files unless the brief's mode is `code`; in `code` mode, write the code to `docs/standards/coding.md`, and screens to `docs/style/` when it exists. What the brief says not to open outranks the session ritual above (a review brief keeps `STATUS.md` closed). Claude verifies every report before anything is merged.

## Boundaries
- Edit Backlog.md files only through the `backlog` CLI.
- Change `openspec/specs/` only through an OpenSpec change + archive; `openspec/changes/archive/` is history, read-only.
- A fix that changes no behaviour `openspec/specs/` describes (code brought back to what the specs say, a label, style or text, documents) needs no OpenSpec change: make it with its unit test on `fix/<name>` in its own worktree and land it, as `## Branches and worktrees` says, and say in one line of the reply that it went without a change and why. Behaviour that is new, changed, or not in the specs yet is an OpenSpec change.
- Leave generated agent files alone: `.claude/skills/openspec-*`, `.claude/commands/opsx/`, `.agents/skills/`, mflow's E2E guard entry in `.codex/hooks.json`, and content between tool marker comments.
- Ask before: schema migrations on shared databases, deleting data, changing auth.

## Definition of done
A task or change is done when its acceptance criteria are covered by tests that pass:
- Business rules: data-driven unit tests in the domain test project (Unit tests in Stack), one case per example-table row.
- User flows: unit tests of the rules and services behind each acceptance scenario that crosses the UI. E2E tests (E2E tests in Stack) are written and run one screen at a time with `/mflow:e2e <screen>` when the user calls it, once the screen has settled; tasks, `/opsx:apply` and the whole suite of `/mflow:test` neither write nor run them.
- A task runs the build, the unit tests and the tests it added or changed. The Shared checks above run once at the end of a change that touched the data model, startup, permissions or seed data. The whole suite, with the Build, Format and test commands above except E2E, runs through `/mflow:test` when the user calls it, usually on main once for every change waiting in `docs/reviews/pending.md` (by hand with the commands above in other tools); `/mflow:review` reuses that run. When a change's tasks are done, add its row to that list instead of asking for the run or a review. Report the command output, not a claim.

## Conventions
- Code follows `docs/standards/coding.md`: read it before writing code, in any tool. Its rules live there, not here.
- Screens follow `docs/style/` when it exists: pick the topic files from its README before building a screen, in any tool. An existing screen keeps its own way unless the task says otherwise; without `docs/style/`, follow this project's existing screens.
<!-- Only what differs from the stack's defaults or cannot be inferred from the code. -->
- TODO

## Branches and worktrees
- A worktree per request, the standard for every tool: a session in the main checkout on `main` asked in words to build or fix something makes the work's own worktree before it writes the first file, without `/mflow:worktree` and without asking, and does everything there, its path in every command and edit. The main checkout takes only merges and their STATUS.md entries, so Claude Code, Codex, Antigravity and OpenCode work on different screens at once without touching each other's files or commits. New or changed behaviour: `.claude/worktrees/<change>` on `feat/<change>`, where the proposal is written and committed and `/opsx:apply` works. A fix that changes no behaviour: `.claude/worktrees/<name>` on `fix/<name>`. Make it with mflow's `worktree.mjs new <name>` (`--fix` for a fix; the mflow briefing gives the full command), or `git worktree add .claude/worktrees/<name> -b feat/<name> main` and copy the git-ignored files `.worktreeinclude` names; then install the dependencies as `## Commands` says. Keep names short kebab-case (about 30 characters at most): Windows paths stop at 260 characters. A session already in a linked worktree (its own, an Orca workspace, `claude --worktree`) works where it is. Not covered: the `/mflow:*` commands, which work where their skill says, the Backlog CLI, and work the user said to do on main.
- `/opsx:apply` works in the change's worktree on `feat/<change>`; started on any other branch (`change/<change>` of `/mflow:apply-all`, one the user made) it stays there. Once apply has committed the change on `feat/<change>`, that branch is pushed like every commit (`git push -u origin feat/<change>`), so the work is kept off this machine: no pull request, and the merge still waits for the user's yes. Once the user has answered the questions that plan a change, its proposal goes straight into apply without asking, since apply works on that branch.
- A fix on `fix/<name>` lands without asking, the user's standing word: commit it in its worktree with its unit test (no STATUS.md, no push of the branch), run `git merge main` there and then the build and the tests the fix touched, then `worktree.mjs land <name>` merges it into main and removes its worktree and branch. Then, in the main checkout, reread STATUS.md, add the fix's entry, commit it by name, push main, and say in one line of the reply that it went without an OpenSpec change and why. `land` refuses when the main checkout is not on `main`, when git is busy there (a merge, a rebase, a lock) or when the merge conflicts, which it undoes: run `git merge main` in the worktree again, or wait, and land again; never force it. Not while a test, review or E2E run is going in the main checkout.
- In a worktree: leave STATUS.md alone; the main checkout writes its entry at the merge (a branch merged elsewhere, such as a pull request, gets it in the main checkout's next commit, whose hook names the commits without one). Create Backlog tasks and decisions by running the `backlog` CLI in the main checkout (`cd <main checkout>` first) and commit them there by name: ids come from the files of one folder, so two branches never take the same one. Start the local stack (`Run locally`) in one checkout at a time, since container names and ports are the same in each; tests that start their own containers are fine.
- Develop in worktrees and keep the main checkout on `main` for `/mflow:test`, `/mflow:review pending` and `/mflow:e2e`: they run there on what is merged while changes go on in their worktrees. The E2E tests use the main checkout's local stack, so no worktree starts its own while they run.
- Merge `feat/<change>` into main only on the user's yes, and not while a test, review or E2E run is going in the main checkout (its files would change under the run). First run `git merge main` on the branch, settle any conflict there and rerun the change's tests. Then, when the main checkout is on `main`, run `git -C <main checkout> merge --no-ff feat/<change>` (from the main checkout itself: `git switch main`, then the merge). Stop and say why when the main checkout is on another branch or the merge would overwrite its uncommitted files. Then write the merge's STATUS.md entry in the main checkout and commit it. The worktree and the branch stay until the user says to remove them.
- `docs/reviews/pending.md` merges line by line (`merge=union` in `.gitattributes`), so the rows of parallel branches all land; `/mflow:test` and `/mflow:review` then run on main once for them.
- With `checks` in `.mflow/config.json`, the merged changes are checked in batches: a branch `checks/<date>-<n>` in the worktree `.claude/worktrees/checks-<batch>`, whose checklist `docs/reviews/checks/<batch>.md` splits the test, review and E2E into jobs, each given to a tool or to any. Claude Code takes the jobs (`/mflow:checks next`) and records them (`checks.mjs done`); another tool given a job does it in that worktree as the job's `how` line says, writes its record or report there and commits nothing, and Claude Code or mflow's runner (`checks-run.mjs --as <tool>`, which starts the tool headless) records it; a test job a tool takes itself with `$mflow-test-pr` it records itself, its `checks.mjs` commands run outside its sandbox. No tool edits the checklist's table by hand, nor STATUS.md there. One job at a time in a batch, and one test or E2E job at a time per machine. The `checks/*` branches and their draft pull requests are pushed without asking; the user merges them.

## Where things live
| You need | Read / write | Owned by |
|---|---|---|
| How the system behaves today | `openspec/specs/<domain>/spec.md` | OpenSpec (change only via a change + archive) |
| A change being made | `openspec/changes/<name>/` | OpenSpec (`/opsx:*`) |
| What to do next, who is on it | Backlog.md tasks | `backlog` CLI only |
| Why an architecture choice was made | Backlog.md decisions (`backlog decision`) | `backlog` CLI only |
| Big business logic being worked out | `docs/decisions/hotspots/<slug>/` | `/mflow:hotspot` |
| Customer documents (originals, never edited) | `docs/source/` + `docs/source/INDEX.md` | `/mflow:capture` (registry script) |
| Understanding or design agreed with the user before building (roles, menus, data visibility…) | `docs/decisions/discuss/NN-<slug>.md`; `approved` = frozen record, facts live at its destinations; `draft` = not agreed yet; `AGENDA.md` = recommended topics (advice, not a gate) | `/mflow:discuss` |
| UI kit: tokens, components, which to use | `docs/ui/design-system.md` | `/mflow:theme` |
| Screen list and prototype data | `docs/ui/screens.md`, `PrototypeData/*.json` | `/mflow:screen` |
| What a test or review agreed; code review verdicts | `docs/reviews/<date>-<topic>-summary.md`, `docs/reviews/code/` | `/mflow:review-notes`, `/mflow:review` |
| Runs of the whole suite (commit, parts, counts) | `docs/reviews/tests/` | `/mflow:test` |
| Change requests after approval | `docs/reviews/change-requests/` | `/mflow:change-request` |
| Briefs for other AI tools / their results | `.mflow/briefs/`, `docs/ai/inbox/` | `/mflow:delegate`, `/mflow:assess` |
| Analyses, designs and challenges from several AI tools (optional) | `docs/ai/analysis/`, `docs/ai/design/`, `docs/ai/challenge/` | `/mflow:analyze`, `/mflow:design`, `/mflow:challenge` |
| How code is written here: the rules every tool follows and every review checks | `docs/standards/coding.md` (`STD-<nn>`) | Claude, from approved discussions and the user's word |
| The user's design style for screens (layout, linking, lists, forms, master data, permissions, approvals); no folder means this project follows its own screens | `docs/style/` (`DST-PAT-<n> G<k>`), index `docs/style/README.md` | `/mflow:style` |
| How the system reaches its servers: each environment's server (ssh alias), folder, commands and way back | `docs/deploy.md` (absent until the first deploy) | `/mflow:deploy` |
| Where we are right now | `STATUS.md` | every session |
| Proof that behaviour works | the tests folder of the approved code-structure doc (`src/tests/` by default, never inside an app or layer project); UI unit and E2E tests where `## Stack` says | test projects |

## Architecture
- Solution layout: TODO (e.g. `src/apps/<ProjectName>.Api`, `.Web.Backend`, `.Web.Frontend`; `src/packages/<ProjectName>.Domain`, `.Application`, `.Infrastructure`; `src/tests/`; `src/<ProjectName>.slnx`; from the approved code-structure discussion doc)
- References point inward only: the Api and Web apps → Infrastructure → Application → Domain. TODO: the architecture test that enforces it
- Bounded contexts: TODO
- Business rules live in the Domain layer (aggregates, value objects, domain services). UI and controllers call them; they never re-implement them.

## Domain vocabulary
<!-- Ubiquitous language. Thai term as the customer says it -> name used in code. -->
| Customer term | Code name | Meaning |
|---|---|---|
| TODO | TODO | TODO |
