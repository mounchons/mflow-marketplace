// Packs: the team's settled answers that /mflow:discuss applies (packs.mjs). The shipped packs must pass
// their own check (format, requires, nothing of one customer), and a project's selection must resolve
// what each pack requires and where approved packs are written.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import { LINES } from "../plugins/mflow/scripts/openspec-config.mjs";
import { project, run, SCRIPTS } from "./helpers.mjs";

let p;
let tmp;
afterEach(() => {
  p?.cleanup();
  p = undefined;
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  tmp = undefined;
});

const SHIPPED = path.join(SCRIPTS, "..", "packs");

/** A minimal pack that passes check, with parts replaced through `over`. */
function writePack(dir, name, over = {}) {
  const prefix = over.prefix || name.toUpperCase().replace(/-/g, "");
  const files = {
    "pack.md": `---\nname: ${name}\nversion: 1\ntitle: แพ็กทดสอบ ${name}\nprefix: ${prefix}\nrequires: [${(over.requires || []).join(", ")}]\ntopics: [${(over.topics || [`${name}-topic`]).join(", ")}]\norigin: test\n---\n\n## ครอบคลุม\n\nเรื่องทดสอบ\n\n## คำของโปรเจกต์\n\n- \`{portal}\` พอร์ทัล\n`,
    "decisions.md": over.decisions ?? `### ${prefix}-D01: คำถามทดสอบ\n- **คำตอบ:** ก\n- **เหตุผล:** ข\n- **ถ้าผิด:** แก้ทีหลังได้ — แก้ใน change ถัดไป\n- **ถามเมื่อ:** ไม่ถาม\n`,
    "params.md": `| ค่า | key | เริ่มต้น | ช่วง | หมายเหตุ |\n|---|---|---|---|---|\n| ครั้ง | ${name}.tries | 5 | 1–10 | |\n`,
    "requirements.md": over.requirements ?? `### Requirement: Try\nThe {portal} SHALL allow {${name}.tries} tries (${prefix}-D01).\n\n#### Scenario: Fifth try\n- **WHEN** a user tries\n- **THEN** it works\n`,
    "data.md": `## thing\n\n| Column | Type | Rule |\n|---|---|---|\n| id | uuid | key |\n`,
    "screens.md": "| หน้าจอ | ใช้ทำอะไร |\n|---|---|\n| ทดสอบ | ทดสอบ |\n",
    "checks.md": "1. ลองทดสอบ\n",
  };
  fs.mkdirSync(path.join(dir, name), { recursive: true });
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name, f), text);
}

function packsDir() {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mflow-packs-"));
  return tmp;
}

const check = (dir, ...names) => {
  p ??= project();
  return run(p, "packs.mjs", ["check", ...names, "--dir", dir]);
};

test("every shipped pack passes its check", () => {
  p = project();
  const r = run(p, "packs.mjs", ["check"]);
  assert.equal(r.status, 0, JSON.stringify(r.json?.problems?.slice(0, 10), null, 2) || r.stderr);
  assert.ok(r.json.checked.length >= 5, `packs checked: ${r.json.checked.join(", ")}`);
});

test("the shipped packs are the core fourteen, each topic served by one pack", () => {
  p = project();
  const r = run(p, "packs.mjs", ["list"]);
  assert.equal(r.status, 0, r.stderr);
  const byName = Object.fromEntries(r.json.packs.map((x) => [x.name, x]));
  for (const n of ["audit", "auth", "users", "permission", "mail", "settings", "api", "upload", "shell", "foundation", "jobs", "import-export", "integration", "read-model"]) assert.ok(byName[n], `${n} missing`);
  assert.deepEqual(byName.foundation.topics, ["tech-stack", "code-structure"]);
  assert.deepEqual(byName.auth.topics, ["sign-in"]);
  assert.deepEqual(byName["read-model"].topics, ["read-model"]);
  assert.deepEqual(byName["read-model"].requires, ["jobs"]);
  assert.deepEqual(byName.permission.topics, ["access-control"]);
  assert.deepEqual(byName.settings.topics, ["system-settings"]);
  assert.ok(byName.auth.requires.includes("settings"), "auth values live on the settings page");
  assert.ok(byName.mail.requires.includes("settings"), "SMTP values live on the settings page");
  assert.ok(fs.existsSync(path.join(SHIPPED, "README.md")));
});

test("a stack that matches the template is confirmed topic by topic before anything starts", () => {
  const decisions = fs.readFileSync(path.join(SHIPPED, "foundation", "decisions.md"), "utf8");
  assert.ok((decisions.match(/^## \S/gm) || []).length >= 4, "foundation decisions are grouped by topic");
  const refs = path.join(SHIPPED, "..", "skills", "discuss", "references");
  const packs = fs.readFileSync(path.join(refs, "packs.md"), "utf8");
  assert.match(packs, /## A stack that matches the template: confirm first/);
  assert.match(packs, /before writing any file/);
  assert.match(packs, /an unattended run does not start the topic/);
  assert.match(fs.readFileSync(path.join(refs, "topics.md"), "utf8"), /Pack: `foundation`\. When the stack matches the template, confirm first/);
  assert.match(fs.readFileSync(path.join(refs, "..", "SKILL.md"), "utf8"), /wait for the user's yes/);
});

test("every shipped pack has its .NET stack file", () => {
  p = project();
  const r = run(p, "packs.mjs", ["list"]);
  for (const x of r.json.packs) assert.deepEqual(x.stacks, ["dotnet"], `${x.name} has no stack/dotnet.md`);
});

test("auth: tokens for clients a cookie cannot serve, the OTP switch on the settings page", () => {
  const read = (f) => fs.readFileSync(path.join(SHIPPED, "auth", f), "utf8");
  assert.match(read("pack.md"), /^version: 4$/m);
  assert.match(read("decisions.md"), /### AUTH-D31:/);
  assert.match(read("decisions.md"), /### AUTH-D32:/);
  assert.match(read("params.md"), /`auth\.otp_enabled`/);
  assert.match(read("params.md"), /`auth\.access_token_minutes`/);
  assert.doesNotMatch(read("requirements.md"), /AUTH_OTP_<PORTAL>/);
  assert.match(read("stack/dotnet.md"), /AddIdentityCore<TUser>/);
});

// The user's choice of 2026-11-08 after comparing cookie sessions with JWT: every web on the API's origin holds a
// cookie (React, Vue and Angular included); tokens are for clients a cookie cannot serve.
test("auth: a web on the API's origin holds a cookie; a mobile app, another system or a web on another origin holds tokens", () => {
  const read = (f) => fs.readFileSync(path.join(SHIPPED, "auth", f), "utf8");
  const d09 = /### AUTH-D09:[\s\S]*?(?=### AUTH-D10:)/.exec(read("decisions.md"))[0];
  assert.match(d09, /เว็บที่อยู่ origin เดียวกับ API/);
  assert.match(d09, /React, Vue, Angular/);
  assert.match(d09, /คนละ site แพ็กนี้ไม่รองรับ/);
  assert.doesNotMatch(d09, /profile `react-vite`/);
  const req = read("requirements.md");
  assert.match(req, /a web on the API's origin, whether rendered on the server or a browser app that calls the API, SHALL hold it in a random cookie/);
  assert.match(req, /a mobile app, another system acting for a user, and a browser app on another origin of the same site SHALL hold a short access token/);
  assert.match(req, /#### Scenario: A browser app on the API's origin holds a cookie/);
  assert.match(req, /This requirement applies to sessions held with tokens/);
  const stack = read("stack/dotnet.md");
  const section = /## react-vite\n([\s\S]*?)(?=\n## Pitfalls)/.exec(stack.replace(/\r\n/g, "\n"))[1];
  assert.match(section, /^- A web on the API's origin \(the default\)/m);
  assert.match(section, /X-CSRF-Token/);
  assert.match(section, /Only for a web on another origin of the same site/);
  const shell = fs.readFileSync(path.join(SHIPPED, "shell", "requirements.md"), "utf8");
  assert.match(shell, /For a session held with tokens, an expired access token \(`TOKEN_EXPIRED`\) is not an expired session/);
  const rule = fs.readFileSync(path.join(SHIPPED, "..", "skills", "discuss", "references", "packs.md"), "utf8");
  assert.match(rule, /a `custom` profile that names it/);
  assert.match(rule, /a browser app that calls the API: `## react-vite`, with React read as the project's framework/);
});

test("a valid pack passes", () => {
  const dir = packsDir();
  writePack(dir, "base");
  const r = check(dir);
  assert.equal(r.status, 0, JSON.stringify(r.json, null, 2));
  assert.deepEqual(r.json.checked, ["base"]);
});

test("check refuses what belongs to one customer or one project", () => {
  const dir = packsDir();
  writePack(dir, "base", {
    requirements: "### Requirement: Lock\nPer SRS NFR-SEC-11 and DR009 (decision-17, TASK-14), template #14 goes to ops@stem.co.th on 172.16.1.5 as พี่ใหญ่ said.\n\n#### Scenario: S09-01\n- **WHEN** x\n- **THEN** y\n",
  });
  const r = check(dir);
  assert.equal(r.status, 1);
  const found = r.json.problems.map((x) => x.problem).join("\n");
  for (const what of ["customer screen ID", "customer requirement ID", "customer document name", "test-case ID", "project decision number", "project task number", "numbered template", "IP address", "e-mail address", "personal name"]) {
    assert.ok(found.includes(what), `not caught: ${what}\n${found}`);
  }
});

test("a stack file passes when it names its pack and stack and cites real decisions", () => {
  const dir = packsDir();
  writePack(dir, "base");
  fs.mkdirSync(path.join(dir, "base", "stack"));
  fs.writeFileSync(path.join(dir, "base", "stack", "dotnet.md"), "---\npack: base\nstack: dotnet\n---\n\n# base on ASP.NET Core\n\n## Decision by decision\n\n| Decision | .NET | Write yourself |\n|---|---|---|\n| BASE-D01 | x | y |\n");
  const r = check(dir);
  assert.equal(r.status, 0, JSON.stringify(r.json.problems));
  p ??= project();
  const l = run(p, "packs.mjs", ["list", "--dir", dir]);
  assert.deepEqual(l.json.packs[0].stacks, ["dotnet"]);
});

test("check refuses a stack file that is unknown, misnamed, cites a missing decision or carries a customer name", () => {
  const dir = packsDir();
  writePack(dir, "base");
  fs.mkdirSync(path.join(dir, "base", "stack"));
  fs.writeFileSync(path.join(dir, "base", "stack", "dotnet.md"), "---\npack: other\nstack: java\n---\n\n# base\n\n| BASE-D09 | as built for StemHub | |\n");
  fs.writeFileSync(path.join(dir, "base", "stack", "rails.md"), "---\npack: base\nstack: rails\n---\n");
  const r = check(dir);
  assert.equal(r.status, 1);
  const found = r.json.problems.map((x) => `${x.file}: ${x.problem}`).join("\n");
  for (const what of ["stack/rails.md: not a known stack file", "frontmatter pack must be", "frontmatter stack must be", "## Decision by decision missing", "BASE-D09 is not a decision", "stack/dotnet.md: a customer or project name"]) {
    assert.ok(found.includes(what), `not caught: ${what}\n${found}`);
  }
});

test("check allows example.com addresses and the origin line", () => {
  const dir = packsDir();
  writePack(dir, "base", { requirements: "### Requirement: Mail\nMail goes to somchai@example.com (BASE-D01).\n\n#### Scenario: Sent\n- **WHEN** x\n- **THEN** y\n" });
  const text = fs.readFileSync(path.join(dir, "base", "pack.md"), "utf8").replace("origin: test", "origin: StemHub 2026-11");
  fs.writeFileSync(path.join(dir, "base", "pack.md"), text);
  const r = check(dir);
  assert.equal(r.status, 0, JSON.stringify(r.json.problems, null, 2));
});

test("check refuses a decision without its lines, a bad ID and a requirement without a scenario", () => {
  const dir = packsDir();
  writePack(dir, "base", {
    decisions: "### BASE-D01: ไม่ครบ\n- **คำตอบ:** ก\n- **ถ้าผิด:** ง่าย\n- **ถามเมื่อ:** ทุกโปรเจกต์\n\n### OTHER-D02: ผิด prefix\n- **คำตอบ:** ก\n- **เหตุผล:** ข\n- **ถ้าผิด:** แก้ยาก — ตาราง\n- **ถามเมื่อ:** ไม่ถาม\n",
    requirements: "### Requirement: Bare\nIt SHALL work (BASE-D09) with {base.nothing} on {region}.\n",
  });
  const r = check(dir);
  assert.equal(r.status, 1);
  const found = r.json.problems.map((x) => x.problem).join("\n");
  for (const what of ["**เหตุผล:** missing", "must start with \"แก้ยาก —\"", "**ตัวเลือกอื่น:** missing", "OTHER-D02: ID must be BASE-D", "has no #### Scenario", "BASE-D09 is not a decision", "{base.nothing} is not a key", "{region} is not a project term"]) {
    assert.ok(found.includes(what), `not caught: ${what}\n${found}`);
  }
});

test("check refuses a missing required pack, a cycle and a topic claimed twice", () => {
  const dir = packsDir();
  writePack(dir, "one", { requires: ["two"], topics: ["shared"] });
  writePack(dir, "two", { requires: ["one"], topics: ["shared"] });
  writePack(dir, "three", { requires: ["ghost"] });
  const r = check(dir);
  assert.equal(r.status, 1);
  const found = r.json.problems.map((x) => `${x.pack}: ${x.problem}`).join("\n");
  assert.match(found, /one: requires make a cycle/);
  assert.match(found, /topic "shared" is claimed by one and two/);
  assert.match(found, /three: requires "ghost", which is not a pack/);
});

test("use adds a pack with what it requires and keeps the rest of config.json", () => {
  const dir = packsDir();
  writePack(dir, "audit", { topics: ["audit-history"] });
  writePack(dir, "mail", { requires: ["audit"], topics: ["notifications"] });
  writePack(dir, "auth", { requires: ["audit", "mail"], topics: ["sign-in"] });
  p = project({ e2eMaxWorkers: 1 });
  const r = run(p, "packs.mjs", ["use", "auth", "--dir", dir]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.json.added, ["audit", "mail", "auth"]);
  const cfg = JSON.parse(p.read(".mflow/config.json"));
  assert.deepEqual(cfg.packs, ["audit", "mail", "auth"]);
  assert.equal(cfg.e2eMaxWorkers, 1);
  const again = run(p, "packs.mjs", ["use", "mail", "--dir", dir]);
  assert.deepEqual(again.json.added, []);
});

test("use refuses a pack that does not exist", () => {
  const dir = packsDir();
  writePack(dir, "audit");
  p = project();
  const r = run(p, "packs.mjs", ["use", "billing", "--dir", dir]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no such pack: billing/);
});

test("selected maps topics, names missing requirements and puts filled packs beside the discuss folder", () => {
  const dir = packsDir();
  writePack(dir, "audit", { topics: ["audit-history"] });
  writePack(dir, "auth", { requires: ["audit"], topics: ["sign-in"] });
  p = project({ packs: ["auth", "billing"] });
  const r = run(p, "packs.mjs", ["selected", "--dir", dir]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.json.order, ["audit", "auth"]);
  assert.deepEqual(r.json.required, ["audit"]);
  assert.deepEqual(r.json.unknown, ["billing"]);
  assert.deepEqual(r.json.topics, { "audit-history": "audit", "sign-in": "auth" });
  assert.equal(r.json.available.notifications, undefined);
  writePack(dir, "mail", { requires: ["audit"], topics: ["notifications"] });
  const withMail = run(p, "packs.mjs", ["selected", "--dir", dir]);
  assert.equal(withMail.json.available.notifications, "mail", "a pack not chosen is still named");
  assert.equal(withMail.json.topics.notifications, undefined);
  assert.equal(r.json.projectDir, "docs/decisions/packs");
  assert.equal(r.json.packs.auth.filled, "docs/decisions/packs/auth.md");
  assert.equal(r.json.packs.auth.discuss.length, 3);
  assert.deepEqual(r.json.packs.auth.stack, {}, "no stack file, no stack entry");
  assert.equal(r.json.warnings.length, 2);

  const old = project({ discussDir: "docs/discuss" });
  try {
    const r2 = run(old, "packs.mjs", ["selected", "--dir", dir]);
    assert.equal(r2.json.projectDir, "docs/packs");
  } finally {
    old.cleanup();
  }
});

test("config.json packs must be a list of kebab-case names", () => {
  p = project({ packs: "auth" });
  const r = run(p, "packs.mjs", ["selected"]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /"packs" must be a list of pack names/);
});

test("OpenSpec proposals start from a filled pack", () => {
  assert.ok(LINES["rules.proposal"].some((l) => l.includes("filled pack") && l.includes("{discuss}/")));
});

// 0.74.0, the user's word 2026-12-04: the Menu settings page as BanchiDesk built it (open and close, order, move an
// item to another group, groups made, names, lines, defaults) becomes the shell pack's standard.
test("the shell pack holds the Menu settings page: decisions, values, requirements, table, screen and the kit's lines", () => {
  const packs = path.join(SCRIPTS, "..", "packs", "shell");
  const read = (f) => fs.readFileSync(path.join(packs, f), "utf8").replace(/\r\n/g, "\n");
  assert.match(read("pack.md"), /^version: 5$/m);
  const decisions = read("decisions.md");
  for (const id of ["SHELL-D26", "SHELL-D27", "SHELL-D28"]) assert.match(decisions, new RegExp(`^### ${id}: `, "m"), id);
  assert.match(decisions, /ย้ายรายการไปกลุ่มอื่น/);
  const req = read("requirements.md");
  for (const name of ["Menu settings page", "The menu's defaults", "Entries that stay open", "A closed menu's pages", "Moving an item to another group", "Groups the administrator makes", "Names given to the menu", "Lines between menu items"])
    assert.match(req, new RegExp(`^### Requirement: ${name.replace(/'/g, "'")}$`, "m"), name);
  assert.match(read("params.md"), /`shell\.menu_name_max` \| 40 \|/);
  assert.match(read("params.md"), /`shell\.menu_own_groups_max` \| 20 \|/);
  assert.match(read("data.md"), /^## menu_setting$/m);
  assert.match(read("screens.md"), /^\| จัดการเมนู \|/m);
  assert.match(read("stack/dotnet.md"), /^\| SHELL-D26 \|.*arrangeMenu/m);
  const kit = fs.readFileSync(path.join(SCRIPTS, "..", "skills", "theme", "references", "component-contracts.md"), "utf8");
  assert.match(kit, /\*\*Menu settings:\*\* when the project has the shell pack's Menu settings \(SHELL-D26\)/);
  const check = run(project(), "packs.mjs", ["check", "shell"]);
  assert.equal(check.status, 0, check.stdout + check.stderr);
});

// 0.76.0, the user's word 2026-12-07: more than 10 options is a dropdown list that can be searched.
test("more than 10 options is a searchable dropdown list, in the shell pack and in both kits", () => {
  const plugins = path.join(SCRIPTS, "..", "..");
  const read = (f) => fs.readFileSync(path.join(plugins, f), "utf8");
  assert.match(read("mflow/packs/shell/params.md"), /`shell\.select_max` \| 10 \|/);
  assert.match(read("mflow/packs/shell/requirements.md"), /SHALL be a dropdown list with a search box/);
  for (const kit of ["mflow", "mreq"]) {
    assert.match(read(`${kit}/skills/theme/references/component-contracts.md`), /^## SearchSelect\r?$/m, kit);
    assert.match(read(`${kit}/skills/theme/assets/ui-rule.md`), /more than 10 options.*`SearchSelect`/, kit);
  }
});

// 0.77.0, the user's word 2026-12-07: at most 5 fixed options are radio buttons, all in view.
test("at most 5 fixed options are radio buttons, in the shell pack and in both kits", () => {
  const plugins = path.join(SCRIPTS, "..", "..");
  const read = (f) => fs.readFileSync(path.join(plugins, f), "utf8");
  assert.match(read("mflow/packs/shell/params.md"), /`shell\.choice_max` \| 5 \|/);
  assert.match(read("mflow/packs/shell/requirements.md"), /SHALL show every option as a radio button/);
  for (const kit of ["mflow", "mreq"]) {
    assert.match(read(`${kit}/skills/theme/references/component-contracts.md`), /^## ChoiceButtons\r?$/m, kit);
    assert.match(read(`${kit}/skills/theme/assets/ui-rule.md`), /at most 5 fixed options.*`ChoiceButtons`/, kit);
  }
  const css = read("mflow/skills/theme/assets/form.css");
  assert.match(css, /\.app-choice-item/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, "tokens only");
});

// 0.78.0, the user's word 2026-12-08: checkboxes and checkbox lists match the radio buttons.
test("checkboxes match the radio buttons, in the shell pack and in both kits", () => {
  const plugins = path.join(SCRIPTS, "..", "..");
  const read = (f) => fs.readFileSync(path.join(plugins, f), "utf8");
  assert.match(read("mflow/packs/shell/requirements.md"), /SHALL show every option as a checkbox button/);
  for (const kit of ["mflow", "mreq"]) {
    assert.match(read(`${kit}/skills/theme/references/component-contracts.md`), /^## CheckButtons\r?$/m, kit);
    assert.match(read(`${kit}/skills/theme/assets/ui-rule.md`), /`CheckButtons`.*`\.app-check`/, kit);
  }
  const css = read("mflow/skills/theme/assets/form.css");
  assert.match(css, /input\[type="checkbox"\] ~ \.app-choice-mark/);
  assert.match(css, /\.app-check:indeterminate/);
});

// 0.79.1, the user's 1 a on 2026-12-12 (DST-PAT-1 G5): a row's buttons sit in the table's first column.
test("row actions sit in the table's first column, never at the row's end", () => {
  const theme = path.join(SCRIPTS, "..", "skills", "theme");
  const read = (f) => fs.readFileSync(path.join(theme, f), "utf8");
  const files = [
    "references/component-contracts.md",
    "references/house-style.md",
    "assets/interface-design-system.md",
    "assets/design-system.md",
    "assets/ui-rule.md",
  ];
  for (const f of files) {
    const text = read(f);
    assert.match(text, /first column/, f);
    assert.doesNotMatch(text, /last column/, f);
  }
  assert.match(read("assets/ui-rule.md"), /view button stays in the row at every width/);
  assert.match(read("SKILL.md"), /in the table's first column, with the gap list naming each screen/);
  assert.match(read("assets/data-list.css"), /\.app-row-actions \{[^}]*justify-content: flex-start;/);
});

// 0.81.0, the user's word 2026-12-16: a button that works on one field sits on the input's own line.
test("a field's button is on the input's line, never under it, in both kits", () => {
  const plugins = path.join(SCRIPTS, "..", "..");
  const read = (f) => fs.readFileSync(path.join(plugins, f), "utf8");
  for (const kit of ["mflow", "mreq"]) {
    const theme = `${kit}/skills/theme`;
    const contract = read(`${theme}/references/component-contracts.md`);
    assert.match(contract, /^### A field with a button\r?$/m, kit);
    assert.match(contract, /\*\*One line, at every width:\*\*/, kit);
    assert.match(contract.slice(contract.indexOf("## DetailView")), /copy button on the same line/, kit);
    assert.match(read(`${theme}/references/house-style.md`), /\*\*A field with a button\*\*.*Never under the input/, kit);
    assert.match(read(`${theme}/assets/ui-rule.md`), /`FormField` `action`.*never under the input/, kit);
    assert.match(read(`${theme}/assets/design-system.md`), /`FormField` with `action`/, kit);
  }
  assert.match(read("mflow/skills/theme/SKILL.md"), /gap list naming each screen whose copy, open, generate or look-up button sits under its input/);
  assert.match(read("mflow/skills/review/SKILL.md"), /on the input's own line through `FormField` `action`/);
  const css = read("mflow/skills/theme/assets/form.css");
  assert.match(css, /\.app-field-line \{[^}]*flex-wrap: nowrap;/);
  assert.match(css, /\.app-field-line > :is\(input[^{]*\{ flex: 1 1 0; width: auto; min-width: 0; \}/);
});

// 0.83.0, the user's word 2026-12-17: details open in a modal whose size the AI picks, never in a panel from the side.
test("details and forms over a page open in a Dialog of three sizes, with no side panel, in both kits", () => {
  const plugins = path.join(SCRIPTS, "..", "..");
  const read = (f) => fs.readFileSync(path.join(plugins, f), "utf8");
  for (const kit of ["mflow", "mreq"]) {
    const theme = `${kit}/skills/theme`;
    const contract = read(`${theme}/references/component-contracts.md`);
    assert.doesNotMatch(contract, /SidePanel|offcanvas-end/, kit);
    const dialog = contract.slice(contract.indexOf("## Dialog"), contract.indexOf("## QuickView"));
    for (const size of [/`sm` \(เล็ก\) \| 448 px/, /`md` \(กลาง\), the default \| 640 px/, /`lg` \(ใหญ่\) \| 896 px/]) assert.match(dialog, size, kit);
    assert.match(dialog, /picks it from the content, without asking the user/, kit);
    assert.match(dialog, /body scrolls inside, at every width/, kit);
    assert.match(dialog, /unsaved changes in a form they ask first/, kit);
    assert.match(contract.slice(contract.indexOf("## QuickView")), /always in a `Dialog`, in the size its content needs/, kit);
    assert.match(read(`${theme}/assets/ui-rule.md`), /never a panel that slides in from the side/, kit);
    assert.match(read(`${theme}/assets/design-system.md`), /- Don't open a record or a form in a panel that slides in from the side/, kit);
    assert.match(read(`${theme}/references/house-style.md`), /\*\*Dialog:\*\*.*448, 640 or 896px wide by its content/, kit);
  }
  assert.match(read("mflow/skills/theme/SKILL.md"), /gap list naming each screen that opens a side panel and the size its content needs/);
  assert.match(read("mflow/skills/screen/SKILL.md"), /Pick each size from the content yourself/);
  assert.match(read("mflow/skills/review/SKILL.md"), /never in a panel from the side that the diff adds \(while the kit still has `SidePanel` this is one minor finding .* before the diff is none\)/);
});

// 0.84.0, the user's word 2026-12-17: the kit's calendar has a month and year form.
test("a month with its year has its own calendar field, in both kits", () => {
  const plugins = path.join(SCRIPTS, "..", "..");
  const read = (f) => fs.readFileSync(path.join(plugins, f), "utf8");
  for (const kit of ["mflow", "mreq"]) {
    const theme = `${kit}/skills/theme`;
    const contract = read(`${theme}/references/component-contracts.md`);
    const month = contract.slice(contract.indexOf("## MonthPicker"), contract.indexOf("## PageHeader"));
    assert.match(month, /^## MonthRangeField\r?$/m, kit);
    assert.match(month, /`YYYY-MM` \(Gregorian\) in and out/, kit);
    assert.match(month, /never two selects for the month and the year/, kit);
    assert.match(month, /"This month · เดือนนี้"/, kit);
    assert.match(contract, /month \(the kit `MonthPicker`\), select/, kit);
    assert.match(contract, /date\/month\/status/, kit);
    assert.match(read(`${theme}/assets/ui-rule.md`), /`FormField` type `month` or `MonthRangeField`/, kit);
    assert.match(read(`${theme}/assets/design-system.md`), /\| `FormField` type `month` \|/, kit);
    assert.match(read(`${theme}/SKILL.md`), /MonthPicker`? beside it in every state with its two views/, kit);
  }
  assert.match(read("mflow/skills/theme/SKILL.md"), /points `FormField` types `date` and `month` at them/);
  assert.match(read("mflow/skills/review/SKILL.md"), /a month with its year that the diff adds goes through type `month`/);
});
