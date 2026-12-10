// 0.79.0, the user's request (2026-12-10): /mflow:deploy [dev | uat | pro]. dev goes to the ssh alias `hostinger` by
// default, the way of deploying is written into the project (docs/deploy.md), and a changed, missing or unreachable
// server is asked about and then set up step by step. A skill only: no script, no setting. Synthetic projects only;
// nothing here opens a connection.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";
import { project, run, SCRIPTS } from "./helpers.mjs";

let p;
afterEach(() => p?.cleanup());
const PLUGIN = path.join(SCRIPTS, "..");
const REPO = path.join(PLUGIN, "..", "..");
const read = (rel) => fs.readFileSync(path.join(PLUGIN, rel), "utf8").replace(/\r\n/g, "\n");
const repo = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8").replace(/\r\n/g, "\n");
const skill = read("skills/deploy/SKILL.md");
const template = read("skills/deploy/assets/deploy.md");
const setup = read("skills/deploy/references/server-setup.md");

test("the command takes dev, uat or pro, dev when nothing is named, and is typed by the user only", () => {
  assert.match(skill, /^---\nname: deploy\n/);
  assert.match(skill, /^disable-model-invocation: true$/m);
  assert.match(skill, /^argument-hint: "\[dev \| uat \| pro\] \[--to <server>\] \[--ref <commit or tag>\]"$/m);
  assert.match(skill, /`dev`, `uat`, `pro` \(`prod`, `production` mean `pro`\)\. No word: `dev`\./);
  assert.match(skill, /in any letter case/);
  assert.match(skill, /A deploy starts only on the user's word: they typed this command, or answered `b\) push and deploy` to the push question/);
  assert.match(skill, /It is never the step the work leads to: a finished change, a merge, a passing test or an unattended run does not start one, for any environment/);
});

test("the way of deploying is written into the project once, and the project's document wins", () => {
  assert.match(skill, /`docs\/deploy\.md` is the single place that says how this project is deployed/);
  assert.match(skill, /\*\*It exists:\*\* follow it as written\. Where it and this skill disagree, the document wins/);
  assert.match(skill, /\*\*It does not exist \(first run\):\*\* write it from \[assets\/deploy\.md\]\(assets\/deploy\.md\)/);
  assert.match(skill, /A project that already deploys some way .* keeps its way: record it/);
  assert.match(skill, /Commit `docs\/deploy\.md` by name/);
  for (const h of ["## Environments", "## Method", "## Environment files", "## Going back", "## Servers"]) {
    assert.ok(template.includes(`\n${h}\n`), `${h} in the template`);
  }
});

test("dev starts on the server hostinger; uat and pro start with no server", () => {
  assert.match(skill, /`dev` on the server `hostinger`, `uat` and `pro` with no server yet \(`-`\)/);
  const row = (env) => template.split("\n").find((l) => l.startsWith(`| ${env} |`)).split("|").map((c) => c.trim());
  assert.equal(row("dev")[3], "`hostinger`");
  assert.equal(row("uat")[3], "-");
  assert.equal(row("pro")[3], "-");
  assert.equal(row("dev")[4], "`/opt/<project>-dev`");
  assert.equal(row("pro")[5], "the commit uat runs");
});

test("a server that is missing, changed or unreachable is asked about in one question, then set up step by step", () => {
  assert.match(skill, /\| The row has no server \(`-`\), as `uat` and `pro` start \| Ask: /);
  assert.match(skill, /\| The user names another one \(`--to`, or in words: "เปลี่ยน server", "ย้ายไป …"\) \| Ask once/);
  assert.match(skill, /\| The recorded alias does not work here: `ssh -o BatchMode=yes -o ConnectTimeout=10 <alias> "echo ok"` does not print `ok` \|/);
  assert.match(skill, /not by `ssh -G`, which prints an alias back even when no `Host` defines it/);
  assert.match(skill, /\[references\/server-setup\.md\]\(references\/server-setup\.md\): follow it step by step, saying before each step what it does and why/);
  assert.match(skill, /A server the row names and the check reaches: go on without asking/);
  const steps = [...setup.matchAll(/^## (\d)\. (.+)$/gm)].map((m) => m[2]);
  assert.deepEqual(steps, [
    "A key on this machine",
    "The public key on the server",
    "The alias in `~/.ssh/config`",
    "Test from this machine",
    "The server itself",
    "Record it in the project",
  ]);
  assert.match(setup, /files in `~\/\.ssh` are outside the project, so ask before writing/);
  assert.match(setup, /Never overwrite an existing key file/);
  assert.match(setup, /Append, never rewrite what is there; ask first/);
  assert.match(setup, /ask before installing \(it changes their server\)/);
  assert.match(setup, /a passphrase is never typed by a tool/);
});

test("a commit is deployed, never the working tree, and pro always asks first", () => {
  assert.match(skill, /Deploy a commit, never the working tree/);
  assert.match(skill, /`dev` and `uat` take `main` as pushed/);
  assert.match(skill, /`pro` takes the commit `uat` runs now, read from `DEPLOYED` in `uat`'s folder on `uat`'s server/);
  assert.match(skill, /- `dev`: go on without asking\. The typed command is the yes\./);
  assert.match(skill, /- `pro`: always ask, in one line that names the server, the commit and the migrations between/);
  assert.match(skill, /No earlier yes covers `pro`, an unattended run included/);
});

test("the standard method builds the images here and copies them: the server builds nothing and holds no source", () => {
  assert.match(skill, /build the images on this machine, copy the images to the server, and start them there\. The server builds nothing and holds no source code/);
  assert.match(skill, /has an `image:` in the compose file whose tag is `\$\{TAG\}`/);
  assert.match(skill, /Build in this checkout only when `HEAD` is the commit and `git status --porcelain` is empty; otherwise in a worktree of the commit/);
  assert.match(skill, /A server of another processor than this machine/);
  assert.match(template, /The server builds nothing and holds no source code: only the images, the compose file and its environment file/);
  const marks = ["docker compose -f deploy/compose.yml build", "docker save -o .git/mflow/deploy-<env>-images.tar", "scp .git/mflow/deploy-<env>-images.tar <alias>:<folder>/images.tar", "docker load -i <folder>/images.tar", "scp deploy/compose.yml <alias>:<folder>/compose.yml", "names only", "--env-file .env up -d\"", "<folder>/DEPLOYED\""];
  for (const [name, text] of [["SKILL.md", skill], ["assets/deploy.md", template]]) {
    const method = text.slice(text.indexOf(name === "SKILL.md" ? "## 5. Deploy" : "## Method"));
    const at = marks.map((m) => method.indexOf(m));
    assert.ok(at.every((i) => i > 0), name + ": build, save, copy, load, compose file, environment file, start, record: " + at.join(","));
    assert.deepEqual(at, [...at].sort((a, b) => a - b), name + ": in that order");
    assert.doesNotMatch(method, /up -d --build/, name + ": the server never builds");
    assert.doesNotMatch(method, /git archive|git clone|git pull/, name + ": no source goes to the server");
  }
  assert.match(skill, /The images of earlier commits stay on the server, so going back is step 7 with the old tag\. They are removed only on the user's word/);
  assert.match(setup, /it needs Docker and the compose plugin, and no git, no source code and no build tools/);
});

test("a first deploy prepares the server even when the alias answers, and nothing starts before the environment file is checked", () => {
  assert.match(skill, /Nothing there: the first deploy to this folder\. Before it, do step 5 of \[references\/server-setup\.md\]\(references\/server-setup\.md\) \("The server itself"\) even though the alias answers/);
  assert.match(setup, /^## 5\. The server itself$/m);
  assert.match(skill, /No file on the server yet \(the first deploy\): `scp deploy\/\.env\.example <alias>:<folder>\/\.env`, name the variables that need a value, and stop until the user says they are set/);
  assert.match(skill, /a value is never asked for in the chat/);
});

test("a deploy keeps the server's data and secrets, and sends files as files", () => {
  assert.match(skill, /Send files as files \(`scp`\), never as a stream piped into `ssh`: PowerShell before 7\.4 breaks binary data in a pipe/);
  assert.match(skill, /is never overwritten, printed or copied back/);
  assert.match(skill, /Never `docker compose down -v`, never drop or reset a database, never delete the folder/);
  assert.match(skill, /A command that fails: stop there/);
  assert.doesNotMatch(template, /\| ssh/, "the method never pipes into ssh");
});

test("no address, key or secret ships with the command: a server is known by its ssh alias", () => {
  assert.match(skill, /No address, no user name, no key and no password goes into it/);
  assert.match(template, /No address, user name, key or password is written in this file/);
  for (const [name, text] of [["SKILL.md", skill], ["assets/deploy.md", template], ["references/server-setup.md", setup]]) {
    assert.doesNotMatch(text, /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/, `${name}: an IP address`);
    assert.doesNotMatch(text, /ssh-(ed25519|rsa) AAAA/, `${name}: a public key`);
    assert.ok(!text.includes("${CLAUDE_PLUGIN_ROOT}"), `${name}: reads its own files by relative link`);
  }
});

test("the command is where a reader looks for it: README, help, the manual, the requirement and a new project's AGENTS.md", () => {
  assert.match(read("README.md"), /\| ขึ้น server \| `\/mflow:deploy \[dev \\\| uat \\\| pro\] \[--to <server>\] \[--ref <commit หรือ tag>\]` \| \(0\.79\)/);
  assert.match(read("skills/help/SKILL.md"), /\| Put the system on a server: .* \| `\/mflow:deploy \[dev \\\| uat \\\| pro\]/);
  const manual = repo("docs/manual.md");
  assert.match(manual, /\*\*นำระบบขึ้น server: `\/mflow:deploy \[dev \| uat \| pro\]/);
  assert.match(manual, /\| `\/mflow:deploy` \(0\.79\.0\) \| ยังไม่เคยใช้กับโปรเจกต์จริง/);
  const req = repo("docs/requirement.md");
  assert.match(req, /^\| FR-339 \| deploy ตาม environment ด้วย `\/mflow:deploy/m);
  assert.match(req, /^\| `\/mflow:deploy \[dev \\\| uat \\\| pro\]/m);

  p = project();
  fs.rmSync(p.file(".mflow/config.json"));
  const r = run(p, "scaffold.mjs", ["--root", p.root, "--name", "demo"]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(p.read("AGENTS.md"), /\| How the system reaches its servers: .* \| `docs\/deploy\.md` \(absent until the first deploy\) \| `\/mflow:deploy` \|/);
  assert.ok(!p.exists("docs/deploy.md"), "init writes no deploy document: the first deploy does");
});

test("Antigravity gets the command with its template and its setup guide", () => {
  p = project();
  const r = run(p, "agy-plugin.mjs", ["write"]);
  assert.equal(r.status, 0, r.stderr);
  const dir = ".agents/plugins/mflow/skills/deploy";
  assert.match(p.read(`${dir}/SKILL.md`), /^---\nname: mflow:deploy\n/);
  assert.ok(p.exists(`${dir}/assets/deploy.md`), "the template");
  assert.ok(p.exists(`${dir}/references/server-setup.md`), "the setup guide");
});
