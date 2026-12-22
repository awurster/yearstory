# YearStory v0.1 release candidate QA

20 December 2026

## Deployment

- Source: `awurster/yearstory`, branch `main`, tested commit [`5cd2302`](https://github.com/awurster/yearstory/commit/5cd23028d65d0f140d3dd17132cc31b3407f9da7).
- [GitHub Actions starter-kit checks](https://github.com/awurster/yearstory/actions/runs/50652447725): passed. Eight skills, eight JSON files and links checked, all four fictional fixtures validated, nine travel tests passed, JavaScript syntax checked.
- Cloudflare Pages project: `eoy-family-update-demo`, no custom domains. Framework preset None, build command `exit 0`, output directory `examples/mobile-editor`. Production deployment succeeded.
- [Reader](https://eoy-family-update-demo.pages.dev/) and [editor](https://eoy-family-update-demo.pages.dev/editor/) verified in Chrome. Editor is fictional, browser-local, and has no server-side draft persistence.

## Live interactive checks

| Test | Result |
| --- | --- |
| Reader and editor open | Pass after retrying a transient initial editor HTTP 522 |
| Inline headline edit and reload | Pass |
| Multiline text and case persistence | Pass |
| Undo and read-only preview | Pass |
| Add, move up/down and remove module | Pass |
| EN/ES switching, original edits retained | Pass |
| Reader remains unchanged after editor edit, no edit controls | Pass |
| Reader and editor at 320, 390, 430 and 1440 CSS pixels | Pass, no horizontal overflow |
| Reset after synthetic test edits and reload | Pass |
| Editor console errors during final check | None observed |
| JSON export/import round trip | Unverified: export observation timed out in testing environment |
| Two independent browser profiles, keyboard/accessibility audit, full network audit | Pending |
| Fresh ordinary ChatGPT and Claude public-link onboarding | Pending; earlier ZIP-based onboarding simulation passed |

Only synthetic test copy was entered; it was reset after testing. No user photos, private content, custom domains or existing sites were changed. The GitHub repository is public and the Pages deployment is live. This is a release candidate, with the final version tag pending the outstanding checks.

## Four-season demo refresh

The refreshed fictional sample includes four seasonal stories and locally bundled CC0 images, four story languages (EN/ES/DE/UA), independent display preferences and stock-path allowlisting. The existing schema validator, nine travel tests and JavaScript syntax check passed locally. A repeatable Chromium regression suite (`tools/browser_qa.py`) is included for photo loading, language switches, appearance, responsiveness, draft isolation, JSON export/import, malicious inputs, same-origin requests, preview and reset. Local browser installation was blocked by the download network, but the complete [GitHub-hosted Chromium suite passed](https://github.com/awurster/yearstory/actions/runs/50664330355), including export/import, independent browser contexts, hostile JSON rejection, stock-image allowlisting and same-origin requests. The live reader was also verified in Chrome: EN/ES/DE/UA, dark and monochrome controls, and four seasonal photos. The editor chrome remains English while all sample story text and image descriptions are translated. A formal accessibility audit, cross-browser Safari/Firefox checks and real fresh-agent onboarding are still separate release gates.

## First-time-user pass

22 December 2026. Fresh assistant sessions were given only the README prompt, with invented people. The session without repo access could not produce a newsletter, so the prompt no longer depends on opening the repo. `tools/browser_qa.py` now covers the starter prompt, the phone header, language flags, a blank story, numbers, device photos, print and the offline newsletter. Not covered: Safari, Firefox, a real phone, a screen reader, successful HEIC conversion, and the final prompt wording in ChatGPT or the Claude app.
