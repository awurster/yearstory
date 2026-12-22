# YearStory

A portable starting point for building a personal year-in-review with ChatGPT/Codex or Claude. Start with one sentence, gather evidence from sources the reader authorizes, create a photo-led editorial narrative, review it on a phone, then publish only an approved edition.

**This is a repository starter, not a hosted service.** No accounts are connected, no real person's data is included, and no publication happens automatically.

## Start in 60 seconds — no coding required

Open ChatGPT or Claude, start a new conversation and **copy/paste this prompt**:

```text
Help me make my family's year in review, as a newspaper-style letter.

Start by asking who it's for and for 5 or 6 memories from the year. Then write a short first draft and ask me about anything unclear. Don't make up details. Check with me before including health news, children or anyone who might mind.

When the words are right, ask me to attach photos here from my phone, a few at a time. Then help me choose how to share it: print, a PDF with a password, or a web link. Tell me plainly what you can and can't make in this chat. If you can't make the newsletter yourself, set out the words section by section so I can paste them into https://eoy-family-update-demo.pages.dev/editor/ and add my photos there.

If you can open https://github.com/awurster/yearstory, read START_HERE.md and AGENTS.md and use its newspaper design. If you can't, carry on without it and don't send me to download anything.

Keep my draft private. Ask before using my accounts or publishing anything.
```

That's it. You don't need to install, download or connect anything, and you can dictate your memories instead of typing. The [live sample](https://eoy-family-update-demo.pages.dev/) has a **Start my own** button that copies the same prompt.

- **Photos:** attach them in the chat, or add them in the editor. See [adding photos](docs/photo-album-guide.md).
- **Sharing:** print it, send a PDF with a password, or put it online. See [share it](docs/share-it.md).
- **More detail:** see [Start here](START_HERE.md).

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
| [year-publish-cloudflare](skills/year-publish-cloudflare/SKILL.md) | Advanced: publish on your own domain behind a private link, and prepare messages |
| [year-feedback](skills/year-feedback/SKILL.md) | Turn a complaint or idea into a GitHub issue, without private details |

## Try the fictional reader & editor

[Read the fictional sample](https://eoy-family-update-demo.pages.dev/) or [try editing your browser-local copy](https://eoy-family-update-demo.pages.dev/editor/). See [Cloudflare deployment](docs/cloudflare-demo.md) and the [release candidate QA report](docs/qa-report.md).

### For a coding agent or local testing

Run with Python 3 (no package install):

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory examples/mobile-editor
```

Open http://127.0.0.1:8000/ for the reader, or http://127.0.0.1:8000/editor/ for the editor. This **fictional local demo** defaults to the original Sandy newspaper theme ([design and integration notes](docs/sandy-theme.md)) with on-page editing, module controls, four story languages (English, Spanish, German and Ukrainian), system/light/dark and color/black-and-white/newsprint views, autosave in browser storage, undo, and JSON import/export. It starts with four seasonal stories and four [bundled CC0 photos](examples/mobile-editor/assets/CREDITS.txt). Unknown or imported image URLs remain placeholders; they are never fetched. Photos you add are shrunk, stripped of location data and kept in your browser; they are never uploaded. **Print or share** makes fixed pages to print, a phone or A4 PDF, one offline HTML file, or a ZIP to publish on Cloudflare, all in the language on screen. It is not a secured or multi-device production editor; do not enter sensitive personal content into it. The browser import performs basic model validation; the CLI validator provides full schema validation when jsonschema is installed.

Build the shareable newsletter from a finished story (photos need Pillow):

```sh
python3 tools/build_reader.py private/story.json --photos private/photos --output private/newsletter.html
```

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

See [docs/editor-contract.md](docs/editor-contract.md) for the staging and inline-editor requirements and [docs/privacy.md](docs/privacy.md) before touching personal data. [docs/roadmap.md](docs/roadmap.md) is the features list: what works, what doesn't yet, and ideas saved for later.

## Feedback and contributions

Something broken, confusing or missing? Choose **Send feedback** in the [editor](https://eoy-family-update-demo.pages.dev/editor/), or [open an issue](https://github.com/awurster/yearstory/issues/new/choose). You can also ask your assistant to draft the issue for you:

> Draft feedback about YearStory that I can post at https://github.com/awurster/yearstory/issues. Leave out my private details and show me first.

Issues are public, so leave out real names, stories and photos. [Report security problems privately](SECURITY.md).

Pull requests are welcome. See [contributing](CONTRIBUTING.md) for how to start and which checks to run.

## Repository reuse

This kit contains portable skills, shared specifications, deterministic code, and fictional fixtures. Keep them together so all referenced paths resolve. Use the root instructions as the router in either agent; native skill installation is optional and is platform specific. Never commit your own history export, photos, evidence ledger, drafts, credentials, or live release into the public template repository.

See the [v0.1 release checklist](docs/release-checklist.md) for clean-session and browser QA. YearStory is released under the [MIT License](LICENSE). Confirm rights for any assets or fonts you add. The four fictional demo photos have separate CC0 provenance listed in the [stock photo credits](examples/mobile-editor/assets/CREDITS.txt). Sandy bundles licensed WOFF2 fonts (see [license notices](examples/mobile-editor/themes/sandy/LICENSES.md)); no credentials or prior private site source are bundled.
