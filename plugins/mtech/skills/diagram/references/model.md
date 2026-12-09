# The system model (`model.json`)

One JSON file describes the system; every diagram is a view of it. Complete example: [../examples/model.example.json](../examples/model.example.json). A view with other layers (logging, integration, deployment) gets its own model file: [../examples/logging.model.json](../examples/logging.model.json).

## Fields

| Field | Shape | Used by |
|---|---|---|
| `system` | `{id, name, summary, cloud, boundary_label, sources[]}` — `cloud` is `aws`, `azure`, `gcp` or `neutral` (tab and border colour); `boundary_label` is the text on the system box tab (e.g. `AWS Region · ap-southeast-7 · Bangkok`, default the name); `sources` lists what the model was built from | every view, book footer |
| `layers` | ordered kinds, default `["actor", "edge", "app", "data", "external"]`; any words work for other views (`["source", "collect", "store", "notify"]`) | column order in the layered SVG |
| `layer_names` | `{kind: heading}` to override the column headings | layered SVG |
| `boundary` | kinds drawn inside the system box, default `["edge", "app", "data"]` | layered SVG, context view |
| `zones` | `[{id, name, style, parent}]` — a network, account or trust boundary; `style` is `vpc` (dashed outline, default), `public` (blue fill), `app` (pale blue), `data` (green), `endpoint` (lilac), `egress` (sand), `account` (solid purple box) or `plain`; `parent` nests a zone (subnets inside a VPC) | boxes (SVG), subgraphs (Mermaid) |
| `nodes` | `[{id, name, kind, icon, tech, note, zone, style, chips, tiles}]` — `kind` is one of `layers`; `style` borrows the look of another kind (`actor`, `edge`, `app`, `data`, `external`); `chips` lists short labels drawn under the title (the containers on a server, the modules of an app: two per line when each is ≤ 12 characters); `tiles` is a grid of `{icon, name, note}` (a "Shared services" box); the node and its row grow to fit | all views (chips and tiles: layered SVG) |
| `flows` | `[{id, from, to, label, kind, text}]` — `id` is the number on the arrow; `kind` is `req`, `async`, `ops`, `auth`, `trans`, `alert` or `query`; `text` is the sentence in the numbered list | context, containers, layered SVG |
| `scenarios` | `[{id, name, steps[]}]` — step `{from, to, msg, async?, reply?}` or `{note, over: [ids]}` | sequence |
| `states` | `[{id, name, initial, final[], labels{}, transitions[{from, to, on}]}]` — state ids in ASCII, display names in `labels` | state |
| `entities` | `[{id, name, fields["<type> <name> [PK|FK|UK]"]}]` | ER |
| `relations` | `[{from, to, card, label}]` — `card` is `1-1`, `1-n`, `n-1`, `n-n`, `1-0..1` or `1-1..n` | ER |
| `questions` | strings: everything the sources do not settle | book, SVG page |

Icons: `user`, `phone`, `partner`, `insurer`, `onprem`, `git`, `globe`, `lb`, `nat`, `server`, `fn`, `db`, `cache`, `blob`, `box`, `vault`, `chart`, `shield`, `backup`, `id`, `clock`, `dns`, `log`, `bell`, `search`, `trace`, `radar`, `lock`, `vpn`, `pin`.

## Building it from sources

| In the source | Becomes |
|---|---|
| a role, a person, a partner company ("ผู้เช่า", "ฝ่ายบัญชี", "Lucky") | `actor` node, or `external` when it is another system |
| an app, screen set, service, job, database, queue, bucket, third-party API | `edge` / `app` / `data` / `external` node with `tech` when named |
| "sends", "calls", "uploads", "notifies", "exports nightly" between two of them | a numbered `flow`; nightly / queued / fire-and-forget is `async` |
| login, token, OTP | `auth` flow |
| a walkthrough ("when a tenant reports…, then…") | a `scenario` with ordered steps |
| a status column, lifecycle words (new → assigned → done), approval rules | a `states` machine; each rule is a transition with `on` |
| a record or form with fields | an `entity`; "has many", "belongs to" are `relations` |
| anything unclear, contradictory or missing (who, how often, which format) | a `questions` entry |

Number flows in reading order of the main story (1 = the first thing a user does). Keep ids short ASCII (`api`, `db`, `erp`); names are what readers see. When reading code, cite the file path in the node `note` only if the audience is developers.

## Check

`model_to_mermaid.py check model.json` reports errors (unknown ids, undeclared zones, unreachable states, bad cardinalities or field formats) and warnings (nodes no flow touches, flows without text, transitions without a trigger, final states with outgoing transitions). Fix errors before drawing; a warning stays only when it is true of the system.
