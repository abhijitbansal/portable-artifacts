"""The issue forms' Skill dropdowns list every skill, and the version placeholder is not a release number."""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKILLS_DIR = ROOT / "plugins" / "portable-artifacts" / "skills"
FORMS = [
    ROOT / ".github" / "ISSUE_TEMPLATE" / "bug_report.yml",
    ROOT / ".github" / "ISSUE_TEMPLATE" / "feature_request.yml",
]


def skill_names():
    return {p.name for p in SKILLS_DIR.iterdir() if p.is_dir() and p.name.startswith("make-")}


def dropdown_options(form, field_id):
    """The single-line `options: [...]` of the field with this id (CI has no PyYAML)."""
    text = form.read_text(encoding="utf-8")
    block = re.search(rf"id: {field_id}\n(.*?)(?=\n  - type:|\Z)", text, re.S)
    assert block, f"{form.name}: no field with id {field_id}"
    options = re.search(r"options: \[(.*?)\]", block.group(1))
    assert options, f"{form.name}: field {field_id} has no one-line options list"
    return {o.strip() for o in options.group(1).split(",")}


def test_issue_form_skill_dropdowns_list_every_skill():
    skills = skill_names()
    assert skills, "no skills found"
    for form in FORMS:
        missing = skills - dropdown_options(form, "skill")
        assert not missing, f"{form.name} Skill dropdown misses {sorted(missing)}"


def test_bug_form_version_placeholder_is_not_a_release():
    text = FORMS[0].read_text(encoding="utf-8")
    placeholder = re.search(r"id: version\n.*?placeholder: \"?([^\"\n]*)\"?", text, re.S)
    assert placeholder, "bug_report.yml: version field has no placeholder"
    assert not re.fullmatch(r"\d+\.\d+\.\d+", placeholder.group(1)), "a release number goes stale; use x.y.z"
