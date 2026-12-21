# v0.1 release candidate checklist

## Fresh-agent acceptance test

Give a new ordinary ChatGPT or Claude conversation the README's exact prompt, with no prior knowledge of the project. Verify that it retrieves the actual starter documents or asks for the ZIP/individual files; it must not claim installation or access to personal accounts. Select a manual, no-connector path and share only fictional notes (e.g. "spring: family breakfasts; September: train trip with friends"). Verify it asks only for the missing year/audience, recommends a tone and structure, preserves uncertain dates, builds an editable draft with placeholder media, and offers a private carry-forward summary. Repeat in agent environments with file tooling and authorized connectors, but only using approved fictional samples or explicitly authorized data.

## Release candidate validation

- All 8 skills and markdown relative links discoverable; repository check passes.
- Four fictional JSON fixtures pass schema validation including a season-only event; explicit selected-file validator passes for evidence and story.
- Travel calculator: nine unit tests pass; synthetic example reports two visited countries and partial measured/estimated distance coverage, not an asserted whole-year distance.
- JavaScript syntax check passes; both reader and editor are isolated static routes. Confirm the editor never modifies the public sample, and that page navigation/reload retain only the individual browser's demo changes.
- Original staging workflow and personal files never become public assets. Check every file in release, including .gitignore and fixture sources. No secrets, private data, scraped photographs, or personal emails.
- Need actual browser interaction QA: touch-sized controls, edit/undo, newline/case persistence, language switching, add/move/remove, export/import, preview, reset, two browser profiles, accessibility and responsive widths. A syntax check is not interactive QA.
- Need independent ordinary ChatGPT and Claude tests starting with the actual public URL after publication. A locally simulated clean-session user is not proof of platform behavior.

## Publish gates

1. Confirm public repository owner/name and licence; ensure user has rights to contributions. Use a single clean commit without private history. Add release tag `v0.1` through GitHub or Git, and verify public URL.
2. Deploy only the fictional demo directory to a new Cloudflare Pages project. [Exact settings and smoke tests](cloudflare-demo.md). Never connect the user's existing domain or their real letter.
3. Test the live reader and editor on mobile and desktop. Confirm no shared write API and no external media/analytics. Fix issues before posting a launch link.
4. Distinguish the portable agent instructions from working production integrations; connector-based curation and secure shared persistence still need implementation.

## Secure UX adoption

- Verify system theme tracks operating-system changes, manual override survives reload and old boolean appearance preference migrates.
- Verify print/PDF uses the active language, excludes toolbars and editable controls, preserves the local draft, and prompts before printing an editor draft. Check pagination and contrast via preview.

2026-12-21: JS syntax and Python test compilation passed. Local browser smoke test blocked by unavailable Chromium executable; actual print dialog, system theme, migration, layout and full regression suite require execution before merge.
