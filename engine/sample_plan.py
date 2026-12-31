"""Makes the sample plan of the site from an architect's plan (a vector PDF, kept outside the repo).

    python engine/sample_plan.py plan.pdf x0 y0 x1 y1

x0..y1 = the floor on the sheet, in cm (y down). Only what lies wholly inside it is kept: the title block, with its names
and phone numbers, stays out, and so do the notes and marks written on the plan. The walls, dimensions and furniture
are the architect's own, untouched.
Writes  api/_data/sample-floor.dxf.gz       the floor as DXF, in cm: what the export draws on (api/dxf.py)
        public/plans/sample-floor.webp      its picture, under the drawing screen
        src/app/samplePlan.js               the picture's place in cm, and the ממ״דים as engine/rooms.py reads them
"""
import gzip, io, json, sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parent.parent
sys.path[:0] = [str(Path(__file__).parent), str(ROOT / "api")]
import rooms as R
from pdf2dwg import to_dxf

KEEP = ("x", "y", "w", "d", "walls", "notch", "shape")


def ends(e):
    if e.dxftype() == "LWPOLYLINE":
        return [(p[0], -p[1]) for p in e]
    if e.dxftype() == "HATCH":
        return [(v[0], -v[1]) for path in e.paths for v in path.vertices]
    return [(e.dxf.insert.x, -e.dxf.insert.y)]


def floor(pdf, box):
    """-> (doc of the floor alone, its rooms). The texts of a plotted plan are drawn as lines, so every text entity here
    is either a note added on the plan or the plotter's hidden copy: they go. The rooms are found by their shape."""
    x0, y0, x1, y1 = box
    doc = to_dxf(pdf, marks=False)[0]
    found = [r for r in R.rooms(doc) if r["found"]]
    msp = doc.modelspace()
    for e in list(msp):
        if e.dxftype() == "TEXT" or not all(x0 <= x <= x1 and y0 <= y <= y1 for x, y in ends(e)):
            e.destroy()
    msp.purge()  # all at once: one by one takes minutes
    doc.entitydb.purge()
    return doc, found


def kept(found):
    return [{"id": f"r{i}", "by": "auto", "status": "ok", "kind": "mamad", **{n: r[n] for n in KEEP if r.get(n)}} for i, r in enumerate(found, 1)]


def same(a, b):
    """The same rooms with the same openings, to 1 cm."""
    def sizes(r):
        return [r[k] for k in "xywd"] + [v for w in r["walls"].values() for o in w["openings"] for v in (o["from"], o["to"])]
    kinds = lambda rooms: [[(w, o["type"]) for w, wall in r["walls"].items() for o in wall["openings"]] for r in rooms]  # noqa: E731
    return kinds(a) == kinds(b) and all(abs(x - y) <= 1 for r, q in zip(a, b) for x, y in zip(sizes(r), sizes(q)))


def main(pdf, *box):
    import detect
    doc, before = floor(pdf, [float(v) for v in box])
    parts = R.flatten(doc)
    found = [r for r in R.rooms(doc, parts=parts) if r["found"]]
    if not found or not same(found, before):
        sys.exit("the rooms on the floor alone are not those of the whole sheet")
    png, at = detect.sheet_picture(doc, 1.0, found)
    out = io.StringIO()
    doc.write(out)
    (ROOT / "api/_data/sample-floor.dxf.gz").write_bytes(gzip.compress(out.getvalue().encode("utf-8"), 9, mtime=0))
    Image.open(io.BytesIO(png)).convert("RGB").save(ROOT / "public/plans/sample-floor.webp", quality=80, method=6)
    plan = {"image": {k: at[k] for k in "xywh"}, "rooms": kept(found)}
    (ROOT / "src/app/samplePlan.js").write_text(
        "// Made by engine/sample_plan.py: the sample floor in cm, and its ממ״דים as the detection found them. Not edited by hand.\n"
        "export default " + json.dumps(plan, ensure_ascii=False, separators=(",", ":"), default=lambda o: o.item()) + ";\n", encoding="utf-8")
    print(at, [(r["w"], r["d"], r["check"]) for r in found])


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main(*sys.argv[1:])
