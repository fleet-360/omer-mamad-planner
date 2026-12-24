"""An exported drawing against its original: everything outside the OMER-* layers must be the same (only protected spaces change).
   python engine/export_check.py original.dxf exported.dxf"""
import sys, collections, ezdxf
from ezdxf import recover
def sig(doc):
    c = collections.Counter()
    for e in doc.modelspace():
        if e.dxf.layer.upper().startswith("OMER"): continue
        try: b = ezdxf.bbox.extents([e], fast=True); box = tuple(round(v, 1) for v in (b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y)) if b.has_data else None
        except Exception: box = None
        c[(e.dxftype(), e.dxf.layer, box)] += 1
    return c
a, _ = recover.readfile(sys.argv[1]); b, _ = recover.readfile(sys.argv[2])
sa, sb = sig(a), sig(b)
print("original non-OMER:", sum(sa.values()), "exported non-OMER:", sum(sb.values()))
print("only in original:", sum((sa - sb).values()), "only in exported:", sum((sb - sa).values()))
print("OMER entities in exported:", sum(1 for e in b.modelspace() if e.dxf.layer.upper().startswith("OMER")))
for k, n in list((sa - sb).items())[:5] + list((sb - sa).items())[:5]: print("  diff", k, n)
