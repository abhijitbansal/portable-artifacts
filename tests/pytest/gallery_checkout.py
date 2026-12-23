"""Where the gallery repository is checked out, for the tests that read its files.

The outputs live in abhijitbansal/portable-artifacts-gallery. Clone it beside this repository, or set PA_GALLERY_DIR.
Without a checkout those tests skip; CI sets PA_REQUIRE_GALLERY=1, which turns a missing checkout into a failure.
"""
import os
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
GALLERY_URL = "https://abhijitbansal.github.io/portable-artifacts-gallery/"
GALLERY_DIR = Path(os.environ.get("PA_GALLERY_DIR") or ROOT.parent / "portable-artifacts-gallery").resolve()

if os.environ.get("PA_REQUIRE_GALLERY") == "1" and not GALLERY_DIR.is_dir():
    raise RuntimeError(f"PA_REQUIRE_GALLERY=1 but there is no gallery checkout at {GALLERY_DIR}")

needs_gallery = pytest.mark.skipif(
    not GALLERY_DIR.is_dir(), reason=f"no gallery checkout at {GALLERY_DIR} (set PA_GALLERY_DIR)"
)
