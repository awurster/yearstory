---
name: year-publish
description: Publish or hand over an approved annual story using ChatGPT Sites, Claude Artifact, standalone static/server or Cloudflare, choosing actual privacy controls (owner-only, invited, password, Google auth, unguessable link, public). Use for release, access changes, export and rollback.
---

# Publish safely

Read [publishing](../../docs/publishing.md) and [privacy](../../docs/privacy.md). Actual target capabilities must be verified; do not promise a password or identity gate if platform doesn't support it.

1. For a family letter, start with [share it](../../docs/share-it.md): `python3 tools/build_reader.py STORY --photos FOLDER --output FILE` builds one offline HTML file from approved content. Print, a PDF with a password, or a public link cover most people. For hosted staging, default to private owner-only access. Confirm target, exact approved reader content, audience and authentication mode. Keep current audience on editing unless user explicitly requests a change. Private draft approval is not public publication approval.
2. Snapshot approved story and selected responsive metadata-stripped photos. Exclude source evidence, raw original photos, draft notes, tokens, editor routes and unapproved details. Store private staging and approved release separately. Never include personal data in the reusable repo.
3. Select supported adapter: ChatGPT Sites with proper site workflow and confirmed owner audience; Claude Artifact as preview unless actual share/auth/persistence guarantees meet requirements; export standalone HTML for offline reading; standalone server or Cloudflare with durable state/media for cross-device editing.
4. Enforce access server-side where required. Owner/invite identity recommended. Password via secure server hash and session/rate limits. Google OIDC with validated identity and explicit allowlist. High-entropy unguessable URL is a revocable bearer link, not identity security; no token leakage or indexing. None is truly public, only after explicit approval.
5. Validate unauthenticated/authorized access to HTML, APIs, photos, alternate origin and caches; verify no public edit route, no source metadata leaks. Test phone/desktop readability, links and alt text. Deploy the approved snapshot and confirm terminal success/URL; do not claim a pending save or nonexistent integration is live.
6. Handover clean artifact/source bundle on request: approved reader, owner-only editable backup separately, instructions, safe assets, version/checksum, review gaps, deployment/access policy and rollback/revoke notes. No passwords or raw sensitive attachments. Do not widen handover access implicitly.

Report the confirmed reader URL, access requirements, private editor link only for owner, version and verification limits. If target cannot enforce selected security, offer a secured compatible alternative rather than weakening it.
