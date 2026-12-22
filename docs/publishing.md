# Publishing adapters and security choices

Default: owner-only staging. Build the public/recipient release separately from the mutable draft. Treat platform capabilities as dynamic: check live provider support, account permissions, storage and actual audience before selecting an adapter. No platform is assumed to implement every access mode.

| Adapter | Best for | Draft persistence | Required check |
|---|---|---|---|
| ChatGPT Sites | Existing in-chat website workflow | Site server storage such as D1 where supported; otherwise clearly local | Retain project identity, owner/audience, separate staging Site; confirm actual private deployment; no publicly accessible private source/assets |
| Claude Artifact | Fast interactive preview | Depends on supported artifact runtime; local state/export fallback | Check account sharing/persistence; never describe as authenticated external hosting unless supported; export standalone if custom controls required |
| Standalone static | Portable offline HTML, print or static approved reader | Local storage for offline prototype only | Package approved content only, no secrets. For password, auth, or remote editing choose real secured server/gateway |
| Standalone server | Cross-device editor plus reader (Node/Python/container) | Durable database and separate approved snapshots | HTTPS, auth/roles, CSRF, trusted proxy, request limits, backups; private media access; disable unsafe default public binding |
| Cloudflare | Worker/Pages read-only release, Worker+D1/R2 editor | D1 for structured revision state, private R2 for approved media bytes if needed | Cloudflare Access or equivalent server auth, protect entire origin/asset/API, do not expose bypass routes; validate [Access setup](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) |

For Cloudflare, [year-publish-cloudflare](../skills/year-publish-cloudflare/SKILL.md) packages a read-only site with a link, password or Cloudflare Access lock on every file.

## Access modes

| Mode | Effective protection | Rules |
|---|---|---|
| Owner-only / invite allowlist | Authenticated identities | Recommended for staging. Server verifies identity and per-resource authorization for every route, not just frontend. |
| Unguessable URL | Bearer capability, anyone holding link can read | Explicit lower-assurance choice; use >=128 bits cryptographic randomness, revocable and expiring token where practical, no referrer leaks, no indexing/analytics; enforce token on protected content and media. Avoid exposing token in source/logs. |
| Password | Shared knowledge, not individual identity | Server-side password hash (Argon2id/scrypt or supported framework; a keyed hash is enough only for a long random password the tool generates), TLS, rate-limit and lockout/backoff, secure HTTP-only cookie, expiry, CSRF. Do not compare plaintext in client JS or store credentials in repo. |
| Google sign-in | Verified Google identity, optional email/domain allowlist | Use established OIDC library/provider: validate issuer/audience/expiry/signature, state, nonce and PKCE; exact identity allowlist, secure cookies. Authentication alone is not authorization. |
| None / public | No access barrier | Treat all approved copy and assets as public; require explicit audience approval and warn that copying/indexing is possible. No private editor or original media. |

Map requested mode to actual provider policy. If unsupported, choose a compatible target or ask the user to select among available alternatives. Do not simulate password/security with an overlay or secret URL alone. `noindex` is discoverability guidance, never protection.

## Release checklist

- Confirm target, exact approved content, reader URL audience, editor owner(s), and what happens to old links. Stage and release access may differ, but changing one does not authorize changing the other.
- Snapshot approved story/media, generate safe responsive assets, strip EXIF/IPTC including location, omit private evidence and unchecked text. Build from sanitized release projection, not raw source.
- Validate all paths: HTML, media, APIs, preview routes, direct origin, cache/CDN, source files, thumbnails, access cookies/headers. Private responses: suitable private/no-store caching and noindex/referrer-policy. Reject unauthenticated mutations; test rate and size limits. Use HTTPS and no client secrets.
- Test reader on phone, desktop and as unauthenticated visitor. Confirm deployment result/URL and actual access mode once. For pending deployment poll boundedly; don't start duplicate deployments.
- Return live approved URL, staging editor URL only to authorized owner, access instructions with no passwords in chat/repo, version, rollback/revoke route, verification limits.
- Export sanitized handoff (repo template, instructions, approved story/media if requested, version manifest, known gaps and license notes). Keep owner-only full backup separate. Never publish raw evidence or private draft backup on a shared handover page.
