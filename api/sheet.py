"""The submission sheet: a PDF the architect can hand on, next to the DXF.

Page 1 sums up the project and the full compliance report, each check with its source. Then one A3 page per ממ״ד:
the architect's own drawing around the room, cut out as vector at a standard scale, with the placed elements exactly
as in the DXF (they are drawn into the same document first: api/dxf.py draw), the table of elements (wall, distance
from the corner, height) and the room's own checks, and a title block.

build(doc, place, k, items, sheet) -> PDF bytes. `place` and `k` are the ones api/dxf.py draw was given; `sheet` is
what the browser knows (src/app/OmerApp.jsx sheetOf): project details, rooms (box in the elements' own units, y down),
check rows. Hebrew is set in Rubik (SIL Open Font License 1.1, from public/fonts), right to left.
"""
import re
import html, math, time
from pathlib import Path

import ezdxf
import fitz
from ezdxf import bbox
from ezdxf.disassemble import recursive_decompose
from ezdxf.addons.drawing import Frontend, RenderContext, layout
from ezdxf.addons.drawing.config import BackgroundPolicy, ColorPolicy, Configuration
from ezdxf.addons.drawing.pymupdf import PyMuPdfBackend, PyMuPdfRenderBackend

from cadsheets import COUNT_HEAD, device, device_count, given, guide_title, left_out

FONTS = fitz.Archive(str(Path(__file__).parent / "_data" / "fonts"))
CSS = """
@font-face { font-family: R; src: url(Rubik-400.ttf); }
@font-face { font-family: R; font-weight: bold; src: url(Rubik-600.ttf); }
* { font-family: R; font-size: 8pt; color: #1A1A17; line-height: 1.35; }
h1 { font-size: 15pt; font-weight: bold; margin: 0 0 2pt 0; }
h2 { font-size: 10pt; font-weight: bold; margin: 8pt 0 3pt 0; }
p { margin: 0 0 2pt 0; }
table { border-collapse: collapse; width: 100%; }
td, th { border: 0.5pt solid #B8B6AE; padding: 2pt 3pt; text-align: right; vertical-align: top; }
th { background-color: #EFEDE7; font-weight: bold; }
td.n { text-align: center; }
.muted { color: #6B6A63; font-size: 7pt; }
.bad { color: #C92A2A; font-weight: bold; }
.warn { color: #D9480F; font-weight: bold; }
.ok { color: #2F6F4E; font-weight: bold; }
"""
A3 = fitz.paper_rect("a3-l")  # 1190.55 x 841.89 pt
M = 24                        # page margin, pt
SIDE = 340                    # the information column, pt
SCALES = (20, 25, 50, 75, 100, 200)
RENDER = 50                   # the drawing is rendered once at 1:50 and cut out per room
OURS = ("התקן עומר", "תכנון מעברים בממ״ד")  # creator and title of the PDF we write; api/detect.py knows it by them when it is uploaded as a plan
MAX_PAGES = 40
MAX_TEXTS = 6000              # Hebrew texts written on the drawing
ARCH = "#9C9A93"              # the architect's drawing on the sheets: one light grey, so the OMER plan reads first
TINT = "#EFEEEA"              # its light fills (tags, floors): there, but nothing drawn on them is lost
BLUE = (0.28, 0.35, 0.96)     # Pro Algo blue: the room of the sheet, the rooms on the key plan


_FILE = re.compile(r"(?<!\S)(?=\d\S*\.(?:pdf|dwg|dxf)\b)", re.I)


def _esc(v):
    s = str(v if v is not None else "—").replace("\u2011", "-")  # Rubik has no non-breaking hyphen
    return html.escape(_FILE.sub("\u200e", s))  # a file name that starts with a number: 083.pdf, not pdf.083, in a Hebrew line


_ROW = re.compile(r"<tr>(.*?)</tr>", re.S)
_CELL = re.compile(r"<(td|th)\b[^>]*>.*?</\1>", re.S)


def _rtl_tables(body):
    """MuPDF lays table columns out left to right whatever the direction: the cells of each row are written in reverse,
    so that the first column stands on the right, as a Hebrew reader expects."""
    return _ROW.sub(lambda m: "<tr>" + "".join(reversed([c.group(0) for c in _CELL.finditer(m.group(1))])) + "</tr>", body)


def _box(page, rect, body, size=None):
    """Right-to-left HTML into rect; shrinks to fit. -> how much of rect it used (pt)."""
    spare, _ = page.insert_htmlbox(rect, f'<div dir="rtl">{_rtl_tables(body)}</div>', css=CSS + (f"* {{ font-size: {size}pt; }}" if size else ""), archive=FONTS, scale_low=0.5)
    return rect.height - spare if spare >= 0 else rect.height


def _quiet(entity, properties):
    """The architect's drawing in one light grey. A filled area keeps what it does on the plan: white stays white (exported
    plans lay white under every room), a light tint stays light, and only the dark ones (the walls) are filled grey."""
    colour = ARCH
    if entity.dxftype() in ("HATCH", "MPOLYGON", "SOLID", "TRACE"):
        red, green, blue = (int(properties.color[i:i + 2], 16) for i in (1, 3, 5))
        light = (0.299 * red + 0.587 * green + 0.114 * blue) / 255
        colour = "#FFFFFF" if light > 0.97 else TINT if light > 0.75 else ARCH
    properties.color = colour


class _Pile:
    """The page's content in pieces. PyMuPDF adds every line to one growing text, which takes minutes on a full plan."""
    def __init__(self, first=""):
        self.parts = [first]

    def __iadd__(self, text):
        self.parts.append(text)
        return self

    def encode(self):
        return "".join(self.parts).encode()


class _Page(PyMuPdfRenderBackend):
    def finish_line(self, shape, properties, close):
        self._pile(shape)
        super().finish_line(shape, properties, close)

    def finish_filling(self, shape, properties):
        self._pile(shape)
        super().finish_filling(shape, properties)

    @staticmethod
    def _pile(shape):
        if isinstance(shape.totalcont, str):
            shape.totalcont = _Pile(shape.totalcont)


class PdfBackend(PyMuPdfBackend):
    """ezdxf's PDF drawing, the same page, quick with tens of thousands of lines."""
    @staticmethod
    def make_backend(page, settings):
        return _Page(page, settings)


def _render(doc, box=None, config=None, quiet=False):
    """The whole drawing as one vector PDF page at 1:50, and the mapping drawing units -> its points.
    Two marks just outside the drawing fix the page's extents, so the mapping is exact. box = the extents to use."""
    msp = doc.modelspace()
    if box:
        x0, y0, x1, y1 = box
    else:
        ext = bbox.extents(msp, fast=True)
        if not ext.has_data:
            raise ValueError("empty drawing")
        pad = max(ext.size.x, ext.size.y) * 0.04
        x0, y0, x1, y1 = ext.extmin.x - pad, ext.extmin.y - pad, ext.extmax.x + pad, ext.extmax.y + pad
    marks = [msp.add_point((x0, y0), dxfattribs={"color": 7}), msp.add_point((x1, y1), dxfattribs={"color": 7})]
    marks += [msp.add_line((x0, y0), (x0 + 1e-3, y0), dxfattribs={"color": 7}), msp.add_line((x1, y1), (x1 - 1e-3, y1), dxfattribs={"color": 7})]
    backend = PdfBackend()
    config = config or Configuration(background_policy=BackgroundPolicy.WHITE, color_policy=ColorPolicy.COLOR, lineweight_scaling=0.5)
    front = Frontend(RenderContext(doc), backend, config=config)
    if quiet:
        front.push_property_override_function(_quiet)
    front.draw_layout(msp, finalize=True)
    for e in marks:
        msp.delete_entity(e)
    return backend, (x0, y0, x1, y1)


def _plan_pdf(doc, cm_per_unit, box=None, config=None, quiet=False):
    backend, (x0, y0, x1, y1) = _render(doc, box, config, quiet)
    mm = lambda units: units * cm_per_unit * 10 / RENDER  # noqa: E731
    page = layout.Page(mm(x1 - x0), mm(y1 - y0), layout.Units.mm, margins=layout.Margins.all(0))
    src = fitz.open("pdf", backend.get_pdf_bytes(page, settings=layout.Settings(fit_page=True)))
    s = src[0].rect.width / (x1 - x0)
    return src, (lambda x, y: (fitz.Point((x - x0) * s, (y1 - y) * s))), (x0, y0, x1, y1)


def _hebrew(doc):
    """Every Hebrew text of the architect's drawing, in blocks too, ready to be written on the sheet:
    [(text in display order, x, y, height, rotation, width factor, "l" | "c" | "r")], (x, y) on the baseline."""
    hidden = {la.dxf.name for la in doc.layers if la.is_off() or la.is_frozen()}
    holds = {}

    def block_has(name):
        if name not in holds:
            holds[name] = False  # a block inside itself
            block = doc.blocks.get(name)
            holds[name] = block is not None and any(
                _HEB.search(e.dxf.text) if e.dxftype() == "TEXT" else _HEB.search(e.text) if e.dxftype() == "MTEXT"
                else e.dxftype() == "INSERT" and has(e) for e in block)
        return holds[name]

    def has(ins):
        return block_has(ins.dxf.name) or any(_HEB.search(a.dxf.text or "") for a in ins.attribs)

    out = []
    for top in doc.modelspace():
        kind = top.dxftype()
        if kind not in ("TEXT", "MTEXT", "INSERT") or top.dxf.layer in hidden or top.dxf.layer.upper().startswith("OMER"):
            continue
        for e in recursive_decompose([top]) if kind == "INSERT" and has(top) else [top] if kind != "INSERT" else []:
            if len(out) >= MAX_TEXTS or e.dxftype() not in ("TEXT", "ATTRIB", "MTEXT") or e.dxf.layer in hidden or e.dxf.get("invisible", 0):
                continue
            shown = (lambda t: t) if e.dxf.layer == "PLAN-TEXT" else _visual  # our PDF converter keeps display order already
            if e.dxftype() == "MTEXT":
                if not _HEB.search(e.text):
                    continue
                h, col, row = e.dxf.char_height, (e.dxf.attachment_point - 1) % 3, (e.dxf.attachment_point - 1) // 3
                a, lines = math.radians(e.get_rotation()), e.plain_text(split=True)
                drop = {0: h, 1: h / 2 - (len(lines) - 1) * h * 0.83, 2: -(len(lines) - 1) * h * 1.66}[row]
                for i, t in enumerate(lines):
                    dy = -drop - i * h * 1.66
                    out.append((shown(t.strip()), e.dxf.insert.x - dy * math.sin(a), e.dxf.insert.y + dy * math.cos(a), h, math.degrees(a), 1.0, "lcr"[col]))
                continue
            t = e.plain_text()
            if not _HEB.search(t):
                continue
            ha, va, h, a = e.dxf.get("halign", 0), e.dxf.get("valign", 0), e.dxf.height, math.radians(e.dxf.get("rotation", 0) or 0)
            p = e.dxf.align_point if (ha in (1, 2, 4) or va) and e.dxf.hasattr("align_point") else e.dxf.insert
            dy = {2: -h / 2, 3: -h}.get(2 if ha == 4 else va, 0)
            out.append((shown(t), p.x - dy * math.sin(a), p.y + dy * math.cos(a), h, math.degrees(a), min(2.0, max(0.3, e.dxf.get("width", 1) or 1)),
                        {1: "c", 4: "c", 2: "r"}.get(ha, "l")))
    return out


def _write_hebrew(page, texts, at):
    """The architect's Hebrew over the rendered drawing, in Rubik and in the drawing's grey."""
    page.insert_font(fontname="rubik", fontfile=str(_FONT_DIR / "Rubik-400.ttf"))
    unit = abs(at(1, 0).x - at(0, 0).x)
    grey, shape = tuple(int(ARCH[i:i + 2], 16) / 255 for i in (1, 3, 5)), page.new_shape()
    for text, x, y, h, turn, wide, align in texts:
        size, p = h * unit / 0.7, at(x, y)  # Rubik's capitals are 0.7 of its size
        if not text.strip() or not 0.3 < size < 500 or not page.rect.contains(p):
            continue
        squeeze = wide * 0.9  # Rubik runs wider than the fonts of the plans
        w = _ELEV_FONTS[0].text_length(text, fontsize=size)
        start = fitz.Point(p.x - {"l": 0, "c": w / 2, "r": w}[align], p.y)
        shape.insert_text(start, text, fontname="rubik", fontsize=size, color=grey, morph=(p, fitz.Matrix(squeeze, 0, 0, 1, 0, 0) * fitz.Matrix(turn)))
    shape.commit()


def _strip(doc):
    """The architect's drawing as the sheets show it, and the revision clouds kept aside.
    Out: the OMER layers (each room's own are drawn over its sheet, _overlay), and every Hebrew text, in blocks too:
    the renderer lays Hebrew out left to right in a substitute font, so _write_hebrew writes it instead.
    Only the PDF's copy of the drawing is changed (the DXF/DWG keep everything)."""
    msp = doc.modelspace()
    revs = []
    for e in list(msp):
        layer = e.dxf.layer.upper()
        if layer == "OMER-REV":
            if e.dxftype() == "LWPOLYLINE":
                revs.append(("poly", list(e.get_points("xyseb")), e.closed))
            elif e.dxftype() == "TEXT":
                revs.append(("text", e.dxf.text, (e.dxf.insert.x, e.dxf.insert.y, e.dxf.height)))
        if layer.startswith("OMER"):
            msp.delete_entity(e)
    for block in doc.blocks:
        for e in list(block):
            t = e.dxftype()
            text = e.dxf.text if t in ("TEXT", "ATTDEF") else e.text if t == "MTEXT" else ""
            if text and _HEB.search(text):
                block.delete_entity(e)
            elif t == "INSERT":
                for a in e.attribs:
                    if _HEB.search(a.dxf.text or ""):
                        a.dxf.text = ""
    return revs


def _overlay(mine, place, k, revs, cm_per_unit, box, texts):
    """One room's elements (and the revision clouds) alone, transparent, mapped exactly like the drawing (same box).
    texts = the boxes of the architect's texts, which the labels keep clear of."""
    import dxf
    od, labels = ezdxf.new("R2018", setup=True), []
    dxf.draw(od, mine, place, k, texts, labels)
    msp = od.modelspace()
    if "OMER-REV" not in od.layers:
        od.layers.add("OMER-REV", color=1)
    for kind, a, b in revs:
        if kind == "poly":
            msp.add_lwpolyline(a, format="xyseb", close=b, dxfattribs={"layer": "OMER-REV", "color": 1})
        else:
            msp.add_text(a, height=b[2], dxfattribs={"layer": "OMER-REV", "color": 1}).set_placement((b[0], b[1]))
    config = Configuration(background_policy=BackgroundPolicy.OFF, color_policy=ColorPolicy.COLOR, lineweight_scaling=0.8)
    src, at, _ = _plan_pdf(od, cm_per_unit, box, config)
    page, font = src[0], _ELEV_FONTS[1]
    page.insert_font(fontname="rubik-b", fontfile=str(_FONT_DIR / "Rubik-600.ttf"))
    for (x0, y0, x1, y1), lines, rgb, h in labels:  # the labels in Hebrew, on white, as on the drawing screen
        a, b, ink = at(x0, y1), at(x1, y0), tuple(c / 255 for c in rgb)
        size, step = (b.y - a.y) / (len(lines) * 1.6 + 0.4) / 0.7, (b.y - a.y) / (len(lines) + 0.15)
        page.draw_rect(fitz.Rect(a, b), color=ink, fill=(1, 1, 1), width=0.35)
        for i, t in enumerate(lines):
            shown, w = _visual(t), font.text_length(_visual(t), fontsize=size)
            s = size * min(1, (b.x - a.x) * 0.94 / w)
            page.insert_text(fitz.Point((a.x + b.x) / 2 - w * s / size / 2, a.y + step * (i + 0.57) + s * 0.35), shown, fontname="rubik-b", fontsize=s, color=ink)
    return src


def _scale(clip, target):
    """The largest standard scale at which clip fits target. clip is at 1:RENDER. -> (scale, rect inside target)"""
    f = min(target.width / clip.width, target.height / clip.height)
    scale = next((sc for sc in SCALES if RENDER / sc <= f), SCALES[-1])
    w, h = clip.width * RENDER / scale, clip.height * RENDER / scale
    c = (target.tl + target.br) / 2
    return scale, fitz.Rect(c.x - w / 2, c.y - h / 2, c.x + w / 2, c.y + h / 2)


def _revs(sheet):
    """The revision table: each revision, its date, and what changed in it (revision clouds mark it on the plan)."""
    revs = [r for r in (sheet.get("revs") or []) if isinstance(r, dict)][-6:]
    if not revs:
        return ""
    return ("<h2>טבלת עדכונים</h2><table><tr><th>גרסה</th><th>תאריך</th><th>תיאור השינוי</th></tr>"
            + "".join(f"<tr><td class='n'>{_esc(str(r.get('rev') or '')[:6])}</td><td class='n'>{_esc(str(r.get('date') or '')[:12])}</td><td>{_esc(str(r.get('text') or '')[:70])}</td></tr>" for r in revs)
            + "</table>")


def _title(page, sheet, rect, what, scale=None, n=None, of=None):
    p = sheet.get("project") or {}
    rows = [("פרויקט", p.get("name")), ("כתובת", p.get("address")), ("משרד אדריכלים", p.get("office")), ("יזם", p.get("developer")),
            ("שרטוט", sheet.get("file")), *([("מיזוג", sheet["hvac"])] if sheet.get("hvac") else []), ("תוכן הגיליון", what), ("קנה מידה", f"1:{scale}" if scale else "—"),
            ("תאריך", sheet.get("date")), ("גרסה", ("R" + str(sheet.get("rev"))) if str(sheet.get("rev") or "").isdigit() else sheet.get("rev")), ("גיליון", f"{n} מתוך {of}" if n else "—")]
    body = "<table>" + "".join(f"<tr><th>{_esc(a)}</th><td>{_esc(b) if b not in (None, '') else '—'}</td></tr>" for a, b in rows) + "</table>"
    body += "<p class='muted'>התקן עומר · תכנון מעברים בממ״ד · אורנים מערכות מיגון</p>"
    _box(page, rect, body)


PROPOSAL = "<span class='muted'>הצעה</span>"  # our suggestion (the gas pipes' route), not a check against the regulations

GIVEN = "<span class='muted'>קיים</span>"  # already in the plan, by the architect's word: its place was not checked


def _level(lv, acked=False):
    if lv == 0 and acked:  # a warning the architect checked and approved on the review screen
        return "<span class='warn'>לבדיקה</span><br/><span class='muted'>אושר על ידי האדריכל</span>"
    return ("<span class='bad'>חוסם</span>" if lv < 0 else "<span class='warn'>לבדיקה</span>" if lv == 0 else "<span class='ok'>תקין</span>")


def _frame(page):
    page.draw_rect(A3 + (M - 8, M - 8, -(M - 8), -(M - 8)), color=(0.1, 0.1, 0.09), width=0.8)


def _key_plan(page, rect, src, at, rooms, pages):
    """The whole drawing, small, with each room outlined and named: where each ממ״ד sheet is in the building."""
    used = _box(page, fitz.Rect(rect.x0, rect.y0, rect.x1, rect.y0 + 22), "<h2>מפתח: מיקום הממ״דים בשרטוט</h2>")
    area = fitz.Rect(rect.x0, rect.y0 + used + 4, rect.x1, rect.y1)
    sr = src[0].rect
    f = min(area.width / sr.width, area.height / sr.height)
    tgt = fitz.Rect(0, 0, sr.width * f, sr.height * f)
    tgt += (area.x0 + (area.width - tgt.width) / 2, area.y0, area.x0 + (area.width - tgt.width) / 2, area.y0)
    page.show_pdf_page(tgt, src, 0)
    page.draw_rect(tgt, color=(0.72, 0.71, 0.68), width=0.4)
    page.insert_font(fontname="rubik-b", fontfile=str(_FONT_DIR / "Rubik-600.ttf"))
    for r in rooms:
        a, b = at(r["x0"], r["y0"]), at(r["x1"], r["y1"])
        box = fitz.Rect(tgt.x0 + min(a.x, b.x) * f, tgt.y0 + min(a.y, b.y) * f, tgt.x0 + max(a.x, b.x) * f, tgt.y0 + max(a.y, b.y) * f)
        line = [at(*q) for q in r["line"]]
        page.draw_polyline([fitz.Point(tgt.x0 + q.x * f, tgt.y0 + q.y * f) for q in line], color=BLUE, fill=BLUE, fill_opacity=0.18, width=1.2, closePath=True)
        name = str(r.get("short") or r.get("name") or "")  # short: rooms side by side keep their labels apart
        shown, size = _visual(name), 8.5
        tw = _ELEV_FONTS[1].text_length(shown, fontsize=size)
        x, y = (box.x0 + box.x1) / 2 - tw / 2, (box.y0 + box.y1) / 2 + size * 0.35
        page.draw_rect(fitz.Rect(x - 3, y - size, x + tw + 3, y + 2.5), color=None, fill=(1, 1, 1), fill_opacity=0.9)
        page.insert_text(fitz.Point(x, y), shown, fontname="rubik-b", fontsize=size, color=BLUE)


def _summary(out, sheet, items, pages, rooms, src=None, at=None):
    page = out.new_page(width=A3.width, height=A3.height)
    _frame(page)
    p = sheet.get("project") or {}
    rows = sheet.get("rows") or []
    blocks, warns = sum(1 for r in rows if r.get("level", 1) < 0), sum(1 for r in rows if r.get("level", 1) == 0)
    head = (f"<h1>תכנון מעברים בממ״ד · {_esc(p.get('name') or sheet.get('file'))}</h1>"
            f"<p>{len(rooms)} ממ״דים · {len(items)} רכיבים · {blocks} בדיקות חוסמות · {warns} לבדיקה</p>"
            f"<p class='muted'>{_esc(sheet.get('ceiling'))}</p>")
    if left_out(sheet):
        head += f"<p class='bad'>{_esc(left_out(sheet))}</p>"
    used = _box(page, fitz.Rect(M, M, A3.width - M - SIDE - 16, M + 90), head)
    report = "<h2>דוח תאימות לתקנות פיקוד העורף</h2><table><tr><th>מצב</th><th>בדיקה</th><th>פירוט</th><th>מקור</th><th>ממ״ד</th></tr>"
    report += "".join(f"<tr><td>{PROPOSAL if r.get('proposal') else GIVEN if r.get('given') else _level(r.get('level', 1), r.get('acked'))}</td><td>{_esc(r.get('title'))}</td><td>{_esc(r.get('text'))}</td><td class='muted'>{_esc(r.get('source') or '')}</td><td class='n'>{_esc(r.get('apts'))}</td></tr>" for r in rows[:80])
    report += "</table><p class='muted'>הבדיקה אוטומטית, לפי אוגדן ההנחיות לתכנון אדריכלי למרחבים מוגנים של פיקוד העורף (ספטמבר 2024), הנחיית ענף הנדסה לאוורור וסינון (ספטמבר 2025) ורשימת המוצרים המאושרים (יוני 2026). היא אינה מחליפה את אישור הרשות המוסמכת.</p>"
    top = M + used + 6
    used2 = _box(page, fitz.Rect(M, top, A3.width - M - SIDE - 16, A3.height - M), report)
    if src is not None and A3.height - M - (top + used2) > 200:  # room left on the page: show where the rooms are
        _key_plan(page, fitz.Rect(M, top + used2 + 14, A3.width - M - SIDE - 16, A3.height - M), src, at, rooms, pages)
    side = fitz.Rect(A3.width - M - SIDE, M, A3.width - M, A3.height - M)
    listing = "<h2>הממ״דים בגיליון</h2><table><tr><th>ממ״ד</th><th>מידות (ס״מ)</th><th>רכיבים</th><th>סוג עומר</th><th>גיליון</th></tr>"
    listing += "".join(f"<tr><td>{_esc(r.get('name'))}</td><td class='n'>{_esc(r.get('size') or str(round(r['w'])) + '/' + str(round(r['d'])))}</td><td class='n'>{sum(1 for e in items if e.get('room') == r.get('name'))}</td><td class='n'>{device(r)}</td><td class='n'>{pages.get(r.get('id'), '—')}</td></tr>" for r in rooms)
    listing += "</table>"
    count = device_count(rooms)
    if count:
        listing += ("<h2>התקני עומר לפי סוג</h2><table><tr>" + "".join(f"<th style='width:20%'>{t}</th>" for t in COUNT_HEAD) + "</tr><tr>"
                    + "".join(f"<td class='n'>{n}</td>" for n in count) + "</tr></table><p class='muted'>L שמאלה · R ימינה · S כלפי מטה, במבט מבחוץ</p>")
    legend = ("<h2>מקרא</h2><p>שרוול: מלבן לרוחב הקיר, עם ציר הצינור · התקן עומר: מלבן מלא על פני הקיר הפנימיים, 90 × 20 ס״מ · "
              "קו מידה: מהפינה הקרובה למרכז הרכיב, מפני הבטון · H: גובה המרכז מפני הריצוף; בעומר גם המרחק מתחתית התקרה. "
              "רכיב באדום מפר כלל, בכתום לבדיקה.</p>")
    used = _box(page, fitz.Rect(side.x0, side.y0, side.x1, side.y1 - 250), listing + legend + _revs(sheet))
    _title(page, sheet, fitz.Rect(side.x0, side.y1 - 240, side.x1, side.y1), "ריכוז ודוח תאימות", n=1, of=max(pages.values(), default=1) + (1 if sheet.get("elev") else 0))


def _guide(e):
    """The installation lines of one element: at most 6 short strings; anything else is dropped."""
    lines = e.get("guide")
    return [str(t)[:160] for t in lines[:6] if isinstance(t, str) and t.strip()] if isinstance(lines, list) else []


def _room_page(out, sheet, room, items, src, at, n, of, overlay=None):
    page = out.new_page(width=A3.width, height=A3.height)
    _frame(page)
    area = fitz.Rect(M, M + 22, A3.width - M - SIDE - 16, A3.height - M)
    pad = max(110.0, 0.35 * max(room["w"], room["d"]))  # cm of the plan around the room
    a, b = at(room["x0"] - pad, room["y0"] + pad), at(room["x1"] + pad, room["y1"] - pad)
    full = fitz.Rect(min(a.x, b.x), min(a.y, b.y), max(a.x, b.x), max(a.y, b.y))
    scale, target = _scale(full, area)  # the room in the middle of the window, also near the drawing's edge
    f = target.width / full.width
    on = lambda p: fitz.Point(target.x0 + (p.x - full.x0) * f, target.y0 + (p.y - full.y0) * f)  # noqa: E731
    clip = full & src[0].rect
    if not clip.is_empty:
        sub = fitz.Rect(on(clip.tl), on(clip.br))
        page.show_pdf_page(sub, src, 0, clip=clip)
        page.draw_polyline([on(at(*q)) for q in room["line"]], color=None, fill=BLUE, fill_opacity=0.06, closePath=True)
        if overlay is not None:
            page.show_pdf_page(sub, overlay, 0, clip=clip)
    page.draw_rect(target, color=(0.55, 0.54, 0.51), width=0.4)
    _box(page, fitz.Rect(M, M, area.x1, M + 20), f"<h1>{_esc(room.get('name'))} · {_esc(room.get('size') or str(round(room['w'])) + '/' + str(round(room['d'])))} ס״מ · קנ״מ 1:{scale}</h1>")
    side = fitz.Rect(A3.width - M - SIDE, M, A3.width - M, A3.height - M)
    mine = [e for e in items if e.get("room") == room.get("name")]
    table = ("<h2>רכיבי הממ״ד</h2><table><tr><th>רכיב</th><th>קוד</th><th>קיר</th><th>מהפינה</th><th>גובה מרכז</th><th>מתחת לתקרה</th></tr>"
             + "".join(f"<tr><td>{_esc(e.get('name'))}</td><td class='n'>{_esc(e.get('code'))}</td><td>{_esc(e.get('wall') or '—')}</td>"
                       f"<td class='n'>{_esc(e.get('cm', '—'))}</td><td class='n'>{_esc(e.get('h', '—'))}</td><td class='n'>{_esc(e.get('below', '—'))}</td></tr>" for e in mine)
             + "".join(f"<tr><td>{_esc(t)}</td><td colspan='5'>קיים בתוכנית, לפי סימון האדריכל. המיקום לא נבדק</td></tr>" for t in given(room))
             + "</table><p class='muted'>כל המידות בס״מ. המרחק מהפינה נמדד לאורך פני הבטון; הגובה ממפלס הריצוף הגמור.</p>")
    for e in mine:  # how to install the Omer, in Oren's wording, and the cables
        lines = _guide(e)
        if lines:
            table += f"<h2>{_esc(guide_title(e))}</h2><p>" + "<br/>".join(_esc(t) for t in lines) + "</p>"
    mine_rows = [r for r in sheet.get("rows") or [] if r.get("level", 1) < 1 and room.get("short") in str(r.get("apts", "")).split(" · ")]
    checks = "<h2>בדיקות</h2>" + ("<table>" + "".join(f"<tr><td>{_level(r['level'], r.get('acked'))}</td><td>{_esc(r.get('title'))}: {_esc(r.get('text'))}<br/><span class='muted'>{_esc(r.get('source') or '')}</span></td></tr>" for r in mine_rows) + "</table>"
                                  if mine_rows else "<p class='ok'>כל הבדיקות עברו.</p>")
    _box(page, fitz.Rect(side.x0, side.y0, side.x1, side.y1 - 250), table + checks + _revs(sheet))
    _title(page, sheet, fitz.Rect(side.x0, side.y1 - 240, side.x1, side.y1), "פרט ממ״ד · " + str(room.get("name")), scale, n, of)


MM = 72 / 25.4
_HEB = re.compile(r"[\u0590-\u05FF]")
COLORS = {"wall": (0.1, 0.1, 0.09), "thin": (0.35, 0.34, 0.32), "grey": (0.55, 0.54, 0.51), "open": (0.35, 0.34, 0.32), "dim": (0.3, 0.3, 0.3),
          "el": (0.2, 0.33, 0.85), "omer": (0.2, 0.33, 0.85), "head": (0.1, 0.1, 0.09)}
WIDTHS = {"wall": 1.6, "thin": 0.45, "grey": 0.45, "open": 0.7, "dim": 0.35, "el": 0.9, "omer": 0.6}


_FONT_DIR = Path(__file__).parent / "_data" / "fonts"
_ELEV_FONTS = (fitz.Font(fontfile=str(_FONT_DIR / "Rubik-400.ttf")), fitz.Font(fontfile=str(_FONT_DIR / "Rubik-600.ttf")))


def _visual(text):
    """Hebrew as PDF text wants it, in display order: the same turn api/dxf.py logical() makes the other way."""
    import dxf
    return dxf.logical(text)


def _elev_page(out, sheet, room, n, of):
    """The room's four walls seen from inside (api/elev.py), on the left of the page; the title block on the right."""
    import elev
    page = out.new_page(width=A3.width, height=A3.height)
    _frame(page)
    page.insert_font(fontname="rubik", fontfile=str(_FONT_DIR / "Rubik-400.ttf"))
    page.insert_font(fontname="rubik-b", fontfile=str(_FONT_DIR / "Rubik-600.ttf"))
    x1 = (A3.width - M - SIDE - 16) / MM
    scale, shapes = elev.shapes(room, M / MM, M / MM, x1, (A3.height - M - 22) / MM, 3.0)
    Y = lambda y: A3.height - y * MM  # noqa: E731  mm, y up -> pt, y down
    for s in shapes:
        if s[0] == "line":
            page.draw_line(fitz.Point(s[1][0] * MM, Y(s[1][1])), fitz.Point(s[2][0] * MM, Y(s[2][1])), color=COLORS.get(s[3]), width=WIDTHS.get(s[3], 0.5))
        elif s[0] == "circle":
            page.draw_circle(fitz.Point(s[1][0] * MM, Y(s[1][1])), s[2] * MM, color=COLORS["el"], fill=(1, 1, 1), width=0.9)
        else:
            text, (x, y), h, align, kind = s[1], s[2], s[3], s[4], s[5]
            size = h * MM * 1.15
            # one embedded font for every label: an HTML box per label would embed the font each time
            bold = kind == "head"
            font = _ELEV_FONTS[1 if bold else 0]
            if not _HEB.search(text):
                font = None
            shown = _visual(text) if font else text
            tw = (font.text_length(shown, fontsize=size) if font else fitz.get_text_length(shown, fontname="helv", fontsize=size))
            left = x * MM - (tw / 2 if align == "c" else tw if align == "r" else 0)
            page.insert_text(fitz.Point(left, Y(y) + size * 0.35), shown, fontname=("rubik-b" if bold else "rubik") if font else "helv", fontsize=size,
                             color=COLORS.get(kind, COLORS["thin"]))
    _box(page, fitz.Rect(M, M, A3.width - M - SIDE - 16, M + 20), f"<h1>פריסות קירות · {_esc(room.get('room'))} · קנ״מ 1:{scale}</h1>")
    side = fitz.Rect(A3.width - M - SIDE, M, A3.width - M, A3.height - M)
    legend = ("<h2>פריסות</h2><p>כל קיר כפי שהוא נראה מתוך הממ״ד. עיגול: צינור בקוטרו, עם השם והגובה של מרכזו מפני הריצוף. "
              "המספר מתחת לרצפה: המרחק מקצה הקיר השמאלי, בס״מ. מלבן מקווקו: גוף התקן העומר.</p>"
              f"<p class='muted'>{_esc(elev.note(room))}</p>")
    _box(page, fitz.Rect(side.x0, side.y0, side.x1, side.y1 - 250), legend + _revs(sheet))
    _title(page, sheet, fitz.Rect(side.x0, side.y1 - 240, side.x1, side.y1), "פריסות קירות · " + str(room.get("room")), scale, n, of)


def build(doc, place, k, items, sheet):
    """-> PDF bytes. k = drawing units per cm."""
    t = time.time()
    rooms = []
    for r in (sheet.get("rooms") or [])[:MAX_PAGES]:
        (x0, y0), (x1, y1) = place({"x": r["x"], "y": r["y"]}), place({"x": r["x"] + r["w"], "y": r["y"] + r["d"]})
        # back to cm, y up, for the cut-out: the plan's units are drawing units here
        cx0, cx1, cy0, cy1 = min(x0, x1) / k, max(x0, x1) / k, max(y0, y1) / k, min(y0, y1) / k
        line = [(cx0, cy0), (cx1, cy0), (cx1, cy1), (cx0, cy1)]
        if isinstance(r.get("shape"), list) and 3 <= len(r["shape"]) <= 40:  # the true line of its walls, when it is no rectangle
            line = [(p / k, q / k) for p, q in (place({"x": x, "y": y}) for x, y in r["shape"])]
        rooms.append({**r, "x0": cx0, "x1": cx1, "y0": cy0, "y1": cy1, "w": cx1 - cx0, "d": cy0 - cy1, "line": line})  # w, d in cm
    import dxf
    hebrew, boxes = _hebrew(doc), dxf.text_boxes(doc.modelspace())
    revs = _strip(doc)
    src, at_units, box = _plan_pdf(doc, 1 / k, quiet=True)
    _write_hebrew(src[0], hebrew, at_units)
    at = lambda x, y: at_units(x * k, y * k)  # noqa: E731  cm -> points on the rendered page
    out = fitz.open()
    import elev
    walls = {e["room"]: e for e in elev.clean(sheet.get("elev"))}
    per = 2 if walls else 1  # with elevations, each room has two pages: its plan, then its walls
    pages = {r.get("id"): 2 + per * i for i, r in enumerate(rooms)}
    of = 1 + per * len(rooms)
    _summary(out, sheet, items, pages, rooms, src, at)
    for i, r in enumerate(rooms):
        mine = [e for e in items if e.get("room") == r.get("name")]
        _room_page(out, sheet, r, items, src, at, 2 + per * i, of, _overlay(mine, place, k, revs, 1 / k, box, boxes))
        if walls.get(r.get("name")):
            _elev_page(out, sheet, walls[r.get("name")], 3 + per * i, of)
    out.set_metadata({"title": OURS[1] + " · " + str((sheet.get("project") or {}).get("name") or sheet.get("file") or ""), "creator": OURS[0], "producer": "PyMuPDF"})
    # each label page and HTML box embeds Rubik again: one subset of each font for the whole file (~1 MB less on 5 rooms)
    try:
        out.subset_fonts()
    except Exception as ex:  # an older PyMuPDF: the file is only bigger
        print(f"[sheet] subset_fonts: {ex}", file=__import__("sys").stderr)
    data = out.tobytes(garbage=3, deflate=True)
    print(f"[sheet] {len(rooms)} rooms, {len(data) // 1024} KB, {time.time() - t:.1f}s", file=__import__("sys").stderr)
    return data
