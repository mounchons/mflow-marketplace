#!/usr/bin/env node
// Discussion documents: one Markdown file per topic in <discussDir>/NN-<slug>.md, where Claude writes
// its understanding or a proposed design and the user replies until they match, then approves.
//
//   node discuss.mjs list                              -> JSON: next id + every doc with its open items
//   node discuss.mjs check <NN | file>                 -> JSON: open decisions and pending notes of one doc
//   node discuss.mjs new <slug> [--title "..."] [--sources "a, b"]
//                                                      -> create NN-<slug>.md from the template (never overwrites)
//   node discuss.mjs cited <NN | file>                 -> JSON: every line outside the discussion folder and the AI inbox that
//                                                         cites the doc's path: what an approve already wrote
//   node discuss.mjs decisions                         -> JSON: every decision the project answered already (drafts and
//                                                         approved docs, with each doc's status) and the filled pack files,
//                                                         read before a question is drafted so nothing settled is asked again
//
// Reply markers (the template explains them to the user):
//   decision answer   a line `**เลือก:** <answer>` under a `### D<n>: ...` heading; empty = open
//   note              a line starting with `> ความเห็น:`; every such line is pending until Claude processes it
//   placeholder       Thai text in angle brackets left from the template, e.g. <คำถาม>
// Tool picks (`- **codex เลือก:** b`) are not answers: the marker must open the bold span.
// HTML comments and fenced code blocks are ignored, so examples of the markers there do not count. A fence
// closes only on the same character repeated at least as often, so a ```` block can show ``` examples.
// A doc is ready to approve when it is a draft with title, status and revision in its frontmatter;
// sections 1 to 7 present and none left empty ("ไม่มี" is an answer); every `### D<n>` with exactly one
// answer line, filled, naming a listed option when it answers with a letter, and no D<n> used twice; no
// pending note or placeholder; no unclosed code fence (it would hide everything below it); and no
// unprocessed report from another AI tool.
//
// Pictures (skills/discuss/references/visuals.md) are counted and linted but never gate approval:
//   visuals            mermaid blocks, text-fence wireframes, linked screenshots, mermaid diagram types
//   mermaidWarnings    flowchart node labels left unquoted around ( ) [ ] { } ; or #, which break the parser
// Two more warnings never gate approval either:
//   costMissing        open decisions with no `**ถ้าผิด:**` line (what a wrong answer costs); answered ones are
//                      left as written, since a draft from before the line existed keeps its answers
//   lengthWarning      more than ~200 lines of prose (proseLines: frontmatter, comments, fenced blocks, table
//                      rows and blank lines not counted), the size past which a topic should be split
//
// The checks in use that approve turned into Backlog tasks (`ทดสอบใช้งาน: …`, ref the doc) are read, never written:
//   node discuss.mjs checks [<NN> …] [--change <name>] -> JSON: the open ones, with their unticked criteria
//
// Reports from other tools (/mflow:discuss NN consult) land in <inboxDir> and are matched to a doc by
// the id `discuss-<NN>-r<revision>` in their `brief` frontmatter or their file name. A report counts as
// pending while its status is `new`.
//
// The agenda (<discussDir>/AGENDA.md) recommends topics worth a discussion doc; it is advice, never a gate.
//   node discuss.mjs agenda                            -> sync the status cells from the docs (only if the file exists)
//   node discuss.mjs agenda init                       -> create it from the template (never overwrites), then sync
// Its table is `| # | หัวข้อ (`slug`) | ทำไมควรคุย | ควรคุยก่อน | สถานะ |`. The slug is the first backticked
// kebab-case token of the หัวข้อ cell. Only the สถานะ cell is ever rewritten, and only when it changes; every
// other byte (CRLF included) is kept. The newest doc with the row's slug decides the status; with no doc, a
// status someone wrote by hand (ข้าม: …, แยกเป็น …) is kept, and an empty cell becomes ยังไม่เริ่ม.
// `new` syncs the agenda after creating a doc; `list` reports the agenda with live statuses and never writes.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findRoot, loadConfig, frontmatter, readText, run, writeFileAtomic } from "./lib.mjs";
import { list as listWorktrees } from "./worktree.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = path.join(here, "..", "skills", "discuss", "assets", "discussion.md");
const FILE_RE = /^(\d{2,})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DECISION_RE = /^\s*(?:[-*]\s*)?\*\*เลือก:\*\*(.*)$/;
const COST_RE = /^\s*(?:[-*]\s*)?\*\*ถ้าผิด:\*\*(.*)$/;
const PROSE_LIMIT = 200;
const NOTE_RE = /^\s*>\s*ความเห็น\s*:(.*)$/;
const HEADING_RE = /^###\s+(D\d+\b.*)$/;
const ANY_HEADING_RE = /^#{1,6}\s/;
const SECTION_RE = /^##\s+(\d+)\./;
const OPTION_RE = /^\s*[-*]\s*([a-z])\)/;
const REQUIRED_SECTIONS = [1, 2, 3, 4, 5, 6, 7];
const REQUIRED_META = ["title", "status", "revision"];
// Opens with three or more backticks or tildes; a backtick fence's info string has no backtick (CommonMark).
const FENCE_RE = /^\s*(`{3,}|~{3,})(.*)$/;
// Template placeholders open with Thai text right after "<", e.g. <คำถาม>. Comparisons in validation
// text ("PickupDate < วันนี้ และ Status > 0") have a space after "<" and are not placeholders;
// inline code is never a placeholder.
const PLACEHOLDER_RE = /<[\u0E00-\u0E7F][^<>\n]*>/;

const REPORT_ID_RE = /(?:^|[^a-z0-9])discuss-(\d{2,})(?:-r(\d+))?(?![0-9])/i;

const AGENDA_FILE = "AGENDA.md";
const AGENDA_TEMPLATE = path.join(here, "..", "skills", "discuss", "assets", "agenda.md");
export const NOT_STARTED = "ยังไม่เริ่ม";
const DOC_STATUS = { draft: "กำลังคุย", approved: "อนุมัติแล้ว", dropped: "ยกเลิก", superseded: "แทนแล้ว" };
// Statuses the script writes; anything else in the cell was written by hand and is kept while no doc exists.
const AUTO_STATUS_RE = new RegExp(`^(?:${NOT_STARTED}|(?:${Object.values(DOC_STATUS).join("|")}) \`\\d+\`)$`);
// A review note a later source added to a settled topic: **ทบทวน:** <what changed> [ที่มา: …]
const REVIEW_RE = /\*\*ทบทวน:\*\*/;

const toPosix = (p) => p.split(path.sep).join("/");
const discussDir = (root) => path.join(root, loadConfig(root).discussDir);

/**
 * Blank out HTML comments and fenced code blocks, keeping line numbers intact, and collect the fenced
 * blocks on the way (one pass, so the markers check and the picture count never disagree).
 */
function scanLines(text) {
  const blanked = text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ""));
  const visible = [];
  const blocks = [];
  let block = null;
  blanked.split(/\r?\n/).forEach((line, i) => {
    const fence = FENCE_RE.exec(line);
    if (block) {
      // Only the same character, at least as many, and nothing after it closes the block.
      if (fence && fence[1][0] === block.char && fence[1].length >= block.size && !fence[2].trim()) {
        blocks.push(block);
        block = null;
      } else block.body.push(line);
      visible.push("");
      return;
    }
    if (fence && !(fence[1][0] === "`" && fence[2].includes("`"))) {
      const lang = /^\s*([\w-]*)/.exec(fence[2])[1].toLowerCase();
      block = { lang, line: i + 1, body: [], char: fence[1][0], size: fence[1].length };
      visible.push("");
      return;
    }
    visible.push(line);
  });
  return { visible, blocks, unclosedFenceLine: block ? block.line : null };
}

const IMAGE_RE = /!\[[^\]]*\]\([^)\s]+\.(?:png|jpe?g|gif|svg|webp)\)/i;
// A flowchart node: ASCII id, an opening shape, then an unquoted label up to the first closing bracket.
const NODE_RE = /(?:^|[^\w-])[A-Za-z_][\w-]*\s*(\[\[|\[\(|\(\(|\(\[|\{\{|\[|\(|\{)(?!["\[({])([^\n]*?)[\])}]/g;

function lintMermaid(block) {
  const type = (block.body.find((l) => l.trim()) || "").trim().split(/\s+/)[0];
  if (!/^(flowchart|graph)$/.test(type)) return [];
  const warnings = [];
  block.body.forEach((raw, i) => {
    // Quoted text and edge labels (|...|) are safe; only unquoted node labels are checked.
    const line = raw.replace(/"[^"]*"/g, '""').replace(/\|[^|]*\|/g, "||");
    for (const m of line.matchAll(NODE_RE)) {
      if (/[()[\]{};#]/.test(m[2])) warnings.push({ line: block.line + i + 1, text: raw.trim() });
    }
  });
  return warnings;
}

/** Which discussion doc (and revision) a report answers, from its brief id or file name; null if none. */
export function reportDiscussId(fileName, fm = {}) {
  const m = REPORT_ID_RE.exec(fm.brief || "") || REPORT_ID_RE.exec(path.basename(fileName));
  return m ? { id: String(Number(m[1])).padStart(2, "0"), revision: m[2] ? Number(m[2]) : null } : null;
}

function reports(root) {
  const dir = path.join(root, loadConfig(root).inboxDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f !== "README.md" && !f.endsWith(".assessment.md"))
    .map((f) => {
      const fm = frontmatter(readText(path.join(dir, f)));
      const of = reportDiscussId(f, fm);
      return of && { file: toPosix(path.relative(root, path.join(dir, f))), ...of, from: fm.from || "", status: fm.status || "new" };
    })
    .filter(Boolean);
}

function inspect(root, full, allReports = reports(root), { withDecisions = false } = {}) {
  const text = readText(full) || "";
  const fm = frontmatter(text);
  const pendingNotes = [];
  const placeholders = [];
  const decisions = []; // one per `### D<n>`, plus answer lines found outside one
  const sections = new Map(); // section number -> { line, filled }
  const sectionAt = []; // the numbered section each line belongs to, for fenced blocks
  let decision = null;
  let section = null;
  const { visible, blocks, unclosedFenceLine } = scanLines(text);
  visible.forEach((line, i) => {
    if (ANY_HEADING_RE.test(line)) {
      decision = null;
      if (!/^###/.test(line)) section = null; // a # or ## heading ends the section; ### stays inside it
    }
    const s = SECTION_RE.exec(line);
    if (s) {
      section = { line: i + 1, filled: false };
      if (!sections.has(Number(s[1]))) sections.set(Number(s[1]), section);
    } else if (section && line.trim() && !ANY_HEADING_RE.test(line)) section.filled = true;
    sectionAt[i] = section;
    const h = HEADING_RE.exec(line);
    if (h) {
      decision = { id: /^D\d+/.exec(h[1])[0], name: h[1].trim(), answers: [], options: new Set(), optionText: new Map(), cost: "" };
      decisions.push(decision);
    }
    const o = OPTION_RE.exec(line);
    if (o && decision) {
      decision.options.add(o[1]);
      decision.optionText.set(o[1], line.slice(o[0].length).trim());
    }
    const c = COST_RE.exec(line);
    if (c && decision) decision.cost = c[1].trim();
    const d = DECISION_RE.exec(line);
    if (d) {
      if (decision) decision.answers.push(d[1].trim());
      else decisions.push({ id: null, name: `line ${i + 1}`, answers: [d[1].trim()], options: new Set() });
    }
    const n = NOTE_RE.exec(line);
    if (n) pendingNotes.push({ line: i + 1, text: n[1].trim() });
    if (PLACEHOLDER_RE.test(line.replace(/`[^`]*`/g, ""))) placeholders.push(i + 1);
  });
  // A picture is content too: a section holding only a mermaid block is not empty.
  for (const b of blocks) if (sectionAt[b.line - 1]) sectionAt[b.line - 1].filled = true;

  const open = decisions.filter((x) => !x.answers.some(Boolean));
  const openDecisions = open.map((x) => x.name);
  const answeredDecisions = decisions.length - openDecisions.length;
  const costMissing = open.filter((x) => x.id && !x.cost).map((x) => x.name);
  const bodyFrom = /^---\r?\n[\s\S]*?\r?\n---/.exec(text)?.[0].split(/\r?\n/).length ?? 0;
  const proseLines = visible.slice(bodyFrom).filter((l) => l.trim() && !/^\s*\|/.test(l)).length;
  const decisionProblems = [];
  const seenIds = new Set();
  for (const x of decisions) {
    if (x.id && seenIds.has(x.id)) decisionProblems.push(`${x.id} is used for two decisions`);
    if (x.id) seenIds.add(x.id);
    if (x.answers.length > 1) decisionProblems.push(`${x.name}: more than one answer line`);
    const letter = /^([a-z])(?=$|[\s),.])/.exec(x.answers.find(Boolean) || "")?.[1];
    if (letter && x.options.size && !x.options.has(letter)) {
      decisionProblems.push(`${x.name}: answer ${letter}) is not one of its options ${[...x.options].map((l) => `${l})`).join(" ")}`);
    }
  }
  const missingSections = REQUIRED_SECTIONS.filter((n) => !sections.has(n));
  const emptySections = REQUIRED_SECTIONS.filter((n) => sections.has(n) && !sections.get(n).filled);
  const missingMetadata = REQUIRED_META.filter((k) => !fm[k]);
  const mermaid = blocks.filter((b) => b.lang === "mermaid");
  const visuals = {
    mermaid: mermaid.length,
    wireframes: blocks.filter((b) => b.lang === "text" || b.lang === "wireframe").length,
    screenshots: visible.filter((l) => IMAGE_RE.test(l)).length,
    types: [...new Set(mermaid.map((b) => (b.body.find((l) => l.trim()) || "").trim().split(/\s+/)[0]))],
  };
  const status = fm.status || "draft";
  const id = fm.id || FILE_RE.exec(path.basename(full))?.[1] || "";
  if (withDecisions) {
    return {
      file: toPosix(path.relative(root, full)),
      id,
      slug: fm.slug || FILE_RE.exec(path.basename(full))?.[2] || "",
      title: fm.title || "",
      status,
      revision: Number(fm.revision) || 1,
      // An approved doc is a frozen record: the facts live where it merged them, and a later doc may have changed one.
      ...(fm["merged-into"] ? { mergedInto: fm["merged-into"] } : {}),
      decisions: decisions
        .filter((x) => x.id && x.answers.some(Boolean))
        .map((x) => {
          const answer = x.answers.find(Boolean);
          // A letter alone is fragile once a later revision reorders the options, so the chosen option travels with
          // it; an answer naming several letters, or none, carries its own text.
          const letters = [...new Set((/^[A-Za-z](?:\s*(?:,|และ|and|\+)\s*[A-Za-z])*(?=$|[\s),.])/.exec(answer)?.[0] || "").match(/[A-Za-z]/g) || [])].map((l) => l.toLowerCase());
          const texts = letters.map((l) => x.optionText.get(l)).filter(Boolean);
          const chosen = texts.join(" + ");
          const short = chosen.length > 160 ? chosen.slice(0, 159) + "…" : chosen;
          return {
            id: x.id, name: x.name.replace(/^D\d+\s*[:.]?\s*/, ""), cost: x.cost, answer,
            ...(short ? { chosen: short } : {}),
            // Claude's own pick on a reversible decision; in a draft the user has not confirmed it yet.
            ...(/\(Claude เลือก\)/.test(answer) ? { by: "claude" } : {}),
          };
        }),
      open: openDecisions.length,
    };
  }
  const pendingReports = allReports
    .filter((r) => r.status === "new" && Number(r.id) === Number(id))
    .map(({ file, from, revision }) => ({ file, from, revision }));
  return {
    file: toPosix(path.relative(root, full)),
    id,
    slug: fm.slug || FILE_RE.exec(path.basename(full))?.[2] || "",
    title: fm.title || "",
    status,
    revision: Number(fm.revision) || 1,
    updated: fm.updated || "",
    openDecisions,
    answeredDecisions,
    decisionProblems,
    missingSections,
    emptySections,
    missingMetadata,
    pendingNotes,
    placeholderLines: placeholders,
    pendingReports,
    unclosedFenceLine,
    visuals,
    mermaidWarnings: mermaid.flatMap(lintMermaid),
    costMissing,
    proseLines,
    lengthWarning: proseLines > PROSE_LIMIT
      ? `${proseLines} lines of prose, past the ~${PROSE_LIMIT} a doc keeps (fenced blocks and table rows not counted): split the topic, or say why it stays one doc`
      : null,
    readyToApprove:
      status === "draft" && openDecisions.length === 0 && decisionProblems.length === 0 &&
      missingSections.length === 0 && emptySections.length === 0 && missingMetadata.length === 0 &&
      pendingNotes.length === 0 && placeholders.length === 0 && pendingReports.length === 0 &&
      unclosedFenceLine === null,
  };
}

/**
 * What this project already answered, before a new question is drafted (/mflow:discuss) or a proposal lists
 * its open choices: every answered decision of the drafts and approved docs (dropped and superseded ones
 * left out), with the doc's status so a draft answer is carried as a draft, and the filled pack files.
 */
export function decisionsOf(root) {
  const docs = docFiles(root)
    .map((f) => inspect(root, f, [], { withDecisions: true }))
    .filter((d) => d.status === "draft" || d.status === "approved")
    .filter((d) => d.decisions.length);
  const packsDir = path.join(path.dirname(discussDir(root)), "packs");
  const packs = fs.existsSync(packsDir)
    ? fs.readdirSync(packsDir).filter((f) => f.endsWith(".md") && f !== "README.md").sort().map((f) => toPosix(path.relative(root, path.join(packsDir, f))))
    : [];
  return { approved: docs.filter((d) => d.status === "approved").length, drafts: docs.filter((d) => d.status === "draft").length, docs, packs };
}

function docFiles(root) {
  const dir = discussDir(root);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => FILE_RE.test(f)).sort().map((f) => path.join(dir, f));
}

function nextId(root) {
  const max = docFiles(root).reduce((m, f) => Math.max(m, Number(FILE_RE.exec(path.basename(f))[1])), 0);
  return String(max + 1).padStart(2, "0");
}

export function list(root) {
  const all = reports(root);
  const docs = docFiles(root).map((f) => inspect(root, f, all));
  return {
    dir: toPosix(path.relative(root, discussDir(root))),
    next: nextId(root),
    docs,
    agenda: agenda(root, { docs }),
  };
}

/**
 * The cells of a table row split on unescaped `|`, and where its last cell starts and ends. A row may
 * leave its closing pipe off; then the last cell runs to the end of the line.
 */
function rowCells(line) {
  const at = [];
  for (let i = 0; i < line.length; i++) if (line[i] === "|" && line[i - 1] !== "\\") at.push(i);
  const cells = [];
  for (let k = 0; k + 1 < at.length; k++) cells.push(line.slice(at[k] + 1, at[k + 1]));
  const open = at.length > 0 && line.slice(at[at.length - 1] + 1).trim() !== "";
  if (open) cells.push(line.slice(at[at.length - 1] + 1));
  const [lastStart, lastEnd] = open ? [at[at.length - 1] + 1, line.length] : [at[at.length - 2] + 1, at[at.length - 1]];
  return { cells, lastStart, lastEnd };
}

/** A doc's status as the agenda shows it: the newest doc with the slug wins. */
function statusFor(slug, docs, current) {
  const doc = docs.filter((d) => d.slug === slug).sort((a, b) => Number(b.id) - Number(a.id))[0];
  if (doc) return { status: `${DOC_STATUS[doc.status] || doc.status} \`${doc.id}\``, doc: doc.id, manual: false };
  if (current && !AUTO_STATUS_RE.test(current)) return { status: current, doc: null, manual: true };
  return { status: NOT_STARTED, doc: null, manual: false };
}

/**
 * Read the agenda and work out each row's status from the docs. With `write`, rewrite the status cells that
 * changed and nothing else. Returns null when the agenda does not exist.
 */
export function agenda(root, { write = false, docs } = {}) {
  const file = path.join(discussDir(root), AGENDA_FILE);
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const lines = text.split("\n");
  // Rows inside HTML comments or code fences (examples) are not rows.
  const { visible } = scanLines(text);
  const known = docs || docFiles(root).map((f) => inspect(root, f, []));
  const topics = [];
  const warnings = [];
  const seen = new Set();
  let written = 0;
  let state = "out"; // out → header → rows
  let columns = 0;
  visible.forEach((shown, i) => {
    const isRow = shown.trim().startsWith("|");
    if (!isRow) { state = "out"; return; }
    if (state === "out") {
      // A table counts when its header names สถานะ and a separator row follows.
      if (/สถานะ/.test(shown) && /^\s*\|[\s:|-]+$/.test(visible[i + 1] || "")) {
        state = "header";
        columns = rowCells(shown).cells.length;
      }
      return;
    }
    if (state === "header") { state = "rows"; return; }
    const cr = lines[i].endsWith("\r");
    const line = cr ? lines[i].slice(0, -1) : lines[i];
    const { cells, lastStart: start, lastEnd: end } = rowCells(line);
    // A row with a cell missing or extra would put the status in the wrong column: report it, touch nothing.
    if (cells.length !== columns) {
      warnings.push({ line: i + 1, problem: `row has ${cells.length} cells, the table has ${columns}` });
      return;
    }
    const current = line.slice(start, end).trim();
    const slug = [...cells[1].matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()).find((s) => SLUG_RE.test(s));
    if (!slug) { warnings.push({ line: i + 1, problem: "no `slug` (ASCII kebab-case in backticks) in the หัวข้อ cell" }); return; }
    if (seen.has(slug)) warnings.push({ line: i + 1, problem: `slug '${slug}' is on the agenda twice` });
    seen.add(slug);
    const next = statusFor(slug, known, current);
    if (write && next.status !== current) {
      lines[i] = line.slice(0, start) + ` ${next.status} ` + line.slice(end) + (cr ? "\r" : "");
      written++;
    }
    topics.push({
      line: i + 1,
      order: cells[0].trim(),
      title: cells[1].replace(/\(?`[^`]*`\)?/g, "").trim(),
      slug,
      ...next,
      review: REVIEW_RE.test(cells[2] || ""),
    });
  });
  if (written) writeFileAtomic(file, lines.join("\n"));
  return { file: toPosix(path.relative(root, file)), topics, warnings, written };
}

function initAgenda(root) {
  const file = path.join(discussDir(root), AGENDA_FILE);
  let created = false;
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, fs.readFileSync(AGENDA_TEMPLATE, "utf8"), { flag: "wx" });
    created = true;
  }
  return { created, ...agenda(root, { write: true }) };
}

function check(root, ref) {
  if (!ref) throw new Error("check: give a document id (01) or file path");
  const byId = docFiles(root).find((f) => FILE_RE.exec(path.basename(f))[1] === ref.padStart(2, "0"));
  const full = /^\d+$/.test(ref) ? byId : path.resolve(root, ref);
  if (!full || !fs.existsSync(full)) throw new Error(`check: no discussion document ${ref}`);
  return inspect(root, full);
}

/** Project files to search: git's tracked and untracked-but-not-ignored files, or a walk without git. */
function projectFiles(root) {
  const listed = run("git ls-files -co --exclude-standard -z -- .", root, 15000);
  // The copy of mflow for the web (.claude/skills/mflow/) is the plugin, not the project.
  const own = (f) => !f.startsWith(".claude/skills/mflow/");
  if (listed !== null) return listed.split("\0").filter(Boolean).filter(own);
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (/^(\.git|node_modules|bin|obj|dist)$/.test(e.name)) continue;
      const rel = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory()) walk(rel);
      else out.push(rel);
    }
  };
  walk("");
  return out.filter(own);
}

/**
 * Every line that cites a discussion doc by its path, outside the discussion folder, the AI inbox and
 * .mflow: the destinations an approve wrote carry "(<discussDir>/NN-<slug>.md)", and Backlog tasks it
 * created carry the path as their ref. An approve that stopped partway reads this to skip what is
 * already in place instead of writing it twice.
 */
function cited(root, ref) {
  const doc = check(root, ref);
  const cfg = loadConfig(root);
  const skip = [cfg.discussDir, cfg.inboxDir, ".mflow"].map((d) => d.replace(/\/+$/, "") + "/");
  const hits = [];
  for (const file of projectFiles(root)) {
    const rel = toPosix(file);
    if (skip.some((d) => rel.startsWith(d))) continue;
    const full = path.join(root, rel);
    let text;
    try {
      if (fs.statSync(full).size > 1024 * 1024) continue;
      text = fs.readFileSync(full, "utf8");
    } catch { continue; }
    if (text.includes("\0") || !text.includes(doc.file)) continue;
    text.split(/\r?\n/).forEach((line, i) => {
      if (line.includes(doc.file)) hits.push({ file: rel, line: i + 1, text: line.trim().slice(0, 200) });
    });
  }
  return { doc: doc.file, status: doc.status, revision: doc.revision, cited: hits };
}

/** The discussion docs a change cites, from every Markdown file in its folder (live or archived). */
function docsOfChange(root, name) {
  const foldersIn = (top) => {
    const changes = path.join(top, "openspec", "changes");
    const archive = path.join(changes, "archive");
    const archived = fs.existsSync(archive) ? fs.readdirSync(archive).filter((d) => d.endsWith(`-${name}`)).map((d) => path.join(archive, d)) : [];
    return [path.join(changes, name), ...archived].filter((d) => fs.existsSync(d));
  };
  let dirs = foldersIn(root);
  // Since 0.73.0 a proposal is written on feat/<change> in its worktree, so before the merge only that worktree has it.
  if (!dirs.length) {
    try {
      const w = listWorktrees(root).worktrees.find((x) => x.branch === `feat/${name}`);
      if (w) dirs = foldersIn(w.dir);
    } catch { /* not a git repository */ }
  }
  if (!dirs.length) throw new Error(`checks: no change '${name}' in openspec/changes or its archive, here or in the worktree of feat/${name}`);
  const dir = loadConfig(root).discussDir.replace(/\/+$/, "");
  const re = new RegExp(`${dir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/\\d{2,}-[a-z0-9-]+\\.md`, "g");
  const found = new Set();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith(".md")) for (const m of (readText(full) || "").matchAll(re)) found.add(m[0]);
    }
  };
  dirs.forEach(walk);
  return [...found].sort();
}

/** A YAML list under `key:` in a Backlog task's frontmatter (the shared parser reads scalars only). */
export function fmList(text, key) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] || "";
  const lines = fm.split(/\r?\n/);
  const at = lines.findIndex((l) => new RegExp(`^${key}:`).test(l));
  if (at < 0) return [];
  const inline = /^[^:]+:\s*\[(.*)\]\s*$/.exec(lines[at]);
  if (inline) return inline[1].split(",").map((s) => s.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean);
  const out = [];
  for (const l of lines.slice(at + 1)) {
    const item = /^\s+-\s+(.*)$/.exec(l);
    if (!item) break;
    out.push(item[1].trim().replace(/^['"]|['"]$/g, ""));
  }
  return out;
}

/**
 * The open checks in use: Backlog tasks titled `ทดสอบใช้งาน…` that cite a discussion doc and are not Done,
 * with the acceptance criteria still unticked. Only for the docs named, or the docs a change cites.
 */
function checks(root, argv) {
  const ci = argv.indexOf("--change");
  const change = ci >= 0 ? argv[ci + 1] : null;
  if (ci >= 0 && !change) throw new Error("checks: --change needs a change name");
  const ids = argv.filter((a, i) => /^\d+$/.test(a) && (ci < 0 || i !== ci + 1)).map((a) => a.padStart(2, "0"));
  const dir = loadConfig(root).discussDir.replace(/\/+$/, "");
  const wanted = change ? docsOfChange(root, change) : null;
  const tasksDir = path.join(root, "backlog", "tasks");
  const open = [];
  for (const f of fs.existsSync(tasksDir) ? fs.readdirSync(tasksDir).filter((n) => n.endsWith(".md")).sort() : []) {
    const text = readText(path.join(tasksDir, f)) || "";
    const fm = frontmatter(text);
    const title = (fm.title || "").replace(/^['"]|['"]$/g, "");
    if (!title.startsWith("ทดสอบใช้งาน") || /^done$/i.test(fm.status || "")) continue;
    const docs = fmList(text, "references").map((r) => r.replace(/\\/g, "/")).filter((r) => r.startsWith(`${dir}/`));
    if (!docs.length) continue;
    if (wanted && !docs.some((d) => wanted.includes(d))) continue;
    if (ids.length && !docs.some((d) => ids.includes(FILE_RE.exec(path.basename(d))?.[1]))) continue;
    const ac = /<!-- AC:BEGIN -->([\s\S]*?)<!-- AC:END -->/.exec(text)?.[1] ?? text;
    const unticked = [...ac.matchAll(/^- \[ \] (.*)$/gm)].map((m) => m[1].trim().slice(0, 160));
    const ticked = [...ac.matchAll(/^- \[[xX]\] /gm)].length;
    open.push({ task: fm.id || f.replace(/\.md$/, ""), title, status: fm.status || "", file: `backlog/tasks/${f}`, docs, ticked, unticked });
  }
  return { change, docs: wanted, open };
}

function create(root, argv) {
  const [slug, ...rest] = argv;
  if (!slug || !SLUG_RE.test(slug)) {
    throw new Error("new: slug must be lowercase ASCII kebab-case, e.g. access-control");
  }
  const opts = {};
  for (let i = 0; i < rest.length; i++) if (rest[i].startsWith("--")) opts[rest[i].slice(2)] = rest[++i] ?? "";
  // A frozen doc (approved, superseded, dropped) may be followed by a new doc on the same topic;
  // only one draft per topic may be open at a time.
  const openDraft = docFiles(root)
    .map((f) => inspect(root, f))
    .find((d) => d.slug === slug && d.status === "draft");
  if (openDraft) throw new Error(`new: ${openDraft.file} is still a draft on '${slug}'; revise it instead`);
  const id = nextId(root);
  const today = new Date().toISOString().slice(0, 10);
  const content = fs.readFileSync(TEMPLATE, "utf8")
    .replaceAll("{{ID}}", id)
    .replaceAll("{{SLUG}}", slug)
    .replaceAll("{{TITLE}}", opts.title || slug)
    .replaceAll("{{SOURCES}}", opts.sources || "")
    .replaceAll("{{DATE}}", today);
  const dest = path.join(discussDir(root), `${id}-${slug}.md`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content, { flag: "wx" });
  // Keep the agenda's status cells current; tell the caller when this topic is not on it yet.
  const synced = agenda(root, { write: true });
  return {
    created: toPosix(path.relative(root, dest)),
    id,
    onAgenda: synced ? synced.topics.some((t) => t.slug === slug) : null,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = findRoot(process.env.CLAUDE_PROJECT_DIR || process.cwd()) || process.cwd();
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    let out;
    if (cmd === "list") out = list(root);
    else if (cmd === "check") out = check(root, rest[0]);
    else if (cmd === "new") out = create(root, rest);
    else if (cmd === "cited") out = cited(root, rest[0]);
    else if (cmd === "checks") out = checks(root, rest);
    else if (cmd === "decisions") out = decisionsOf(root);
    else if (cmd === "agenda" && rest[0] === "init") out = initAgenda(root);
    else if (cmd === "agenda") {
      out = agenda(root, { write: true }) ?? { exists: false, hint: "no AGENDA.md yet: run `discuss.mjs agenda init`" };
    }
    else throw new Error("usage: discuss.mjs list | check <NN|file> | new <slug> [--title ...] [--sources ...] | cited <NN|file> | checks [<NN> ...] [--change <name>] | decisions | agenda [init]");
    process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  } catch (err) {
    process.stderr.write(String(err.message || err) + "\n");
    process.exit(1);
  }
}
