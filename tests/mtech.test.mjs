// Packaging and release checks for the mtech plugin: the version reads the same in the manifest, the
// marketplace and the README; every skill is user-invoked; every file a skill links or names under the
// plugin root ships with the plugin; the shared drawing kit lives once at the plugin root; the example cost
// spec and system models are consistent; and no file carries a credential-looking value. Static checks only
// (Node, no Python needed).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = path.join(REPO, "plugins", "mtech");
const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const version = JSON.parse(read("plugins/mtech/.claude-plugin/plugin.json")).version;

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full, base) : [path.relative(base, full).split(path.sep).join("/")];
  });
}
const files = walk(PLUGIN);
const skills = fs.readdirSync(path.join(PLUGIN, "skills"));

test("the manifest, the marketplace and the README name the same version", () => {
  assert.match(version, /^\d+\.\d+\.\d+$/);
  const entry = JSON.parse(read(".claude-plugin/marketplace.json")).plugins.find((x) => x.name === "mtech");
  assert.ok(entry, "mtech in marketplace.json");
  assert.equal(entry.source, "./plugins/mtech");
  assert.equal(entry.version, version, "marketplace.json version");
  const minor = version.split(".").slice(0, 2).join(".");
  assert.match(read("plugins/mtech/README.md"), new RegExp(`## คำสั่ง \\(v${esc(minor)}\\)`), "README commands heading");
});

test("every skill is user-invoked, named after its folder and listed in the README", () => {
  const readme = read("plugins/mtech/README.md");
  assert.ok(skills.length > 0);
  for (const name of skills) {
    const front = read(`plugins/mtech/skills/${name}/SKILL.md`).split(/^---$/m)[1] ?? "";
    assert.match(front, new RegExp(`^name: ${esc(name)}$`, "m"), `${name}: name`);
    assert.match(front, /^description: \S/m, `${name}: description`);
    assert.match(front, /^disable-model-invocation: true$/m, `${name}: user-invoked only`);
    assert.match(front, /^argument-hint: /m, `${name}: argument-hint`);
    assert.ok(readme.includes(`/mtech:${name}`), `${name}: README lists the command`);
  }
});

test("every plugin-root path and relative link in the skills exists", () => {
  const missing = [];
  for (const rel of files.filter((f) => f.startsWith("skills/") && f.endsWith(".md"))) {
    const body = fs.readFileSync(path.join(PLUGIN, rel), "utf8");
    for (const m of body.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([A-Za-z0-9_./-]+)/g)) {
      const target = m[1].replace(/[.]+$/, "");
      if (!fs.existsSync(path.join(PLUGIN, target))) missing.push(`${rel}: \${CLAUDE_PLUGIN_ROOT}/${target}`);
    }
    for (const m of body.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
      if (/^(https?:|mailto:)/.test(m[1])) continue;
      if (!fs.existsSync(path.join(PLUGIN, path.dirname(rel), m[1]))) missing.push(`${rel}: (${m[1]})`);
    }
    // bare `scripts/x`, `references/x`, `examples/x`, `assets/x` mentions resolve inside the skill folder,
    // or at the plugin root for the shared drawing kit (scripts/, assets/)
    const skillDir = rel.split("/").slice(0, 2).join("/");
    for (const m of body.matchAll(/`((?:scripts|references|examples|assets)\/[A-Za-z0-9_.-]+\.[a-z]+)`/g)) {
      if (!fs.existsSync(path.join(PLUGIN, skillDir, m[1])) && !fs.existsSync(path.join(PLUGIN, m[1]))) missing.push(`${rel}: \`${m[1]}\``);
    }
  }
  assert.deepEqual(missing, []);
});

test("the example cost spec uses only assumption keys it defines", () => {
  const spec = JSON.parse(read("plugins/mtech/skills/cloud-architecture/examples/cost-spec.example.json"));
  const keys = new Set(spec.assumptions.map((a) => a.key));
  const formulas = [
    ...spec.assumptions.map((a) => a.value),
    ...Object.values(spec.clouds).flatMap((c) => c.items.map((i) => i.qty)),
    ...(spec.onetime ?? []).map((i) => i.qty),
  ].filter((v) => typeof v === "string");
  const unknown = formulas.flatMap((f) => [...f.matchAll(/\{(\w+)\}/g)].map((m) => m[1])).filter((k) => !keys.has(k));
  assert.deepEqual(unknown, []);
  for (const [name, cloud] of Object.entries(spec.clouds)) {
    for (const item of cloud.items) {
      assert.ok(["official", "estimate"].includes(item.source), `${name} ${item.service}: source is official or estimate`);
      assert.equal(typeof item.price, "number", `${name} ${item.service}: numeric price`);
    }
  }
});

test("no file carries a credential-looking value", () => {
  const patterns = [/AKIA[0-9A-Z]{16}/, /(password|pwd)\s*=\s*[^\s;"'<>{}]{6,}/i, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /xox[bap]-[0-9A-Za-z-]{10,}/];
  const hits = [];
  for (const rel of files.filter((f) => /\.(md|py|js|json|css|svg)$/.test(f))) {
    const body = fs.readFileSync(path.join(PLUGIN, rel), "utf8");
    for (const re of patterns) if (re.test(body)) hits.push(`${rel} ${re}`);
  }
  assert.deepEqual(hits, []);
});

test("every Python script stops on Python older than 3.10 and prints UTF-8 on Windows", () => {
  const scripts = files.filter((f) => /^(skills\/[^/]+\/)?scripts\/[^/]+\.py$/.test(f));
  assert.ok(scripts.length > 0);
  for (const rel of scripts) {
    const src = fs.readFileSync(path.join(PLUGIN, rel), "utf8");
    assert.match(src, /if sys\.version_info < \(3, 10\):\s*\n\s*sys\.exit\(/, `${rel}: version guard`);
    assert.match(src, /sys\.stdout\.reconfigure\(encoding="utf-8"\)/, `${rel}: UTF-8 stdout`);
    for (const line of src.split(/\r?\n/).filter((l) => /(?<![.\w])open\(/.test(l))) {
      assert.match(line, /encoding="utf-8"|"[rw]b"/, `${rel}: every text open() names utf-8: ${line.trim()}`);
    }
  }
  for (const skill of skills) {
    const md = read(`plugins/mtech/skills/${skill}/SKILL.md`);
    if (/python3/.test(md)) assert.match(md, /Python 3\.10 or newer/, `${skill}: names the minimum Python`);
  }
});

test("the shared drawing kit ships at the plugin root and every skill that draws points at it", () => {
  for (const f of ["scripts/svgkit.py", "scripts/export_svg.py", "scripts/shot.js", "scripts/model_to_mermaid.py",
    "scripts/model_to_svg.py", "scripts/diagram_book.py", "assets/base.css", "assets/icons.svg",
    "assets/mermaid-light.json", "assets/mermaid-dark.json"]) {
    assert.ok(fs.existsSync(path.join(PLUGIN, f)), f);
  }
  for (const skill of skills) {
    assert.ok(!fs.existsSync(path.join(PLUGIN, "skills", skill, "scripts", "svgkit.py")), `${skill}: no private copy of svgkit`);
  }
  assert.match(read("plugins/mtech/scripts/svgkit.py"), /os\.path\.join\(HERE, "\.\.", "assets"\)/, "svgkit reads the plugin's assets folder");
  assert.match(read("plugins/mtech/scripts/diagram_book.py"), /mermaid@\d+\.\d+\.\d+\//, "Mermaid script pinned to an exact version");
  for (const mode of ["light", "dark"]) {
    const t = JSON.parse(read(`plugins/mtech/assets/mermaid-${mode}.json`));
    assert.equal(t.theme, "base", `${mode}: base theme`);
    assert.equal(t.themeVariables.darkMode, mode === "dark", `${mode}: darkMode flag`);
    assert.match(t.themeVariables.fontFamily, /Thai/, `${mode}: Thai-capable font first`);
  }
});

test("the example system models are consistent", () => {
  for (const name of ["model.example.json", "logging.model.json"]) {
    const m = JSON.parse(read(`plugins/mtech/skills/diagram/examples/${name}`));
    const layers = new Set(m.layers ?? ["actor", "edge", "app", "data", "external"]);
    const zones = new Set((m.zones ?? []).map((z) => z.id));
    const ids = new Set(m.nodes.map((n) => n.id));
    assert.equal(ids.size, m.nodes.length, `${name}: unique node ids`);
    for (const n of m.nodes) {
      assert.ok(layers.has(n.kind), `${name}: ${n.id} kind ${n.kind} is a layer`);
      if (n.zone) assert.ok(zones.has(n.zone), `${name}: ${n.id} zone declared`);
      if (n.chips) assert.ok(n.chips.every((c) => typeof c === "string" && c.length > 0), `${name}: ${n.id} chips are labels`);
      if (n.tiles) assert.ok(n.tiles.every((x) => x.name && (!x.icon || /^[a-z]+$/.test(x.icon))), `${name}: ${n.id} tiles have a name`);
    }
    for (const z of m.zones ?? []) {
      assert.ok(["vpc", "public", "app", "data", "endpoint", "egress", "account", "plain", undefined].includes(z.style), `${name}: zone ${z.id} style`);
      if (z.parent) assert.ok(zones.has(z.parent), `${name}: zone ${z.id} parent declared`);
    }
    const flowIds = new Set();
    for (const f of m.flows) {
      assert.ok(ids.has(f.from) && ids.has(f.to), `${name}: flow ${f.id} ends are nodes`);
      assert.ok(!flowIds.has(f.id), `${name}: flow ${f.id} unique`);
      flowIds.add(f.id);
      assert.ok(["req", "async", "ops", "auth", "trans", "alert", "query"].includes(f.kind ?? "req"), `${name}: flow ${f.id} kind`);
      assert.ok(f.text, `${name}: flow ${f.id} has text`);
    }
    for (const sc of m.scenarios ?? []) {
      for (const st of sc.steps) for (const p of [st.from, st.to, ...(st.over ?? [])].filter(Boolean)) assert.ok(ids.has(p), `${name}: ${sc.id} uses node ${p}`);
    }
    const ents = new Set((m.entities ?? []).map((e) => e.id));
    for (const r of m.relations ?? []) assert.ok(ents.has(r.from) && ents.has(r.to), `${name}: relation ${r.from}-${r.to}`);
  }
});
