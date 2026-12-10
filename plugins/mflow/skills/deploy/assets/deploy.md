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

Build the images on the machine that deploys, copy the images to the server, start them there. The server builds nothing and holds no source code: only the images, the compose file and its environment file.

<!-- The exact commands, in order. <alias>, <folder> and <env> come from the row above; <commit> is the commit going out and <tag> its short hash. -->

Images built here: TODO (`<project>-api`, `<project>-web`, …; each has `image: <name>:${TAG:-dev}` in `deploy/compose.yml`). Server processor: TODO (`linux/amd64` or `linux/arm64`).

1. Build from the commit: `TAG=<tag> docker compose -f deploy/compose.yml build`
2. Save the images: `docker save -o .git/mflow/deploy-<env>-images.tar <images>:<tag>`
3. Copy the images: `scp .git/mflow/deploy-<env>-images.tar <alias>:<folder>/images.tar`
4. Load them: `ssh <alias> "docker load -i <folder>/images.tar && rm <folder>/images.tar"`
5. Copy the compose file: `scp deploy/compose.yml <alias>:<folder>/compose.yml` (other files the server needs: TODO)
6. Check the environment file before anything starts: every variable name in `deploy/.env.example` is in `<folder>/.env` on the server (names only). Missing file or name: stop, and set it on the server first.
7. Start: `ssh <alias> "cd <folder> && TAG=<tag> docker compose -p <project>-<env> -f compose.yml --env-file .env up -d"`
8. Record it: `ssh <alias> "printf '%s\n' '<commit> <ref> <UTC time>' > <folder>/DEPLOYED"`

Database migrations: TODO (how they run: at start by the app, or a command before step 7).

## Environment files

The values live on the server only, in `<folder>/.env`, made once from `deploy/.env.example`. A deploy never overwrites, prints or copies that file.

| Variable | What it is | Differs per environment |
|---|---|---|
| TODO | | |

## Going back

Deploy the commit that ran before: `/mflow:deploy <env> --ref <old commit>`. Its images are still on the server, so nothing is built or copied again. The commit running now is in `<folder>/DEPLOYED` on the server. Old images are removed only on the user's word. A migration that already ran is not undone by this: TODO (how this project goes back on its data).

## Servers

<!-- One line per server, added when it is set up: alias, date, what was installed, which environments it holds. -->

| Server (ssh alias) | Set up | Installed | Holds |
|---|---|---|---|
| `hostinger` | TODO | TODO: Docker and the compose plugin, folders (no git, no build tools) | dev |
