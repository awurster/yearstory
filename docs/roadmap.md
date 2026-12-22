# Features list

What works, what doesn't yet, and ideas saved for later. When an idea is put off, add it here so it isn't lost.

## Included (v0.1)

- Portable root instructions for both agents and ten skill specifications.
- Configurable discovery, curation, grouping, editorial, review and publishing workflows, including the phone-first highlights album instructions and optional desktop MCP connector path.
- JSON contracts for evidence, story and travel; fictional fixtures.
- Deterministic travel statistics CLI with tests and explicit measured/estimated/unknown coverage.
- Dependency-free mobile-oriented reader and local editor reference, separate public sample and browser-local editing routes, plain-text inline editing, bilingual draft, module move/add/remove, layout, undo, read preview and JSON backup.
- Device-only photos in the editor, an offline newsletter download, and `tools/build_reader.py`, which does the same from story JSON and strips photo metadata.
- Print-ready pages, A4, Letter and phone PDFs, and website downloads from the editor.
- Publishing on your own Cloudflare domain behind an unguessable link, with versions, link previews for chat apps, link replacement and messages for a recipient spreadsheet (`year-publish-cloudflare`).
- Privacy rules, publication matrix and a release QA checklist.

The travel CLI and example schemas pass automated checks; the browser JavaScript passes a syntax check. Live browser interaction and responsive QA remain to be verified. A clean-session simulated user test passed manual notes-only draft creation and revealed onboarding and approximate-date gaps; the Start Here guide and nullable event date fields address these. Independent ChatGPT/Claude testing from the public URL and actual Cloudflare deployment remain to be completed. Imported photo addresses are deliberately placeholders, and the demo is single-device, single-editor only.

## Not implemented yet

- Live connector adapters and authorizations for arbitrary GPT/Claude history, Google Calendar/Gmail, Google Photos Picker, iCloud/local Photos or Timeline.
- Photo clustering/scoring pipeline at scale, bundled HEIC decoding and approved media upload.
- Apple Live Photo motion in the editor and web exports (the current editor uses stills). Design a bounded, local-first still + clip picker with explicit pairing, clip preview and separate approval; sanitize/transcode supported formats or decline with an actionable fallback. Use same-origin or local assets only, validate types/size/duration, remove location, sound and metadata, honor reduced motion, avoid autoplay, and keep a still for PDF/print. Test real iPhone/Mac and Safari, editor reload, preview, export and isolated browsers before shipping. The separate Sandy prototype uses an edition sidecar; compatibility with the main editor and export paths must be deliberately designed, not assumed.
- Complete portable project backups with photos/clips, stable media IDs and version-safe restore. Current JSON backups carry words/layout only; HTML is a viewable snapshot, not an editable project backup.
- Hosted staging database, R2 or equivalent image storage, cross-device collaboration, durable autosave/conflict merge and auth.
- Deployment adapters for ChatGPT Sites, Claude Artifacts and a standalone server.
- Fully automated publication, data deletion dashboard and native skill-directory installation.

## Publishing ideas

Saved for after version 1 of `year-publish-cloudflare`. The password and sign-in locks were built and tested locally in [#12](https://github.com/awurster/yearstory/pull/12), then set aside to keep version 1 simple.

| Idea | Notes |
|---|---|
| Shared password | One password for everyone, checked on Cloudflare. Working code is in #12. |
| Sign-in with Google or a code by email | Uses Cloudflare Access with a list of email addresses. Its free plan allows 50 people. The token check is in #12; it hasn't been tried with a real account. |
| A separate link for each person | You could switch off one person's link without changing everyone's. |
| Links that expire | A link that stops working on a chosen date. A link that works only once is a poor fit: chat apps open links to make previews, which would use it up. |
| Link previews outside Cloudflare | The editor's web page and ZIP have no preview card yet. The picture needs a full address, which isn't known until the site is published. |
| An address of its own | Such as `letter.example.com` instead of a path on the main domain. |
| Sending email for you | Cloudflare's Email Service is in beta, meant for automatic messages, and needs a paid plan. Check its rules first. |
| Other hosts | Such as Netlify, Vercel or your own server. |

## Proposed order

1. Build/import adapters using a capability matrix; preserve evidence IDs and enforce scope. Add mocked connector contract tests with synthetic data.
2. Implement photo manifest scanner, event clusters, review picker and safe derivatives.
3. Connect the editor to the versioned server API and secure private media; test multi-device conflicts and idempotent editorial patches.
4. Add deployment adapters, access test suite and a separate sanitized release export.
5. Test one full mobile journey from a minimal prompt with fictional year data; then a real opt-in private year, with feedback. Choose project license before a public repo release.

The agent kit can already guide assisted runs with available connectors or user-provided exports. Do not advertise missing connectors or unattended scraping as a working product.
