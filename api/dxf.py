"""POST /api/dxf: the placed elements drawn as DXF on top of the real plan, in centimetres.

Body: {"project": "...", "elements": [{"code", "short", "color", "shape", "dim", "x", "y", "turn", "h", "below", "ref", "at", "inside"}]}
("turn" and what follows it are optional: see draw)
x/y are the app's 1000x640 plan viewBox (see src/app/catalog.js). The background is plan B2 floor 5,
converted once from the architect's PDF by engine/pdf2dwg.py (clip 450,1390,1950,2350, no marks):
    python engine/pdf2dwg.py <B2.pdf> <out> --clip 450,1390,1950,2350 --no-marks --dxf-only
Runs as a Vercel Python function; `python api/dxf.py < body.json > out.dxf` does the same locally.
"""
import gzip, io, json, math, re, sys
sys.path.insert(0, str(__import__("pathlib").Path(__file__).parent))  # api/sheet.py, also as a Vercel function
from http.server import BaseHTTPRequestHandler
from pathlib import Path

import ezdxf
from ezdxf import colors

BASE = Path(__file__).parent / "_data" / "b2-floor5.dxf.gz"
K = 0.567  # PDF pt per real cm on this sheet (1:50, auto-read from its dimension texts)
MAX_BODY, MAX_ELEMENTS = 400_000, 500


def to_cm(x, y):
    """App viewBox -> PDF pt (1 unit = 1.5 pt from (450,1390)) -> CAD cm, y up."""
    return (450 + x * 1.5) / K, -(1390 + y * 1.5) / K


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


def build(body):
    """-> DXF bytes, or with "format": "pdf" the submission sheet (api/sheet.py), from the same drawing."""
    elements = body.get("elements")
    check(elements)
    with gzip.open(BASE, "rt", encoding="utf-8") as fh:
        doc = ezdxf.read(fh)
    place = lambda e: to_cm(_num(e.get("x"), -50, 1050), _num(e.get("y"), -50, 690))  # noqa: E731
    draw(doc, elements, place)
    if body.get("format") == "pdf":
        import sheet
        return sheet.build(doc, place, 1.0, elements, body.get("sheet") or {})
    out = io.StringIO()
    doc.write(out)
    return out.getvalue().encode("utf-8")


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


def _height(e):
    """'H=212 (-38)': the centre above the finished floor, and under the ceiling when given (Omer). '' without a height."""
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


def draw(doc, elements, place, k=1.0):
    """Each element on its own OMER- layer. place(e) = its centre in the drawing; k = drawing units per cm.
    "turn": true = on a wall that runs up and down the sheet (api/detect.py).
    Optional, from src/app/rules.js measure: "h" and "below" = heights in cm, written under the code; "ref" (the corner),
    "at" (the element on the wall) and "inside" = a dimension from the corner, drawn inside the room."""
    msp = doc.modelspace()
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
        msp.add_text(code, height=8 * k, dxfattribs=attr).set_placement((cx + 18 * k, cy + 6 * k))
        height = _height(e)
        if height:
            msp.add_text(height, height=8 * k, dxfattribs=attr).set_placement((cx + 18 * k, cy - 6 * k))
        if isinstance(e.get("ref"), dict) and isinstance(e.get("at"), dict) and tuple(e.get("inside") or ()) in INSIDE:
            p1, p2 = place(e["ref"]), place(e["at"])
            dx, dy = e["inside"]
            off = 35 * k  # inside the room, clear of the element and its texts
            base = ((p1[0] + p2[0]) / 2 + dx * off, (p1[1] + p2[1]) / 2 - dy * off)  # the sheet's y runs down, the drawing's up
            if math.dist(p1, p2) >= 1 * k:
                msp.add_linear_dim(base=base, p1=p1, p2=p2, angle=0 if dx == 0 else 90, dimstyle=_dimstyle(doc, k), dxfattribs=attr).render()


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            n = int(self.headers.get("content-length") or 0)
            if not 0 < n <= MAX_BODY:
                raise ValueError("body too large or empty")
            out = build(json.loads(self.rfile.read(n)))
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
