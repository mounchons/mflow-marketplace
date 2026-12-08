"""System model (JSON) → layered architecture page (svgkit HTML), a first draft to refine.

    python3 model_to_svg.py model.json out.html [--title "Name"] [--cloud aws|azure|gcp|neutral]

Columns follow model["layers"] (default actor → edge → app → data → external). Nodes stack in model
order inside their column; the internal layers (edge, app, data) sit inside a system boundary, and
zones draw a dashed box around their members. Flows become orthogonal numbered arrows; the numbered
list under the drawing carries each flow's label and text. When the draft needs a different
arrangement, copy the generated geometry into a hand-written svgkit generator.
"""
import sys

if sys.version_info < (3, 10):
    sys.exit("mtech needs Python 3.10 or newer, found %d.%d: run it with python3, python or py -3" % sys.version_info[:2])
# Thai text and arrows must print on Windows too, where a console or pipe defaults to cp1252 / cp874.
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

import argparse
import html
import json
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svgkit import Diagram, page, write  # noqa: E402

INTERNAL = {"edge", "app", "data"}  # inside the system boundary; a model can set "boundary": [kinds] to choose others
LAYER_NAME = {"actor": "ผู้ใช้", "edge": "Edge", "app": "แอป / บริการ", "data": "ข้อมูล", "external": "ระบบภายนอก"}
STYLE = {  # kind → (box class, icon class, default icon)
    "actor": ("node", "ic", "user"), "edge": ("edge", "ic-edge", "globe"), "app": ("node", "ic-server", "server"),
    "data": ("node", "ic-db", "db"), "external": ("node node-dash", "ic-alt", "partner"),
}
KINDS = {"req", "async", "ops", "auth", "trans", "alert", "query"}
LEGEND = {"req": ("lg-req", "request / ข้อมูล"), "async": ("lg-async", "งานเบื้องหลัง / event"), "ops": ("lg-ops", "log / deploy"),
          "auth": ("lg-auth", "login / token"), "trans": ("lg-trans", "ย้ายข้อมูลครั้งเดียว"), "alert": ("lg-alert", "แจ้งเตือน"),
          "query": ("lg-query", "ค้น / รายงาน")}

ap = argparse.ArgumentParser()
ap.add_argument("model"); ap.add_argument("out")
ap.add_argument("--title"); ap.add_argument("--cloud", default=None)
a = ap.parse_args()
with open(a.model, encoding="utf-8") as f:
    m = json.load(f)

layers = [l for l in m.get("layers", ["actor", "edge", "app", "data", "external"]) if any(n["kind"] == l for n in m["nodes"])]
names = {**LAYER_NAME, **m.get("layer_names", {})}
NW, NH, VG, CG, X0, Y0 = 210, 64, 34, 130, 30, 150
cols = {l: [n for n in m["nodes"] if n["kind"] == l] for l in layers}
pos = {}
for ci, l in enumerate(layers):
    x = X0 + ci * (NW + CG)
    for ri, n in enumerate(cols[l]):
        pos[n["id"]] = (x, Y0 + ri * (NH + VG), ci)
W = X0 * 2 + len(layers) * NW + (len(layers) - 1) * CG
rows = max(len(v) for v in cols.values())
H = Y0 + rows * (NH + VG) + 40
d = Diagram(W, H)

# column headings
for ci, l in enumerate(layers):
    d.text(X0 + ci * (NW + CG), 100, names.get(l, l), "t-col")

# system boundary around the internal columns
inside = [n["id"] for n in m["nodes"] if n["kind"] in set(m.get("boundary", INTERNAL))]
if inside:
    xs = [pos[i][0] for i in inside]; ys = [pos[i][1] for i in inside]
    bx, by = min(xs) - 22, 60
    bw, bh = max(xs) + NW + 22 - bx, max(ys) + NH + 26 - by
    d.boundary(bx, by, bw, bh, "b-region")
    d.tab(bx + 16, by, min(bw - 32, 30 + 7.4 * len(m["system"]["name"])), m["system"]["name"])

# zones
for z in m.get("zones", []):
    mem = [n["id"] for n in m["nodes"] if n.get("zone") == z["id"]]
    if not mem:
        continue
    xs = [pos[i][0] for i in mem]; ys = [pos[i][1] for i in mem]
    zx, zy = min(xs) - 12, min(ys) - 32
    d.boundary(zx, zy, max(xs) + NW + 12 - zx, max(ys) + NH + 12 - zy, "b-vnet", z["name"], ty=zy + 18)

# ports: spread the flows that leave / enter each side of a node along its height
sides = {}
def side_of(f, end):
    s_, t_ = pos[f["from"]], pos[f["to"]]
    if end == "from":
        return "R" if t_[2] >= s_[2] else "L"
    return "L" if t_[2] > s_[2] else "R"
for f in m.get("flows", []):
    for end in ("from", "to"):
        sides.setdefault((f[end], side_of(f, end)), []).append((f["id"], end))
def port(f, end):
    node = f[end]; sd = side_of(f, end)
    lst = sides[(node, sd)]
    k = lst.index((f["id"], end))
    x, y, _ = pos[node]
    return (x + NW if sd == "R" else x), y + NH * (k + 1) / (len(lst) + 1)

# lanes: flows that use the same gap get their own vertical x
lanes = {}
def lane_x(gap_left_x, key):
    used = lanes.setdefault(gap_left_x, [])
    if key not in used:
        used.append(key)
    i = used.index(key)
    off = ((i + 1) // 2) * 16 * (1 if i % 2 else -1)
    return gap_left_x + CG / 2 + off

# corridors: the free band under each row, shared by flows that cross more than one column
corr = {}
def corridor_y(row, key):
    used = corr.setdefault(row, [])
    if key not in used:
        used.append(key)
    i = used.index(key)
    return Y0 + row * (NH + VG) + NH + VG / 2 + ((i + 1) // 2) * 5 * (1 if i % 2 else -1)

def row_of(nid):
    return round((pos[nid][1] - Y0) / (NH + VG))

flows = []
for f in m.get("flows", []):
    kind = f.get("kind", "req") if f.get("kind", "req") in KINDS else "req"
    sx, sy = port(f, "from"); tx, ty = port(f, "to")
    s_col, t_col = pos[f["from"]][2], pos[f["to"]][2]
    gap_after = lambda c: X0 + c * (NW + CG) + NW          # left x of the gap right of column c
    if t_col == s_col + 1 or t_col == s_col:
        gx = lane_x(gap_after(s_col), f["id"])
        path = f"M{sx:.1f} {sy:.1f} H{gx:.1f} V{ty:.1f} H{(tx - 2) if t_col > s_col else (tx + 2):.1f}"
    elif t_col == s_col - 1:
        gx = lane_x(gap_after(t_col), f["id"])
        path = f"M{sx:.1f} {sy:.1f} H{gx:.1f} V{ty:.1f} H{tx + 2:.1f}"
    elif t_col > s_col:   # skip columns: travel in the band under the target's row
        x1 = lane_x(gap_after(s_col), f["id"]); x2 = lane_x(gap_after(t_col - 1), f["id"])
        yc = corridor_y(row_of(f["to"]), f["id"])
        path = f"M{sx:.1f} {sy:.1f} H{x1:.1f} V{yc:.1f} H{x2:.1f} V{ty:.1f} H{tx - 2:.1f}"
    else:
        x1 = lane_x(gap_after(s_col - 1), f["id"]); x2 = lane_x(gap_after(t_col), f["id"])
        yc = corridor_y(row_of(f["to"]), f["id"])
        path = f"M{sx:.1f} {sy:.1f} H{x1:.1f} V{yc:.1f} H{x2:.1f} V{ty:.1f} H{tx + 2:.1f}"
    first_x = float(path.split("H")[1].split()[0])
    bx_, by_ = first_x, sy
    d.arrow(path, kind, f["id"])
    flows.append((f["id"], kind, bx_, by_, f))

# nodes on top of the lines, badges last
for n in m["nodes"]:
    x, y, _ = pos[n["id"]]
    cls, icls, icon = STYLE.get(n.get("style", n["kind"]), STYLE["app"])
    sub = n.get("tech") or n.get("note")
    d.node(x, y, NW, NH, n.get("icon", icon), n["name"], sub, cls=cls, icon_cls=f"ic {icls}" if icls != "ic" else "ic")
for fid, kind, bx_, by_, _ in flows:
    d.badge(fid, bx_, by_, kind)

kinds_used = [k for k in LEGEND if any(fl[1] == k for fl in flows)]
qs = m.get("questions", [])
panels = []
if qs:
    panels.append(("สิ่งที่ยังต้องยืนยัน", "<ol>" + "".join(f"<li>{html.escape(x)}</li>" for x in qs) + "</ol>"))
src = m["system"].get("sources", [])
title = a.title or (m["system"]["name"].split()[0] + " Architecture")
out = page(title=title, eyebrow="ผังสถาปัตยกรรม · ร่างจาก system model", h1=m["system"]["name"],
           lede=m["system"].get("summary", ""),
           facts=[("ผู้ใช้", str(len(cols.get("actor", [])))), ("ส่วนประกอบ", str(len(inside))),
                  ("ระบบภายนอก", str(len(cols.get("external", [])))), ("เส้นทางข้อมูล", str(len(flows)))],
           svg=d.svg(f"ผังสถาปัตยกรรมของ {m['system']['name']}: " + "; ".join(f"{fl[0]}. {fl[4].get('text', '')}" for fl in flows)),
           legend=[LEGEND[k] for k in kinds_used],
           flows=[(fl[0], fl[1], f"{fl[4].get('label', '')} — {fl[4].get('text', '')}".strip(" —")) for fl in flows],
           panels=panels, cloud=a.cloud or m["system"].get("cloud", "neutral"),
           footer=("ที่มา: " + " · ".join(src)) if src else "")
write(a.out, out)
