"""POST /api/dxf: the placed elements drawn as DXF on top of the real plan, in centimetres.

Body: {"project": "...", "elements": [{"code", "short", "color", "shape", "dim", "x", "y", "turn", "h", "below", "ref", "at", "inside"}]}
("turn" and what follows it are optional: see draw)
x/y are cm on the plan, y down (src/app/scene.js toCm). The background is the sample floor, made once from the
architect's PDF by engine/sample_plan.py.
Runs as a Vercel Python function; `python api/dxf.py < body.json > out.dxf` does the same locally.
"""
import gzip, hashlib, hmac, io, json, math, os, re, sys, time
sys.path.insert(0, str(__import__("pathlib").Path(__file__).parent))  # api/sheet.py, also as a Vercel function
from http.server import BaseHTTPRequestHandler
from pathlib import Path

import ezdxf
from ezdxf import colors

BASE = Path(__file__).parent / "_data" / "sample-floor.dxf.gz"
MAX_BODY, MAX_ELEMENTS = 400_000, 500


def _num(v, lo, hi):
    v = float(v)
    if not (math.isfinite(v) and lo <= v <= hi):
        raise ValueError("coordinate out of range")
    return v


def _sizes(dim):
    """Element size in cm from the catalog's dim (mm): 'Ø110', '2×Ø200', '340/240'."""
    n = [int(v) / 10 for v in re.findall(r"\d+", dim or "")]
    count = int(n.pop(0) * 10) if dim and "×" in dim and len(n) > 1 else 1
    return count, (n or [10])


def rev_clouds(doc, sheet, place, k):
    """A revision cloud around every element that changed since the last revision (moved, added; removed: where it was),
    with the revision's mark beside it, on OMER-REV: as an architect marks a revised drawing. k = drawing units per cm."""
    changes = sheet.get("changes") if isinstance(sheet, dict) else None
    if not isinstance(changes, list) or not changes:
        return 0
    mark = str(sheet.get("cloudRev") or "")[:6]
    if "OMER-REV" not in doc.layers:
        doc.layers.add("OMER-REV", color=1)
    msp, n = doc.modelspace(), 0
    for c in changes[:200]:
        if not isinstance(c, dict):
            continue
        try:
            cx, cy = place(c)
        except (ValueError, TypeError):
            continue
        r, arcs = 42 * k, 14
        pts = [(cx + r * math.cos(2 * math.pi * i / arcs), cy + r * math.sin(2 * math.pi * i / arcs), 0, 0, -0.55) for i in range(arcs)]
        msp.add_lwpolyline(pts, format="xyseb", close=True, dxfattribs={"layer": "OMER-REV", "color": 1, "const_width": 1.2 * k})
        if mark:
            t = msp.add_text(mark + (" הוסר" if c.get("kind") == "removed" else ""), height=11 * k, dxfattribs={"layer": "OMER-REV", "color": 1, "style": _style(doc)})
            t.set_placement((cx + r * 0.8, cy + r * 0.8))
        n += 1
    return n


PREFIX = re.compile(r"[A-Za-z0-9_\-]{1,16}")


def prefix_layers(doc, prefix):
    """The office's own layer names: OMER-UNIT -> A-OMER-UNIT when the architect set "A-OMER-" in the settings.
    Oren's notes the converter copied (OMER-NOTE) keep their name: they are not ours to rename."""
    if not isinstance(prefix, str) or prefix == "OMER-" or not PREFIX.fullmatch(prefix):
        return
    for layer in list(doc.layers):
        name = layer.dxf.name
        if name.upper().startswith("OMER-") and name.upper() != "OMER-NOTE" and (prefix + name[5:]) not in doc.layers:
            layer.rename(prefix + name[5:])


def build(body):
    """-> DXF bytes, or with "format": "pdf" the submission sheet (api/sheet.py), from the same drawing."""
    elements = body.get("elements")
    check(elements)
    with gzip.open(BASE, "rt", encoding="utf-8") as fh:
        doc = ezdxf.read(fh)
    place = lambda e: (_num(e.get("x"), -1e5, 1e5), -_num(e.get("y"), -1e5, 1e5))  # noqa: E731
    before = {e.dxf.handle for e in doc.modelspace()}
    draw(doc, elements, place)
    rev_clouds(doc, body.get("sheet"), place, 1.0)
    if body.get("format") == "pdf":
        import sheet
        return sheet.build(doc, place, 1.0, elements, body.get("sheet") or {})
    import cadsheets
    if body.get("only") == "omer":
        doc = cadsheets.omer_only(doc, [e for e in doc.modelspace() if e.dxf.handle not in before])
    else:
        for_cad(doc)
        if isinstance(body.get("sheet"), dict) and body["sheet"].get("rooms"):
            cadsheets.add(doc, place, 1.0, elements, body["sheet"])
    prefix_layers(doc, body.get("layers"))
    out = io.StringIO()
    doc.write(out)
    return out.getvalue().encode("utf-8")


HEB = re.compile(r"[\u0590-\u05FF]")
LTR_RUN = re.compile(r"[A-Za-z0-9]+(?:[.,:/=+%\-]+[A-Za-z0-9]+)*(?: +[A-Za-z0-9]+(?:[.,:/=+%\-]+[A-Za-z0-9]+)*)*")  # numbers and Latin words; signs only inside them
MIRROR = str.maketrans("()[]{}<>", ")(][}{><")


def logical(text):
    """Hebrew read off a PDF comes in display order ('2הניש'); AutoCAD lays Hebrew out right to left by itself, so the
    text is stored in reading order ('שינה2'): reversed, numbers and Latin runs kept as they were, brackets mirrored."""
    if not HEB.search(text):
        return text
    rev = text[::-1].translate(MIRROR)
    out = LTR_RUN.sub(lambda m: m.group(0)[::-1], rev)
    # a room's short name, 'ח.' (room), comes off the PDF with its point in front: '. ח שינה2' -> 'ח. שינה2'
    return re.sub(r"^\s*\.\s*([\u0590-\u05FF])\s+", r"\1. ", out)


_HWORD = r"[\u05D0-\u05EA]+(?:[\u05F3\u05F4\"'\u05BE]?[\u05D0-\u05EA]+)*"
_PIECE = re.compile(r"[A-Za-z](?: / [A-Za-z])+|" + LTR_RUN.pattern + "|" + _HWORD + "(?: " + _HWORD + ")*|.", re.S)


def mtext(text):
    """One line for an AutoCAD MTEXT. AutoCAD lays an MTEXT out from left to right and turns only the Hebrew words, so
    'ממ״ד 1' came out as '1ממ״ד': the pieces of a Hebrew line are written in display order, with "{}" between them, an
    empty group that keeps it from joining them. (Tried in AutoCAD 2026: the invisible direction marks are drawn as boxes.)"""
    text = re.sub(r"[\\{}^\x00-\x1f]", " ", text)
    if not HEB.search(text):
        return text
    return "{}".join(p if len(p) > 1 else p.translate(MIRROR) for p in reversed(_PIECE.findall(text)))


def for_cad(doc):
    """What AutoCAD needs that the drawing screen and the PDF do not. Only a drawing our PDF converter made (its texts on
    PLAN-TEXT, engine/pdf2dwg.py) is touched: its Hebrew into reading order, its texts dark grey instead of white (ACI 7
    shows white on a light background in some settings). An architect's own DWG keeps its texts as they are."""
    if "PLAN-TEXT" not in doc.layers:
        return
    doc.layers.get("PLAN-TEXT").color = 250
    msp = doc.modelspace()
    _join_lines(msp)
    # the plan's texts, and Oren's notes the converter copied from the PDF (OMER-NOTE): each paragraph on its own
    for e in msp.query('TEXT MTEXT[layer=="PLAN-TEXT" | layer=="OMER-NOTE"]'):
        if e.dxftype() == "TEXT":
            e.dxf.text = logical(e.dxf.text)
        else:
            e.text = "\\P".join(logical(t) for t in e.text.split("\\P"))
    # texts and the OMER layers drawn over the wall fills, whatever order the converter wrote them in
    top = [e.dxf.handle for e in msp if e.dxf.layer == "PLAN-TEXT" or e.dxf.layer.startswith("OMER")]
    last = max(int(e.dxf.handle, 16) for e in msp) + 1
    msp.set_redraw_order((h, "%X" % (last + i)) for i, h in enumerate(top))


def _join_lines(msp):
    """The PDF converter writes a line of text as several pieces (\'2הניש\', \' . ח\'), each where the PDF drew it. Once
    AutoCAD lays Hebrew out right to left the pieces fall on one another; one text per line, from its left end, does not."""
    pieces = {}
    for e in msp.query('TEXT[layer=="PLAN-TEXT"]'):
        r, h = round(e.dxf.get("rotation", 0) or 0) % 360, e.dxf.height
        a = math.radians(r)
        ux, uy = math.cos(a), math.sin(a)
        x, y = e.dxf.insert.x, e.dxf.insert.y
        pieces.setdefault((r, round(h, 1)), []).append((x * ux + y * uy, -x * uy + y * ux, e))  # along and across the line
    for (r, h), items in pieces.items():
        items.sort(key=lambda t: (round(t[1] / (h * 0.3)), t[0]))
        line = []
        for it in items + [None]:
            if line and (it is None or abs(it[1] - line[-1][1]) > h * 0.3 or it[0] - (line[-1][0] + len(line[-1][2].dxf.text) * h * 0.62) > h * 0.8):
                if len(line) > 1 and any(HEB.search(t[2].dxf.text) for t in line):
                    first = line[0][2]
                    joined = ""
                    for t in line:  # left to right, as drawn: logical() reorders it; a space where two pieces meet
                        joined += t[2].dxf.text if not joined or joined[-1] == " " or t[2].dxf.text[:1] == " " else " " + t[2].dxf.text
                    first.dxf.text = re.sub(" {2,}", " ", joined).strip()
                    for t in line[1:]:
                        msp.delete_entity(t[2])
                line = []
            if it is not None:
                line.append(it)


def check(elements):
    if not isinstance(elements, list) or len(elements) > MAX_ELEMENTS:
        raise ValueError("elements must be a list of at most %d items" % MAX_ELEMENTS)


INSIDE = {(0, 1), (0, -1), (1, 0), (-1, 0)}  # a unit step into the room on the sheet, y down (src/app/rules.js measure)


def _dimstyle(doc, k):
    """Dimensions in whole cm, whatever the drawing's units, coloured by their layer."""
    if "OMER" not in doc.dimstyles:
        doc.dimstyles.new("OMER", dxfattribs={
            "dimtxt": 8 * k, "dimasz": 5 * k, "dimtsz": 3 * k, "dimexe": 4 * k, "dimexo": 3 * k, "dimgap": 2 * k,
            "dimlfac": 1 / k, "dimdec": 0, "dimtad": 1, "dimtih": 0, "dimtoh": 0, "dimclrd": 256, "dimclre": 256, "dimclrt": 256})
    return "OMER"


def _style(doc):
    """A plain TrueType style for the OMER labels."""
    if "OMER" not in doc.styles:
        doc.styles.new("OMER", dxfattribs={"font": "arial.ttf"})
    return "OMER"


def _height(e):
    """'H=212 (-38)': the centre above the finished floor, and under the ceiling when given. '' without a height."""
    if e.get("h") is None:
        return ""
    text = "H=%d" % round(_num(e["h"], 0, 1000))
    return text + (" (-%d)" % round(_num(e["below"], 0, 1000)) if e.get("below") is not None else "")


def _shapes(draw, place):
    """[(kind, [(x, y)...], fill)] in drawing units, from the element's "draw" list; [] when it is missing or broken."""
    if not isinstance(draw, list) or len(draw) > 20:
        return []
    out = []
    try:
        for s in draw:
            kind, pts = s.get("kind"), s.get("pts")
            if kind not in ("poly", "line") or not isinstance(pts, list) or not 2 <= len(pts) <= 32:
                return []
            out.append((kind, [place({"x": p[0], "y": p[1]}) for p in pts], s.get("fill") is True))
    except (AttributeError, TypeError, ValueError, IndexError):
        return []
    return out


def text_boxes(msp):
    """[(x0, y0, x1, y1)] of the architect's own texts, roughly: what a label should not cover."""
    out = []
    for t in msp.query("TEXT"):
        if t.dxf.layer.upper().startswith("OMER"):
            continue
        x, y, th, a = t.dxf.insert.x, t.dxf.insert.y, t.dxf.height, math.radians(t.dxf.get("rotation", 0) or 0)
        w, (c, s) = len(t.dxf.text) * th * 0.62, (math.cos(a), math.sin(a))
        ps = [(x, y), (x + w * c, y + w * s), (x - th * s, y + th * c), (x + w * c - th * s, y + w * s + th * c)]
        out.append((min(p[0] for p in ps), min(p[1] for p in ps), max(p[0] for p in ps), max(p[1] for p in ps)))
    return out


def _over(a, b):
    """The area two boxes share."""
    return max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))


def _name(e, code):
    """The element's name as the drawing screen writes it ("label", src/app/symbols.js NOTE); its code when there is none."""
    return re.sub(r"[\\{}^\x00-\x1f]", "", str(e.get("label") or ""))[:40].strip() or code


def draw(doc, elements, place, k=1.0, texts=None, labels_out=None):
    """Each element on its own OMER- layer. place(e) = its centre in the drawing; k = drawing units per cm.
    "turn": true = on a wall that runs up and down the sheet (api/detect.py).
    Optional, from src/app/rules.js measure: "h" and "below" = heights in cm, written under the code; "ref" (the corner),
    "at" (the element on the wall) and "inside" = a dimension from the corner, drawn inside the room.
    texts = boxes of texts to keep clear of, when they are not in doc. labels_out = a list: the labels are put there as
    (box, lines, rgb, text height) instead of being drawn (api/sheet.py writes the Hebrew by itself)."""
    msp = doc.modelspace()
    TH = 8 * k  # text height: 8 cm on the drawing, 3 mm on a room's sheet at 1:25
    taken = []  # boxes (x0, y0, x1, y1) that a label must stay clear of: the elements, the dimensions, other labels
    labels = []  # (element centre, lines, attr, inside vector or None, room)
    dims = []  # (length, corner, point on the wall, inside vector, attr)
    corners = {}  # room -> points on its walls
    for e in elements:
        code = re.sub(r"[^A-Z0-9-]", "", str(e.get("code", "")).upper())[:24] or "OM-EL"
        layer = "OMER-" + re.sub(r"^OM-", "", code)
        color = str(e.get("color", ""))
        rgb = tuple(int(color[i:i + 2], 16) for i in (1, 3, 5)) if re.fullmatch(r"#[0-9A-Fa-f]{6}", color) else (229, 34, 55)
        if layer not in doc.layers:
            doc.layers.add(layer).rgb = rgb
        cx, cy = place(e)
        count, size = _sizes(str(e.get("dim", "")))
        size, turn = [v * k for v in size], e.get("turn") is True
        attr = {"layer": layer, "true_color": colors.rgb2int(rgb)}  # on the entity too: some viewers read only the layer's ACI
        shapes = _shapes(e.get("draw"), place)
        if shapes:  # what the drawing screen showed: sleeves across the wall, the unit on its face (src/app/symbols.js)
            for kind, pts, fill in shapes:
                if kind == "poly":
                    msp.add_lwpolyline(pts, close=True, dxfattribs=attr)
                    if fill:
                        hatch = msp.add_hatch(dxfattribs=attr)
                        hatch.paths.add_polyline_path(pts, is_closed=True)
                else:
                    msp.add_lwpolyline(pts, dxfattribs=attr)
        elif e.get("shape") == "rect":
            w, h = (size[-1], size[0]) if turn else (size[0], size[-1])
            msp.add_lwpolyline([(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2)], close=True, dxfattribs=attr)
        else:
            r, gap = size[0] / 2, 40 * k
            for i in range(count):  # e.g. 2 x 8" pipes side by side, 60 cm between centres
                off = (i - (count - 1) / 2) * (2 * r + gap)
                msp.add_circle((cx, cy + off) if turn else (cx + off, cy), r, dxfattribs=attr)
        if not shapes:
            msp.add_line((cx - 15 * k, cy), (cx + 15 * k, cy), dxfattribs=attr)  # centre mark
            msp.add_line((cx, cy - 15 * k), (cx, cy + 15 * k), dxfattribs=attr)
        pts = [p for _, ps, _ in shapes for p in ps] or [(cx - 20 * k, cy - 20 * k), (cx + 20 * k, cy + 20 * k)]
        taken.append((min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)))
        inside = tuple(e.get("inside") or ()) if tuple(e.get("inside") or ()) in INSIDE else None
        labels.append(((cx, cy), [t for t in (_name(e, code), "גובה המעבר" if code == "OM-SPR" and _height(e) else "", _height(e)) if t], attr, inside, str(e.get("room", ""))))
        for key in ("ref", "at"):  # the corners the distances are measured from: the room's inner box, roughly
            if isinstance(e.get(key), dict):
                corners.setdefault(str(e.get("room", "")), []).append(place(e[key]))
        if isinstance(e.get("ref"), dict) and isinstance(e.get("at"), dict) and inside:
            p1, p2 = place(e["ref"]), place(e["at"])
            if math.dist(p1, p2) >= 1 * k:
                dims.append((math.dist(p1, p2), p1, p2, inside, attr))
    # the dimensions, inside the room and close to the wall: the short ones first, each on the nearest free line
    for _, p1, p2, (dx, dy), attr in sorted(dims, key=lambda d: d[0]):
        best = None
        for step in range(6):
            off = (22 + 15 * step) * k
            a, b = (p1[0] + dx * off, p1[1] - dy * off), (p2[0] + dx * off, p2[1] - dy * off)  # the sheet's y runs down, the drawing's up
            pad = 7 * k
            box = (min(a[0], b[0]) - pad, min(a[1], b[1]) - pad, max(a[0], b[0]) + pad, max(a[1], b[1]) + pad)
            hit = sum(_over(box, t) for t in taken) + step * k * k
            if best is None or hit < best[0]:
                best = (hit, a, b, box)
        _, a, b, box = best
        dim = msp.add_linear_dim(base=((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), p1=p1, p2=p2, angle=0 if dx == 0 else 90, dimstyle=_dimstyle(doc, k), dxfattribs=attr)
        dim.render()
        for part in dim.dimension.get_geometry_block() or ():  # in the element's colour also where "by block" is not read
            part.dxf.layer = attr["layer"]
            if part.dxf.get("color", 256) == 0:
                part.dxf.color = 256
        taken.append(box)
    near = [(cx, cy) for (cx, cy), *_ in labels]
    # the architect's texts near the elements are in the way too, less than ours: the label is white behind
    soft = [t for t in (text_boxes(msp) if texts is None else texts) if any(abs(t[0] - a) < 400 * k and abs(t[1] - b) < 400 * k for a, b in near)]
    rooms = {r: (min(p[0] for p in ps), min(p[1] for p in ps), max(p[0] for p in ps), max(p[1] for p in ps))
             for r, ps in corners.items() if len(ps) >= 3}
    for (cx, cy), lines, attr, inside, room in labels:
        w, h = max(len(t) for t in lines) * TH * 0.6 + TH, len(lines) * TH * 1.6 + TH * 0.4
        ix, iy = (inside[0], -inside[1]) if inside else (0.7, 0.7)  # into the room, in drawing axes (y up)
        jx, jy = -iy, ix  # along the wall
        rb, best = rooms.get(room), None
        for d in range(45, 246, 20):
            for u in range(-200, 201, 25):
                x, y = cx + (ix * d + jx * u) * k, cy + (iy * d + jy * u) * k
                box = (x - w / 2, y - h / 2, x + w / 2, y + h / 2)
                ex, ey = max(box[0], min(box[2], cx)), max(box[1], min(box[3], cy))  # the leader ends at the label's near edge
                hit = 4 * sum(_over(box, t) for t in taken) + sum(_over(box, t) for t in soft) * 0.5
                if rb and not (rb[0] <= x <= rb[2] and rb[1] <= y <= rb[3]):
                    hit += w * h * 6  # outside its own room: only when nothing inside is free
                way = [(cx + (ex - cx) * i / 12, cy + (ey - cy) * i / 12) for i in range(3, 13)]
                hit += sum(TH * TH * 3 for px, py in way for t in taken if t[0] < px < t[2] and t[1] < py < t[3])  # a leader across something
                hit += math.dist((cx, cy), (ex, ey)) * TH * 0.8  # and the short leader of two equals
                if best is None or hit < best[0]:
                    best = (hit, x, y, box, (ex, ey), way)
        _, x, y, box, end, way = best
        taken.append(box)
        taken += [(px - 2 * k, py - 2 * k, px + 2 * k, py + 2 * k) for px, py in way]
        msp.add_line((cx, cy), end, dxfattribs=attr)
        if labels_out is not None:
            labels_out.append((box, lines, colors.int2rgb(attr["true_color"]), TH))
            continue
        mt = msp.add_mtext("\\P".join(mtext(t) for t in lines), dxfattribs={**attr, "char_height": TH, "attachment_point": 5, "style": _style(doc)})
        mt.set_location((x, y))
        mt.set_bg_color((255, 255, 255), scale=1.3)  # white behind it: the drawing under it does not show through


def signed(header, body):
    """Only our own API may call this function: server/routes.js signs the body with a key made from AUTH_SECRET."""
    secret, (exp, _, sig) = os.environ.get("AUTH_SECRET", ""), (header or "").partition(".")
    want = hmac.new(secret.encode(), f"dxf|{exp}|".encode() + body, hashlib.sha256).hexdigest()
    return bool(secret) and hmac.compare_digest(want.encode(), sig.encode()) and int(exp) > time.time() * 1000


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            n = int(self.headers.get("content-length") or 0)
            if not 0 < n <= MAX_BODY:
                raise ValueError("body too large or empty")
            body = self.rfile.read(n)
            if not signed(self.headers.get("x-omer-sign"), body):
                raise ValueError("not signed")
            out = build(json.loads(body))
            pdf = out[:4] == b"%PDF"
            dxf = out if pdf else gzip.compress(out, 6)  # ~0.7 MB instead of ~5 MB
            self.send_response(200)
            self.send_header("Content-Type", "application/pdf" if pdf else "application/dxf")
            if not pdf:
                self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Disposition", 'attachment; filename="OMER-PLAN.%s"' % ("pdf" if pdf else "dxf"))
            self.send_header("Content-Length", str(len(dxf)))
            self.end_headers()
            self.wfile.write(dxf)
        except (ValueError, TypeError, KeyError, json.JSONDecodeError) as ex:
            msg = json.dumps({"error": str(ex)}).encode()
            self.send_response(400)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(msg)


if __name__ == "__main__":
    sys.stdout.buffer.write(build(json.loads(sys.stdin.buffer.read())))  # bytes: Windows stdin is not UTF-8
