"""Makes the sample plan of the site (the whole floor of plan B2) from the architect's PDF.

    python engine/sample_plan.py <B2.pdf>

Only the floor itself is kept: the clip leaves out the title block, the margin notes and the lot lines around it, so no
client, address or office name gets into the repository (which is public). Oren's marks are left out as well.
Writes  public/plans/sample-floor.webp      the picture under the drawing screen
        api/_data/sample-floor.dxf.gz       the same floor as DXF, in cm: what the export draws on (api/dxf.py)
        src/app/samplePlan.js               the picture's place in cm, and the ממ״דים engine/rooms.py found
"""
import gzip, io, json, sys
from pathlib import Path

import fitz
from PIL import Image
from ezdxf import bbox
from ezdxf.math import Vec2
from ezdxf.math.clipping import ClippingRect2d

sys.path.insert(0, str(Path(__file__).parent))
import pdf2dwg
import rooms as R

ROOT = Path(__file__).parent.parent
CLIP = (395, 410, 1990, 2400)  # PDF pt
WIDTH_PX = 2800


def trim(doc, x0, y0, x1, y1):
    """Nothing outside the box stays in the file, not only out of sight: long lines are cut at its edge."""
    msp, cut = doc.modelspace(), ClippingRect2d(Vec2(x0, y0), Vec2(x1, y1))
    for e in list(msp):
        b = bbox.extents([e], fast=True)
        if not b.has_data:
            msp.delete_entity(e)
            continue
        lo, hi = b.extmin, b.extmax
        if lo.x >= x0 and lo.y >= y0 and hi.x <= x1 and hi.y <= y1:
            continue
        if e.dxftype() == "LWPOLYLINE":
            attr = {k: v for k, v in e.dxfattribs().items() if k in ("layer", "color", "true_color")}
            for part in cut.clip_polyline([Vec2(p[0], p[1]) for p in e.get_points("xy")]):
                if len(part) > 1:
                    msp.add_lwpolyline(part, dxfattribs=attr)
        msp.delete_entity(e)


def main(pdf):
    doc, info = pdf2dwg.to_dxf(pdf, 0, CLIP, marks=False)
    k = info["pt_per_cm"]
    x0, y0, x1, y1 = (v / k for v in CLIP)
    trim(doc, x0, -y1, x1, -y0)
    out = io.StringIO()
    doc.write(out)
    (ROOT / "api/_data/sample-floor.dxf.gz").write_bytes(gzip.compress(out.getvalue().encode("utf-8"), 9, mtime=0))

    page, z = fitz.open(pdf)[0], WIDTH_PX / (CLIP[2] - CLIP[0])
    pix = page.get_pixmap(matrix=fitz.Matrix(z, z), clip=fitz.Rect(CLIP), alpha=False, annots=False)
    Image.frombytes("RGB", (pix.width, pix.height), pix.samples).save(ROOT / "public/plans/sample-floor.webp", quality=62, method=6)

    found = [r for r in R.rooms(doc, 1.0) if r["found"]]
    keep = ("x", "y", "w", "d", "walls", "notch")
    plan = {"image": {"x": round(x0, 2), "y": round(y0, 2), "w": round(x1 - x0, 2), "h": round(y1 - y0, 2)},
            "rooms": [{"id": f"r{i}", "by": "auto", "status": "ok", "kind": "mamad", **{n: r[n] for n in keep if r.get(n)}} for i, r in enumerate(found, 1)]}
    (ROOT / "src/app/samplePlan.js").write_text(
        "// Made by engine/sample_plan.py: the sample floor in cm, and its ממ״דים as the detection found them. Not edited by hand.\n"
        "export default " + json.dumps(plan, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(info, plan["image"], [(r["x"], r["y"], r["w"], r["d"], r.get("check")) for r in found])


if __name__ == "__main__":
    main(sys.argv[1])
