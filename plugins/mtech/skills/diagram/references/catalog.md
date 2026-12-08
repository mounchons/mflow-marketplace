# Catalog: which diagram answers which question

Pick by the reader's question, not by habit. One diagram, one question. Engine: **M** = Mermaid generated from the model (`model_to_mermaid.py`), **L** = layered SVG from the model (`model_to_svg.py`), **H** = hand-placed svgkit page, **T** = a table, not a drawing.

| Diagram | Answers | Best for | Engine | From the model | Recipe and pitfalls |
|---|---|---|---|---|---|
| System context | Who uses the system and which other systems does it talk to? | customer, executive | M `context` | actors, externals, flows (internals collapse to one box) | One box for the system; at most ~10 neighbours; labels say what is exchanged, not the protocol only |
| Architecture (containers) | What are the parts, where do they run, how does data move? | everyone | L (presentation), M `containers` (quick look) | nodes, zones, flows | Numbered arrows + numbered list; split when over ~14 nodes; zones show trust boundaries (VPC with app / data subnets, styled as in style.md) |
| Component | What is inside one app (modules, layers)? | developers | M flowchart by hand or H | a model file for that app | Only for the app being changed; name modules as the code does |
| Deployment / network | Which servers, subnets, regions, accounts; what is public? | ops, security | H (cloud-architecture style) or L with zones | nodes with `zone`, network flows | Show the internet entry, private subnets, egress IP; cloud-specific sizes in notes |
| Request / data flow | What happens, in order, for one kind of request? | developers, ops | L or H with numbered flows | flows filtered to one story | Number in time order; one colour per meaning (see style) |
| Sequence | Who calls whom, in what order, sync or async, for one scenario? | developers, testers, customer for key journeys | M `sequence <id>` | `scenarios` | One scenario per diagram; notes for human steps; replies only where they matter |
| Business process (swimlane) | Which role does what, where are hand-offs and approvals? | customer, business owner | M flowchart with one `subgraph` per role (written by hand from the scenario) | scenarios + actors | Verbs in boxes, decisions as `{…?}`; keep system internals out |
| State machine | Which statuses can a record have and what moves it? | customer, developers, testers | M `state <id>` | `states` | Display names via `labels`; every transition has its trigger; mark final states |
| Data model (ER) | What records exist and how are they related? | developers, DBA | M `er` | `entities`, `relations` | Key fields only for customers; full fields for developers |
| Integration map | Which partners, which direction, protocol, schedule, auth, IP allow-list? | ops, partners | L (own model: layers `partner`, `gateway`, `system`) + T | external nodes, flows with schedule in label | Add a table: partner · direction · protocol · schedule · auth · contact |
| Logging and monitoring | Where does each log go, how long is it kept, who is alerted? | ops, auditor | L (own model, see logging example) or H | log sources, collectors, stores, notify | Show retention in notes; alerts red; investigation (query) green |
| Alert routing | Which alert reaches whom, how fast? | ops, customer (SLA) | T + small L | alarm nodes, notify nodes | Table: category · condition · level · channel · response time |
| Security / login flow | How does login, token and MFA work? | security, developers | M sequence (scenario of the login) | `auth` flows as a scenario | Show token lifetimes and where secrets live, never values |
| Roles and permissions | Who may do what? | customer, auditor | T | actors × screens / actions | A matrix beats a diagram |
| Roadmap / timeline | What happens when? | customer, PM | M `gantt` (real dates + `weekday monday`) | — | Keep to phases; dependencies as order, not arrows |
| User journey | How does a user feel through the steps? | product, customer | M `journey` | scenario | Use only with real feedback scores |

## Default sets

- **Explain the system to a customer:** context → architecture → 1–3 key sequences → state of the main record → integration map table → open questions.
- **Developer onboarding:** architecture → components of the main app → sequences of the main flows → ER → logging.
- **Operations hand-over:** deployment → logging and monitoring → alert routing table → integration map with schedules.
