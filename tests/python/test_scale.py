"""The scale of a sheet, on small PDFs drawn here: python -m pytest -q tests/python"""
import json
import sys
from pathlib import Path

import fitz
import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "api"), str(ROOT / "engine")]
import detect  # noqa: E402


@pytest.mark.parametrize("paper", [20, 25, 50, 75, 100, 200])
@pytest.mark.parametrize("cm", [(84.1, 59.4), (42.0, 29.7), (118.9, 84.1)])
def test_a_stored_plan_tells_its_scale(tmp_path, monkeypatch, paper, cm):
    pdf = fitz.open()
    pdf.new_page(width=cm[0] / 2.54 * 72, height=cm[1] / 2.54 * 72)
    pdf.save(tmp_path / "1-aaaaaaaaaaaa.pdf")
    monkeypatch.setattr(detect, "load", lambda name, to: to.write_bytes((tmp_path / name).read_bytes()))
    assert json.loads(detect.paper_of("1-aaaaaaaaaaaa.pdf", 0, cm[0] * paper))["paper"] == pytest.approx(paper, abs=0.2)
