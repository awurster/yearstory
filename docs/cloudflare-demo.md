# Cloudflare Pages: fictional public demo only

This demo is a no-backend static site. The home route is an immutable sample story; /editor/ is a browser-local copy of the example. The "Preview" switch shows the user's local edits, but the public reader always uses the same fictional fixture. Drafts are stored on that browser only and are not shared with other visitors. Do not enter sensitive personal data. No analytics, API keys, private albums, user accounts or real source content are required.

## Git-connected setup

The owner should create a public repository named `yearstory` (after choosing the licence) and place the sanitized starter files at its root. In Cloudflare Workers & Pages, create a **Pages** project and select the repository with the minimum required Git authorization.

| Setting | Value |
|---|---|
| Project name | eoy-family-update-demo |
| Production branch | main |
| Preset | None |
| Build command | exit 0 |
| Build output directory | examples/mobile-editor |
| Custom domain | None; do not attach an existing domain |

The desired URL is `https://eoy-family-update-demo.pages.dev`; actual availability of the slug must be confirmed. See Cloudflare's [static HTML instructions](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/) and [Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/). The deploy output must contain only this fictional demo directory, not the whole repository or any private working directories.

## Smoke test after authenticated deployment

- Visit the assigned Pages URL in a fresh browser, navigate to the editor, change one title, add/move/remove a module, undo and preview. Verify changes survive reload in that browser.
- Visit the public reader in the same and a fresh browser; verify the sample does not change and has no edit controls.
- Verify language switching, JSON export/import, reset demo and touch/keyboard interaction at 320px, 390px, 430px and a desktop viewport.
- Review network requests and verify no private requests or data are exposed. A malformed import must be rejected; no code or remote media should execute.
- Record actual deployment URL, status and commit, and note the absence of personal-data support and persistent server-side storage.

For a real family letter, use the separate authenticated staging architecture in [publishing](publishing.md) and [editor contract](editor-contract.md). Never deploy the user's private draft to this public demo.
