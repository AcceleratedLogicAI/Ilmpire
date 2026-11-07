"""Split Ilmpire_V31_Home_Arena.html into many ordered part files.

The original file is only READ. Output goes to a new folder.
Concatenating every numbered part file in order reproduces the original byte for byte.
"""
import hashlib
import os
import re

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                   "Ilmpire_V31_Home_Arena.html")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "Ilmpire_split")

MAX_CHUNK = 110_000  # bytes per part file (splitter targets)

with open(SRC, "r", encoding="utf-8", newline="") as f:
    text = f.read()
raw = text.encode("utf-8")
print("source bytes:", len(raw), "sha256:", hashlib.sha256(raw).hexdigest())

block_re = re.compile(r"<(script|style)([^>]*)>.*?</\1>", re.DOTALL)
id_re = re.compile(r'id\s*=\s*"([^"]+)"')


def label(kind, attrs, body):
    if kind == "script":
        m = id_re.search(attrs)
        if m:
            return m.group(1), "js"
        m = re.search(r"/\*\s*=+\s*([^*=]+?)\s*=+\s*\*/", body[:400])
        if m:
            return m.group(1).strip(), "js"
        head = body[:600]
        if "var THREE=(" in head:
            return "threejs-library", "js"
        m = re.search(r"ILMPIRE\s+(v\d+)", head)
        if m:
            return f"ilmpire-{m.group(1)}-patch", "js"
        return "script-unnamed", "js"
    m = id_re.search(attrs)
    if m:
        return m.group(1), "css"
    if "color-scheme" in body[:200]:
        return "base-styles", "css"
    if "v24" in attrs or "craft" in body[:200].lower():
        return "style-unnamed", "css"
    return "style-unnamed", "css"


segments = []  # (label, ext, start, end)
pos = 0
for m in block_re.finditer(text):
    if m.start() > pos:
        gap = text[pos:m.start()]
        seg_label, ext = "gutter", "html"
        low = gap.lower()
        if not gap.strip():
            pass
        elif "<body" in low:
            seg_label, ext = "body-markup", "html"
        elif "doctype" in low or "<head" in low:
            seg_label, ext = "head-meta", "html"
        elif "</body>" in low:
            seg_label, ext = "body-close", "html"
        else:
            seg_label, ext = "markup", "html"
        segments.append((seg_label, ext, pos, m.start()))
    body_start = text.index(">", m.start()) + 1
    body_end = m.end() - len(f"</{m.group(1)}>")
    name, ext = label(m.group(1), m.group(2), text[body_start:body_end])
    segments.append((name, ext, m.start(), m.end()))
    pos = m.end()
if pos < len(text):
    gap = text[pos:]
    seg_label = "body-close" if "</body>" in gap else ("gutter" if not gap.strip() else "markup")
    segments.append((seg_label, "html", pos, len(text)))

# split oversized segments on line boundaries
pieces = []
for name, ext, start, end in segments:
    size = end - start
    if size <= MAX_CHUNK:
        pieces.append((name, ext, start, end, 1, 1))
        continue
    cuts = []
    p = start
    while end - p > MAX_CHUNK:
        nl = text.find("\n", p + MAX_CHUNK // 2)
        if nl == -1 or nl >= end:
            nl = p + MAX_CHUNK
        else:
            nl += 1
        cuts.append(nl)
        p = nl
    cuts.append(end)
    bounds = [start] + cuts
    total = len(bounds) - 1
    for i in range(total):
        pieces.append((name, ext, bounds[i], bounds[i + 1], i + 1, total))

os.makedirs(OUT, exist_ok=True)
for old in os.listdir(OUT):
    if old.startswith(tuple(f"{i:03d}_" for i in range(1, 1000))) or old == "MANIFEST.txt":
        os.remove(os.path.join(OUT, old))
manifest = []
used = set()
counter = 0
for name, ext, start, end, part, total in pieces:
    counter += 1
    slug = re.sub(r"[^A-Za-z0-9._-]+", "-", name).strip("-").lower() or "part"
    if total > 1:
        slug = f"{slug}.part{part:02d}of{total:02d}"
    fname = f"{counter:03d}_{slug}.{ext}"
    while fname in used:
        counter += 1
        fname = f"{counter:03d}_{slug}.{ext}"
    used.add(fname)
    chunk = text[start:end]
    with open(os.path.join(OUT, fname), "w", encoding="utf-8", newline="") as f:
        f.write(chunk)
    line_start = text.count("\n", 0, start) + 1
    line_end = text.count("\n", 0, end) + 1
    manifest.append((fname, line_start, line_end, len(chunk.encode("utf-8"))))

with open(os.path.join(OUT, "MANIFEST.txt"), "w", encoding="utf-8", newline="\n") as f:
    f.write("# Ordered list of part files. Concatenate in this order to rebuild the original.\n")
    f.write(f"# source: {os.path.basename(SRC)}  bytes: {len(raw)}  sha256: {hashlib.sha256(raw).hexdigest()}\n")
    for fname, ls, le, size in manifest:
        f.write(f"{fname}\tlines {ls}-{le}\t{size} bytes\n")

# rebuild + verify
out_bytes = b""
for fname, *_ in manifest:
    with open(os.path.join(OUT, fname), "rb") as f:
        out_bytes += f.read()
ok = out_bytes == raw
print("parts:", len(manifest), "rebuilt bytes:", len(out_bytes), "identical:", ok)
if not ok:
    raise SystemExit("REBUILD MISMATCH")