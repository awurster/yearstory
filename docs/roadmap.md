# Implementation status and next milestones

## Included (v0.1)

- Portable root instructions for both agents and eight skill specifications.
- Configurable discovery, curation, grouping, editorial, review and publishing workflows, including the phone-first highlights album instructions and optional desktop MCP connector path.
- JSON contracts for evidence, story and travel; fictional fixtures.
- Deterministic travel statistics CLI with tests and explicit measured/estimated/unknown coverage.
- Dependency-free mobile-oriented reader and local editor reference, separate public sample and browser-local editing routes, plain-text inline editing, bilingual draft, module move/add/remove, layout, undo, read preview and JSON backup.
- Device-only photos in the editor, an offline newsletter download, and `tools/build_reader.py`, which does the same from story JSON and strips photo metadata.
- Privacy rules, publication matrix and a release QA checklist.

The travel CLI and example schemas pass automated checks; the browser JavaScript passes a syntax check. Live browser interaction and responsive QA remain to be verified. A clean-session simulated user test passed manual notes-only draft creation and revealed onboarding and approximate-date gaps; the Start Here guide and nullable event date fields address these. Independent ChatGPT/Claude testing from the public URL and actual Cloudflare deployment remain to be completed. Imported photo addresses are deliberately placeholders, and the demo is single-device, single-editor only.

## Not implemented yet

- Live connector adapters and authorizations for arbitrary GPT/Claude history, Google Calendar/Gmail, Google Photos Picker, iCloud/local Photos or Timeline.
- Photo clustering/scoring pipeline at scale, bundled HEIC decoding and approved media upload.
- Apple Live Photo motion in the editor and web exports (the current editor uses stills). Design a bounded, local-first still + clip picker with explicit pairing, clip preview and separate approval; sanitize/transcode supported formats or decline with an actionable fallback. Use same-origin or local assets only, validate types/size/duration, remove location, sound and metadata, honor reduced motion, avoid autoplay, and keep a still for PDF/print. Test real iPhone/Mac and Safari, editor reload, preview, export and isolated browsers before shipping. The separate Sandy prototype uses an edition sidecar; compatibility with the main editor and export paths must be deliberately designed, not assumed.
- Complete portable project backups with photos/clips, stable media IDs and version-safe restore. Current JSON backups carry words/layout only; HTML is a viewable snapshot, not an editable project backup.
- Hosted staging database, R2 or equivalent image storage, cross-device collaboration, durable autosave/conflict merge and auth.
- Actual deployment adapters for ChatGPT Sites, Claude Artifacts, Cloudflare and standalone server.
- Fully automated publication, data deletion dashboard and native skill-directory installation.

## Proposed order

1. Build/import adapters using a capability matrix; preserve evidence IDs and enforce scope. Add mocked connector contract tests with synthetic data.
2. Implement photo manifest scanner, event clusters, review picker and safe derivatives.
3. Connect the editor to the versioned server API and secure private media; test multi-device conflicts and idempotent editorial patches.
4. Add deployment adapters, access test suite and a separate sanitized release export.
5. Test one full mobile journey from a minimal prompt with fictional year data; then a real opt-in private year, with feedback. Choose project license before a public repo release.

The agent kit can already guide assisted runs with available connectors or user-provided exports. Do not advertise missing connectors or unattended scraping as a working product.
