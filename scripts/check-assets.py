#!/usr/bin/env python3
from html.parser import HTMLParser
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]


class References(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.local = []
        self.ids = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.append(attrs["id"])
        for name in ("src", "href", "poster"):
            value = attrs.get(name)
            if value:
                self.local.append(value)


def check_reference(value, source):
    if value.startswith(("https://", "http://", "tel:", "mailto:", "data:", "#", "javascript:")):
        return
    path = value.split("?", 1)[0].split("#", 1)[0]
    if "${" in path:
        return
    if path.startswith("/"):
        path = path.lstrip("/") or "index.html"
    target = ROOT / path
    if not target.is_file():
        raise SystemExit(f"{source}: missing local asset {value}")


pages = {}
for name in ("index.html", "recepcion.html"):
    parser = References()
    parser.feed((ROOT / name).read_text(encoding="utf-8"))
    for reference in parser.local:
        check_reference(reference, name)
    duplicates = sorted({item for item in parser.ids if parser.ids.count(item) > 1})
    if duplicates:
        raise SystemExit(f"{name}: duplicate ids: {', '.join(duplicates)}")
    pages[name] = set(parser.ids)

for script_name, page_name in (("index.js", "index.html"), ("recepcion.js", "recepcion.html")):
    script = (ROOT / script_name).read_text(encoding="utf-8")
    referenced_ids = set(re.findall(r'(?:byId|getElementById)\([\"\']([^\"\']+)', script))
    missing_ids = sorted(referenced_ids - pages[page_name])
    if missing_ids:
        raise SystemExit(f"{script_name}: missing HTML ids: {', '.join(missing_ids)}")

css = (ROOT / "style.css").read_text(encoding="utf-8")
for value in re.findall(r"url\((?:[\"']?)([^\"')]+)", css):
    check_reference(value.strip(), "style.css")

icon_names = set(re.findall(r"icons/([a-z-]+)\.svg", (ROOT / "index.html").read_text()))
for source in ("guide.js", "requests.js"):
    text = (ROOT / source).read_text(encoding="utf-8")
    icon_names.update(re.findall(r'\[\s*[\"\']([a-z-]+)[\"\']\s*,', text))
missing_icons = sorted(name for name in icon_names if not (ROOT / "icons" / f"{name}.svg").is_file())
if missing_icons:
    raise SystemExit(f"missing icons: {', '.join(missing_icons)}")

for name in ("prim", "el-m", "mont", "colo", "pizz", "bode"):
    if not (ROOT / f"{name}.webp").is_file():
        raise SystemExit(f"missing guide image: {name}.webp")

print(f"HTML/CSS references OK; {len(icon_names)} icons and 6 experience images found.")
