"""A gallery visitor gets the published spec and the data needed to rebuild it."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import zipfile

import pytest

from gallery_checkout import GALLERY_DIR, GALLERY_URL, needs_gallery

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/build_dashboard_gallery.py"
EXAMPLES = ("growth-overview", "support-ops", "traffic-deep-dive", "product-performance")


def load():
    spec = importlib.util.spec_from_file_location("dashboard_gallery", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@needs_gallery
@pytest.mark.parametrize("slug", EXAMPLES)
def test_pack_contains_unchanged_spec_and_every_csv(tmp_path, slug):
    gallery = load()
    archive = gallery.pack_example(slug, tmp_path)
    published = (GALLERY_DIR / slug / "dashboard.json").read_bytes()
    sources = json.loads(published)["sources"]
    with zipfile.ZipFile(archive) as pack:
        assert pack.read("dashboard.json") == published
        assert pack.read("LICENSE") == (ROOT / "LICENSE").read_bytes()
        assert set(pack.namelist()) == {"dashboard.json", "README.md", "LICENSE"} | {
            source["path"] for source in sources.values()
        }
        for source in sources.values():
            original = ROOT / "plugins/portable-artifacts/eval/fixtures" / source["path"]
            assert pack.read(source["path"]) == original.read_bytes()
        readme = pack.read("README.md").decode()
        assert "scripts/build.mjs" in readme
        assert "scripts/doctor.mjs" in readme
        assert "sample" in readme.lower()
        assert "npx skills add abhijitbansal/portable-artifacts --skill make-dashboard" in readme
        assert "claude-skills" not in readme


@needs_gallery
@pytest.mark.parametrize("slug", EXAMPLES)
def test_published_download_holds_what_the_script_packs_today(tmp_path, slug):
    def contents(archive):
        with zipfile.ZipFile(archive) as pack:
            return {name: pack.read(name) for name in pack.namelist()}

    fresh = contents(load().pack_example(slug, tmp_path))
    assert contents(GALLERY_DIR / slug / "source.zip") == fresh, "rerun scripts/build_dashboard_gallery.py --out <gallery>"


@needs_gallery
def test_pack_bytes_are_deterministic(tmp_path):
    gallery = load()
    first = gallery.pack_example("growth-overview", tmp_path / "a").read_bytes()
    second = gallery.pack_example("growth-overview", tmp_path / "b").read_bytes()
    assert first == second


@needs_gallery
def test_missing_fixture_fails_instead_of_shipping_a_partial_pack(tmp_path):
    gallery = load()
    with pytest.raises(FileNotFoundError):
        gallery.pack_example("growth-overview", tmp_path / "out", fixtures=tmp_path / "empty")
    assert not list(tmp_path.rglob("*.zip"))


@needs_gallery
def test_cli_builds_all_four_packs_without_node_dependencies(tmp_path):
    result = subprocess.run([sys.executable, str(SCRIPT), "--out", str(tmp_path)],
                            text=True, capture_output=True)
    assert result.returncode == 0, result.stderr
    assert {p.parent.name for p in tmp_path.glob("*/source.zip")} == set(EXAMPLES)


@pytest.mark.parametrize("slug", EXAMPLES)
def test_each_dashboard_card_links_to_its_source_download(slug):
    html = (ROOT / "docs/gallery.html").read_text()  # the register lists every dashboard
    assert f'href="{GALLERY_URL}{slug}/source.zip"' in html


def test_published_data_comparison_ignores_only_refresh_timestamps(tmp_path):
    gallery = load()
    published = {"rows": [{"n": 1}], "columns": ["n"], "rowCount": 1,
                 "truncated": False, "refreshedAt": "yesterday"}

    def page(name, query, kpi="42"):
        file = tmp_path / name
        data = json.dumps({"queries": {"totals": query}, "charts": []})
        file.write_text(f'<div class="kpi-value">{kpi}</div>'
                        f'<script type="application/json" id="dash-data">{data}</script>')
        return file

    original = page("original.html", published)
    refreshed = page("refreshed.html", {**published, "refreshedAt": "today"})
    assert gallery.dashboard_data(original) == gallery.dashboard_data(refreshed)
    assert gallery.dashboard_data(original) != gallery.dashboard_data(page("wrong-rows.html", {**published, "rows": [{"n": 2}]}))
    assert gallery.dashboard_data(original) != gallery.dashboard_data(page("wrong-kpi.html", published, "43"))


def test_missing_dashboard_data_is_an_error(tmp_path):
    gallery = load()
    empty = tmp_path / "empty.html"
    empty.write_text("<html>No dashboard here</html>")
    with pytest.raises(ValueError, match="dash-data"):
        gallery.dashboard_data(empty)
