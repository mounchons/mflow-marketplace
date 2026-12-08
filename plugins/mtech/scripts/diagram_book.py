"""Assemble several diagrams with their explanations into one HTML page (a "diagram book").

    python3 diagram_book.py book.json out.html [--artifact]

book.json (paths relative to the book file):
  {"title": "FixIt Diagrams", "h1": "...", "eyebrow": "...", "lede": "...", "cloud": "neutral",
   "sections": [
     {"id": "context", "title": "...", "mermaid": "mmd/context.mmd",
      "caption": "what it shows", "read": ["how to read it", "..."], "steps": [[1, "text"], ...]},
     {"id": "arch", "title": "...", "svg": "arch.svg", "link": "arch.html", "caption": "..."}],
   "questions": ["..."], "footer": "..."}

Mermaid sections render in the browser: by default the page loads Mermaid from jsDelivr; with
--artifact the script is left out because the artifact viewer renders <pre class="mermaid"> itself.
SVG sections are embedded as images, so their styles cannot leak into the rest of the page.
"""
import sys

if sys.version_info < (3, 10):
    sys.exit("mtech needs Python 3.10 or newer, found %d.%d: run it with python3, python or py -3" % sys.version_info[:2])
# Thai text and arrows must print on Windows too, where a console or pipe defaults to cp1252 / cp874.
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

import argparse
import base64
import html
import json
import os
import re

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svgkit import BASE_CSS, _cloud_css, write  # noqa: E402

E = html.escape
MERMAID = "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js"

ap = argparse.ArgumentParser()
ap.add_argument("book"); ap.add_argument("out"); ap.add_argument("--artifact", action="store_true")
a = ap.parse_args()
base = os.path.dirname(os.path.abspath(a.book))
with open(a.book, encoding="utf-8") as f:
    b = json.load(f)


def rel(p):
    return os.path.join(base, p)


sections, toc = [], []
for i, s in enumerate(b["sections"], 1):
    sid = re.sub(r"[^a-z0-9-]", "-", s.get("id", f"s{i}").lower())
    toc.append(f'<a href="#{sid}">{i}. {E(s["title"])}</a>')
    if s.get("mermaid"):
        with open(rel(s["mermaid"]), encoding="utf-8") as f:
            src = f.read()
        if a.artifact and not src.lstrip().startswith("%%{init"):
            with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "mermaid-light.json"), encoding="utf-8") as f:
                src = "%%{init: " + json.dumps(json.load(f), ensure_ascii=False) + "}%%\n" + src
        fig = f'<pre class="mermaid">{E(src)}</pre>'
    elif s.get("svg"):
        with open(rel(s["svg"]), "rb") as f:
            data = base64.b64encode(f.read()).decode()
        fig = f'<img class="dimg" src="data:image/svg+xml;base64,{data}" alt="{E(s.get("caption") or s["title"])}">'
    else:
        sys.exit(f"section {sid}: give 'mermaid' or 'svg'")
    read = "".join(f"<li>{E(x)}</li>" for x in s.get("read", []))
    steps = "".join(f'<li><span class="fb fb-req">{n}</span><span>{E(t)}</span></li>' for n, t in s.get("steps", []))
    link = f'<p class="hint"><a href="{E(s["link"])}">เปิดผังแบบโต้ตอบได้</a></p>' if s.get("link") else ""
    sections.append(f"""<section class="panel book" id="{sid}">
  <h2><span class="num-chip">{i}</span>{E(s["title"])}</h2>
  {f'<p class="cap">{E(s["caption"])}</p>' if s.get("caption") else ""}
  <figure><div class="scroll">{fig}</div></figure>
  {f'<h3>อ่านผังนี้อย่างไร</h3><ul class="read">{read}</ul>' if read else ""}
  {f'<h3>ลำดับ</h3><ol class="flows">{steps}</ol>' if steps else ""}
  {link}
</section>""")

qs = "".join(f"<li>{E(x)}</li>" for x in b.get("questions", []))
EXTRA = """
nav.toc { display: flex; flex-wrap: wrap; gap: 6px }
nav.toc a { font-size: 13px; color: var(--ink); text-decoration: none; padding: 4px 10px; border: 1px solid var(--hair); border-radius: 999px; background: var(--sheet) }
nav.toc a:hover, nav.toc a:focus-visible { border-color: var(--ink) }
section.book { display: grid; gap: 10px; scroll-margin-top: 16px }
section.book > * { min-width: 0 }
section.book h2 { display: flex; align-items: center; gap: 10px; margin: 0 }
.num-chip { font: 700 13px var(--f-mono); color: var(--sheet); background: var(--ink); border-radius: 6px; padding: 3px 8px }
.cap { margin: 0; color: var(--muted); max-width: 90ch }
section.book figure { border: 1px solid var(--hair); background: var(--sheet) }
.dimg { display: block; max-width: none; height: auto }
pre.mermaid { margin: 0; background: transparent; font-family: var(--f-sans); text-align: center }
h3 { margin: 6px 0 0; font: 600 12px var(--f-mono); letter-spacing: .06em; text-transform: uppercase; color: var(--muted) }
ul.read { margin: 0; padding-left: 18px; display: grid; gap: 4px; font-size: 14px }
"""
HERE = os.path.dirname(os.path.abspath(__file__))
THEMES = {}
for k in ("light", "dark"):
    with open(os.path.join(HERE, "..", "assets", f"mermaid-{k}.json"), encoding="utf-8") as f:
        THEMES[k] = json.load(f)
# light / dark Mermaid themes from the same tokens as the svgkit pages; the artifact viewer renders
# <pre class="mermaid"> itself, so there the theme travels as an %%{init}%% line inside each block
script = "" if a.artifact else f"""<script src="{MERMAID}"></script>
<script>
(function () {{
  var themes = {json.dumps(THEMES, ensure_ascii=False)};
  var root = document.documentElement.getAttribute('data-theme');
  var dark = root ? root === 'dark' : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var cfg = Object.assign({{ startOnLoad: true, securityLevel: 'strict' }}, dark ? themes.dark : themes.light);
  if (window.mermaid) mermaid.initialize(cfg);
}})();
</script>"""
page = f"""<title>{E(b["title"])}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600;700&display=swap">
<style>{BASE_CSS}
{_cloud_css(b.get("cloud", "neutral"))}{EXTRA}</style>
<div class="wrap">
<header>
  {f'<div class="eyebrow">{E(b["eyebrow"])}</div>' if b.get("eyebrow") else ""}
  <h1>{E(b.get("h1", b["title"]))}</h1>
  {f'<p class="lede">{E(b["lede"])}</p>' if b.get("lede") else ""}
  <nav class="toc" aria-label="สารบัญ">{"".join(toc)}</nav>
</header>
{"".join(sections)}
{f'<section class="panel"><h2>สิ่งที่ยังต้องยืนยัน</h2><ol>{qs}</ol></section>' if qs else ""}
{f'<footer>{E(b["footer"])}</footer>' if b.get("footer") else ""}
</div>
{script}
"""
write(a.out, page)
