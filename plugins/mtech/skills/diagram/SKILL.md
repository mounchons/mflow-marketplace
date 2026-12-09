---
name: diagram
description: Explain a system with a consistent set of diagrams built from requirements, code, notes or the conversation — context, architecture, sequence, state, data model, integration, logging and alert flow, deployment and more — as Mermaid, SVG and HTML with a diagram book that explains each one.
disable-model-invocation: true
argument-hint: "[source: requirement file | folder | this conversation] [diagram types or 'set'] [audience: customer | dev | ops]"
---

# Diagrams that explain a system

Turn what is known about a system into diagrams a reader understands without the author in the room. Every diagram comes from one **system model** (`model.json`), so names, numbers and arrows agree across the whole set, and every diagram carries its own explanation.

Write labels and explanations in the user's language. Every `references/…` and `examples/…` path here means `${CLAUDE_PLUGIN_ROOT}/skills/diagram/<path>`; the scripts are the plugin's shared kit in `${CLAUDE_PLUGIN_ROOT}/scripts/`. Outputs go into the user's project (by default `docs/<topic>/diagrams/`), never into the plugin.

## Ground rules

- **Source-backed.** Each node, flow, state and entity traces to a source (a requirement line, a file path, the user's words). What the sources do not say goes into `questions`; a diagram shows a gap as a question, never as an invented box.
- **One model, many views.** Change the model first, then regenerate; a hand-edited diagram keeps the model's names exactly.
- **Explained.** Every diagram ships with a caption (what it shows), how to read it, and numbered steps where it has flows.
- **Credentials stay out.** Hosts, IPs and secrets seen in code or documents are named by role ("ERP SFTP server"), never by value.

## Steps

1. **Purpose.** Read the sources. Name the audience (customer / executive, developers, operations, auditor) and the questions the diagrams must answer. Done when both are written at the top of the book file.

2. **Model** with [references/model.md](references/model.md): write `model.json` (actors, nodes by layer, zones, numbered flows, scenarios, state machines, entities, relations, questions). Run `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/model_to_mermaid.py" check model.json`. Done when it reports 0 errors and every warning is fixed or accepted on purpose.

3. **Choose the set** with [references/catalog.md](references/catalog.md). Default set to explain a system: context → architecture → one sequence per key scenario → one state diagram per stateful record → data model, plus integration, logging / alert and deployment when the sources cover them. Done when each chosen diagram names the reader question it answers.

4. **Draft.**
   - Mermaid views: `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/model_to_mermaid.py" all model.json <dir>/mmd`.
   - Architecture or any layered view (logging, integration, deployment): `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/model_to_svg.py" model.json <dir>/<name>.html` — a separate model file per view when its layers differ ([examples/logging.model.json](examples/logging.model.json)).
   - A view that needs a hand layout: an svgkit generator (`${CLAUDE_PLUGIN_ROOT}/scripts/svgkit.py`) following [references/style.md](references/style.md).
   - Cloud cost maps and migration plans belong to `/mtech:cloud-architecture`.

5. **Refine** with [references/style.md](references/style.md): give zones their styles (VPC → app / data subnets), `system.boundary_label`, `chips` for what runs inside a server and `tiles` for shared services, so the look matches the house style; split crowded views (more than ~12 nodes or crossing lines that hide the story), shorten labels, keep the model's names. Done when a reader can follow each numbered flow without asking.

6. **Explain.** Write the book file ([examples/book.example.json](examples/book.example.json)): per diagram a caption, how-to-read bullets and the numbered steps; the model's questions at the end. Build it: `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/diagram_book.py" book.json <dir>/index.html` (add `--artifact` for a page published through an artifact tool).

7. **Check.** Render every `.mmd` with mermaid-cli (zero errors), export each svgkit page (`export_svg.py`, then `shot.js svg … 2` for PNG) and screenshot pages and the book (`shot.js page`): light, dark and phone width, no overlaps, no horizontal overflow. Done when all render, the numbers on arrows match the lists, and every model question appears in the book.

8. **Deliver.** Put `.mmd`, `.svg`, `.png`, `.html` and `model.json` in the project's diagrams folder; add a README section with the PNGs and a link to the book; publish the book when an artifact tool is available; commit following the repo's conventions.

## Tooling

**Python:** the scripts need Python 3.10 or newer. Before the first script, find the interpreter once: the first of `python3 --version`, `python --version` and, on Windows, `py -3 --version` that prints 3.10 or newer. Use it wherever this skill writes `python3`. When none answers, say so and stop before the scripts.

| Need | Command |
|---|---|
| Check the model | `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/model_to_mermaid.py" check model.json` |
| Mermaid views | `… model_to_mermaid.py all model.json <out-dir>` (or `context`, `containers`, `sequence <id>`, `state <id>`, `er` to stdout; add `--init` for GitHub-rendered Markdown) |
| Layered SVG page | `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/model_to_svg.py" model.json out.html [--cloud aws]` |
| Diagram book | `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/diagram_book.py" book.json out.html [--artifact]` |
| Standalone SVG | `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/export_svg.py" page.html out.svg` |
| PNG / visual check | `node "${CLAUDE_PLUGIN_ROOT}/scripts/shot.js" svg out.svg out.png <w> <h> 2` · `node "${CLAUDE_PLUGIN_ROOT}/scripts/shot.js" page page.html <prefix>` |
| Render Mermaid | `npx -y @mermaid-js/mermaid-cli@11.4.2 -i x.mmd -o x.png -c "${CLAUDE_PLUGIN_ROOT}/assets/mermaid-light.json" -w 1400 -b white` (the [references/style.md](references/style.md) Mermaid section has the Chromium and font notes) |

Requirements: Python 3.10 or newer; Node 20+ with Playwright + Chromium for screenshots and mermaid-cli.
