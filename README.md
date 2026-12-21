# YearStory

A portable starting point for building a personal year-in-review with ChatGPT/Codex or Claude. Start with one sentence, gather evidence from sources the reader authorizes, create a photo-led editorial narrative, review it on a phone, then publish only an approved edition.

**This is a repository starter, not a hosted service.** No accounts are connected, no real person's data is included, and no publication happens automatically.

## Start in 60 seconds — no coding required

Open ChatGPT or Claude, start a new conversation and **copy/paste this prompt**:

```text
Help me create my family year in review using YearStory:
https://github.com/awurster/yearstory
Read START_HERE.md and AGENTS.md, then follow skills/year-story/SKILL.md.
Guide me one step at a time. If you cannot retrieve the repo, ask me
to attach its ZIP. Keep my draft private; ask before accessing accounts,
photos or publishing.
```

That's it. You can start with a short voice note. No terminal, local install, paid hosting or account connections are required. If the assistant cannot open GitHub, use **Code → Download ZIP** and attach it, or attach the relevant files individually. See [Start here](START_HERE.md) for a one-page walkthrough, including the no-connectors path and what each agent environment can do.

For photos, start with a private **Highlights** album (Apple Photos, Google Photos or an existing folder): select candidates on your phone and share them via a supported private picker/upload/export. The agent proposes the shortlist and placement. If available, an authorized desktop photo connector can assist selection. See the [highlights album guide](docs/photo-album-guide.md).

## The pipeline

1. **Configure**: year, authorized sources, audience; infer sensible defaults and allow overrides.
2. **Collect**: normalize calendar, email, chat and visual evidence into a private ledger.
3. **Curate**: prioritize meaningful moments, cluster nearby photos, compute auditable travel statistics.
4. **Shape**: recommend seasons, months or event-led chapters, and one editorial design.
5. **Edit**: clickable typeset text, reorderable modules, photo slots, locale controls, saved drafts.
6. **Publish**: owner-private staging by default; review for sensitive data before any public or shared release.

| Skill | Purpose |
|---|---|
| [year-story](skills/year-story/SKILL.md) | Orchestrate the full process with minimal questions |
| [year-context](skills/year-context/SKILL.md) | Scan authorized GPT/Claude context, calendar and mail; extract and verify highlights |
| [year-photos](skills/year-photos/SKILL.md) | Build photo memories from authorized Apple/Google/local exports |
| [year-travel-stats](skills/year-travel-stats/SKILL.md) | Calculate defensible countries, miles, kilometers and other travel metrics |
| [year-structure](skills/year-structure/SKILL.md) | Choose groupings and compose the chronology |
| [year-design](skills/year-design/SKILL.md) | Choose tone, format, editorial theme and responsive layout |
| [year-edit-review](skills/year-edit-review/SKILL.md) | Maintain an editable draft, revisions, multilingual copy and QA |
| [year-publish](skills/year-publish/SKILL.md) | Select platform, access controls, release, and handover |

## Try the fictional reader & editor

[Read the fictional sample](https://eoy-family-update-demo.pages.dev/) or [try editing your browser-local copy](https://eoy-family-update-demo.pages.dev/editor/). See [Cloudflare deployment](docs/cloudflare-demo.md) and the [release candidate QA report](docs/qa-report.md).

### For a coding agent or local testing

Run with Python 3 (no package install):

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory examples/mobile-editor
```

Open http://127.0.0.1:8000/ for the reader, or http://127.0.0.1:8000/editor/ for the editor. This **fictional local demo** is a narrow editorial canvas with on-page editing, module controls, four story languages (English, Spanish, German and Ukrainian), system/light/dark and color/black-and-white views, autosave in browser storage, undo, JSON import/export and print/PDF (current story language). It starts with four seasonal stories and four [bundled CC0 photos](examples/mobile-editor/assets/CREDITS.txt). Unknown or imported image URLs remain placeholders; they are never fetched. It is not a secured or multi-device production editor; do not enter sensitive personal content into it. The browser import performs basic model validation; the CLI validator provides full schema validation when jsonschema is installed.

Compute travel statistics from a synthetic trip ledger:

```sh
python3 tools/travel_stats.py examples/fictional/travel.json --person traveler
python3 -m unittest discover -s tests -v
python3 tools/validate_kit.py
# Optional, with jsonschema installed:
python3 tools/validate_kit.py --validate story examples/fictional/story.json
```

## Configuration and deployment

Copy [config/example.json](config/example.json) to a private, ignored config file. The contract is described in [docs/workflow.md](docs/workflow.md), the integration options in [docs/integrations.md](docs/integrations.md), and the access options in [docs/publishing.md](docs/publishing.md). A password or identity allowlist is preferable to a secret link. Open publication is an explicit choice, never the default.

See [docs/editor-contract.md](docs/editor-contract.md) for the staging and inline-editor requirements and [docs/privacy.md](docs/privacy.md) before touching personal data. [docs/roadmap.md](docs/roadmap.md) distinguishes working components from future adapters.

## Repository reuse

This kit contains portable skills, shared specifications, deterministic code, and fictional fixtures. Keep them together so all referenced paths resolve. Use the root instructions as the router in either agent; native skill installation is optional and is platform specific. Never commit your own history export, photos, evidence ledger, drafts, credentials, or live release into the public template repository.

See the [v0.1 release checklist](docs/release-checklist.md) for clean-session and browser QA. YearStory is released under the [MIT License](LICENSE). Confirm rights for any assets or fonts you add. The four fictional demo photos have separate CC0 provenance listed in the [stock photo credits](examples/mobile-editor/assets/CREDITS.txt). No font binaries, credentials, or prior private site source are bundled.

## Design baseline

Selectively adopts Secure UX v0.1 principles: system-aware appearance, accessible controls, explicit exports, and device-local workflows. The editorial palettes and existing draft schema remain independent. Export JSON to preserve editable story state; use Print / PDF for a human-readable snapshot. Browser print pagination varies; inspect the preview before saving. Google Sheets is not appropriate for editorial story documents and is not integrated.
