# Style: diagrams that read the same everywhere

## One meaning per colour and line

| Flow kind | Line | Meaning |
|---|---|---|
| `req` | blue, solid | a request the user waits for, or data written in the main path |
| `async` | amber, dashed | queue, event, scheduled or background work |
| `ops` | grey, dotted | log shipping, deploy, monitoring |
| `auth` | teal, solid | login, token, identity |
| `trans` | purple, dashed | one-time migration or transfer |
| `alert` | red, solid | an alert to people |
| `query` | green, dashed | reading for investigation or reports |

Boxes by kind: actor (plain box with person / phone icon), edge (orange outline), app (plain), data (green icon), external (purple dashed). Mermaid views use the same kinds through `classDef` (generated). Say the legend once per diagram.

## Colour: the house look

The svgkit pages and the Mermaid themes share one palette (the cloud-architecture diagrams use the same one), in light and dark:

- **System box:** solid outline with a coloured tab (`system.cloud`: AWS orange, Azure blue, GCP blue, neutral grey) carrying `system.boundary_label`.
- **Zones** (`zones[].style`): `vpc` dashed outline · `public` blue fill (load balancer, NAT) · `app` pale blue (app subnets) · `data` green (database, cache) · `endpoint` lilac (private endpoints) · `egress` sand (NAT, outbound) · `account` purple box (a separate account such as a log archive). Nest with `parent`: VPC → subnets, like a real cloud diagram. A node outside every zone is placed below the zones in its column, so a zone's box covers only its members.
- **Chips and tiles** (`nodes[].chips`, `nodes[].tiles`): the containers on a server as chips, shared services as a tile grid, as on the cloud-architecture pages. Keep chips to ≤ 12 characters so two fit per line, tiles to ≤ 8 per box.
- **Icons** take the colour of what they are: server blue, database and storage green, cache red, function and queue amber, shared services orange, identity teal, alerts red, search green, partners purple.
- **Mermaid:** `assets/mermaid-light.json` and `assets/mermaid-dark.json` (theme `base` with the same tokens and the Thai font). The diagram book picks one by the reader's colour scheme; mermaid-cli takes `-c "${CLAUDE_PLUGIN_ROOT}/assets/mermaid-light.json"`; `model_to_mermaid.py … --init` writes the light theme into the file for Markdown viewers that render Mermaid (GitHub). Node kinds colour only strokes, so fills follow the theme in both modes.

## Layout

- Read left → right: people on the left, the system in the middle, other systems on the right. Time runs top → bottom in sequences.
- At most ~12–14 nodes per view. More than that: split by zone, by scenario or by audience.
- Arrows orthogonal (svgkit `M … H … V …`); a line that must cross another goes over a `bridge`. Long jumps travel in the free band between rows (`model_to_svg.py` does this).
- Number flows in story order and repeat the number in the list under the diagram; hovering a list item highlights its path on svgkit pages.
- Zones (network, account, trust) are dashed boxes with a title; the system boundary is the solid box with a tab.

## Words

- Node names: what the reader calls it (≤ ~22 characters per 200 px box); technology goes in the grey second line.
- Flow labels: what moves ("รูปงานซ่อม", "ค่าใช้จ่ายทุกคืน"), plus the protocol only when it matters to the reader.
- Captions: one sentence on what the diagram shows; "how to read" bullets explain symbols that are not obvious; open questions stay visible.
- The same thing has the same name in every diagram, the README and the book.

## Mermaid notes

- Quote labels with Thai or punctuation: `id["ข้อความ (ตัวอย่าง)"]`; line break with `<br/>`; `#quot;` for a double quote.
- State ids ASCII with display names: `state "ใหม่" as New`. ER entity display name: `Request["งานซ่อม"]`.
- Render check: `npx -y @mermaid-js/mermaid-cli@11.4.2 -i x.mmd -o x.png -c "${CLAUDE_PLUGIN_ROOT}/assets/mermaid-light.json" -w 1400 -b white`. When Chromium is missing or sandboxed, pass `-p pp.json` with `{"executablePath": "<chrome>", "args": ["--no-sandbox"]}` (a Playwright Chromium works). Thai renders with the system's Thai font; install one (e.g. Noto Sans Thai) on a server without it.
- Gantt: real dates with `dateFormat YYYY-MM-DD`, `axisFormat W%W`, `tickInterval 1week`, `weekday monday`; numeric dates are unreliable.
- In the book, Mermaid renders in the browser (jsDelivr script, or natively in an artifact viewer with `--artifact`). For Word / PowerPoint, export PNG with mermaid-cli.

## svgkit pages

- Start from `model_to_svg.py` output or [the cloud-architecture example](../../cloud-architecture/examples/example_architecture.py); keep geometry in named constants.
- `page(cloud=…)` sets the accent; light and dark themes come from the shared CSS.
- Export: `export_svg.py` (light theme, standalone) then `shot.js svg … 2` for a PNG at double scale for documents.
- Check each page with `shot.js page`: light, dark and 400 px phone; `scrollWidth` must equal the viewport.
