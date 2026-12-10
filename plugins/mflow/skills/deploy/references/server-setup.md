# Setting up a server for deploy

For `/mflow:deploy` when an environment gets a server this machine cannot reach yet: a new server, another server, or a recorded alias that does not answer here (another machine of the team, a fresh install). Do the steps in order. Before each one, tell the user in one or two lines what it does and why, in Thai, and show the command, so they can do it alone the next time. Skip a step whose result is already there, and say that it was.

`<alias>` is the short name the server gets on this machine (`hostinger`, `uat-1`): lower case, no spaces. `<address>` and `<user>` come from the user; a VPS usually starts with `root`. They go into `~/.ssh/config` only, never into the project.

## 1. A key on this machine

Look first: `ls ~/.ssh` (PowerShell: `Get-ChildItem $env:USERPROFILE\.ssh`). A key for this server already there (`id_ed25519_<alias>`): use it, go to step 2.

None: files in `~/.ssh` are outside the project, so ask before writing, naming both files, then:

```
ssh-keygen -t ed25519 -C "<alias>-deploy" -f ~/.ssh/id_ed25519_<alias>
```

PowerShell: `-f "$env:USERPROFILE\.ssh\id_ed25519_<alias>"`.

- It asks for a passphrase. Empty means anyone holding the file reaches the server; a passphrase means typing it at each deploy (or once per session with `ssh-agent`). Ask the user which, a) none (recommended on a machine only they use) b) with a passphrase: then they run the command themselves, since a passphrase is never typed by a tool.
- Never overwrite an existing key file: another name, or stop.
- The private key (`id_ed25519_<alias>`) never leaves the machine, is never shown, and never goes into the repository. Only the `.pub` file is given out.

## 2. The public key on the server

Show the one line of `~/.ssh/id_ed25519_<alias>.pub` and have the user put it on the server, by the way the server allows:

- A hosting panel (Hostinger: hPanel → VPS → Settings → SSH keys → Add SSH key; other providers have the same page under the server's security or access settings): paste the line there.
- A server that still takes a password: `ssh <user>@<address> "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys" < ~/.ssh/id_ed25519_<alias>.pub`, run by the user, who types the password.

Wait for the user to say it is done.

## 3. The alias in `~/.ssh/config`

Append, never rewrite what is there; ask first, since the file is outside the project. An alias already defined with another address: ask before changing it.

```
Host <alias>
    HostName <address>
    User <user>
    IdentityFile ~/.ssh/id_ed25519_<alias>
    IdentitiesOnly yes
```

## 4. Test from this machine

```
ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new <alias> "echo ok; whoami; hostname"
```

`ok` and the user name: the machine reaches the server, and the server's fingerprint is now in `~/.ssh/known_hosts`. `Permission denied`: the public key is not on the server for that user (step 2). `Connection timed out`: the address, or port 22 closed by the provider's firewall. `REMOTE HOST IDENTIFICATION HAS CHANGED`: stop and tell the user; never remove the old line without their word.

## 5. The server itself

Read before changing anything: `ssh <alias> "docker --version; docker compose version; uname -m; df -h /; free -m"`.

The server only runs images built on the machine that deploys: it needs Docker and the compose plugin, and no git, no source code and no build tools.

- Docker or the compose plugin missing: tell the user, and ask before installing (it changes their server): `ssh <alias> "curl -fsSL https://get.docker.com | sh"`, then check the two versions again.
- The folder of each environment this server holds: `ssh <alias> "mkdir -p /opt/<project>-<env>"`.
- The environment file is made by the deploy itself before anything starts (`deploy/.env.example` copied to `<folder>/.env` when the server has none).
- The processor (`uname -m`: `x86_64` or `aarch64`) goes into the document: a machine of another processor builds the images for the server's. The user sets the values on the server themselves (`ssh <alias>`, then an editor). Tell them now which variables have no default; never ask for a secret's value in the chat, and never write one from here.
- The ports the system answers on (80 and 443 for a web behind a proxy) are opened in the provider's firewall by the user. Say which ports the compose file publishes.
- Disk under 5 GB free or memory under 1 GB: say so before the first deploy; each deploy adds the images of one more commit.

## 6. Record it in the project

In `docs/deploy.md`: the alias in the environment's row, and one line in `## Servers` (alias, today's date, what was installed, which environments it holds). Names only: no address, user name or key. Commit the file by name.

Another machine of the team repeats steps 1 to 4 with its own key; the server and the project need nothing new.
