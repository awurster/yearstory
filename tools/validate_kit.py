#!/usr/bin/env python3
"""Check repository integrity; optional jsonschema provides full format validation."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import unquote
ROOT = Path(__file__).resolve().parents[1]
SKILLS = ("year-story", "year-context", "year-photos", "year-travel-stats",
          "year-structure", "year-design", "year-edit-review", "year-publish",
          "year-publish-cloudflare", "year-feedback")

def public_files(suffix):
    """Only enumerate the known public starter surface, never private imports."""
    root_files = [ROOT / x for x in ("README.md", "AGENTS.md", "CLAUDE.md", "START_HERE.md", "CONTRIBUTING.md", "SECURITY.md")]
    paths = [p for p in root_files if p.suffix == suffix and p.is_file()]
    for sub in ("docs", "skills", "schemas", "examples/fictional", "examples/mobile-editor"):
        paths.extend(p for p in (ROOT / sub).rglob("*" + suffix)
                     if p.is_file() and not p.is_symlink()
                     and not any(part in {"private","drafts","exports","data","media","photos","node_modules","__pycache__"} for part in p.relative_to(ROOT).parts))
    if suffix == ".json": paths.append(ROOT / "config/example.json")
    return paths

def main():
    parser = argparse.ArgumentParser(description="Check public starter or explicitly selected private JSON.")
    parser.add_argument("--validate", nargs=2, metavar=("SCHEMA", "FILE"),
                        help="Validate a chosen evidence, story or travel JSON file (errors report only schema rule/path, no user values).")
    args = parser.parse_args()
    if args.validate:
        kind, filename = args.validate
        if kind not in {"evidence", "story", "travel"}:
            parser.error("SCHEMA must be evidence, story or travel")
        try:
            from jsonschema import Draft202012Validator, FormatChecker
        except ImportError:
            raise SystemExit("Install jsonschema for explicit draft validation.")
        try:
            data = json.loads(Path(filename).read_text())
        except (OSError, ValueError):
            raise SystemExit("Cannot read the selected JSON file.")
        schema = json.loads((ROOT / "schemas" / f"{kind}.schema.json").read_text())
        problems = list(Draft202012Validator(schema, format_checker=FormatChecker()).iter_errors(data))
        if problems:
            for err in problems:
                print("Validation error:", err.validator, "at", err.json_path)
            raise SystemExit(1)
        if kind == "story":
            langs=set(data["languages"]); media=[m["id"] for m in data["media"]]; mods=[m["id"] for m in data["modules"]]
            if langs != set(data["cover"]) or len(set(media)) != len(media) or len(set(mods)) != len(mods) or (data["coverPhotoId"] and data["coverPhotoId"] not in media) or any(set(m["copy"]) != langs or not set(m["photoIds"]) <= set(media) for m in data["modules"]):
                raise SystemExit("Validation error: inconsistent story references/locales")
        print("Selected JSON validated.")
        return
    errors = []
    def check(condition, message):
        if not condition:
            errors.append(message)
    for name in SKILLS:
        p = ROOT / "skills" / name / "SKILL.md"
        check(p.is_file(), f"Missing {p}")
        if p.is_file():
            txt = p.read_text()
            check(txt.startswith("---\n") and re.search(rf"^name: {name}$", txt, re.M), f"Invalid skill name: {name}")
            check(bool(re.search(r"^description: .+", txt, re.M)), f"Missing skill description: {name}")
    for path in ["README.md","AGENTS.md","CLAUDE.md","config/example.json",
                 "START_HERE.md","examples/mobile-editor/index.html","examples/mobile-editor/editor/index.html","examples/mobile-editor/app.js",
                 "examples/mobile-editor/styles.css","tools/travel_stats.py"]:
        check((ROOT/path).is_file(), f"Missing {path}")
    prompt = (ROOT / "examples/mobile-editor/start-prompt.txt").read_text().strip()
    check(prompt in (ROOT / "README.md").read_text(), "README.md: starter prompt differs from start-prompt.txt")
    quoted = "\n".join(line.removeprefix(">").strip() for line in (ROOT / "START_HERE.md").read_text().splitlines())
    check(prompt in quoted, "START_HERE.md: starter prompt differs from start-prompt.txt")
    docs = {}
    for p in public_files(".json"):
        try:
            docs[p.relative_to(ROOT).as_posix()] = json.loads(p.read_text())
        except Exception as e:
            errors.append(f"{p}: {e}")
    for p in public_files(".md"):
        for target in re.findall(r"\]\(([^ )]+)\)", p.read_text()):
            target = unquote(target.split("#", 1)[0])
            if not target or re.match(r"^[A-Za-z][A-Za-z0-9+.-]*:", target):
                continue
            check((p.parent/target).exists(), f"Broken relative link in {p.relative_to(ROOT)}: {target}")
    cases = [("evidence", "examples/fictional/evidence.json"),
             ("travel", "examples/fictional/travel.json"),
             ("story", "examples/fictional/story.json"),
             ("story", "examples/mobile-editor/demo.json")]
    try:
        from jsonschema import Draft202012Validator, FormatChecker
    except ImportError:
        print("jsonschema is not installed; only basic repository/JSON validation was run.")
    else:
        for schema_name, path in cases:
            schema = docs[f"schemas/{schema_name}.schema.json"]
            Draft202012Validator.check_schema(schema)
            for err in Draft202012Validator(schema, format_checker=FormatChecker()).iter_errors(docs[path]):
                errors.append(f"{path}: {err.json_path}: {err.message}")
        print("Validated all four fictional fixtures against JSON Schema.")
    for _, file in cases[-2:]:
        data = docs[file]
        langs = set(data["languages"])
        check(langs == set(data["cover"]), f"{file}: cover locale mismatch")
        media = [m["id"] for m in data["media"]]
        module_ids = [m["id"] for m in data["modules"]]
        check(len(set(media)) == len(media), f"{file}: duplicate media")
        check(len(set(module_ids)) == len(module_ids), f"{file}: duplicate modules")
        check(not data["coverPhotoId"] or data["coverPhotoId"] in media, f"{file}: cover photo reference")
        for m in data["modules"]:
            check(langs == set(m["copy"]), f"{file}: module locale mismatch")
            check(set(m["photoIds"]) <= set(media), f"{file}: photo reference")
    for e in errors:
        print("ERROR:", e)
    if errors:
        raise SystemExit(1)
    print(f"Repository checks passed: {len(SKILLS)} skills, {len(docs)} JSON files, relative links and fixture references.")

if __name__ == "__main__":
    main()
