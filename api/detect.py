"""POST /api/detect: an uploaded DWG, DXF or vector PDF -> the ממ״ד rooms found in it, and a picture of the whole sheet.

Body: {"path": "<stored name>", "scale": 1, "exp": <ms>, "sig": "..."}, signed by server/services/detect.js: only our own API may call it.
Answer: {"rooms": [...], "image": {"x", "y", "w", "h", "px"}, "png": "<base64>", "seconds": {...}}
"scale" corrects a drawing whose units are wrong: 0.5 when everything in it measures twice its real size.
Rooms are what engine/rooms.py returns, in cm, y down. The picture covers x..x+w, y..y+h in the same cm, px pixels per cm.
DWG -> DXF is LibreDWG's dwg2dxf (GPLv3), run as a separate program and not kept in the repo: $DWG2DXF locally;
on Vercel it is fetched from the private Blob store (TOOL) and run only if its SHA-256 is the one written here.
With "elements" (a JSON text: [{"code", "color", "shape", "dim", "turn", "x", "y"}], x/y in the same cm, y down) the answer is
instead the drawing itself as a gzipped DXF, in its own units and coordinates, with the elements added on OMER- layers.
Locally `echo '{"path": "<name>"}' | python api/detect.py` does the same, on the uploads folder.
"""
import base64, gzip, hashlib, hmac, io, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from http.server import BaseHTTPRequestHandler
from collections import Counter
from pathlib import Path

import ezdxf
import ezdxf.path
import ezdxf.recover
import numpy as np
from ezdxf import bbox, colors
from ezdxf.addons.drawing import Frontend, RenderContext, layout
from ezdxf.addons.drawing.config import BackgroundPolicy, ColorPolicy, Configuration, LineweightPolicy
from ezdxf.math import BoundingBox2d
import fitz
from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
sys.path.insert(0, str(ROOT / "api"))
import dxf as D  # noqa: E402
import rooms as R  # noqa: E402
from sheet import OURS, PdfBackend  # noqa: E402

TOKEN = os.environ.get("BLOB_READ_WRITE_TOKEN", "")
STORED = re.compile(r"drawings/[A-Za-z0-9_-]+\.(dwg|dxf|pdf)" if TOKEN else r"\d+-[0-9a-f]{12}(-[0-9a-f]{16})?\.(dwg|dxf|pdf)")
TOOL = "dwg2dxf-0.15"  # built for Linux from libredwg-0.15.tar.xz, static; a new build needs a new name and hash
TOOL_SHA256 = "8da9bf96ca2b322835e0fbcb605ec27899aa06f2e898a1ceed1a6f63cd9db56c"
MAX_DXF = 300 * 1024 * 1024  # Vercel's /tmp holds 512 MB, the DWG included
MAX_ANSWER = 4_300_000  # Vercel refuses an answer above 4.5 MB
MAX_PX, MAX_AREA = 8000, 24e6  # of the picture


class Refused(ValueError):
    """A problem the user can act on; the text is shown as it is."""


def load(name, to):
    """The stored drawing, copied to `to`: from the private Blob store, or from the local uploads folder."""
    if not STORED.fullmatch(name):
        raise Refused("לא נבחר קובץ")
    if not TOKEN:
        shutil.copyfile(ROOT / os.environ.get("UPLOAD_DIR", "uploads") / name, to)
        return
    fetch(name, to)


def fetch(name, to):
    """One file of the private Blob store, copied to `to`."""
    url = f"https://{TOKEN.split('_')[3]}.private.blob.vercel-storage.com/{name}"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"authorization": "Bearer " + TOKEN}), timeout=60) as r, open(to, "wb") as fh:
        shutil.copyfileobj(r, fh)


def converter():
    """Path of dwg2dxf. From the Blob store it is fetched once per running server, and checked before every use."""
    if os.environ.get("DWG2DXF"):
        return Path(os.environ["DWG2DXF"])
    if not TOKEN:
        raise RuntimeError("dwg2dxf is missing: set DWG2DXF")
    tool = Path(tempfile.gettempdir()) / f"{TOOL}-{TOOL_SHA256[:12]}"
    good = lambda p: p.exists() and hashlib.sha256(p.read_bytes()).hexdigest() == TOOL_SHA256
    if not good(tool):
        fresh = Path(tempfile.mkdtemp()) / TOOL
        fetch(TOOL, fresh)
        if not good(fresh):
            fresh.unlink()
            raise RuntimeError(f"{TOOL} in the Blob store is not the build this code expects")
        fresh.chmod(0o755)
        fresh.replace(tool)  # in one step: another request may be running it
    return tool


def open_drawing(name, tmp, page=None, wide=None):
    """The stored drawing as an ezdxf document: a DWG through dwg2dxf, a DXF as it is, a vector PDF redrawn in cm
    (engine/pdf2dwg.py; its scale is read from the dimension texts, and the architect approves it).
    wide = how many cm the sheet of a PDF measured when its rooms were found: it is opened at that scale again.
    -> (doc, note, page, pages): page and pages only for a PDF"""
    kind = name.rsplit(".", 1)[-1].lower()
    src = tmp / f"plan.{kind}"
    load(name, src)
    if kind == "dwg":
        return convert(src, tmp), "", None, None
    if kind == "dxf":
        try:
            doc, auditor = ezdxf.recover.readfile(src)
        except (ezdxf.DXFError, OSError, ValueError, UnicodeError):
            raise Refused("לא ניתן לקרוא את קובץ ה-DXF")
        return doc, "", None, None
    return pdf_drawing(src, page, wide)


def pdf_drawing(src, page=None, wide=None):
    """A vector PDF -> (doc in cm, note, page, pages). The page the architect chose, or else the biggest one; a scan
    (a picture, no lines) is refused."""
    import pdf2dwg  # noqa: PLC0415 - only PDF uploads need it
    try:
        pdf = fitz.open("pdf", src.read_bytes())  # not the file itself: on Windows an open file cannot be cleared away after a refusal
    except (fitz.FileDataError, RuntimeError):
        raise Refused("לא ניתן לקרוא את קובץ ה-PDF")
    if pdf.needs_pass:
        raise Refused("קובץ ה-PDF מוגן בסיסמה")
    if (pdf.metadata.get("creator"), (pdf.metadata.get("title") or "")[:len(OURS[1])]) == OURS:
        raise Refused("זה נספח שהמערכת הפיקה, ולא תוכנית קומה. יש להסיר אותו ולהעלות את תוכנית הקומה המקורית")
    counts = [len(pg.get_cdrawings()) for pg in pdf]
    best = page if isinstance(page, int) and 0 <= page < len(counts) else int(np.argmax(counts)) if counts else 0
    if not counts or counts[best] < 300:
        raise Refused("ה-PDF הוא סריקה (תמונה) ולא שרטוט וקטורי. יש להעלות DWG, DXF או PDF שהופק ישירות מתוכנת השרטוט")
    doc, info = pdf2dwg.to_dxf(str(src), page_no=best, marks=False, k=pdf[best].rect.width / wide if wide else None)
    doc.page = pdf[best], info["pt_per_cm"]  # its picture is the page itself
    note = f"עמוד {best + 1} מתוך {len(pdf)}" if len(pdf) > 1 else ""
    said = re.match(r"auto \((\d+)", info["scale"])
    # how the scale is known: from so many dimensions written on the plan, or not at all (0); paper = the 1:N this sheet
    # is at, said = the one it names (a sheet printed smaller still names the old one)
    doc.known = {"dims": int(said[1]) if said else 0, "paper": round(72 / 2.54 / info["pt_per_cm"], 1), "said": info["said"]}
    return doc, note, best, len(pdf)


def convert(dwg, tmp):
    """DWG -> DXF document. The converter reads a stranger's file, so it gets its own process, folder and time limit."""
    tool = converter()
    dxf = tmp / "plan.dxf"
    try:  # its exit code also counts objects it skipped; what matters is whether the DXF can be read
        subprocess.run([str(tool), "-y", "-o", str(dxf), str(dwg)], cwd=tmp, timeout=90, env={k: v for k, v in os.environ.items() if k in ("PATH", "SYSTEMROOT")},
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        raise Refused("הקובץ גדול מדי לזיהוי")
    if not dxf.exists() or not dxf.stat().st_size:
        raise Refused("לא ניתן לקרוא את השרטוט")
    if dxf.stat().st_size > MAX_DXF:
        raise Refused("הקובץ גדול מדי לזיהוי")
    try:
        return ezdxf.readfile(dxf)
    except (ezdxf.DXFError, ValueError, UnicodeError):
        try:
            return ezdxf.recover.readfile(dxf)[0]
        except (ezdxf.DXFError, ValueError, UnicodeError):
            raise Refused("לא ניתן לקרוא את השרטוט")


def strokes(parts, u):
    """Every line and curve as (entity, points in cm, y down)."""
    for e in parts["LINE"]:
        a, b = e.dxf.start, e.dxf.end
        yield e, np.array([(a.x * u, -a.y * u), (b.x * u, -b.y * u)])
    for kind in ("LWPOLYLINE", "POLYLINE", "ARC", "CIRCLE", "ELLIPSE", "SPLINE"):
        for e in parts[kind]:
            try:
                if kind == "LWPOLYLINE" and not e.has_arc:
                    p = [(v.x, v.y) for v in e.vertices_in_wcs()]
                    p += p[:1] if e.closed else []
                else:
                    p = [(v.x, v.y) for v in ezdxf.path.make_path(e).flattening(1 / u)]
            except (ValueError, TypeError, ezdxf.DXFError):  # a broken curve: the picture goes without it
                continue
            if len(p) > 1:
                yield e, np.array(p) * (u, -u)


def picture(doc, parts, u, found):
    """The whole sheet as the architect sees it in CAD: texts, dimensions, blocks, title block, nothing cut off.
    -> (png bytes, {"x", "y", "w", "h", "px"}). If that drawing fails, the quick picture without texts."""
    try:
        return sheet_picture(doc, u, found)
    except Exception as e:  # noqa: BLE001 - the quick picture still lets the architect work
        print(f"[detect] full sheet picture failed: {e!r}", file=sys.stderr)
        return flat_picture(doc, parts, u, found)


def extents(msp, found, u):
    """The drawing's box in its own units: every entity, except one far away from all the rest (a stray point
    kilometres off would shrink the plan to a dot). -> (x0, y0, x1, y1), ids of the entities left out"""
    items = [(e, b) for e in msp for b in [bbox.extents([e], fast=True)] if b.has_data]
    if not items:
        raise Refused("השרטוט ריק")
    lo = np.array([(b.extmin.x, b.extmin.y) for _, b in items])
    hi = np.array([(b.extmax.x, b.extmax.y) for _, b in items])
    ends = np.vstack([lo, hi])
    core_lo, core_hi = np.percentile(ends, 1, 0), np.percentile(ends, 99, 0)
    span = np.maximum(core_hi - core_lo, 1e-6)
    keep = (lo >= core_lo - span).all(1) & (hi <= core_hi + span).all(1)  # up to a whole plan's width away still counts
    x0, y0 = lo[keep].min(0)
    x1, y1 = hi[keep].max(0)
    for r in found:  # rooms are in cm, y down
        x0, x1 = min(x0, r["x"] / u), max(x1, (r["x"] + r["w"]) / u)
        y0, y1 = min(y0, -(r["y"] + r["d"]) / u), max(y1, -r["y"] / u)
    pad = max(x1 - x0, y1 - y0) * 0.015
    return (x0 - pad, y0 - pad, x1 + pad, y1 + pad), {id(e) for (e, _), k in zip(items, keep) if not k}


def sheet_picture(doc, u, found):
    if getattr(doc, "page", None):
        sheet, k = doc.page
        x0, y0, x1, y1 = 0, -sheet.rect.height / k, sheet.rect.width / k, 0
    else:
        msp = doc.modelspace()
        (x0, y0, x1, y1), stray = extents(msp, found, u)
        backend = PdfBackend()
        config = Configuration(background_policy=BackgroundPolicy.WHITE, color_policy=ColorPolicy.COLOR,
                               lineweight_policy=LineweightPolicy.RELATIVE, lineweight_scaling=0.5)
        Frontend(RenderContext(doc), backend, config=config).draw_layout(msp, finalize=True, filter_func=lambda e: id(e) not in stray)
        w_mm = 400.0
        page = layout.Page(w_mm, w_mm * (y1 - y0) / (x1 - x0), layout.Units.mm, margins=layout.Margins.all(0))
        pdf = backend.get_pdf_bytes(page, settings=layout.Settings(fit_page=True), render_box=BoundingBox2d([(x0, y0), (x1, y1)]))
        sheet = fitz.open("pdf", pdf)[0]
    size = np.array([x1 - x0, y1 - y0]) * u  # cm
    px = min(2.0, MAX_PX / size.max(), (MAX_AREA / size.prod()) ** 0.5)
    while True:
        z = px * size[0] / sheet.rect.width
        pix = sheet.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False, annots=False)
        im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples).quantize(colors=128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
        # the octree averages white paper with the palest greys beside it (254): the lightest colour is the paper, so it is white
        pal = np.array(im.getpalette()).reshape(-1, 3)
        paper = pal.sum(1).argmax()
        if pal[paper].min() >= 250:
            pal[paper] = 255
            im.putpalette(pal.ravel().tolist())
        out = io.BytesIO()
        im.save(out, "PNG", optimize=False, compress_level=6)
        if len(out.getvalue()) * 4 / 3 < MAX_ANSWER - 300_000 or px < 0.3:
            break
        px *= 0.8  # the answer must stay under Vercel's limit
    return out.getvalue(), {"x": round(float(x0 * u), 2), "y": round(float(-y1 * u), 2), "w": round(float(size[0]), 2),
                            "h": round(float(size[1]), 2), "px": round(float(pix.width / size[0]), 4)}


def flat_picture(doc, parts, u, found):
    """The plan drawn in its own colours on white. Texts are left out. -> (png bytes, {"x", "y", "w", "h", "px"})"""
    layers = {la.dxf.name.lower(): la for la in doc.layers}

    def colour(e):
        if e.rgb:
            return tuple(e.rgb)
        la, c = layers.get(e.dxf.layer.lower()), e.dxf.color
        if c in (0, 256) and la is not None:
            if la.rgb:
                return tuple(la.rgb)
            c = abs(la.dxf.color)
        return tuple(colors.aci2rgb(c)) if 0 < c < 256 and c != 7 else (0, 0, 0)  # 7 is white on a black screen, black on paper

    lines = list(strokes(parts, u))
    areas = [(e, r) for e in parts["HATCH"] for r in [R.outline(e, u)] if r]
    ends = [p for _, p in lines] + [ring for _, r in areas for ring in r]
    if not ends:
        raise Refused("השרטוט ריק")
    ends = np.vstack(ends)
    lo, hi = np.percentile(ends, 0.3, 0) - 50, np.percentile(ends, 99.7, 0) + 50  # a stray point far away is not the plan
    for r in found:
        lo, hi = np.minimum(lo, (r["x"] - 100, r["y"] - 100)), np.maximum(hi, (r["x"] + r["w"] + 100, r["y"] + r["d"] + 100))
    lo, size = np.floor(lo), np.ceil(hi - np.floor(lo))
    px = min(2.0, MAX_PX / size.max(), (MAX_AREA / size.prod()) ** 0.5)
    im = Image.new("RGB", tuple(np.maximum(size * px, 1).astype(int).tolist()), "white")
    draw, shown = ImageDraw.Draw(im), []
    for e, rings in areas:
        pts = [(r - lo) * px for r in rings]
        a, b = np.vstack(pts).min(0), np.vstack(pts).max(0)
        if (b < 0).any() or (a > im.size).any():
            continue
        fill = colour(e) if e.dxf.solid_fill else (225, 225, 225)
        shown.append(fill)
        if len(pts) == 1:
            draw.polygon(pts[0].ravel().tolist(), fill=fill)
            continue
        a, b = np.maximum(np.floor(a), 0), np.minimum(np.ceil(b) + 1, im.size)
        box = tuple(np.maximum(b - a, 1).astype(int).tolist())
        mask = Image.new("1", box)
        for p in pts:  # holes: each ring turns over what is inside it
            one = Image.new("1", box)
            ImageDraw.Draw(one).polygon((p - a).ravel().tolist(), fill=1)
            mask = ImageChops.logical_xor(mask, one)
        im.paste(fill, (int(a[0]), int(a[1])), mask)
    for e, p in lines:
        p = (p - lo) * px
        if (p.max(0) >= 0).all() and (p.min(0) <= im.size).all():
            draw.line(np.clip(p, -20000, 20000).ravel().tolist(), fill=colour(e))
            shown.append(colour(e))
    out = io.BytesIO()
    used = Counter(shown).most_common(254)  # the drawing's own colours, so that white paper stays white
    flat = [v for c in [(255, 255, 255), (0, 0, 0)] + [c for c, _ in used] for v in c]
    palette = Image.new("P", (1, 1))
    palette.putpalette(flat + [255] * (768 - len(flat)))
    im.quantize(palette=palette, dither=Image.Dither.NONE).save(out, "PNG", optimize=True)
    return out.getvalue(), {"x": int(lo[0]), "y": int(lo[1]), "w": int(size[0]), "h": int(size[1]), "px": round(float(px), 4)}


def detect(name, scale=1.0, page=None):
    if not 0.01 <= scale <= 100:
        raise Refused("קנה המידה לא תקין")
    t = [time.time()]
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        doc, note, page, pages = open_drawing(name, tmp, page)
    t.append(time.time())
    parts, found = R.flatten(doc), []
    known = getattr(doc, "known", None)
    if scale == 1 and known and not known["dims"] and known["said"] not in (None, round(known["paper"])):
        at = known["said"] / known["paper"]  # no dimensions to go by, and the sheet names another scale than the usual one
        found = R.rooms(doc, at, False, parts)
        scale, found = (at, found) if any(r["found"] for r in found) else (scale, [])
    found = found or R.rooms(doc, scale, parts=parts)
    u = R.UNIT_CM.get(doc.header.get("$INSUNITS", 5), 1.0) * scale
    t.append(time.time())
    png, image = picture(doc, parts, u, [r for r in found if r["found"]])
    t.append(time.time())
    return {"scale": scale, "known": known, "rooms": found, "image": image, "note": note, "page": page, "pages": pages, "png": base64.b64encode(png).decode(),
            "seconds": dict(zip(("convert", "rooms", "picture"), np.diff(t).round(1).tolist()))}


def export(name, scale, elements, page=None):
    """The uploaded drawing with the placed elements, as a gzipped DXF. -> bytes
    elements may also be {"items": [...], "format": "pdf" | "dxf", "sheet": {...}, "only": "omer"}:
    "pdf" = the submission sheet, as PDF (api/sheet.py); with a sheet, the DXF gets print sheets (api/cadsheets.py);
    "only": "omer" = the OMER layers alone, to attach to the architect's drawing as an XREF."""
    body = elements if isinstance(elements, dict) else {"items": elements}
    pdf, only = body.get("format") == "pdf", body.get("only") == "omer"
    sheet_data = body.get("sheet") if isinstance(body.get("sheet"), dict) else {}
    elements = body.get("items")
    D.check(elements)
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        doc = open_drawing(name, tmp, page, D._num(body["wide"], 1, 1e6) / scale if body.get("wide") else None)[0]
    u = R.UNIT_CM.get(doc.header.get("$INSUNITS", 5), 1.0) * scale
    place = lambda e: (D._num(e.get("x"), -1e7, 1e7) / u, -D._num(e.get("y"), -1e7, 1e7) / u)  # noqa: E731
    before = {e.dxf.handle for e in doc.modelspace()}
    D.draw(doc, elements, place, 1 / u)
    D.rev_clouds(doc, sheet_data, place, 1 / u)
    if pdf:
        import sheet
        data = sheet.build(doc, place, 1 / u, elements, sheet_data)
        if len(data) > MAX_ANSWER:
            raise Refused("קובץ ה-PDF גדול מדי להפקה")
        return data
    import cadsheets
    if only:
        doc = cadsheets.omer_only(doc, [e for e in doc.modelspace() if e.dxf.handle not in before])
    else:
        D.for_cad(doc)
        if sheet_data.get("rooms"):
            cadsheets.add(doc, place, 1 / u, elements, sheet_data)
    D.prefix_layers(doc, body.get("layers"))
    styles = doc.rootdict.get("ACAD_TABLESTYLE")
    if styles is not None and not doc.query("ACAD_TABLE"):  # the converter writes a broken one; AutoCAD makes its own
        for name, style in list(styles.items()):
            styles.discard(name)
            if not isinstance(style, str):
                doc.objects.delete_entity(style)
    out = io.StringIO()
    doc.write(out)
    packed = gzip.compress(out.getvalue().encode(doc.output_encoding, "dxfreplace"), 6)
    if len(packed) > MAX_ANSWER:
        raise Refused("הקובץ גדול מדי להפקה")
    return packed


def paper_of(name, page, wide):
    """The 1:N of a PDF sheet found before this was kept: wide = the cm its picture covers. -> bytes"""
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "plan.pdf"
        load(name, src)
        pdf = fitz.open("pdf", src.read_bytes())
    return json.dumps({"paper": round(D._num(wide, 1, 1e6) / (pdf[page or 0].rect.width / 72 * 2.54), 1)}).encode()


def answer(run, failed="הזיהוי לא הצליח"):
    """-> (http status, body)"""
    try:
        out = run()
        return 200, out if isinstance(out, bytes) else json.dumps(out, ensure_ascii=False, default=lambda o: o.item()).encode()
    except Refused as ex:
        return 422, json.dumps({"error": str(ex)}, ensure_ascii=False).encode()
    except Exception as ex:  # the details go to the log, not to the browser
        print(f"[detect] {type(ex).__name__}: {ex}", file=sys.stderr)
        return 500, json.dumps({"error": failed}, ensure_ascii=False).encode()


def signed(b):
    page = f"\n{b['page']}" if b.get("page") is not None else ""  # the page of a PDF, when one was chosen
    want = hmac.new(TOKEN.encode(), f"{b['path']}\n{b['scale']}\n{b['exp']}\n{b.get('elements', '')}{page}".encode(), hashlib.sha256).hexdigest()
    return bool(TOKEN) and hmac.compare_digest(want, str(b["sig"])) and int(b["exp"]) > time.time() * 1000


def work(b):
    if b.get("elements"):
        wide = json.loads(b["elements"]).get("paper") if b["elements"].startswith('{"paper"') else None
        if wide:
            return answer(lambda: paper_of(b["path"], page_of(b), wide))
        return answer(lambda: export(b["path"], float(b.get("scale", 1)), json.loads(b["elements"]), page_of(b)), "ההפקה נכשלה")
    return answer(lambda: detect(b["path"], float(b.get("scale", 1)), page_of(b)))


def page_of(b):
    """The PDF page asked for, counted from 0, or None."""
    p = b.get("page")
    return p if isinstance(p, int) and 0 <= p < 1000 else None


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            n = int(self.headers.get("content-length") or 0)
            body = json.loads(self.rfile.read(n)) if 0 < n < 1_500_000 else {}  # elements carry their shapes and, for a PDF, the sheet
            ok = signed(body)
        except (ValueError, TypeError, KeyError):
            ok = False
        status, out = work(body) if ok else (403, b'{"error": "forbidden"}')
        self.send_response(status)
        self.send_header("Content-Type", "application/gzip" if status == 200 and body.get("elements") else "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)


if __name__ == "__main__":
    status, out = work(json.loads(sys.stdin.buffer.read()))
    sys.stdout.buffer.write(out)
    sys.exit(0 if status == 200 else 2 if status == 422 else 1)
