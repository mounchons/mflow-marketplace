# Deploy

How this system reaches its servers. `/mflow:deploy [dev | uat | pro]` follows this file as written, in any tool; change the way of deploying here, and the next deploy follows it.

A server is named by its ssh alias (a `Host` in `~/.ssh/config` of the machine that deploys). No address, user name, key or password is written in this file.

## Environments

| Environment | For | Server (ssh alias) | Folder on the server | Deploys | Address | Check |
|---|---|---|---|---|---|---|
| dev | the team tries the day's work | `hostinger` | `/opt/<project>-dev` | `main` as pushed | TODO | TODO: the health address, e.g. `curl -fsS http://localhost:<port>/health` on the server |
| uat | the customer tests | - | `/opt/<project>-uat` | `main` as pushed | TODO | TODO |
| pro | real use | - | `/opt/<project>-pro` | the commit uat runs | TODO | TODO |

`-` in Server: no server yet. `/mflow:deploy <env>` asks which one, then teaches its setup and writes it here.

Two environments on one server use their own folder, their own compose project name and their own ports.

## Method

<!-- The exact commands, in order. <alias>, <folder> and <env> come from the row above; <commit> is the commit going out. -->

1. Pack the commit: `git archive --format=tar.gz -o .git/mflow/deploy-<env>.tar.gz <commit>`
2. Copy it: `scp .git/mflow/deploy-<env>.tar.gz <alias>:<folder>/release.tar.gz`
3. Unpack and start: `ssh <alias> "cd <folder> && tar -xzf release.tar.gz && rm release.tar.gz && docker compose -p <project>-<env> -f deploy/compose.yml --env-file deploy/.env up -d --build"`
4. Record it: `ssh <alias> "printf '%s\n' '<commit> <ref> <UTC time>' > <folder>/DEPLOYED"`

A file removed from the repository stays in the folder on the server until someone removes it there; the images are built from what the Dockerfiles copy, so it does not reach the running system.

Database migrations: TODO (how they run: at start by the app, or a command before step 3).

## Environment files

The values live on the server only, in `<folder>/deploy/.env`, made once from `deploy/.env.example`. A deploy never overwrites, prints or copies that file.

| Variable | What it is | Differs per environment |
|---|---|---|
| TODO | | |

## Going back

Deploy the commit that ran before: `/mflow:deploy <env> --ref <old commit>`. The commit running now is in `<folder>/DEPLOYED` on the server. A migration that already ran is not undone by this: TODO (how this project goes back on its data).

## Servers

<!-- One line per server, added when it is set up: alias, date, what was installed, which environments it holds. -->

| Server (ssh alias) | Set up | Installed | Holds |
|---|---|---|---|
| `hostinger` | TODO | TODO: Docker and the compose plugin, folders | dev |
