"""Draws the sample plan of the site: a made-up floor, four flats around a core, each with its ממ״ד.

    python engine/sample_plan.py

No client's plan is behind it: every size is written here, so the floor can be shown to anyone. The four ממ״דים differ on
purpose: r1 is an L, r2 is narrow with its window on the north, r3 and r4 are mirror twins.
Writes  api/_data/sample-floor.dxf.gz       the floor as DXF, in cm: what the export draws on (api/dxf.py)
        public/plans/sample-floor.webp      its picture, under the drawing screen
        src/app/samplePlan.js               the picture's place in cm, and the ממ״דים as engine/rooms.py reads them
It stops when the detection does not read back exactly what was drawn. y is down here and negative in the DXF.
"""
import gzip, io, json, math, sys
from pathlib import Path

import ezdxf
from PIL import Image

ROOT = Path(__file__).parent.parent
sys.path[:0] = [str(Path(__file__).parent), str(ROOT / "api")]
import rooms as R
from pdf2dwg import visual

W, H = 2400, 1700  # the building, outer faces
CONCRETE, BLOCK, INK, SOFT = (62, 70, 76), (150, 157, 162), (70, 76, 80), (172, 177, 181)

# The ממ״דים, inner faces, in reading order. Positions along a wall run from its west or north end, as in rooms.py.
MAMAD = [
    {"x": 35, "y": 35, "w": 330, "d": 350, "notch": {"corner": "SE", "w": 130, "d": 70}, "thick": {"N": 35, "E": 20, "S": 20, "W": 35},
     "door": ("S", 225, 305), "window": ("W", 60, 160), "pocket": ("W", 160, 260), "behind": {"E": [[145, 155]]}},
    {"x": 2065, "y": 35, "w": 300, "d": 370, "thick": {"N": 35, "E": 35, "S": 20, "W": 20},
     "door": ("S", 20, 100), "window": ("N", 45, 145), "pocket": ("N", 145, 245), "behind": {"W": [[200, 210]]}},
    {"x": 35, "y": 1385, "w": 340, "d": 280, "thick": {"N": 20, "E": 20, "S": 35, "W": 35},
     "door": ("N", 240, 320), "window": ("S", 40, 140), "pocket": ("S", 140, 240), "behind": {"E": [[125, 135]]}},
]
MAMAD.append({**MAMAD[2], "x": W - 35 - 340, "thick": {"N": 20, "E": 35, "S": 35, "W": 20},
              "door": ("N", 20, 100), "window": ("S", 200, 300), "pocket": ("S", 100, 200), "behind": {"W": [[125, 135]]}})


class Plan:
    def __init__(self):
        self.doc = ezdxf.new("R2018")
        self.doc.header["$INSUNITS"] = 5
        self.doc.styles.new("PLAN", dxfattribs={"font": "arial.ttf"})
        for name in ("PLAN", "PLAN-FILL", "PLAN-CONCRETE", "PLAN-TEXT"):
            self.doc.layers.add(name)
        self.msp = self.doc.modelspace()

    def fill(self, x0, y0, x1, y1, concrete=False):
        if x1 - x0 < 0.5 or y1 - y0 < 0.5:
            return
        h = self.msp.add_hatch(dxfattribs={"layer": "PLAN-CONCRETE" if concrete else "PLAN-FILL"})
        h.rgb = CONCRETE if concrete else BLOCK
        h.paths.add_polyline_path([(x0, -y0), (x1, -y0), (x1, -y1), (x0, -y1)], is_closed=True)

    def line(self, *pts, color=INK, close=False):
        e = self.msp.add_lwpolyline([(x, -y) for x, y in pts], close=close, dxfattribs={"layer": "PLAN"})
        e.rgb = color

    def box(self, x0, y0, x1, y1, color=SOFT):
        self.line((x0, y0), (x1, y0), (x1, y1), (x0, y1), color=color, close=True)

    def arc(self, x, y, r, a, b, color=SOFT, n=14):
        """Angles in degrees, clockwise on the sheet (y down)."""
        self.line(*[(x + r * math.cos(math.radians(a + (b - a) * i / n)), y + r * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)], color=color)

    def text(self, x, y, s, size=15, color=INK):
        t = self.msp.add_text(visual(s), height=size, dxfattribs={"layer": "PLAN-TEXT", "style": "PLAN"})
        t.rgb = color
        t.set_placement((x, -y), align=ezdxf.enums.TextEntityAlignment.MIDDLE_CENTER)

    def door(self, x, y, wide, wall, hinge=1, swing=1, color=INK):
        """Leaf and swing of a door whose opening starts at (x, y) and runs along a wall 'h' or 'v'.
        hinge 1 = at its start, -1 = at its end; swing 1 = down or right, -1 = up or left."""
        along, across = ((1, 0), (0, 1)) if wall == "h" else ((0, 1), (1, 0))
        o = 0 if hinge == 1 else wide
        hx, hy = x + along[0] * o, y + along[1] * o
        self.line((hx, hy), (hx + across[0] * wide * swing, hy + across[1] * wide * swing), color=color)
        a = math.degrees(math.atan2(along[1] * hinge, along[0] * hinge))
        b = math.degrees(math.atan2(across[1] * swing, across[0] * swing))
        b += 360 if b - a < -180 else -360 if b - a > 180 else 0
        self.arc(hx, hy, wide, a, b)

    def wall(self, x0, y0, x1, y1, *openings):
        """A block wall with openings along it: ('door', from, to, hinge, swing), ('window', from, to) or ('gap', from, to)."""
        flat = x1 - x0 > y1 - y0
        at = x0 if flat else y0
        for kind, a, b, *turn in sorted(openings, key=lambda o: o[1]):
            self.fill(*((at, y0, a, y1) if flat else (x0, at, x1, a)))
            at = b
            if kind == "door":
                swing = turn[1]
                face = (y1 if swing > 0 else y0) if flat else (x1 if swing > 0 else x0)
                self.door(*((a, face) if flat else (face, a)), b - a, "h" if flat else "v", *turn)
            if kind == "window":
                for t in (0, 0.4, 0.6, 1):
                    v = (y0 + (y1 - y0) * t) if flat else (x0 + (x1 - x0) * t)
                    self.line(*(((a, v), (b, v)) if flat else ((v, a), (v, b))))
        self.fill(*((at, y0, x1, y1) if flat else (x0, at, x1, y1)))

    def mamad(self, m):
        x, y, w, d, t = m["x"], m["y"], m["w"], m["d"], m["thick"]
        n = m.get("notch")
        for s in "NESW":
            flat, T = s in "NS", t[s]
            size = w if flat else d
            # the wall's own strip, from its inner face outwards; the corners belong to N and S
            lo, hi = (-t["W"], size + t["E"]) if flat else (0, size)
            parts = [(lo, hi, 0)]
            if n and s == "S":  # the L: this wall steps in by the notch
                parts = [(lo, size - n["w"], 0), (size - n["w"], hi, -n["d"])]
            if n and s == "E":
                parts = [(lo, size - n["d"], 0)]

            def rect(a, b, near, far):
                if s == "N":
                    return x + a, y - far, x + b, y - near
                if s == "S":
                    return x + a, y + d + near, x + b, y + d + far
                if s == "W":
                    return x - far, y + a, x - near, y + b
                return x + w + near, y + a, x + w + far, y + b

            cuts = sorted([(m[k][1], m[k][2], k) for k in ("door", "window", "pocket") if m[k][0] == s])
            for a0, b0, shift in parts:
                at = a0
                for a, b, k in cuts:
                    if not a0 <= a < b0:
                        continue
                    self.fill(*rect(at, a, shift, shift + T), concrete=True)
                    at = b
                    if k == "pocket":  # the steel shutter slides into a slot in the wall
                        self.fill(*rect(a, b, 0, 12), concrete=True)
                        self.fill(*rect(a, b, 19, T), concrete=True)
                    if k == "window":
                        for v in (0, 12, 19, T):
                            self.line(*[p for q in [rect(a, b, v, v)] for p in ((q[0], q[1]), (q[2], q[3]))])
                        q = rect((a + b) / 2, (a + b) / 2, T + 32, T + 32)
                        self.text(q[0], q[1], "100", 9)
                    if k == "door":
                        q = rect(a, b, shift + T, shift + T)
                        self.door(q[0], q[1], b - a, "h" if flat else "v", 1 if a > size / 2 else -1, -1 if s in "NW" else 1, CONCRETE)
                self.fill(*rect(at, b0, shift, shift + T), concrete=True)
            if n and s == "S":  # the short wall between the two steps
                self.fill(x + w - n["w"], y + d - n["d"] + T, x + w - n["w"] + T, y + d + T, concrete=True)
        cx, cy = x + (w - (n["w"] if n else 0)) / 2, y + d / 2
        self.text(cx, cy - 14, 'ממ״ד', 17)
        self.text(cx, cy + 12, f"{(w * d - (n['w'] * n['d'] if n else 0)) / 1e4:.1f}", 11)

    # furniture and fittings: enough to read the floor as one, all in light lines
    def bed(self, x, y, w, d, up=True):
        self.box(x, y, x + w, y + d)
        for i in range(2 if w > 120 else 1):
            n = 2 if w > 120 else 1
            px = x + 10 + i * (w - 10) / n
            self.box(px, y + 8 if up else y + d - 43, px + (w - 10) / n - 10, y + 43 if up else y + d - 8)
        v = y + 58 if up else y + d - 58
        self.line((x, v), (x + w, v), color=SOFT)

    def closet(self, x0, y0, x1, y1):
        self.box(x0, y0, x1, y1)
        for y in range(round(y0) + 60, round(y1) - 20, 60):
            self.line((x0, y), (x1, y), color=SOFT)

    def sofa(self, x, y, w, d):
        self.box(x, y, x + w, y + d)
        self.box(x + 15, y + 20, x + w - 15, y + d)

    def table(self, x, y, w, d):
        self.box(x, y, x + w, y + d)
        for i in range(max(1, w // 60)):
            cx = x + w * (i + 0.5) / max(1, w // 60)
            self.box(cx - 20, y - 38, cx + 20, y - 4)
            self.box(cx - 20, y + d + 4, cx + 20, y + d + 38)

    def bath(self, x, y, w, d):
        """Shower, basin and toilet along the north wall of a room."""
        self.box(x + 4, y + 4, x + 84, y + min(84, d - 4))
        self.line((x + 4, y + 4), (x + 84, y + min(84, d - 4)), color=SOFT)
        self.box(x + 98, y + 4, x + 143, y + 40)
        self.box(x + 160, y + 4, x + 195, y + 20)
        self.arc(x + 177.5, y + 38, 17, 0, 360, n=20)


def draw():
    p = Plan()
    for m in MAMAD:
        p.mamad(m)

    # outer walls, between the corners the ממ״דים make
    p.wall(385, 0, 2045, 25, ("window", 440, 500), ("window", 760, 1130), ("window", 1270, 1640), ("window", 1850, 1910))
    p.wall(0, 405, 25, 1365, ("window", 590, 750), ("window", 980, 1140))
    p.wall(2375, 425, 2400, 1365, ("window", 590, 750), ("window", 980, 1140))
    p.wall(395, 1675, 2005, 1700, ("window", 470, 520), ("window", 740, 1100), ("window", 1300, 1660), ("window", 1880, 1930))

    # the core: stairs, lift, lobby
    p.wall(950, 340, 1450, 360)
    p.wall(950, 980, 1450, 1000)
    p.wall(950, 360, 970, 980, ("door", 715, 805, 1, -1), ("door", 872, 962, -1, -1))
    p.wall(1430, 360, 1450, 980, ("door", 715, 805, 1, 1), ("door", 872, 962, -1, 1))
    p.wall(1190, 360, 1205, 660)
    p.wall(970, 660, 1205, 675, ("door", 1085, 1185, -1, 1))
    p.wall(1205, 560, 1430, 575, ("gap", 1270, 1370))
    p.box(1225, 380, 1410, 545)
    p.line((1225, 380), (1410, 545), color=SOFT); p.line((1410, 380), (1225, 545), color=SOFT)
    for i in range(10):
        p.line((985 + i * 0, 385 + i * 25), (1175, 385 + i * 25), color=SOFT)
    p.line((1080, 385), (1080, 610), color=SOFT)
    p.text(1080, 635, "מדרגות", 12); p.text(1318, 600, "מעלית", 12); p.text(1200, 830, "לובי קומתי", 17)

    # between the flats
    p.wall(1190, 25, 1210, 340)
    p.wall(1190, 1000, 1210, 1675)
    p.wall(25, 840, 950, 860)
    p.wall(1450, 840, 2375, 860)

    # north-west: beside the L-shaped ממ״ד
    p.fill(365, 325, 385, 405)
    p.wall(385, 180, 620, 190)
    p.wall(385, 395, 620, 405, ("door", 510, 580, 1, -1))
    p.wall(620, 25, 630, 405, ("door", 90, 160, 1, -1))
    p.wall(25, 505, 620, 515, ("door", 235, 315, -1, 1), ("door", 350, 430, 1, 1))
    p.wall(330, 515, 340, 840)
    p.wall(620, 505, 630, 840)
    p.bath(385, 25, 235, 155); p.text(500, 135, "חדר רחצה", 13)
    p.box(395, 330, 455, 390); p.arc(425, 360, 22, 0, 360, n=20); p.text(500, 260, "חדר שירות", 13)
    p.bed(40, 640, 160, 190, False); p.text(262, 700, "חדר שינה", 14)
    p.closet(560, 530, 615, 830); p.text(450, 700, "חדר ארונות", 14)
    p.text(480, 455, "מסדרון", 12)
    p.box(700, 32, 1180, 92); p.box(1120, 92, 1180, 330); p.text(900, 135, "מטבח", 15)
    p.table(760, 230, 180, 80); p.sofa(650, 740, 190, 90); p.box(710, 620, 820, 680); p.text(785, 520, "סלון ופינת אוכל", 17)

    # north-east
    p.wall(1780, 235, 2045, 245)
    p.wall(1780, 415, 2045, 425, ("door", 1830, 1900, -1, -1))
    p.wall(1770, 25, 1780, 425, ("door", 130, 200, 1, 1))
    p.wall(1780, 525, 2375, 535, ("door", 1960, 2040, -1, 1), ("door", 2085, 2165, 1, 1))
    p.wall(2060, 535, 2070, 840)
    p.wall(1770, 525, 1780, 840)
    p.bath(1790, 25, 235, 210); p.text(1915, 170, "חדר רחצה", 13)
    p.box(1975, 345, 2035, 405); p.arc(2005, 375, 22, 0, 360, n=20); p.text(1900, 320, "חדר שירות", 13)
    p.closet(1785, 550, 1840, 830); p.text(1950, 700, "חדר ארונות", 14)
    p.bed(2205, 640, 160, 190, False); p.text(2138, 700, "חדר שינה", 14)
    p.text(1920, 475, "מסדרון", 12)
    p.box(1220, 32, 1700, 92); p.box(1220, 92, 1280, 330); p.text(1500, 135, "מטבח", 15)
    p.table(1460, 230, 180, 80); p.sofa(1560, 740, 190, 90); p.box(1580, 620, 1690, 680); p.text(1610, 520, "סלון ופינת אוכל", 17)

    # the two southern flats are mirror images
    for f in (1, -1):
        X = lambda *v: sorted(a if f == 1 else W - a for a in v)  # noqa: B023
        def wall(x0, y0, x1, y1, *o, X=X, f=f):
            flat = x1 - x0 > y1 - y0
            if flat:
                o = [(k, *X(a, b), *((t[0] * f, t[1]) if t else ())) for k, a, b, *t in o]
            else:
                o = [(k, a, b, *((t[0], t[1] * f) if t else ())) for k, a, b, *t in o]
            p.wall(*[v for pair in zip(X(x0, x1), (y0, y1)) for v in pair], *o)
        wall(25, 1255, 600, 1265, ("door", 225, 305, -1, -1), ("door", 345, 425, 1, -1))
        wall(320, 860, 330, 1255)
        wall(600, 860, 610, 1265)
        wall(395, 1375, 610, 1385, ("door", 420, 490, 1, 1))
        wall(600, 1385, 610, 1675, ("door", 1560, 1630, -1, -1))
        wall(395, 1510, 600, 1520)
        for x0, y0, x1, y1 in ((530, 1390, 575, 1426), (400, 1525, 480, 1605), (890, 1440, 980, 1665), (1120, 1010, 1185, 1420), (740, 1500, 800, 1610)):
            a, b = X(x0, x1)
            p.box(a, y0, b, y1)
        a, b = X(40, 200); p.bed(a, 868, b - a, 190)
        a, b = X(540, 595); p.closet(a, 870, b, 1240)
        a, b = X(800, 980); p.table(a, 1160, b - a, 80)
        for x, y, s, size in ((250, 1000, "חדר שינה", 14), (435, 1000, "חדר ארונות", 14), (470, 1465, "שירותים", 12), (505, 1640, "חדר רחצה", 13),
                              (480, 1318, "מסדרון", 12), (780, 1365, "סלון ופינת אוכל", 17), (1050, 1250, "מטבח", 15)):
            p.text(X(x)[0], y, s, size)

    # balconies, away from the ממ״דים
    for x0, x1, y0, y1 in ((700, 1180, -150, 0), (1220, 1700, -150, 0), (700, 1180, 1700, 1850), (1220, 1700, 1700, 1850)):
        p.box(x0, y0, x1, y1, INK)
        p.box(x0 + 6, y0 + 6 if y0 < 0 else y0, x1 - 6, y1 if y0 < 0 else y1 - 6)
        p.text((x0 + x1) / 2, (y0 + y1) / 2, "מרפסת", 14)

    for a, b, flat in ((0, W, True), (0, H, False)):  # overall sizes
        at = 1920 if flat else -90
        ends = [((v, at) if flat else (at, v)) for v in (a, b)]
        p.line(*ends)
        for x, y in ends:
            p.line((x - 9, y + 9), (x + 9, y - 9))
        p.text(*(((a + b) / 2, at - 16) if flat else (at - 35, (a + b) / 2)), str(b - a), 15)
    p.text(W / 2, 1985, "תוכנית קומה לדוגמה · אינה פרויקט אמיתי", 22)
    return p.doc


def faults(found):
    """Where the detection differs from what was drawn (1 cm)."""
    near = lambda a, b: len(a) == len(b) and all(abs(x - y) <= 1 for x, y in zip(a, b))  # noqa: E731
    out = [] if len(found) == len(MAMAD) else [f"{len(found)} rooms"]
    for i, (g, m) in enumerate(zip(found, MAMAD), 1):
        bad = lambda what: out.append(f"r{i} {what}")  # noqa: B023, E731
        if not near([g["x"], g["y"], g["w"], g["d"]], [m["x"], m["y"], m["w"], m["d"]]):
            bad(f"size {g['x'], g['y'], g['w'], g['d']}")
        if [c for c in g["check"] if not (m.get("notch") and "L" in c)]:
            bad(f"notes {g['check']}")
        a, b = g.get("notch"), m.get("notch")
        if bool(a) != bool(b) or a and not (a["corner"] == b["corner"] and near([a["w"], a["d"]], [b["w"], b["d"]])):
            bad(f"notch {a}")
        for w, wall in g["walls"].items():
            want = sorted([m[k][1], m[k][2], k] for k in ("door", "window", "pocket") if m[k][0] == w)
            got = sorted([o["from"], o["to"], o["type"]] for o in wall["openings"])
            if [o[2] for o in got] != [o[2] for o in want] or not all(near(p[:2], q[:2]) for p, q in zip(got, want)):
                bad(f"{w} openings {got}")
            if not near(sum(wall["behind"], []), sum(m["behind"].get(w, []), [])) or wall["holes"]:
                bad(f"{w} behind {wall['behind']} holes {wall['holes']}")
            if abs(wall["thick"] - m["thick"][w]) > 1 or bool(wall["ext"]) != (m["thick"][w] >= 25):
                bad(f"{w} thick {wall['thick']} ext {wall['ext']}")
    return out


def main():
    import detect
    doc = draw()
    parts = R.flatten(doc)
    found = [r for r in R.rooms(doc, parts=parts) if r["found"]]
    png, at = detect.picture(doc, parts, 1.0, found)
    if "--look" in sys.argv:  # only the picture, for checking by eye
        Path(sys.argv[-1]).write_bytes(png)
    wrong = faults(found)
    if wrong:
        sys.exit("the detection does not read what was drawn:\n  " + "\n  ".join(wrong))
    if "--look" in sys.argv:
        return
    out = io.StringIO()
    doc.write(out)
    (ROOT / "api/_data/sample-floor.dxf.gz").write_bytes(gzip.compress(out.getvalue().encode("utf-8"), 9, mtime=0))
    Image.open(io.BytesIO(png)).convert("RGB").save(ROOT / "public/plans/sample-floor.webp", quality=80, method=6)
    keep = ("x", "y", "w", "d", "walls", "notch")
    plan = {"image": {k: at[k] for k in "xywh"},
            "rooms": [{"id": f"r{i}", "by": "auto", "status": "ok", "kind": "mamad", **{n: r[n] for n in keep if r.get(n)}} for i, r in enumerate(found, 1)]}
    (ROOT / "src/app/samplePlan.js").write_text(
        "// Made by engine/sample_plan.py: the sample floor in cm, and its ממ״דים as the detection found them. Not edited by hand.\n"
        "export default " + json.dumps(plan, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(at, "ok")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
