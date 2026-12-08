"""System model (JSON) → Mermaid diagrams, plus a consistency check.

    python3 model_to_mermaid.py check model.json                 # errors exit 1, warnings print only
    python3 model_to_mermaid.py context model.json               # actors → system → external systems
    python3 model_to_mermaid.py containers model.json            # every node, grouped by system / zone, numbered flows
    python3 model_to_mermaid.py sequence model.json <scenario>   # one scenario as a sequence diagram
    python3 model_to_mermaid.py state model.json <machine>       # one state machine
    python3 model_to_mermaid.py er model.json                    # entities and relations
    python3 model_to_mermaid.py all model.json <out-dir>         # every diagram above as <name>.mmd
    add --init to any view to start each file with the light theme as a %%{init}%% line, for Markdown
    that renders Mermaid itself (GitHub, Azure DevOps); leave it off for the diagram book and mermaid-cli,
    which apply assets/mermaid-light.json and mermaid-dark.json.

Model format: skills/diagram/references/model.md. Output is a starting point: keep the .mmd files in
the project and edit them by hand when the layout needs help, but change names in the model first so
every diagram keeps the same names.
"""
import sys

if sys.version_info < (3, 10):
    sys.exit("mtech needs Python 3.10 or newer, found %d.%d: run it with python3, python or py -3" % sys.version_info[:2])
# Thai text and arrows must print on Windows too, where a console or pipe defaults to cp1252 / cp874.
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

import json
import os
import re

INTERNAL = {"edge", "app", "data"}
ASYNC = {"async", "ops", "trans", "query", "alert"}
CARD = {"1-1": "||--||", "1-n": "||--o{", "n-1": "}o--||", "n-n": "}o--o{", "1-0..1": "||--o|", "1-1..n": "||--|{"}
SHAPE = {  # kind → (open, close) of a Mermaid flowchart node
    "actor": ('(["', '"])'), "edge": ('("', '")'), "app": ('["', '"]'), "data": ('[("', '")]'), "external": ('{{"', '"}}'),
}
# strokes only: fills come from the theme (assets/mermaid-light.json / -dark.json), so a view reads in both
CLASSDEF = """    classDef actor stroke:#2F80D0,stroke-width:1.5px
    classDef edge stroke:#D98A1A,stroke-width:2px
    classDef app stroke:#6B7584,stroke-width:1.2px
    classDef data stroke:#2E9B6B,stroke-width:1.5px
    classDef external stroke:#A86BC0,stroke-width:1.5px,stroke-dasharray: 5 4
    classDef system stroke:#7C8899,stroke-width:2px"""


def mid(s):
    return re.sub(r"[^A-Za-z0-9_]", "_", str(s))


def q(s):
    return str(s).replace('"', "#quot;").replace("\n", "<br/>")


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def check(m):
    errors, warnings = [], []
    nodes = {n["id"]: n for n in m.get("nodes", [])}
    if len(nodes) != len(m.get("nodes", [])):
        errors.append("duplicate node ids")
    layers = set(m.get("layers", ["actor", "edge", "app", "data", "external"]))
    zones = {z["id"] for z in m.get("zones", [])}
    for n in nodes.values():
        if n.get("kind") not in layers:
            errors.append(f"node {n['id']}: kind '{n.get('kind')}' is not one of layers {sorted(layers)}")
        if n.get("zone") and n["zone"] not in zones:
            errors.append(f"node {n['id']}: zone '{n['zone']}' is not declared in zones")
    seen = set()
    for f in m.get("flows", []):
        for end in ("from", "to"):
            if f.get(end) not in nodes:
                errors.append(f"flow {f.get('id')}: {end} '{f.get(end)}' is not a node")
        if f.get("id") in seen:
            errors.append(f"flow id {f.get('id')} used twice")
        seen.add(f.get("id"))
        if not f.get("text"):
            warnings.append(f"flow {f.get('id')}: no text (the numbered list explains each flow)")
    used = {f.get("from") for f in m.get("flows", [])} | {f.get("to") for f in m.get("flows", [])}
    for n in nodes:
        if n not in used:
            warnings.append(f"node {n}: no flow touches it")
    for s in m.get("scenarios", []):
        for i, st in enumerate(s.get("steps", []), 1):
            for p in [st.get("from"), st.get("to")] + list(st.get("over", [])):
                if p and p not in nodes:
                    errors.append(f"scenario {s['id']} step {i}: '{p}' is not a node")
    for sm in m.get("states", []):
        names = {sm.get("initial")} | set(sm.get("final", [])) | {t["from"] for t in sm.get("transitions", [])} | {t["to"] for t in sm.get("transitions", [])}
        for t in sm.get("transitions", []):
            if not t.get("on"):
                warnings.append(f"state {sm['id']}: {t['from']} → {t['to']} has no trigger ('on')")
        reach, todo = {sm.get("initial")}, [sm.get("initial")]
        while todo:
            cur = todo.pop()
            for t in sm.get("transitions", []):
                if t["from"] == cur and t["to"] not in reach:
                    reach.add(t["to"]); todo.append(t["to"])
        for s_ in sorted(x for x in names - reach if x):
            errors.append(f"state {sm['id']}: '{s_}' cannot be reached from '{sm.get('initial')}'")
        for fin in sm.get("final", []):
            if any(t["from"] == fin for t in sm.get("transitions", [])):
                warnings.append(f"state {sm['id']}: final state '{fin}' has outgoing transitions")
    ents = {e["id"] for e in m.get("entities", [])}
    for r in m.get("relations", []):
        for end in ("from", "to"):
            if r.get(end) not in ents:
                errors.append(f"relation {r.get('from')}→{r.get('to')}: '{r.get(end)}' is not an entity")
        if r.get("card") not in CARD:
            errors.append(f"relation {r.get('from')}→{r.get('to')}: card must be one of {list(CARD)}")
    for e in m.get("entities", []):
        for fld in e.get("fields", []):
            parts = fld.split()
            if len(parts) < 2 or (len(parts) > 2 and parts[2] not in ("PK", "FK", "UK")):
                errors.append(f"entity {e['id']}: field '{fld}' must be '<type> <name> [PK|FK|UK]'")
    return errors, warnings


def look(n):
    """The kind whose shape and colour a node uses: its `style`, else its kind, else app."""
    k = n.get("style", n.get("kind"))
    return k if k in SHAPE else "app"


def inside(m):
    return set(m.get("boundary", INTERNAL))


def node_line(n, label=None):
    o, c = SHAPE[look(n)]
    text = label or (n["name"] + (f"<br/><small>{n['tech']}</small>" if n.get("tech") else ""))
    return f"    {mid(n['id'])}{o}{q(text)}{c}:::{look(n)}"


def arrow(kind):
    return "-.->" if kind in ASYNC else "-->"


def context(m):
    nodes = {n["id"]: n for n in m["nodes"]}
    sysid = mid(m["system"]["id"])
    out = ["flowchart LR", f'    {sysid}["{q(m["system"]["name"])}"]:::system']
    box = inside(m)
    for n in m["nodes"]:
        if n["kind"] not in box:
            out.append(node_line(n, n["name"] + (f"<br/><small>{n['note']}</small>" if n.get("note") else "")))
    edges = {}
    for f in m.get("flows", []):
        a, b = nodes[f["from"]], nodes[f["to"]]
        ea = sysid if a["kind"] in box else mid(a["id"])
        eb = sysid if b["kind"] in box else mid(b["id"])
        if ea == eb:
            continue
        key = (ea, eb)
        edges.setdefault(key, {"labels": [], "kind": f.get("kind", "req")})
        lab = f.get("label", "")
        if lab and lab not in edges[key]["labels"]:
            edges[key]["labels"].append(lab)
    for (a, b), v in edges.items():
        lab = " · ".join(v["labels"])
        out.append(f'    {a} {arrow(v["kind"])}' + (f'|"{q(lab)}"|' if lab else "") + f" {b}")
    out.append(CLASSDEF)
    return "\n".join(out) + "\n"


def containers(m):
    nodes = m["nodes"]
    zones = {z["id"]: z for z in m.get("zones", [])}
    box = inside(m)
    out = ["flowchart LR"]
    for n in nodes:
        if n["kind"] not in box and look(n) != "external":
            out.append(node_line(n))
    out.append(f'    subgraph {mid(m["system"]["id"])}_box["{q(m["system"]["name"])}"]')
    out.append("    direction LR")
    for n in nodes:
        if n["kind"] in box and not n.get("zone"):
            out.append("  " + node_line(n))
    def zone_block(zid, depth):
        members = [n for n in nodes if n.get("zone") == zid and n["kind"] in box]
        kids = [c for c in zones if zones[c].get("parent") == zid]
        body = []
        for c in kids:
            body += zone_block(c, depth + 1)
        body += ["  " * depth + node_line(n) for n in members]
        if not body:
            return []
        pad = "  " * depth
        return [f'{pad}    subgraph {mid(zid)}["{q(zones[zid]["name"])}"]'] + body + [f"{pad}    end"]
    for zid in zones:
        if zones[zid].get("parent") not in zones:
            out += zone_block(zid, 1)
    out.append("    end")
    for n in nodes:
        if n["kind"] not in box and look(n) == "external":
            out.append(node_line(n))
    for f in m.get("flows", []):
        lab = f"{f['id']}. {f.get('label', '')}".strip()
        out.append(f'    {mid(f["from"])} {arrow(f.get("kind", "req"))}|"{q(lab)}"| {mid(f["to"])}')
    out.append(CLASSDEF)
    return "\n".join(out) + "\n"


def sequence(m, sid):
    s = next((x for x in m.get("scenarios", []) if x["id"] == sid), None)
    if not s:
        sys.exit(f"no scenario '{sid}' (have: {[x['id'] for x in m.get('scenarios', [])]})")
    nodes = {n["id"]: n for n in m["nodes"]}
    order = []
    for st in s["steps"]:
        for p in [st.get("from"), st.get("to")] + list(st.get("over", [])):
            if p and p not in order:
                order.append(p)
    out = ["sequenceDiagram", "    autonumber"]
    for p in order:
        n = nodes[p]
        word = "actor" if n["kind"] == "actor" else "participant"
        out.append(f"    {word} {mid(p)} as {n['name'].replace(':', ' ')}")
    for st in s["steps"]:
        if "note" in st:
            over = ",".join(mid(p) for p in st.get("over", order[:1]))
            out.append(f"    Note over {over}: {st['note']}")
            continue
        op = "-->>" if st.get("reply") else ("-)" if st.get("async") else "->>")
        out.append(f"    {mid(st['from'])}{op}{mid(st['to'])}: {st['msg']}")
    return "\n".join(out) + "\n"


def state(m, mid_):
    sm = next((x for x in m.get("states", []) if x["id"] == mid_), None)
    if not sm:
        sys.exit(f"no state machine '{mid_}' (have: {[x['id'] for x in m.get('states', [])]})")
    labels = sm.get("labels", {})
    names = []
    for t in sm["transitions"]:
        for s_ in (t["from"], t["to"]):
            if s_ not in names:
                names.append(s_)
    out = ["stateDiagram-v2", "    direction LR"]
    for s_ in names:
        if s_ in labels:
            out.append(f'    state "{labels[s_]}" as {mid(s_)}')
    out.append(f"    [*] --> {mid(sm['initial'])}")
    for t in sm["transitions"]:
        out.append(f"    {mid(t['from'])} --> {mid(t['to'])}" + (f": {t['on']}" if t.get("on") else ""))
    for fin in sm.get("final", []):
        out.append(f"    {mid(fin)} --> [*]")
    return "\n".join(out) + "\n"


def er(m):
    out = ["erDiagram"]
    for e in m.get("entities", []):
        head = f'{mid(e["id"])}["{e["name"]}"]' if e.get("name") else mid(e["id"])
        out.append(f"    {head} {{")
        for fld in e.get("fields", []):
            out.append(f"        {fld}")
        out.append("    }")
    for r in m.get("relations", []):
        out.append(f'    {mid(r["from"])} {CARD[r["card"]]} {mid(r["to"])} : "{r.get("label", "")}"')
    return "\n".join(out) + "\n"


def with_init(text):
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, "..", "assets", "mermaid-light.json"), encoding="utf-8") as f:
        cfg = json.load(f)
    return "%%{init: " + json.dumps(cfg, ensure_ascii=False) + "}%%\n" + text


def main(argv):
    init = "--init" in argv
    argv = [x for x in argv if x != "--init"]
    if len(argv) < 3:
        sys.exit(__doc__)
    if init:
        for name in ("context", "containers", "sequence", "state", "er"):
            globals()[name] = (lambda fn: lambda *a: with_init(fn(*a)))(globals()[name])
    cmd, model = argv[1], load(argv[2])
    if cmd == "check":
        errors, warnings = check(model)
        for w in warnings:
            print("warning:", w)
        for e in errors:
            print("error:", e)
        print(f"{len(errors)} error(s), {len(warnings)} warning(s)")
        sys.exit(1 if errors else 0)
    errors, _ = check(model)
    if errors:
        sys.exit("model has errors, run: model_to_mermaid.py check <model.json>\n" + "\n".join(errors))
    if cmd == "context":
        print(context(model), end="")
    elif cmd == "containers":
        print(containers(model), end="")
    elif cmd == "sequence":
        print(sequence(model, argv[3]), end="")
    elif cmd == "state":
        print(state(model, argv[3]), end="")
    elif cmd == "er":
        print(er(model), end="")
    elif cmd == "all":
        outdir = argv[3]
        os.makedirs(outdir, exist_ok=True)
        files = {"context.mmd": context(model), "containers.mmd": containers(model)}
        for s in model.get("scenarios", []):
            files[f"sequence-{s['id']}.mmd"] = sequence(model, s["id"])
        for sm in model.get("states", []):
            files[f"state-{sm['id']}.mmd"] = state(model, sm["id"])
        if model.get("entities"):
            files["er.mmd"] = er(model)
        for name, text in files.items():
            with open(os.path.join(outdir, name), "w", encoding="utf-8") as f:
                f.write(text)
            print("written", os.path.join(outdir, name))
    else:
        sys.exit(f"unknown command '{cmd}'\n" + __doc__)


if __name__ == "__main__":
    main(sys.argv)
