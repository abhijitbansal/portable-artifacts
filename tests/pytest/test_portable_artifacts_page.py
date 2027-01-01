"""Structure checks for the site: docs/index.html (cover plus six skill sheets) and
docs/gallery.html (the register). Stdlib only.

The outputs themselves live in the portable-artifacts-gallery repository; tests that read them need a checkout
(gallery_checkout.py). What these pin: the sheet order, the install copy-button contract in AGENTS.md, that every
file the pages point at exists here or in the gallery, that each spec's KB label and the register's plate count
are true, that spec lines and plate tags pair up, and that the old one-page anchors still land.
The capability counts on the sheets (chart kinds, shot kinds and so on) are not checked here.
"""
import json
import re
import shutil
import struct
import subprocess
import zlib
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote

import pytest

from gallery_checkout import GALLERY_DIR, GALLERY_URL, needs_gallery

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs"
PAGE = DOCS / "index.html"
GALLERY = DOCS / "gallery.html"
PAGES = (PAGE, GALLERY)
PLUGIN_JSON = ROOT / "plugins" / "portable-artifacts" / ".claude-plugin" / "plugin.json"
SKILLS = ("make-motion", "make-explainer", "make-diagram", "make-dashboard", "make-scene", "make-demo")  # page order
SHEET_ORDER = ("install", "how-it-works", "reel", "films") + SKILLS + ("notes", "gallery")
EXAMPLES = (
    ROOT / "plugins" / "portable-artifacts" / "skills" / "make-motion"
    / "references" / "examples" / "v2"
)
# Each film folder in the gallery keeps a copy of the film file it was rendered from.
FILM_SOURCES = {
    "showreel/pro": "showreel-pro.json",
    "showreel/viral": "showreel-viral.json",
    "showreel/whats-new": "whats-new.json",
    "looks/cosmos": "look-cosmos.json",
    "looks/ledger": "gate-ledger.json",
    "looks/poster": "look-poster.json",
    "looks/keynote": "gate-keynote.json",
    "looks/marker": "gate-marker.json",
    "motion-how-it-works": "how-it-works.json",
}
# Ids the previous one-page site had; links to them must still land somewhere.
OLD_IDS = (
    "films", "quick-install", "skills", "details", "whats-new", "overview", "showcase",
    "showcase-motion", "showcase-dashboard", "gallery", "gallery-motion-1-4", "why",
    "install", "requirements", "usability", "security", "licences", "inventory",
    "gallery-dashboard", "gallery-motion", "gallery-explainer", "gallery-diagram",
    "gallery-scene", "film-whats-new", "film-pro", "film-viral", "featured-diagram", "whats-new-0-8-0",
    "clip-beats", "clip-promo", "clip-showcase-features",
)


class _Collect(HTMLParser):
    """Collects start tags as (tag, attrs dict) in document order."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags = []

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    handle_startendtag = handle_starttag


def _tags(path):
    parser = _Collect()
    parser.feed(path.read_text(encoding="utf-8"))
    return parser.tags


def _text(path):
    return path.read_text(encoding="utf-8")


def _section(page, section_id):
    """Markup of the <section ... id="section_id" ...> block (non-greedy), or ''."""
    match = re.search(
        r'<section\b[^>]*\bid="%s"[^>]*>(.*?)</section>' % re.escape(section_id), page, re.S
    )
    return match.group(1) if match else ""


def _local(ref):
    """The docs-relative path a src/href points at, or None for remote, anchor or data refs."""
    if not ref or ref.startswith(("#", "data:", "mailto:", "javascript:")):
        return None
    parts = urlsplit(ref)
    if parts.scheme or parts.netloc:
        return None
    return unquote(parts.path) or None


def _gallery(ref):
    """The gallery file a src/href points at, or None when it is not a gallery link."""
    if not ref or not ref.startswith(GALLERY_URL):
        return None
    return GALLERY_DIR / unquote(urlsplit(ref[len(GALLERY_URL):]).path)


def test_both_pages_exist_with_one_h1():
    for path in PAGES:
        assert path.is_file(), path
        assert len(re.findall(r"<h1\b", _text(path))) == 1, path.name


def test_install_then_reels_then_cover_then_six_sheets_then_notes_and_register_in_order():
    page = _text(PAGE)
    offsets = []
    for sheet_id in SHEET_ORDER:
        match = re.search(r'<section\b[^>]*\bid="%s"' % re.escape(sheet_id), page)
        assert match, f"missing <section id={sheet_id}>"
        offsets.append(match.start())
    assert offsets == sorted(offsets), "sheets are out of order"
    main_at = page.index('<main id="main">')
    first = re.compile(r'<section\b[^>]*\bid="([\w-]+)"').search(page, main_at)
    assert first and first.group(1) == "install", "the install sheet must be the first section in <main>"


def test_install_sheet_holds_the_quick_install_block_and_names_the_current_release():
    version = json.loads(PLUGIN_JSON.read_text(encoding="utf-8"))["version"]
    page = _text(PAGE)
    opening = re.search(r'<section\b[^>]*\bid="install"[^>]*>', page)
    assert opening and f'data-release="{version}"' in opening.group(0), "the install sheet names the version in plugin.json"
    end = page.index('<section class="sheet', opening.end())  # the next sheet; the nested quick-install has no class
    sheet = page[opening.start():end]
    assert '<section id="quick-install"' in sheet and 'class="stamp-foot"' in sheet, "the whole stamp lives in the install sheet"
    labels = re.findall(r"<b>(\d+\.\d+\.\d+)</b>", sheet)
    assert labels == [version, version], f"both release labels on the install sheet say {version}: {labels}"
    stray = set(re.findall(r"(?<![\w.])\d+\.\d+\.\d+(?![\w.])", sheet)) - {version}
    assert not stray, f"a release other than {version} on the install sheet: {stray}"
    assert page.count('id="quick-install"') == 1
    nav = re.search(r'<nav class="sheets"[^>]*>(.*?)</nav>', page, re.S)
    assert nav and '<a href="#install">' in nav.group(1), "the sheet index links the install sheet"


def test_plugin_readme_opens_with_quick_install_naming_the_current_release():
    version = json.loads(PLUGIN_JSON.read_text(encoding="utf-8"))["version"]
    readme = (ROOT / "plugins" / "portable-artifacts" / "README.md").read_text(encoding="utf-8")
    headings = re.findall(r"^## (.+)$", readme, re.M)
    assert headings and headings[0] == "Quick install", headings[:3]
    quick = readme.split("## Quick install", 1)[1].split("\n## ", 1)[0]
    assert f"Current release: **{version}**" in quick
    assert "/plugin marketplace add abhijitbansal/portable-artifacts" in quick
    assert "npx skills add abhijitbansal/portable-artifacts" in quick


def test_quick_install_copy_buttons_hold_one_command_without_comment():
    block = _section(_text(PAGE), "quick-install")
    buttons = re.findall(r'<button class="copy" type="button" data-copy="([^"]*)">', block)
    assert len(buttons) >= 3
    assert block.count('<div class="cl">') == len(buttons), "one .cl row per copy button"
    for cmd in buttons:
        assert "\n" not in cmd and "#" not in cmd, cmd
        assert cmd.startswith(("/plugin marketplace add ", "/plugin install ", "npx skills add ")), cmd
        assert "abhijitbansal/portable-artifacts" in cmd or cmd.startswith("/plugin install portable-artifacts@"), cmd


def test_every_local_src_href_and_poster_resolves():
    missing = []
    for path in PAGES:
        for tag, attrs in _tags(path):
            for key in ("src", "href", "poster", "data-full-film", "data-poster"):
                rel = _local(attrs.get(key))
                if rel and not (path.parent / rel).resolve().exists():
                    missing.append(f"{path.name}: <{tag} {key}={rel}>")
    assert not missing, "\n".join(missing)


@needs_gallery
def test_every_gallery_link_resolves_to_a_file_in_the_gallery():
    links = [(path.name, tag, ref) for path in PAGES for tag, attrs in _tags(path)
             for ref in (attrs.get(k) for k in ("src", "href", "poster", "data-full-film", "data-poster")) if _gallery(ref)]
    assert len(links) > 100, "the register links the gallery"
    missing = [f"{page}: <{tag}> {ref}" for page, tag, ref in links if not _gallery(ref).is_file()]
    assert not missing, "\n".join(missing)


def test_no_page_links_the_old_gallery_folder_and_old_links_are_redirected():
    for path in PAGES:
        assert "showcase/portable-artifacts" not in _text(path), path.name
    redirect = _text(DOCS / "404.html")
    assert '"/portable-artifacts/showcase/portable-artifacts/"' in redirect
    assert '"%s"' % urlsplit(GALLERY_URL).path in redirect


REDIRECTS = {
    "gallery/looks/poster/video.mp4": "looks/poster/video.mp4",
    "gallery/scene-city/dusk/": "scene-city/dusk/",
    "gallery/": "",
    "": "",
    "growth-dashboard.html": "growth-overview/index.html",
    "growth-dashboard": "growth-overview/",
    "constructor": "",
}


def test_the_404_page_sends_old_gallery_addresses_to_the_new_site():
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not on PATH")
    script = _text(DOCS / "404.html").split("<script>", 1)[1].split("</script>", 1)[0]
    old = "/portable-artifacts/showcase/portable-artifacts/"
    paths = [old + rest for rest in REDIRECTS] + [old.rstrip("/"), "/portable-artifacts/nope.html"]
    run = f"""const out = {json.dumps(paths)}.map((pathname) => {{
      let to = null;
      new Function("location", {json.dumps(script)})({{ pathname, search: "?a=1", hash: "#b", replace(u) {{ to = u; }} }});
      return to;
    }}); console.log(JSON.stringify(out));"""
    got = json.loads(subprocess.run([node, "-e", run], capture_output=True, text=True, check=True).stdout)
    new = urlsplit(GALLERY_URL).path
    assert got == [f"{new}{rest}?a=1#b" for rest in REDIRECTS.values()] + [f"{new}?a=1#b", None]


@needs_gallery
def test_thumbnails_of_gallery_pages_match_the_gallery():
    checked = 0
    for item in re.findall(r'<figure class="reg-item[^"]*">(.*?)</figure>', _text(GALLERY), re.S):
        page = _gallery(re.search(r'class="thumb" href="([^"]+)"', item).group(1))
        thumb = page.parent / "thumb.jpg"
        shown = DOCS / re.search(r'<img src="([^"]+)"', item).group(1)
        if thumb.is_file():
            assert shown.read_bytes() == thumb.read_bytes(), f"copy {thumb} to {shown}"
            checked += 1
    assert checked >= 20, checked


def test_repository_stays_small_enough_for_the_plugin_directory():
    """The directory refuses a repository over 50 MiB archived. This is what the working tree's tracked files compress to."""
    listed = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True).stdout.decode()
    size = sum(len(zlib.compress((ROOT / f).read_bytes(), 1)) for f in listed.split("\0") if f and (ROOT / f).is_file())
    assert size < 46 * 1024 * 1024, f"{size / 1024 / 1024:.1f} MiB: put films and gallery outputs in portable-artifacts-gallery"


def test_videos_are_muted_loops_with_poster_and_label_and_never_autoplay():
    videos = [a for t, a in _tags(PAGE) + _tags(GALLERY) if t == "video"]
    assert len(videos) == 5  # the how-it-works reel, the reel, the cover plate, the make-motion plate, the make-demo plate
    for attrs in videos:
        assert "autoplay" not in attrs, "pa.js plays loops in view; never autoplay in markup"
        for key in ("muted", "playsinline", "poster", "aria-label"):
            assert key in attrs, key
        assert attrs.get("preload") in ("none", "metadata")
        assert (DOCS / attrs["src"]).stat().st_size < 2_000_000, "plate loops stay under 2 MB"


def test_scripts_and_styles_load_only_from_assets():
    for path in PAGES:
        for tag, attrs in _tags(path):
            if tag == "script" and "src" in attrs:
                assert attrs["src"].startswith("assets/"), attrs["src"]
            if tag == "link" and attrs.get("rel") == "stylesheet":
                assert attrs["href"].startswith("assets/"), attrs["href"]


def test_spec_lines_and_plate_tags_pair_up_on_every_sheet():
    page = _text(PAGE)
    for skill in SKILLS:
        sheet = _section(page, skill)
        assert "data-leader" in re.search(r'<section\b[^>]*\bid="%s"[^>]*>' % skill, page).group(0)
        spec = sorted(re.findall(r'<li tabindex="0" role="button" aria-pressed="false" data-tag="(\d+)"', sheet))
        tags = sorted(re.findall(r'<span class="tag" data-tag="(\d+)"', sheet))
        assert spec and spec == tags, f"{skill}: spec lines {spec} vs plate tags {tags}"


@needs_gallery
def test_spec_size_labels_match_the_linked_spec_files():
    page = _text(PAGE)
    for skill in SKILLS:
        head = re.search(
            r'<div class="spec-head"><span>([\w.]+) · ([\d.]+) KB</span><a href="([^"]+)">',
            _section(page, skill),
        )
        assert head, f"{skill}: no spec head"
        name, label, href = head.groups()
        spec = _gallery(href)
        assert spec, f"{skill}: the spec link is not a gallery link: {href}"
        assert spec.name == name, f"{skill}: label says {name}, link is {spec.name}"
        assert label == f"{spec.stat().st_size / 1000:.1f}", f"{skill}: {label} KB vs {spec.stat().st_size} bytes"


@needs_gallery
def test_reel_loop_is_light_and_its_chapter_specs_exist():
    loop = DOCS / "media" / "reel-loop.mp4"
    assert loop.stat().st_size <= 2 * 1024 * 1024, f"{loop}: {loop.stat().st_size} bytes"
    reel = _section(_text(PAGE), "reel")
    assert f'data-full-film="{GALLERY_URL}showreel/reel/video.mp4"' in reel
    chapters = sorted((GALLERY_DIR / "showreel" / "reel" / "chapters").glob("*.json"))
    assert len(chapters) >= 8, chapters
    for chapter in chapters:
        assert json.loads(chapter.read_text(encoding="utf-8"))["version"] == 2, chapter


@needs_gallery
def test_how_it_works_reel_links_its_voiced_film_and_keeps_its_loop_light():
    loop = DOCS / "media" / "how-it-works-loop.mp4"
    assert loop.stat().st_size <= 2 * 1024 * 1024, f"{loop}: {loop.stat().st_size} bytes"
    assert (DOCS / "media" / "how-it-works-poster.jpg").is_file()
    block = _section(_text(PAGE), "how-it-works")
    assert 'data-full-film="%smotion-how-it-works/video.mp4"' % GALLERY_URL in block
    assert 'href="%smotion-how-it-works/video.mp4"' % GALLERY_URL in block, "a plain link to the voiced film"
    for name in ("video.mp4", "poster.jpg", "film.json"):
        assert (GALLERY_DIR / "motion-how-it-works" / name).is_file(), name


def test_title_block_revision_matches_plugin_version():
    version = json.loads(PLUGIN_JSON.read_text(encoding="utf-8"))["version"]
    assert f"<dt>Revision</dt><dd>{version}</dd>" in _text(PAGE)


def test_og_image_is_a_1200_by_630_png():
    data = (DOCS / "og.png").read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    width, height = struct.unpack(">II", data[16:24])
    assert (width, height) == (1200, 630)
    assert 'content="https://abhijitbansal.github.io/portable-artifacts/og.png"' in _text(PAGE)


def _legacy_table():
    script = (DOCS / "assets" / "pa.js").read_text(encoding="utf-8")
    table = re.search(r"const LEGACY = \{(.*?)\n  \};", script, re.S).group(1)
    pairs = re.findall(r'^\s*"?([\w-]+)"?:\s*(?:REPO \+ )?"([^"]+)"', table, re.M)
    return script, dict(pairs)


def test_old_anchors_still_land():
    page = _text(PAGE)
    script, legacy = _legacy_table()
    prefix_rule = 'startsWith("clip-")' in script
    for old in OLD_IDS:
        landed = f'id="{old}"' in page or old in legacy or (prefix_rule and old.startswith("clip-"))
        assert landed, f"#{old} lands nowhere"


def test_legacy_redirect_targets_exist():
    pages = {"": _text(PAGE), "gallery.html": _text(GALLERY)}
    _, legacy = _legacy_table()
    for old, target in legacy.items():
        if target.startswith(("http", "plugins/")):
            continue
        name, _, frag = target.partition("#")
        assert name in pages, f"#{old} -> {target}: unknown page"
        if frag:
            assert f'id="{frag}"' in pages[name], f"#{old} -> {target}: no such id"


def test_same_page_redirect_scrolls_to_its_target():
    script, _ = _legacy_table()
    # history.replaceState alone never scrolls; the redirect must move the view itself.
    assert re.search(r"replaceState\([^)]*\);\s*\n?\s*[^\n]*scrollIntoView", script), "same-page redirect does not scroll"


def test_register_groups_link_a_page_and_a_spec_for_every_plate():
    gallery = _text(GALLERY)
    for group in ("dashboards", "diagrams", "explainers", "films", "scenes", "demos"):
        block = _section(gallery, group)
        items = re.findall(r'<figure class="reg-item[^"]*">(.*?)</figure>', block, re.S)
        assert items, group
        for item in items:
            assert re.search(r'>spec</a>', item), f"{group}: a plate without its spec"
    count = len(re.findall(r'<figure class="reg-item', gallery))
    assert f"Register · {count} plates" in gallery


@needs_gallery
@pytest.mark.parametrize("folder,source", sorted(FILM_SOURCES.items()))
def test_gallery_film_files_match_the_examples(folder, source):
    copy = GALLERY_DIR / folder / "film.json"
    assert copy.read_bytes() == (EXAMPLES / source).read_bytes(), f"{copy} drifted from {source}"


# Gallery outputs themselves (kept from the one-page site's tests).
SIMPLE_EXPLAINERS = (
    "explainer-page/index.html", "explainer-page/press/index.html", "explainer-page/poster/index.html",
    "explainer-page/exposure/index.html", "explainer-page/copper/index.html", "explainer-story/index.html",
    "explainer-deck/index.html", "explainer-deck-press/index.html", "explainer-deck-poster/index.html",
    "features-explainer/index.html", "features-explainer/press/index.html",
    "features-explainer/poster/index.html",
    "plan-page/index.html", "plan-page/brief/index.html",
)
VOICED_FILMS = ("showreel/pro", "showreel/viral", "showreel/reel", "looks/poster")


@needs_gallery
def test_each_gallery_explainer_has_the_simple_english_toggle():
    for name in SIMPLE_EXPLAINERS:
        built = GALLERY_DIR / name
        assert built.is_file(), name
        assert "data-simple-toggle" in built.read_text(encoding="utf-8"), name


@needs_gallery
def test_gallery_films_stay_under_the_repo_size_warning():
    videos = sorted((GALLERY_DIR).rglob("video.mp4"))
    assert any(v.parent.name == "motion-how-it-works" for v in videos), "a film one folder deep is checked too"
    for video in videos:
        assert video.stat().st_size <= 30 * 1024 * 1024, f"{video}: {video.stat().st_size} bytes"


@needs_gallery
def test_full_films_linked_with_sound_have_an_audio_stream():
    ffprobe = shutil.which("ffprobe")
    if ffprobe is None:
        pytest.skip("ffprobe is not on PATH")
    for film in VOICED_FILMS:
        video = GALLERY_DIR / film / "video.mp4"
        out = subprocess.run(
            [ffprobe, "-v", "error", "-select_streams", "a", "-show_entries",
             "stream=codec_name", "-of", "csv=p=0", str(video)],
            capture_output=True, text=True, check=True,
        ).stdout.split()
        assert out, f"no audio stream in {video}"


DEMO_GALLERY = ("demo-walkthrough", "demo-promo", "demo-promo-studio", "demo-guide", "demo-recording",
                "demo-walkthrough-midnight", "demo-walkthrough-terminal", "demo-walkthrough-spark")


@needs_gallery
def test_demo_gallery_files_hold_no_machine_path():
    for name in DEMO_GALLERY:
        folder = GALLERY_DIR / name
        assert folder.is_dir(), f"{folder} is missing"
        files = [p for p in folder.rglob("*") if p.is_file() and p.suffix in (".json", ".md", ".html", ".srt")]
        assert files, f"{folder} holds no text file"
        for path in files:
            text = path.read_text(encoding="utf-8")
            for bad in ("/Users/", "/home/", "/private/", ".scratch"):
                assert bad not in text, f"{path}: holds {bad}"


def test_a_plates_links_wrap_on_a_phone():
    """The links of a plate stand side by side with no space between them in the markup, so inline they are one unbreakable line:
    a plate with seven of them made the whole register scroll sideways at 375 px (392 px wide)."""
    css = (DOCS / "assets" / "pa.css").read_text(encoding="utf-8")
    rule = re.search(r"^\.reg-item figcaption \.links \{([^}]*)\}", css, re.M).group(1)
    assert "display: flex" in rule and "flex-wrap: wrap" in rule, rule
    # a link is 20 px high; rows closer than 24 px from middle to middle are too tight to tap (WCAG 2.5.8)
    assert int(re.search(r"gap: (\d+)px", rule).group(1)) >= 4, rule
