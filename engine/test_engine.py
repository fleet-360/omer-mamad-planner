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
        y, cm = 30 + i * 10, 300 - i % 2 * 100  # 300 and 200 in turn: one repeated number is not taken as a scale
        page.draw_line((x0, y), (x0 + cm * K, y), width=0.3)
        page.insert_text((x0 + cm * K / 2 - 6, y - 2), str(cm), fontsize=6)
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
    # on an uploaded drawing: its own units (here twice the real size), and turned on an up-and-down wall
    import ezdxf
    doc = ezdxf.new()
    dxf.draw(doc, [{"code": "OM-UNIT", "shape": "rect", "dim": "340/240", "turn": True}, {"code": "OM-AC8-D", "shape": "circle", "dim": "2×Ø200", "turn": True}], lambda e: (100, -50), 2)
    box = [p[:2] for p in doc.query("LWPOLYLINE")[0].get_points()]
    assert max(x for x, _ in box) - min(x for x, _ in box) == 48 and max(y for _, y in box) - min(y for _, y in box) == 68
    assert [(c.dxf.center.x, c.dxf.center.y, c.dxf.radius) for c in doc.query("CIRCLE")] == [(100, -110, 20), (100, 10, 20)]


def test_devices_are_counted_by_version():
    import pathlib, sys
    sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "api"))
    import cadsheets
    rooms = [{"dev": "L"}, {"dev": "S"}, {"dev": ""}, {"dev": "L"}, {}]  # the last room has no Omer
    assert [cadsheets.device(r) for r in rooms] == ["L", "S", "טרם נקבע", "L", "—"]
    assert cadsheets.device_count(rooms) == ["2", "0", "1", "1", "4"]
    assert cadsheets.device_count([{}]) == []


def test_sheet_file_name_reads_from_the_left():
    import fitz
    import pathlib
    import sys
    sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "api"))
    import sheet
    page = fitz.open().new_page(width=300, height=100)
    sheet._box(page, page.rect, f"<h1>{sheet._esc('שרטוט · 083.pdf')}</h1>")
    x = {c["c"]: c["bbox"][0] for b in page.get_text("rawdict")["blocks"] for ln in b["lines"] for s in ln["spans"] for c in s["chars"]}
    assert x["0"] < x["8"] < x["3"] < x["p"] < x["d"] < x["f"]


def test_our_own_sheet_is_not_a_floor_plan(tmp_path):
    """The PDF we made, uploaded as a plan: said at once, not after a search that finds nothing."""
    import fitz, pathlib, pytest, sys
    sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "api"))
    import detect, sheet
    for title, says in ((sheet.OURS[1] + " · בדיקה", "נספח"), ("קומה 1", "סריקה")):
        pdf = fitz.open()
        pdf.new_page()
        pdf.set_metadata({"creator": sheet.OURS[0], "title": title})
        pdf.save(tmp_path / "p.pdf")
        with pytest.raises(detect.Refused, match=says):
            detect.pdf_drawing(tmp_path / "p.pdf")


def test_sheet_keeps_white_fills_white():
    """The architect's plan on the PDF sheets: the white laid under every room must not print as a grey block."""
    import pathlib, sys, types
    sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "api"))
    import sheet
    def quiet(kind, color):
        p = types.SimpleNamespace(color=color)
        sheet._quiet(types.SimpleNamespace(dxftype=lambda: kind), p)
        return p.color
    assert [quiet("HATCH", c) for c in ("#ffffff", "#aeffffff", "#0080e1")] == ["#FFFFFF", sheet.TINT, sheet.ARCH]
    assert quiet("LINE", "#ffffff") == sheet.ARCH


def test_rooms_on_the_sample_floor():
    """The rooms of the floor the site exports on are the ones the drawing screen works with; no text of the plan is in it."""
    import json
    import pathlib
    import rooms as r
    import sample_plan
    root = pathlib.Path(__file__).parent.parent
    kept = r.read(str(root / "api" / "_data" / "sample-floor.dxf.gz"))
    shown = json.loads((root / "src/app/samplePlan.js").read_text("utf-8").split("export default ")[1].rstrip().rstrip(";"))["rooms"]
    assert len(shown) == 4 and sample_plan.same([g for g in r.rooms(kept) if g["found"]], shown)
    assert not kept.query("TEXT MTEXT")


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


def cad_plan(walls, label, at, turn=0, mirror=False, cladding=(), dims=()):
    """An invented plan the way CAD draws it, not a PDF: walls filled inside edge boundaries, in a block, y up."""
    import ezdxf
    doc = ezdxf.new("R2018")
    doc.header["$INSUNITS"] = 5
    flat = doc.blocks.new("FLAT")

    def fill(block, layer, x0, y0, x1, y1):
        path = block.add_hatch(dxfattribs={"layer": layer}).paths.add_edge_path()
        ring = [(x0, -y0), (x1, -y0), (x1, -y1), (x0, -y1)]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            path.add_line(a, b)

    for wall in walls:
        fill(flat, "WALLS", *wall)
    for wall in cladding:
        fill(flat, "CLADDING", *wall)
    msp = doc.modelspace()
    msp.add_blockref("FLAT", (0, 0), dxfattribs={"xscale": -1 if mirror else 1})
    msp.add_text(label, height=15, rotation=turn, dxfattribs={"insert": (-at[0] if mirror else at[0], -at[1])})
    for a, b, base, angle in dims:
        msp.add_linear_dim(base=base, p1=a, p2=b, angle=angle).render()
    return doc


# 300x380 inside, door in the west at 220-300, window in the east at 100-200
PLAIN = [(-20, -30, 330, 0), (-20, 380, 330, 400), (-20, 0, 0, 220), (-20, 300, 0, 380), (300, 0, 330, 100), (300, 200, 330, 380)]


def test_original_dwg_walls_blocks_and_old_hebrew():
    import rooms
    dims = [((0, -100), (300, -100), (0, -120), 0), ((50, 0), (50, -380), (60, 0), 90)]
    for label, turn in (('nn"s', 0), ('nn"s', 90), ('ממ"ד', 180), ('ממ"ד', 360)):
        (r,) = rooms.rooms(cad_plan(PLAIN, label, (150, 180), turn, dims=dims))
        assert r["found"] and r["by"] == "label" and not r["check"], (label, turn, r)
        assert abs(r["w"] - 300) <= 1 and abs(r["d"] - 380) <= 1 and r["dims"] == ["w", "d"]
        (door,), (window,) = r["walls"]["W"]["openings"], r["walls"]["E"]["openings"]
        assert (door["type"], window["type"]) == ("door", "window")
        assert abs(door["from"] - 220) <= 1 and abs(door["to"] - 300) <= 1 and abs(window["from"] - 100) <= 1


def test_shared_shelter_with_two_doors_in_thick_walls():
    """A ממ״מ: an opening in a thick wall is a window, unless a door leaf swings from it."""
    import math
    import rooms
    walls = [(-30, -30, 330, 0), (-30, 380, 330, 410), (-30, 0, 0, 24), (-30, 109, 0, 380), (300, 0, 330, 24), (300, 109, 330, 380)]
    kinds = lambda doc: [rooms.rooms(doc)[0]["walls"][w]["openings"][0]["type"] for w in "WE"]
    assert kinds(cad_plan(walls, 'ממ"מ', (150, 180))) == ["window", "window"]  # no leaf drawn: nothing to go by
    arcs, lines = cad_plan(walls, 'ממ"מ', (150, 180)), cad_plan(walls, 'ממ"מ', (150, 180))
    for x, turn in ((-30, 90), (330, 0)):
        arcs.modelspace().add_arc((x, -109), 85, turn, turn + 90)
        lines.modelspace().add_lwpolyline([(x + 85 * math.cos(math.radians(turn + d)), -109 + 85 * math.sin(math.radians(turn + d))) for d in range(0, 91, 9)])
    assert kinds(arcs) == ["door", "door"] and kinds(lines) == ["door", "door"]
    one = cad_plan(walls, 'ממ"מ', (150, 180))
    one.modelspace().add_arc((330, -109), 85, 0, 90)
    assert kinds(one) == ["window", "door"]
    assert len(rooms.rooms(one)[0]["check"]) == 1  # the other opening is for a person to look at
    flat = cad_plan(walls, 'ממ"ד', (150, 180))  # a flat's own room is left as it was: a sash may swing too
    flat.modelspace().add_arc((330, -109), 85, 0, 90)
    assert kinds(flat) == ["window", "window"]
    pair = cad_plan(walls, 'ממ"מ', (150, 180))  # one door block, and the same block mirrored
    leaf = pair.blocks.new("LEAF")
    leaf.add_lwpolyline([(85 * math.cos(math.radians(d)), 85 * math.sin(math.radians(d))) for d in range(0, 91, 9)])
    pair.modelspace().add_blockref("LEAF", (330, -109))
    pair.modelspace().add_blockref("LEAF", (-30, -109), dxfattribs={"xscale": -1})
    assert kinds(pair) == ["door", "door"]


def cad_pdf(path, turn=0, labels=(), note=None):
    """An invented 1:50 sheet as a CAD plotter saves it: filled walls; the room names are drawn as lines, so they are only
    in the plotter's hidden comments. turn = the sheet is stored sideways (/Rotate). note = (label, note) printed over it."""
    doc = fitz.open()
    page = doc.new_page(width=700, height=800)
    page.set_rotation(turn)
    back = page.derotation_matrix

    def at(x, y):
        return fitz.Point(200 + x * K, 200 + y * K) * back

    for x0, y0, x1, y1 in PLAIN:
        page.draw_rect(fitz.Rect(at(x0, y0), at(x1, y1)).normalize(), color=None, fill=(.5, .5, .5))
    for text, x, y in labels:
        r = fitz.Rect(at(x - 30, y - 10), at(x + 30, y + 10)).normalize()
        a = page.add_rect_annot(r)
        a.set_info(title="AutoCAD SHX Text", content=text)
        a.update()
        doc.xref_set_key(a.xref, "T", "(AutoCAD SHX Text)")
    if note:
        page.add_freetext_annot(fitz.Rect(at(40, 60), at(260, 160)).normalize(), note)
    doc.save(path)
    return path


def test_names_drawn_as_lines_and_a_sideways_sheet(tmp_path):
    import pdf2dwg
    import rooms
    for turn in (0, 90, 270):
        pdf = cad_pdf(tmp_path / f"p{turn}.pdf", turn, [('ח.שינה ממ"ד', 150, 190)], "H = -38")
        doc, info = pdf2dwg.to_dxf(pdf)
        read = [t for t in doc.modelspace().query("TEXT") if t.dxf.layer == pdf2dwg.READ_LAYER]
        assert len(read) == 1 and doc.layers.get(pdf2dwg.READ_LAYER).is_off(), turn
        assert info["oren_marks"] == 1, "the plotter's comments are not marks a person made"
        (r,) = [r for r in rooms.rooms(doc) if r["found"]]
        assert abs(r["w"] - 300) <= 3 and abs(r["d"] - 380) <= 3, (turn, r["w"], r["d"])


def test_thick_wall_with_the_door_is_not_outside():
    import rooms
    thick = [(-26, -30, 330, 0), (-26, 380, 330, 400), (-26, 0, 0, 220), (-26, 300, 0, 380), (300, 0, 330, 100), (300, 200, 330, 380)]
    (r,) = [r for r in rooms.rooms(cad_plan(thick, 'ממ"ד', (150, 190))) if r["found"]]
    assert [o["type"] for o in r["walls"]["W"]["openings"]] == ["door"] and not r["walls"]["W"]["ext"]
    assert r["walls"]["E"]["ext"]


def lines_pdf(path, lines=(), pen=1.4, label='ממ"ד', content=b""):
    """An invented 1:50 sheet of single strokes: every line is a path of its own."""
    doc = fitz.open()
    page = doc.new_page(width=700, height=800)
    P = lambda x, y: fitz.Point(200 + x * K, 200 + y * K)
    for a, b in lines:
        page.draw_line(P(*a), P(*b), width=pen)
    for i in range(9):  # dimension lines with their values, for the scale
        y, cm = 30 + i * 10, 300 - i % 2 * 100
        page.draw_line((200, y), (200 + cm * K, y), width=0.3)
        page.insert_text((200 + cm * K / 2 - 6, y - 2), str(cm), fontsize=6)
    if content:
        doc.update_stream(page.get_contents()[-1], doc.xref_stream(page.get_contents()[-1]) + content)
    a = page.add_rect_annot(fitz.Rect(P(120, 180), P(180, 200)))
    a.set_info(title="AutoCAD SHX Text", content=label)
    a.update()
    doc.xref_set_key(a.xref, "T", "(AutoCAD SHX Text)")
    doc.save(path)
    return path


# a 300 x 380 room of bare lines: the inner faces broken at a door (west) and a window (east), and the outer faces
BARE = [((0, 0), (300, 0)), ((0, 380), (300, 380)), ((0, 0), (0, 220)), ((0, 300), (0, 380)), ((300, 0), (300, 100)), ((300, 200), (300, 380)),
        ((-20, -30), (330, -30)), ((-20, 400), (330, 400)), ((-20, -30), (-20, 220)), ((-20, 300), (-20, 400)), ((330, -30), (330, 100)), ((330, 200), (330, 400))]


def test_level_and_upright_lines_are_kept(tmp_path):
    import pdf2dwg
    doc, _ = pdf2dwg.to_dxf(lines_pdf(tmp_path / "p.pdf", BARE))
    assert len(doc.modelspace().query("LWPOLYLINE")) >= len(BARE) + 9


def test_room_of_bare_lines(tmp_path):
    import pdf2dwg
    import rooms
    doc, _ = pdf2dwg.to_dxf(lines_pdf(tmp_path / "p.pdf", BARE))
    (r,) = [r for r in rooms.rooms(doc) if r["found"]]
    assert abs(r["w"] - 300) <= 2 and abs(r["d"] - 380) <= 2, r
    assert [o["type"] for w in "NESW" for o in r["walls"][w]["openings"]] == ["window", "door"] and len(r["check"]) == 1
    assert abs(r["walls"]["E"]["thick"] - 30) <= 1 and abs(r["walls"]["W"]["thick"] - 20) <= 1
    # the same lines without a room's name: any bedroom looks like that
    doc, _ = pdf2dwg.to_dxf(lines_pdf(tmp_path / "q.pdf", BARE, label="H=2.60"))
    assert not [r for r in rooms.rooms(doc) if r["found"]]


def test_bare_lines_with_a_cut_corner(tmp_path):
    import pdf2dwg
    import rooms
    short = {((300, 200), (300, 380)): ((300, 200), (300, 290)), ((0, 380), (300, 380)): ((0, 380), (220, 380))}
    lines = [short.get(v, v) for v in BARE] + [((300, 290), (220, 380))]
    doc, _ = pdf2dwg.to_dxf(lines_pdf(tmp_path / "p.pdf", lines))
    (r,) = [r for r in rooms.rooms(doc) if r["found"]]
    assert abs(r["w"] - 300) <= 2 and abs(r["d"] - 380) <= 2 and r["notch"]["corner"] == "SE", r
    assert abs(r["notch"]["w"] - 80) <= 2 and abs(r["notch"]["d"] - 90) <= 2
    assert [o["type"] for w in "NESW" for o in r["walls"][w]["openings"]] == ["window", "door"]


def test_wall_painted_through_a_hole(tmp_path):
    """Some plotters fill the walls by one rectangle seen through a hole of the walls' shape."""
    import pdf2dwg
    import rooms
    holes = b" ".join(b"%.3f %.3f %.3f %.3f re" % (200 + a * K, 600 - d * K, (c - a) * K, (d - b) * K) for a, b, c, d in PLAIN)
    whole = b"%.3f %.3f %.3f %.3f re" % (200 - 20 * K, 600 - 400 * K, 350 * K, 430 * K)
    doc, _ = pdf2dwg.to_dxf(lines_pdf(tmp_path / "p.pdf", content=b"\nq " + holes + b" W n 0.5 g " + whole + b" f Q\n"))
    (r,) = [r for r in rooms.rooms(doc) if r["found"]]
    assert abs(r["w"] - 300) <= 2 and abs(r["d"] - 380) <= 2 and not r["check"], r


def test_wall_at_an_angle():
    import ezdxf
    import rooms
    doc = ezdxf.new("R2018")
    doc.header["$INSUNITS"] = 5
    msp = doc.modelspace()
    west = [[(-20, -30), (0, 0), (16, 160), (-4, 160)], [(4, 240), (24, 240), (38, 380), (18, 400)]]  # 38 cm over 380, a window between
    for ring in [[(x0, y0), (x1, y0), (x1, y1), (x0, y1)] for x0, y0, x1, y1 in PLAIN if x1 > 0 and x0 != -20 or y0 in (-30, 380)] + west:
        msp.add_hatch(dxfattribs={"layer": "WALLS"}).paths.add_polyline_path([(x, -y) for x, y in ring], is_closed=True)
    msp.add_text('ממ"ד', height=15).set_placement((150, -180))
    (r,) = [r for r in rooms.rooms(doc) if r["found"]]
    assert abs(r["x"]) <= 1 and abs(r["w"] - 300) <= 1 and abs(r["d"] - 380) <= 1 and any("אלכסוני" in c for c in r["check"]), r
    for (x, y), (p, q) in zip(r["shape"], [(0, 0), (300, 0), (300, 380), (38, 380)], strict=True):
        assert abs(x - p) <= 1.5 and abs(y - q) <= 1.5, r["shape"]
    (window,) = r["walls"]["W"]["openings"]
    assert abs(window["from"] - 160) <= 2 and abs(window["to"] - 240) <= 2


def test_a_step_in_a_wall():
    """A wall that is thicker along part of the room: the line goes round it, and an L keeps its own notch."""
    import rooms
    walls = [*PLAIN, (270, 290, 300, 380)]
    (r,) = [r for r in rooms.rooms(cad_plan(walls, 'ממ"ד', (150, 180))) if r["found"]]
    assert [[round(v) for v in p] for p in r["shape"]] == [[0, 0], [300, 0], [300, 290], [270, 290], [270, 380], [0, 380]], r
    (r,) = [r for r in rooms.rooms(cad_plan(PLAIN, 'ממ"ד', (150, 180))) if r["found"]]
    assert "shape" not in r


def test_a_door_with_the_hatching_through_it():
    """The wall runs on through the opening; the door is known by its swing, drawn in dashes."""
    import math
    import rooms
    walls = [(-20, 0, 0, 380) if v[0] == -20 and v[2] == 0 else v for v in PLAIN if v != (-20, 300, 0, 380)]
    doc = cad_plan(walls, 'ממ"ד', (150, 180))
    (r,) = [r for r in rooms.rooms(doc) if r["found"]]
    assert not [o for o in r["walls"]["W"]["openings"]]
    for a in range(0, 90, 9):  # hinge at y 220, open into the room, 80 wide
        p, q = ((80 * math.cos(math.radians(v)), -(220 + 80 * math.sin(math.radians(v)))) for v in (a, a + 5))
        doc.modelspace().add_line(p, q)
    (r,) = [r for r in rooms.rooms(doc) if r["found"]]
    (door,) = r["walls"]["W"]["openings"]
    assert door["type"] == "door" and abs(door["from"] - 220) <= 4 and abs(door["to"] - 300) <= 4, door


def test_what_stands_behind_a_wall():
    import rooms
    a = {"x": 0, "y": 0, "w": 300, "d": 300}
    b = {"x": 320, "y": 20, "w": 300, "d": 300}
    words = [("הצחר .ח", 100, -120, 15), ("הניש .ח", 100, 420, 15), ("רוטיש רדח לא זוקינ תכלוהל תכל", -90, 150, 15)]
    assert [rooms.beyond(a, w, words, [a, b]) for w in "NESW"] == ["wet", "shelter", None, None]
    words += [("לובי", 100, -60, 15)]  # the lobby is nearer than the bathroom
    assert rooms.beyond(a, "N", words, [a]) is None


def test_one_number_repeated_is_not_a_scale():
    import numpy as np
    page = fitz.open().new_page()
    segs = np.array([(100, 50 + 30 * i, 120, 50 + 30 * i) for i in range(12)], float)
    words = [(105, 40 + 30 * i, 115, 47 + 30 * i, "20") for i in range(12)]  # twelve times "20" over equal lines
    assert e.calibrate(page, segs, words=words)[1] == "supposée 1:50"
    segs, words = np.vstack([segs, (100, 450, 140, 450)]), words + [(115, 440, 125, 447, "40")]
    assert e.calibrate(page, segs, words=words) == (1.0, "auto (13 cotes)")


def test_mirrored_flat():
    import rooms
    (r,) = rooms.rooms(cad_plan(PLAIN, 'nn"s', (150, 180), mirror=True))
    assert r["found"] and not r["check"] and abs(r["x"] + 300) <= 1
    assert r["walls"]["E"]["openings"][0]["type"] == "door" and r["walls"]["W"]["openings"][0]["type"] == "window"


def test_hidden_layer_is_not_read():
    import rooms
    doc = cad_plan(PLAIN, 'nn"s', (150, 180))
    doc.layers.add("WALLS").freeze()
    assert not any(r["found"] for r in rooms.rooms(doc, suggest=False))


def test_dimension_that_differs_is_reported():
    import rooms
    (r,) = rooms.rooms(cad_plan(PLAIN, 'nn"s', (150, 180), dims=[((-10, -100), (300, -100), (0, -120), 0)]))
    assert r["dims"] == [] and any("310" in n for n in r["check"])


def test_cladding_does_not_hide_the_wall():
    """A 10 cm layer inside the concrete runs across the door: the concrete is the room, not the cladding."""
    import rooms
    inner = [(-20, -30, 330, 10), (-20, 370, 330, 400), (-20, 0, 10, 380), (290, 0, 330, 100), (290, 200, 330, 380)]
    (r,) = rooms.rooms(cad_plan(PLAIN, 'nn"s', (150, 180), cladding=inner))
    assert not r["check"] and abs(r["w"] - 300) <= 1 and r["walls"]["W"]["openings"][0]["type"] == "door"


def test_l_shaped_room():
    """400x360 with a 100x140 corner cut out in the south west; the door is in the wall of that corner."""
    import rooms
    walls = [(-20, -30, 430, 0), (-20, 0, 0, 240), (-20, 220, 100, 240), (80, 240, 100, 250), (80, 330, 100, 380),
             (80, 360, 430, 380), (400, 0, 430, 90), (400, 190, 430, 380)]
    for mirror in (False, True):
        (r,) = rooms.rooms(cad_plan(walls, 'nn"s', (260, 150), mirror=mirror))
        side, far = ("E", "W") if mirror else ("W", "E")
        assert r["found"] and len(r["check"]) == 1 and "L" in r["check"][0], r
        n = r["notch"]
        assert n["corner"] == "S" + side and abs(n["w"] - 100) <= 1 and abs(n["d"] - 140) <= 1
        (door,), (window,) = r["walls"][side]["openings"], r["walls"][far]["openings"]
        assert door["type"] == "door" and abs(door["from"] - 250) <= 1 and abs(door["to"] - 330) <= 1
        assert window["type"] == "window" and not r["walls"]["S"]["openings"]


def test_hebrew_stored_as_codes():
    import rooms
    (r,) = rooms.rooms(cad_plan(PLAIN, '\\U+05DE\\U+05DE"\\U+05D3', (150, 180)))
    assert r["found"] and r["by"] == "label"


def test_hatching_does_not_depend_on_the_last_digit():
    import ezdxf
    import numpy as np
    import rooms
    got = []
    for tiny in (0, 2e-12, -2e-12):
        doc = ezdxf.new()
        for i in range(60):
            x = 100 + 5 * i + tiny
            doc.modelspace().add_line((x, -100), (x + 20, -80))
        (lines,) = rooms.hatching(rooms.flatten(doc), 1).values()
        got.append(rooms.solid(lines, 0, 0, 500, 200))
    assert got[0].any() and all(np.array_equal(got[0], g) for g in got[1:])


def test_converter_runs_only_the_expected_build(tmp_path, monkeypatch):
    import hashlib
    import sys
    from pathlib import Path
    import pytest
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api"))
    import detect
    monkeypatch.delenv("DWG2DXF", raising=False)
    monkeypatch.setattr(detect, "TOKEN", "vercel_blob_rw_store_x")
    monkeypatch.setattr(detect.tempfile, "tempdir", str(tmp_path))
    monkeypatch.setattr(detect, "TOOL_SHA256", hashlib.sha256(b"good").hexdigest())
    calls, content = [], [b"other"]
    monkeypatch.setattr(detect, "fetch", lambda name, to: (calls.append(name), Path(to).write_bytes(content[0])))
    with pytest.raises(RuntimeError):
        detect.converter()
    content[0] = b"good"
    assert detect.converter() == detect.converter() and len(calls) == 2  # fetched again after the bad one, then kept
    detect.converter().write_bytes(b"changed")
    assert detect.converter().read_bytes() == b"good"


def test_pdf_picture_is_the_page_itself(tmp_path):
    import io
    import sys
    from pathlib import Path
    from PIL import Image
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api"))
    import detect
    import rooms
    path = tmp_path / "p.pdf"
    lines_pdf(path, BARE * 40)  # a page with too few lines is taken for a scan
    doc, *_ = detect.pdf_drawing(path)
    parts = rooms.flatten(doc)
    (r,) = [r for r in rooms.rooms(doc, parts=parts) if r["found"]]
    png, at = detect.picture(doc, parts, 1.0, [r])
    im = Image.open(io.BytesIO(png)).convert("L")
    dark = lambda x, y: min(im.crop([int(v * at["px"]) for v in (x - at["x"] - 4, y - at["y"] - 4, x - at["x"] + 4, y - at["y"] + 4)]).getdata())
    assert dark(r["x"] + 150, r["y"]) < 120 and dark(r["x"], r["y"] + 100) < 120  # the walls' faces, where the room says
    assert dark(r["x"] + 60, r["y"] + 60) > 240


def test_quick_pdf_drawing_is_the_same_page():
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api"))
    import sheet
    from ezdxf.addons.drawing.pymupdf import PyMuPdfBackend
    doc = cad_plan(PLAIN, 'nn"s', (150, 180))
    quick, *_ = sheet._plan_pdf(doc, 1)
    mine, sheet.PdfBackend = sheet.PdfBackend, PyMuPdfBackend
    try:
        slow, *_ = sheet._plan_pdf(doc, 1)
    finally:
        sheet.PdfBackend = mine
    assert quick[0].read_contents() == slow[0].read_contents()


def test_plan_picture_matches_the_rooms():
    """The picture and the rooms share one coordinate system; white fills stay white, colour 7 is ink."""
    import io
    import sys
    from pathlib import Path
    from PIL import Image
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api"))
    import detect
    import rooms
    doc = cad_plan(PLAIN, 'nn"s', (150, 180))
    white = doc.modelspace().add_hatch()
    white.rgb = (255, 255, 255)
    white.paths.add_polyline_path([(100, -100), (200, -100), (200, -200), (100, -200)], is_closed=True)
    parts = rooms.flatten(doc)
    found = [r for r in rooms.rooms(doc, parts=parts) if r["found"]]
    png, at = detect.picture(doc, parts, 1.0, found)
    im = Image.open(io.BytesIO(png)).convert("RGB")
    see = lambda x, y: im.getpixel((int((x - at["x"]) * at["px"]), int((y - at["y"]) * at["px"])))
    r = found[0]
    assert see(r["x"] + 150, r["y"] + 150) == (255, 255, 255)
    assert see(r["x"] + 150, r["y"] - 15) == (0, 0, 0) and see(r["x"] - 10, r["y"] + 260) == (255, 255, 255)


def test_dimension_lines_that_stop_short_of_their_marks():
    """The same gap at every line: 1:50, not the 1:51.6 most lines seem to say one by one."""
    from engine import agreed
    said = [140] * 10 + [100] * 6 + [80] * 8 + [160, 160, 300, 300, 60]
    k = 72 / 2.54 / 50
    assert agreed([(n * k - 2.55, n) for n in said]) == (k, 29)
    assert agreed([(n * k, n) for n in said]) == (k, 29)
    assert abs(agreed([(n * k / 1.1, n) for n in said])[0] - k / 1.1) < 1e-3  # a sheet printed smaller stays what it is
    assert agreed([(20 * k, 20)] * 30) == (0, 0) and agreed([]) == (0, 0)


def test_the_scale_a_sheet_names():
    from pdf2dwg import written_scale
    said = lambda *w: written_scale([(0, 0, 1, 1, x) for x in w])  # noqa: E731
    assert [said("1:50"), said("05:1"), said("1", ":", "100"), said("001:1", "1:100")] == [50, 50, 100, 100]
    assert [said("1:50", "1:25"), said("1:1250"), said("21:50"), said()] == [None] * 4


def test_plan_texts_stand_where_the_page_shows_them():
    """A Hebrew text starts at its left letter and reads in display order, however the PDF stored it."""
    from pathlib import Path
    page = fitz.open().new_page()
    page.insert_text((100, 100), "H=-38", fontsize=10)
    from pdf2dwg import texts
    (t,) = texts(page)
    assert (t["shown"], round(t["origin"][0])) == ("H=-38", 100)
    rubik = Path(__file__).resolve().parent.parent / "api" / "_data" / "fonts" / "Rubik-400.ttf"
    page.insert_font(fontname="r", fontfile=str(rubik))
    page.insert_text((200, 200), "תניפמ", fontname="r", fontsize=10)  # display order: reads מפינת
    t = [t for t in texts(page) if "H" not in t["shown"]][0]
    assert (t["shown"], round(t["origin"][0])) == ("תניפמ", 200)


def test_hebrew_line_for_an_autocad_mtext():
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api"))
    import dxf
    assert dxf.mtext("גיליון 2 מתוך 3").replace("{}", "") == "3 מתוך 2 גיליון"
    assert dxf.mtext("(212 ס״מ)").replace("{}", "") == "(ס״מ 212)"
    assert dxf.mtext("PLAN {1:50}") == "PLAN  1:50 "


def test_labels_and_dimensions_keep_clear_of_one_another():
    """Three elements at one corner: Hebrew names, and no label or dimension line on another."""
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api"))
    import dxf
    import ezdxf
    doc, labels = ezdxf.new("R2018", setup=True), []
    e = lambda x, code: {"code": code, "label": "מעבר " + code, "room": "1", "shape": "rect", "dim": "10/20", "x": x, "y": -10,
                         "at": {"x": x, "y": 0}, "ref": {"x": 0, "y": 0}, "inside": [0, 1], "h": 200}
    place = lambda e: (e["x"], -e["y"])
    dxf.draw(doc, [e(20, "A"), e(40, "B"), e(60, "C")], place, 1.0, None, labels)
    boxes = [b for b, *_ in labels]
    assert [lines[0] for _, lines, *_ in labels] == ["מעבר A", "מעבר B", "מעבר C"]
    assert not any(dxf._over(a, b) for i, a in enumerate(boxes) for b in boxes[i + 1:])
    lines = [round(d.dxf.defpoint.y) for d in doc.modelspace().query("DIMENSION")]
    assert len(set(lines)) == len(lines)


def test_elevation_of_the_passages():
    """The factory AC passage and the cable passage: a circle and a height for each."""
    import elev
    els = [{"code": "OM-AC4", "label": "מעבר מזגן 4״", "a": 125, "h": 225, "d": 11, "pipes": [125]}, {"code": "OM-CBL", "label": "מעבר כבילה", "a": 215, "h": 220, "d": 12, "pipes": [215]}]
    room = elev.clean([{"room": "ממ״ד 1", "ceiling": 250, "walls": [{"name": "קיר עליון", "len": 315, "openings": [], "els": els}]}])[0]
    shapes = elev.shapes(room, 0, 0, 280, 270, 3.0)[1]
    assert len([s for s in shapes if s[0] == "circle"]) == 2
    texts = [s[1] for s in shapes if s[0] == "text"]
    assert "מעבר מזגן 4״ · H=225" in texts and "מעבר כבילה · H=220" in texts
