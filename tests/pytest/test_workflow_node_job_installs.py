"""The `node` job in test.yml runs plugins/portable-artifacts/tools/test, whose tests import code from a skill folder
(`../../skills/<skill>/...`). Those imports resolve that skill's own node_modules (make-motion's spec.mjs imports ajv),
so the job must `npm ci` every skill the tests import; a runner that has not installed it fails with
ERR_MODULE_NOT_FOUND (PR #58: intake.test.mjs and make-motion-docs.test.mjs, 'Cannot find package ajv'). Stdlib only.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOOLS_TESTS = ROOT / "plugins/portable-artifacts/tools/test"
WORKFLOW = ROOT / ".github/workflows/test.yml"
SKILL_IMPORT = re.compile(r"""from\s+['"]\.\./\.\./skills/([\w-]+)/""")
IMPORT_ONLY = re.compile(r"""^\s*import\s+['"]\.\./\.\./skills/([\w-]+)/""", re.M)


def _job_text(name: str) -> str:
    text = WORKFLOW.read_text()
    match = re.search(rf"^  {re.escape(name)}:\n(.*?)(?=^  \S[^\n]*:\n|\Z)", text, re.M | re.S)
    assert match, f"job {name} not found in test.yml"
    return match.group(1)


def _skills_imported_by_tools_tests() -> set[str]:
    found: set[str] = set()
    for path in TOOLS_TESTS.glob("*.test.mjs"):
        source = path.read_text()
        found |= set(SKILL_IMPORT.findall(source)) | set(IMPORT_ONLY.findall(source))
    return found


def test_the_tools_tests_import_at_least_one_skill() -> None:
    # The premise: an empty set would make the check below pass for any workflow.
    assert "make-motion" in _skills_imported_by_tools_tests()


def test_node_job_installs_every_skill_the_tools_tests_import() -> None:
    job = _job_text("node")
    missing = []
    for skill in sorted(_skills_imported_by_tools_tests()):
        installs = re.search(rf"working-directory:\s*plugins/portable-artifacts/skills/{re.escape(skill)}\n\s+run:\s*npm ci\b", job)
        if not installs:
            missing.append(skill)
    assert not missing, f"the node job runs tools tests that import {missing} but never runs npm ci in those skill folders"


def test_every_job_that_reads_the_gallery_checks_it_out():
    """scripts/build_dashboard_gallery.py and tests/pytest read the gallery repository; a job without it fails or skips."""
    text = (ROOT / ".github/workflows/test.yml").read_text()
    jobs = re.split(r"^  (?=[\w-]+:$)", text.split("\njobs:\n", 1)[1], flags=re.M)
    readers = [j for j in jobs if re.search(r"run: .*(build_dashboard_gallery\.py|pytest tests/pytest)", j)]
    assert len(readers) == 2, [j.split(":", 1)[0] for j in readers]
    for job in readers:
        assert "repository: abhijitbansal/portable-artifacts-gallery" in job, job.split(":", 1)[0]
        assert "PA_GALLERY_DIR: ${{ github.workspace }}/gallery-checkout" in job, job.split(":", 1)[0]
