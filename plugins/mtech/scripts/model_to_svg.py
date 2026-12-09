"""System model (JSON) → layered architecture page (svgkit HTML), a first draft to refine.

    python3 model_to_svg.py model.json out.html [--title "Name"] [--cloud aws|azure|gcp|neutral]

Columns follow model["layers"] (default actor → edge → app → data → external). Nodes stack in model
order inside their column; the internal layers (edge, app, data) sit inside a system boundary, and
zones draw a box around their members (style vpc / public / app / data / endpoint / egress / account /
plain, nested with "parent"), and icons take the colour of what they are (cache red, storage green, …).
A node can carry "chips" (short labels, e.g. the containers on a server) and "tiles" (a grid of small
services with icon, name and note, e.g. "Shared services"); the node and its row grow to fit. Flows become orthogonal numbered arrows; the numbered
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
# icon → colour class, so a cache reads red, storage green, functions amber, shared services orange
ICON_CLS = {"server": "ic-server", "db": "ic-db", "cache": "ic-cache", "blob": "ic-blob", "fn": "ic-fn", "nat": "ic-nat",
            "globe": "ic-edge", "lb": "ic-server", "dns": "ic-edge", "chart": "ic-svc", "shield": "ic-svc", "vault": "ic-svc",
            "backup": "ic-svc", "clock": "ic-svc", "box": "ic-fn", "log": "ic-svc", "id": "ic-auth", "lock": "ic-auth",
            "bell": "ic-alert", "search": "ic-query", "trace": "ic-trace", "radar": "ic-alert", "partner": "ic-alt",
            "insurer": "ic-alt", "onprem": "ic-vpn", "vpn": "ic-vpn", "git": "ic"}
# zone style → box class (the subnet fills of the cloud-architecture diagrams)
ZONE_CLS = {"vpc": "b-vnet", "public": "b-sub s-ing", "app": "b-sub s-aks", "data": "b-sub s-data",
            "endpoint": "b-sub s-pe", "egress": "b-sub s-egr", "account": "b-region b-alt", "plain": "b-zone"}
LEGEND = {"req": ("lg-req", "request / ข้อมูล"), "async": ("lg-async", "งานเบื้องหลัง / event"), "ops": ("lg-ops", "log / deploy"),
          "auth": ("lg-auth", "login / token"), "trans": ("lg-trans", "ย้ายข้อมูลครั้งเดียว"), "alert": ("lg-alert", "แจ้งเตือน"),
          "query": ("lg-query", "ค้น / รายงาน")}

ap = argparse.ArgumentParser()
ap.add_argument("model"); ap.add_argument("out")
ap.add_argument("--title"); ap.add_argument("--cloud", default=None)
a = ap.parse_args()
with open(a.model, encoding="utf-8") as f:
    m = json.load(f)

zones = {z["id"]: z for z in m.get("zones", [])}
def zdepth(zid):
    p_ = zones[zid].get("parent")
    return 1 + (zdepth(p_) if p_ in zones else 0)
max_depth = max((zdepth(z) for z in zones), default=0)

layers = [l for l in m.get("layers", ["actor", "edge", "app", "data", "external"]) if any(n["kind"] == l for n in m["nodes"])]
names = {**LAYER_NAME, **m.get("layer_names", {})}
NW, NH, VG, CG, X0 = 210, 64, 34, 130, 30
Y0 = 150 + 40 * max(0, max_depth - 1)   # room above the first row for nested zone titles
cols = {l: [n for n in m["nodes"] if n["kind"] == l] for l in layers}
# rows: nodes inside zones first; a node outside every zone starts below the zones that span its
# column, so a zone's rectangle never covers a node that is not in it
def root(zid):
    while zones.get(zid, {}).get("parent") in zones:
        zid = zones[zid]["parent"]
    return zid
col_of = {n["id"]: layers.index(n["kind"]) for n in m["nodes"]}
row_of_ = {}
for l in layers:
    for ri, n in enumerate([n for n in cols[l] if n.get("zone") in zones]):
        row_of_[n["id"]] = ri
span = {}   # root zone → (first col, last col, last row)
for n in m["nodes"]:
    if n.get("zone") in zones:
        r_ = root(n["zone"]); c_ = col_of[n["id"]]
        lo, hi, mr = span.get(r_, (c_, c_, 0))
        span[r_] = (min(lo, c_), max(hi, c_), max(mr, row_of_[n["id"]]))
for l in layers:
    ci = layers.index(l)
    nxt = max([row_of_[n["id"]] + 1 for n in cols[l] if n["id"] in row_of_] +
              [mr + 1 for lo, hi, mr in span.values() if lo <= ci <= hi] + [0])
    for n in cols[l]:
        if n["id"] not in row_of_:
            row_of_[n["id"]] = nxt; nxt += 1
# chips (short labels, e.g. the containers on a server) and tiles (a grid of small services, e.g.
# "Shared services") make a node taller; every node of a row then gets the row's height for its band
CHIP_H, TILE_H = 26, 64
def chip_cols(n):
    return 2 if all(len(c) <= 12 for c in n.get("chips", [])) else 1
def node_h(n):
    h = NH
    if n.get("chips"):
        h += -(-len(n["chips"]) // chip_cols(n)) * (CHIP_H + 6) + 6
    if n.get("tiles"):
        h += -(-len(n["tiles"]) // 2) * (TILE_H + 8) + 6
    return h
nh = {n["id"]: node_h(n) for n in m["nodes"]}
rows = max(row_of_.values()) + 1
row_h = [max([nh[i] for i, r in row_of_.items() if r == k] + [NH]) for k in range(rows)]
row_y = [Y0 + sum(row_h[:k]) + k * VG for k in range(rows)]
pos = {n["id"]: (X0 + col_of[n["id"]] * (NW + CG), row_y[row_of_[n["id"]]], col_of[n["id"]]) for n in m["nodes"]}
W = X0 * 2 + len(layers) * NW + (len(layers) - 1) * CG
H = row_y[-1] + row_h[-1] + 40
d = Diagram(W, H)

# column headings
for ci, l in enumerate(layers):
    d.text(X0 + ci * (NW + CG), 100, names.get(l, l), "t-col")

# system boundary around the internal columns
inside = [n["id"] for n in m["nodes"] if n["kind"] in set(m.get("boundary", INTERNAL))]
if inside:
    xs = [pos[i][0] for i in inside]; ys = [pos[i][1] for i in inside]
    bx, by = min(xs) - 22, 60
    bw, bh = max(xs) + NW + 22 - bx, max(pos[i][1] + nh[i] for i in inside) + 26 - by
    d.boundary(bx, by, bw, bh, "b-region")
    tab_label = m["system"].get("boundary_label", m["system"]["name"])
    d.tab(bx + 16, by, min(bw - 32, 34 + 7.2 * len(tab_label)), tab_label)

# zones: outer first; a zone's box wraps its member nodes and its child zones (field "parent")
PAD, TITLE = 12, 26
boxes = {}
def zbox(zid):
    if zid in boxes:
        return boxes[zid]
    rects = [(pos[n["id"]][0], pos[n["id"]][1], pos[n["id"]][0] + NW, pos[n["id"]][1] + nh[n["id"]]) for n in m["nodes"] if n.get("zone") == zid]
    rects += [zbox(c) for c in zones if zones[c].get("parent") == zid and zbox(c)]
    if not rects:
        boxes[zid] = None
        return None
    boxes[zid] = (min(r[0] for r in rects) - PAD, min(r[1] for r in rects) - PAD - TITLE,
                  max(r[2] for r in rects) + PAD, max(r[3] for r in rects) + PAD)
    return boxes[zid]
for zid in sorted(zones, key=zdepth):
    b_ = zbox(zid)
    if not b_:
        continue
    z = zones[zid]
    d.boundary(b_[0], b_[1], b_[2] - b_[0], b_[3] - b_[1], ZONE_CLS.get(z.get("style", "vpc"), "b-vnet"), z["name"], ty=b_[1] + 18)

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
    return (x + NW if sd == "R" else x), y + nh[node] * (k + 1) / (len(lst) + 1)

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
    return row_y[row] + row_h[row] + VG / 2 + ((i + 1) // 2) * 5 * (1 if i % 2 else -1)

def row_of(nid):
    return row_of_[nid]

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
    look = n.get("style", n["kind"])
    cls, icls, icon = STYLE.get(look, STYLE["app"])
    ic = n.get("icon", icon)
    if look != "external":
        icls = ICON_CLS.get(ic, icls)
    sub = n.get("tech") or n.get("note")
    h = nh[n["id"]]
    if h == NH:
        d.node(x, y, NW, NH, ic, n["name"], sub, cls=cls, icon_cls=f"ic {icls}" if icls != "ic" else "ic")
        continue
    d.rect(x, y, NW, h, cls, rx=8)            # the head band keeps the look of a plain node
    d.icon(ic, x + 12, y + (NH - 28) / 2, 28, f"ic {icls}" if icls != "ic" else "ic")
    d.text(x + 50, y + NH / 2 - (3 if sub else -5), n["name"], "t-title")
    if sub:
        d.text(x + 50, y + NH / 2 + 14, sub, "t-sub")
    cy_ = y + NH
    if n.get("chips"):
        nc = chip_cols(n); cw = (NW - 24 - (nc - 1) * 8) / nc
        for i, c in enumerate(n["chips"]):
            d.chip(x + 12 + (i % nc) * (cw + 8), cy_ + (i // nc) * (CHIP_H + 6), cw, c, "chip", h=CHIP_H)
        cy_ += -(-len(n["chips"]) // nc) * (CHIP_H + 6) + 6
    if n.get("tiles"):
        tw = (NW - 24 - 8) / 2
        for i, t in enumerate(n["tiles"]):
            tx_, ty_ = x + 12 + (i % 2) * (tw + 8), cy_ + (i // 2) * (TILE_H + 8)
            d.rect(tx_, ty_, tw, TILE_H, "tile", rx=7)
            tic = t.get("icon", "box")
            d.icon(tic, tx_ + tw / 2 - 11, ty_ + 7, 22, "ic " + ICON_CLS.get(tic, "ic-svc"))
            d.text(tx_ + tw / 2, ty_ + 44, t["name"], "t-tile-s", "middle")
            if t.get("note"):
                d.text(tx_ + tw / 2, ty_ + 58, t["note"], "t-sub-s", "middle")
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
