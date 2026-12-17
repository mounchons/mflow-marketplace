---
name: test
description: Run the whole test suite (without E2E) and the project's checks when the user calls it, usually on main once for every change waiting in docs/reviews/pending.md, in foreground parts, and record the result against the commit; `since` proves a later commit from that record with only the tests its changes need, so /mflow:review does not run everything again; checks the waiting changes against the user's own test cases (Tamra space test-cases, copied to docs/test-cases/) and lists the ones with no test; `e2e` runs the E2E tests only when named.
disable-model-invocation: true
argument-hint: "[since | unit | e2e | <part> | <test filter>] [--change <name>]"
---

The whole suite runs when the user has the time and the machine for it, usually on `main` once for every change waiting in `docs/reviews/pending.md`: `/opsx:apply` adds a change there when its tasks are done and does not ask for this run, so one run proves every change merged since the last one. `/opsx:apply` runs only the build, the unit tests and the tests each task added or changed, plus the `- Shared checks:` of AGENTS.md once when the change touched the data model, startup, permissions or seed data, so this run is the first time every other integration class runs for the change. It covers everything apply left out: every test command in `## Commands` except E2E. A later commit, such as a fix after review, is proven with `since`: the whole-suite record of an earlier commit plus the tests its changes need. `/mflow:review` reuses these records. This command is the gate that a change's last task used to be. It runs on this machine: mflow sets up no CI pipeline (GitHub Actions or another) until the user asks for one in the project.

E2E tests are not part of the whole suite. They run only when the user names them: `/mflow:test e2e` for all of them, `/mflow:e2e <screen>` to write and run one screen's.

## 1. Plan the run

- Read AGENTS.md `## Commands` and `## Stack`. If `## Stack` is missing or its profile is `TODO`, ask first, as "Asking" in `${CLAUDE_PLUGIN_ROOT}/skills/init/references/stacks.md` describes, and write the section.
- Target: the current branch at `git rev-parse HEAD`. When `git status --porcelain` is not empty, the run is "with uncommitted changes": say in one line that review cannot reuse it, and carry on.
- Changes: run `node "${CLAUDE_PLUGIN_ROOT}/scripts/pending.mjs" status`. When it lists `missing` changes (archived since the list's `Since:` date, or its oldest row, and not in it), add each first with `pending.mjs add <change> --level <full|short|skip> --why "<reason>" --applied <archive date>`, the level from the files of `pending.mjs range <change>` as "Levels" in `/mflow:review` says. The run covers every row whose Test is open and whose work this commit holds (`landed: true`, the target being `HEAD`). `--change <name>` names one change instead. With no list or no such row: the one open change in `openspec list --json` that this branch implements; none is fine.
- Scope: with no argument, the whole suite, in this order:
  1. Build, once, so later steps reuse it (`--no-build` in the .NET profiles). Without errors, and without warnings when AGENTS.md asks for that.
  2. Every test command in `## Commands` except E2E (unit and domain, integration, architecture), part by part.
  3. Format in its check-only form (`dotnet format --verify-no-changes` in the .NET profiles) and lint, when `## Commands` lists them.
  4. `openspec validate <change> --strict` for each open change it covers, and `openspec validate --specs --strict` when it covers archived ones.

  `since` runs what "Since the last whole run" below decides. Any other argument runs only that: `unit`, `e2e`, a part name from `Test parts:`, or a test filter. Its record names it as the scope, and review never counts it as the whole suite.
- Parts: use the `- Test parts:` line under `## Commands` when there is one; an E2E part on it stays out of the whole suite. Otherwise one test project per part, and a project that takes longer than about 8 minutes is split by namespace or class filter. When the parts differ from one per project, write them as `- Test parts: <name>: <command>; …` under `## Commands`, so the next run does not have to find them again.
- Every test once: when parts split one test project by filter, the parts must add up to the whole project, or a new class that matches no part is never run. Before the run, count the project's tests (`dotnet test <project> --no-build --list-tests` in the .NET profiles) and, after it, compare that count with the passed, failed and skipped counts of its parts added together. A shortfall means some class matches no part: find it (`--list-tests` with each part's filter), run it as an extra part in this run, name it in the record, and add it to the part of its name in `- Test parts:`. More than the count means a part overlaps another; say so in the record.

Tell the user in one line what will run and how long the newest record in `docs/reviews/tests/` took. Then run it: the user's call is the go-ahead.

In the same message, tell the user how to keep working while it runs. This session is busy until the run ends, so open a second Claude Code session in the same project folder (a new terminal, then `claude`) for work that only writes documents: `/mflow:discuss`, `/mflow:capture`, `/mflow:hotspot`, `/mflow:review-notes`, `/opsx:explore` or `/opsx:propose`. Leave `/opsx:apply`, `/mflow:screen`, `/mflow:e2e`, `/mflow:theme` and `/mflow:golden` until the run ends: they change and build code in this checkout, which breaks the run or what it proves. The record keeps the commit taken when the run started, so documents committed meanwhile need nothing more (see `since`).

## Since the last whole run

A commit made after a whole-suite run is proven without running everything again:

1. **Base:** the newest record in `docs/reviews/tests/` with `Scope: whole suite` and no "with uncommitted changes" whose commit is an ancestor of the target (`git merge-base --is-ancestor <base> HEAD`). Its result may be pass or fail. No base: run the whole suite.
2. **What changed:** `git diff --name-only <base>..HEAD`, plus the uncommitted files when there are any.
   - Documents only (Markdown, `openspec/`, `backlog/`, `docs/`, `STATUS.md`): nothing to run.
   - Migrations, startup or dependency wiring (`Program.cs` in the .NET profiles), build or package files (project files, `Directory.*.props`, `package.json`, lock files) or shared test infrastructure (fixtures, factories, test helpers): the whole suite, because their effect is not local.
   - Otherwise: the build; every part or test that failed in the base; the changed test files except E2E ones, which wait for `/mflow:e2e`; the test classes that cover the changed code (filtered); format, lint and validate as in the whole suite.
3. **Record** it as below with `Scope: since <base short commit>` and `Base: <base record path>`. A passing `since` record on a clean tree counts as the whole suite at its commit.

## 2. Run

- In the foreground, one part at a time, each within the shell's time limit. A whole suite in the background, or parts in parallel, can run the machine out of memory and be stopped halfway.
- E2E, when the argument names it: the build the E2E command needs, then one E2E project at a time with at most 2 browsers at a time (`--workers=2` for Playwright Test; `e2eMaxWorkers` in `.mflow/config.json` raises the cap, and mflow's hook refuses a Playwright run above it or without `--workers`). Playwright's default is half the CPU threads, 10 on a 20-thread laptop; that many browsers at once has crashed a laptop's graphics driver and restarted the machine.
- Carry on after a failing part, so one run shows every failure. Stop only when the build fails.
- For each part keep the command, the passed / failed / skipped counts, the duration and, for each failure, the test name and the first line of its message.

Done when: every step of the scope has a result.

## The user's test cases

After the run, for the whole suite and `since` (not for a part, a filter or `e2e`): check each change the run covers against the user's test cases, as [references/test-cases.md](references/test-cases.md) says: refresh the project's copy, pick the topics and the cases that apply to the change, and look for the test of each. This reads tests and code; it writes no test and changes no result. A change whose cases an earlier record lists already, with no code changed since, is not checked again: name that record. With no change to cover, skip it.

Done when: every covered change has its applied cases counted and its missing ones listed, or the record says why not (no Tamra and no copy).

## 3. Record

Write `docs/reviews/tests/<date>-<short commit>.md`, with `-2`, `-3` for another run the same day at the same commit:

```
Tested: <branch> at <full commit>[ with uncommitted changes]
By: claude | codex | opencode
Scope: whole suite | since <base short commit> | <what the argument named>
Base: <base record path, for since>
Changes: <the changes this run covers, comma-separated, or none>
Result: pass | fail
Duration: <total>

| Part | Command | Result | Duration |
|---|---|---|---|

## Failures
<test name: first line of its message>, or none

## Cases to check
<topics, counts and the missing cases, as references/test-cases.md shows; or why they were not checked>
```

For `since`, add the changed files that decided the scope, in one line.

`Result: pass` needs every step of the scope to pass: tests without failures, the build without errors, format and lint without changes, validate without errors.

When the scope was the whole suite or `since`, the result is pass and there were no uncommitted changes, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/pending.mjs" tick-test <record path>`: it fills Test for every open row whose work the tested commit holds (an archive committed after it counts, being documents only), and moves a row whose Review is settled, or whose level is skip, to `## Done`. Say which rows it ticked and which it did not hold (`notHeld`, such as a change still on its own branch). When a covered change's `tasks.md` has a gate task (a task whose only work is running the build, the suites or the checks), tick it `- [x]` and add `Done: <record path>` to it. When the gate task also names E2E, add `E2E not run: /mflow:e2e` too, so the tick does not claim a run that did not happen.

**Missing cases** are told to the user after the result, the `ต้องมี` ones by id and what each checks, with one question: a) write the missing unit, integration and web tests now, as a fix of their own b) only the `ต้องมี` ones c) leave them in the record. They hold up neither the tick nor the review. A missing `e2e` case is named with its `/mflow:e2e <screen>`.

**What comes next:** on pass, when rows of `docs/reviews/pending.md` wait for review, `/mflow:review pending`, which reviews them one at a time and reuses this run; otherwise the review the change needs by the files it touched, as "Levels" in `/mflow:review` says: `/mflow:review <branch>`, `/mflow:review <branch> --short`, or no review (merge on the user's yes). On fail, the failing tests by part, each with the row of `docs/reviews/pending.md` whose files it covers when one does; once they are fixed and committed, `/mflow:test since`, which reruns the failed parts and the tests of what the fix changed. Write it into STATUS.md `## Now`. Add one line on why it is next: what it unblocks, or which risk it settles. Then commit what the run wrote (the record, `docs/test-cases/` when it was refreshed, `docs/reviews/pending.md`, a ticked gate task, STATUS.md), added by name, on the branch checked out, without asking, and push it as AGENTS.md says for every commit; merge only on the user's yes.

Done when: the record exists, STATUS.md has the result, what the run wrote is committed, and the user has the next command.
