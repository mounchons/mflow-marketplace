---
name: deploy
description: Deploy this project to one of its environments, dev, uat or pro, the way docs/deploy.md of the project says, over ssh. The first run writes docs/deploy.md (each environment's server, folder, what it runs and the exact commands), so every later run and every tool deploys the same way; dev goes to the ssh alias hostinger unless the project says otherwise. A server that is new, not recorded or not reachable from this machine is asked about in one question and then set up step by step (key, ssh config, Docker, folder). It deploys a commit, never the working tree, and pro always asks first.
disable-model-invocation: true
argument-hint: "[dev | uat | pro] [--to <server>] [--ref <commit or tag>]"
---

The user wants the system running on a server: `dev` to try the day's work, `uat` for the customer to test, `pro` for real use. How that is done belongs to the project, not to this command: it is written once in `docs/deploy.md`, committed, and followed as written from then on, by this command in any tool. This command writes that file on the first run, deploys by it afterwards, and teaches the setup of a server the machine cannot reach yet.

Reply in Thai, addressing the user as คุณ. Ask one question at a time, numbered, with options a) b) c) and the recommended one first.

## 1. Read the request

- Environment: the first word, in any letter case: `dev`, `uat`, `pro` (`prod`, `production` mean `pro`). No word: `dev`.
- `--to <server>`: the user names another server for this environment. `<server>` is an ssh alias of this machine (a `Host` in `~/.ssh/config`), or an address the user gives to make one from.
- `--ref <commit or tag>`: what to deploy. Without it: `dev` and `uat` take `main` as pushed (`git rev-parse origin/main` after `git fetch`), and `pro` takes the commit `uat` runs now (step 4 reads it), so what the customer tested is what goes live. `pro` with no `uat` deployed yet: ask which commit, in one question.

Run from the main checkout. Deploy a commit, never the working tree: uncommitted or unpushed work is named in one line and left out, and the user decides whether to commit and push it first.

## 2. The project's deploy document

`docs/deploy.md` is the single place that says how this project is deployed. Read it first.

**It exists:** follow it as written. Where it and this skill disagree, the document wins: it is the project's own record. Go to step 3.

**It does not exist (first run):** write it from [assets/deploy.md](assets/deploy.md), filled from what the project has, then show it and go on in the same turn:

1. What is deployed and how it starts: AGENTS.md `## Stack` and `## Commands`, the compose files in the deploy folder (`deploy/` unless the approved code-structure document says another), the Dockerfiles, an existing workflow or hosting service. A project that already deploys some way (a CI workflow, a hosting service that builds from a branch) keeps its way: record it, and do not add the method below beside it.
2. No way yet, and the project runs with Docker Compose: record the standard method of the template (pack the commit, copy it, `docker compose up -d --build` on the server). Neither: ask one question, how this system should run on a server, with the options the stack allows.
3. The environments table: `dev` on the server `hostinger`, `uat` and `pro` with no server yet (`-`). Folder on the server `/opt/<project>-<env>`, with the project name of `.mflow/config.json` or the repository folder, in lower case.
4. Names only, never values: the document names each environment file and the variables it needs, and says the values live on the server. No address, no user name, no key and no password goes into it: a server is known by its ssh alias, and the address stays in `~/.ssh/config` of each machine.

Commit `docs/deploy.md` by name with a message that says so, as the project's commit rules say.

## 3. The server

The server of the environment is the `Server` cell of its row. Three cases end in the same place, a question and then the setup:

| Case | What to do |
|---|---|
| The row has no server (`-`), as `uat` and `pro` start | Ask: `1. <env> จะ deploy ไปที่ server ไหน?` a) the same server as `dev`, in its own folder and ports (recommended for `uat` while there is one server) b) another server: give its address and user c) not now |
| The user names another one (`--to`, or in words: "เปลี่ยน server", "ย้ายไป …") | Ask once whether the change is for this run only or the environment's server from now on (recommended: from now on); only the second changes the row |
| The recorded alias does not work here: `ssh -o BatchMode=yes -o ConnectTimeout=10 <alias> "echo ok"` does not print `ok` | Say which line failed, then ask: a) set this machine up for that server now (recommended) b) use another server c) stop |

Judge the alias by that command's result, not by `ssh -G`, which prints an alias back even when no `Host` defines it.

Setting a server up, on this machine and on the server, is [references/server-setup.md](references/server-setup.md): follow it step by step, saying before each step what it does and why, so the user can do it alone the next time. Then write the new alias into the row, add the server to `## Servers` of the document with the date and what was installed, and commit the document.

A server the row names and the check reaches: go on without asking.

## 4. What runs there now

`ssh <alias> "cat <folder>/DEPLOYED 2>/dev/null"`: the commit, the ref and the time of the last deploy, which step 5 writes. Nothing there: the first deploy to this folder.

Then say in one line what will happen: environment, server alias, folder, the commit going out (short hash and subject) and the commit running now, with how many commits lie between (`git log --oneline <old>..<new>`, at most 10 lines).

- `dev`: go on without asking. The typed command is the yes.
- `uat`: go on without asking, unless the commits between hold a database migration: then name it and ask a) deploy b) stop.
- `pro`: always ask, in one line that names the server, the commit and the migrations between: a) deploy b) stop. A migration going to `pro` also asks whether the database was backed up, unless the document's method takes the backup itself. No earlier yes covers `pro`, an unattended run included.

## 5. Deploy

Run the commands of `## Method` in `docs/deploy.md`, in order, one command at a time, each in the foreground. The standard method, when the document records it:

1. Pack the commit into a file inside `.git`, so the tree stays clean: `git archive --format=tar.gz -o .git/mflow/deploy-<env>.tar.gz <commit>` (create `.git/mflow/` first).
2. Copy it: `scp .git/mflow/deploy-<env>.tar.gz <alias>:<folder>/release.tar.gz`.
3. Unpack and start: `ssh <alias> "cd <folder> && tar -xzf release.tar.gz && rm release.tar.gz && <the compose command of the document>"`.
4. Record it on the server: `ssh <alias> "printf '%s\n' '<commit> <ref> <UTC time>' > <folder>/DEPLOYED"`.

Rules for every method:

- Send files as files (`scp`), never as a stream piped into `ssh`: PowerShell before 7.4 breaks binary data in a pipe.
- The environment file on the server (`deploy/.env` or the one the document names) is never overwritten, printed or copied back. A variable the new commit needs and the server lacks: name it, and stop before starting the stack; the user sets its value on the server.
- Never `docker compose down -v`, never drop or reset a database, never delete the folder: data outlives a deploy.
- A command that fails: stop there, show its last lines, and do not go on to the next one. A stack left half started is said so, with the command that brings back the commit that ran before (deploy with `--ref <old commit>`).

## 6. Check and tell

1. The check of the document: the containers are up (`docker compose … ps` on the server) and the health address answers, as its row says. Wait up to two minutes for a slow start, then judge.
2. Tell the user in one short message: environment, server alias, commit, the address to open, the check's result, and for a failure the last lines and how to go back.
3. Write the deploy into STATUS.md as the session ritual says (environment, commit, result), in the commit that follows; a deploy changes no other file of the project unless the document itself changed.

What comes next, in one line: after `dev`, `/mflow:deploy uat` when the customer should test; after `uat`, `/mflow:deploy pro` once they accept. Run neither: the user calls each.

Done when: the commit runs on the environment's server and its check passed, or the run stopped with the reason and the way back; `docs/deploy.md` says how it was done; and the user knows what comes next.
