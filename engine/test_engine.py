"""Self-check on a synthetic 1:50 plan: a 300x300 cm mamad, dimension texts, and an Oren-style mark
80 cm from the top corner on the left wall. Run: python test_engine.py"""
import fitz

import engine as e

K = e.K_1_50


def synthetic_plan():
    doc = fitz.open()
    page = doc.new_page(width=600, height=600)
    x0, y0, side, wall = 100, 150, 300 * K, 25 * K
    for r in (fitz.Rect(x0, y0, x0 + side, y0 + side), fitz.Rect(x0 - wall, y0 - wall, x0 + side + wall, y0 + side + wall)):
        for a, b in ((r.tl, r.tr), (r.tr, r.br), (r.br, r.bl), (r.bl, r.tl)):
            page.draw_line(a, b)
    for i in range(10):  # chained-free dimension lines with their value written above
        y = 30 + i * 10
        page.draw_line((x0, y), (x0 + side, y), width=0.3)
        page.insert_text((x0 + side / 2 - 6, y - 2), "300", fontsize=6)
    cy = y0 + 80 * K  # Omer centre: 80 cm below the top inner corner, on the left wall
    pipe = page.add_line_annot((x0 - 40 * K, cy), (x0 + 40 * K, cy))
    arrow = page.add_line_annot((x0 + 20 * K, cy + 60), (x0 + 20 * K, cy))
    for a in (pipe, arrow):
        a.set_colors(stroke=e.RED)
        a.update()
    arrow.set_line_ends(fitz.PDF_ANNOT_LE_NONE, fitz.PDF_ANNOT_LE_CLOSED_ARROW)
    arrow.update()
    page.add_freetext_annot(fitz.Rect(300, 400, 500, 480), 'למקם מרכז צינור עומר כ- 80 ס"מ מפינת קיר ניצב\rH= מינוס 38 ס"מ')
    return doc, page, (x0, cy)


def test_parse_note():
    r = e.parse_note('למקם מרכז צינור עומר כ- 1.10 מטר מפינת קיר חלון\r\rH = - 38 CM מרכז עומר מתחתית תקרה')
    assert (r["mode"], r["dist_cm"], r["ref"], r["h_cm"]) == ("distance", 110, "קיר חלון", -38), r
    r = e.parse_note('יש למקם מרכז צינור עומר מול מרכז קיר בלוק ניצב\r\rH = מינוס 38 ס"מ\r\rהולכת ניקוז אל חדר שירות')
    assert (r["mode"], r["h_cm"], r["route"]) == ("center", -38, ["הולכת ניקוז אל חדר שירות"]), r
    r = e.parse_note('למקם מרכז צינור עומר כ- 1.30 מפינת קיר ניצב\r\rH= 2.45')
    assert (r["dist_cm"], r["h_cm"], r["h_floor_cm"]) == (130, None, 245), r
    r = e.parse_note('למקם מרכז עומר כ- 15 ס"מ מפינת קיר ניצב.\rגובה מרכז צינור עומר כ- 38 ס"מ מתקרה')
    assert (r["dist_cm"], r["h_cm"]) == (15, -38), r


def test_pipeline():
    doc, page, (wx, cy) = synthetic_plan()
    raw = e.segments(page)
    k, how = e.calibrate(page, raw)
    assert abs(k - K) < 0.002 and how.startswith("auto"), (k, how)
    marks, n_notes = e.oren_marks(page)
    assert n_notes == 1 and len(marks) == 1 and marks[0]["pipe"], marks
    rule = e.parse_note(marks[0]["note"])
    frame = e.wall_frame(marks[0], k)
    assert frame[0] is False  # horizontal pipe => vertical wall
    pt, measured, err = e.place(e._merge(raw), k, frame, rule)
    assert err < 2 and abs(pt.x - wx) < 1 and abs(pt.y - cy) < 2 * k, (pt, measured, err)
    e.annotate(page, pt, pt + (0, 60), frame[0], e.note_text(rule), k, fitz.Point(300, 300))
    assert sum(a.info["title"] == e.AUTHOR for a in page.annots()) == 3


if __name__ == "__main__":
    test_parse_note()
    test_pipeline()
    print("ok")


def test_visual_hebrew():
    from pdf2dwg import visual
    assert visual("H = מינוס 38 ס\"מ") == "מ\"ס 38 סונימ = H"
    assert visual("(2.52) תקרה") == "הרקת (2.52)"
    assert visual("PLAN 1:50") == "PLAN 1:50"


def test_dxf_export():
    import importlib.util, pathlib
    spec = importlib.util.spec_from_file_location("dxf", pathlib.Path(__file__).parent.parent / "api" / "dxf.py")
    dxf = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(dxf)
    assert dxf._sizes("2×Ø200") == (2, [20.0]) and dxf._sizes("340/240") == (1, [34.0, 24.0])
    out = dxf.build({"elements": [{"code": "OM-UNIT", "color": "#2D94CF", "shape": "rect", "dim": "340/240", "x": 794, "y": 226}]})
    assert b"OMER-UNIT" in out
    for bad in ({"elements": "x"}, {"elements": [{"x": "1e400", "y": 1}]}):
        try:
            dxf.build(bad)
            assert False, bad
        except ValueError:
            pass


def test_rooms_on_plan_b2():
    """The rooms read from the drawing match the ones typed by hand in src/app/catalog.js (3 cm)."""
    import json, pathlib, subprocess
    import rooms as r
    root = pathlib.Path(__file__).parent.parent
    js = "import('./src/app/catalog.js').then(m => console.log(JSON.stringify(m.ROOMS)))"
    typed = json.loads(subprocess.run(["node", "-e", js], cwd=root, capture_output=True, check=True).stdout)
    got = r.rooms(r.read(str(root / "api" / "_data" / "b2-floor5.dxf.gz")))
    near = lambda a, b: len(a) == len(b) and all(abs(x - y) <= 3 for x, y in zip(a, b))
    found = sorted((g for g in got if g["found"]), key=lambda g: g["x"])
    assert len(found) == 2 and [g["why"] for g in got if not g["found"]] == ["קיר חסר"]  # the third is cut by the sheet edge
    for g, t in zip(found, (typed["B"], typed["A"])):
        x, y = (450 + t["x0"] * 1.5) / 0.567, (1390 + t["y0"] * 1.5) / 0.567  # viewBox -> cm, as in api/dxf.py
        assert near([g["x"], g["y"], g["w"], g["d"]], [x, y, t["w"], t["d"]])
        for w in "NESW":
            a, b = g["walls"][w], t["walls"][w]
            key = lambda o: o["from"]
            oa, ob = sorted(a["openings"], key=key), sorted(b.get("openings", []), key=key)
            assert [o["type"] for o in oa] == [o["type"] for o in ob]
            assert all(near([p["from"], p["to"]], [q["from"], q["to"]]) for p, q in zip(oa, ob))
            assert len(a["ext"]) == len(b.get("ext", [])) and all(near(p, q) for p, q in zip(a["ext"], b.get("ext", [])))


def test_bench_geometry():
    import numpy as np
    import bench as b
    m = np.zeros((40, 40), bool)
    m[5, 2:38] = True      # a long wall run survives
    m[20:23, 10:13] = True  # a small blob (text, symbol) does not
    out = b._long_runs(m, 20)
    assert out[5].sum() == 36 and not out[20:23, 10:13].any()
    room = fitz.Rect(0, 0, 100, 80)
    assert b.truth(room, (fitz.Point(30, 2), True), 1) == ("top", 30, 2)


def hatched_room(scale=1.0):
    """A 350x270 room without any text, its walls drawn line by line: door in the east, window in the west."""
    import ezdxf
    doc = ezdxf.new("R2018")
    doc.header["$INSUNITS"] = 5
    msp = doc.modelspace()
    walls = [(-30, -20, 370, 0), (-30, 270, 370, 290), (-30, 0, 0, 60), (-30, 160, 0, 270), (350, 0, 370, 10), (350, 90, 370, 270)]
    for x0, y0, x1, y1 in walls:
        for c in range(int(x0 + y0), int(x1 + y1), 8):  # x + y = c, cut to the wall
            a, b = max(x0, c - y1), min(x1, c - y0)
            if b - a > 4:
                msp.add_lwpolyline([(v * scale, -(c - v) * scale) for v in (a, b)])
    return doc


def test_room_found_by_shape():
    import rooms
    (r,) = rooms.rooms(hatched_room())
    assert r["found"] and r["by"] == "shape" and not r["check"]
    assert abs(r["w"] - 350) <= 2 and abs(r["d"] - 270) <= 2
    (door,), (window,) = r["walls"]["E"]["openings"], r["walls"]["W"]["openings"]
    assert door["type"] == "door" and abs(door["from"] - 10) <= 3 and abs(door["to"] - 90) <= 3
    assert window["type"] == "window" and abs(window["from"] - 60) <= 3 and abs(window["to"] - 160) <= 3


def test_wrong_scale_is_suggested_not_applied():
    import rooms
    (r,) = rooms.rooms(hatched_room(0.5))
    assert not r["found"] and 2 in r["try_scale"]


def test_wall_behind_and_oren_axis():
    import omer_truth
    import rooms
    doc = hatched_room()
    msp = doc.modelspace()
    for c in range(30, 150, 8):  # a 20 cm wall going north from the room at 150-170
        a, b = max(150, c + 20), min(170, c + 120)
        if b - a > 4:
            msp.add_lwpolyline([(v, -(c - v)) for v in (a, b)])
    (r,) = rooms.rooms(doc)
    (behind,) = r["walls"]["N"]["behind"]
    assert abs(behind[0] - 150) <= 3 and abs(behind[1] - 170) <= 3
    doc.layers.add("OMER-AXIS")
    msp.add_line((160, 60), (160, -60), dxfattribs={"layer": "OMER-AXIS"})
    (axis,) = omer_truth.axes(doc, 1.0)
    wall, s = omer_truth.crossing(r, axis)
    assert wall == "N" and abs(s - 160) <= 2
