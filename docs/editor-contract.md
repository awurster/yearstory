# Mobile-first editorial studio contract

This is the design and engineering baseline distilled from the private annual-letter workflow. The included fictional browser example implements a separate static reader and browser-local editor with JSON backup, device-only photos and an offline newsletter download, not hosted auth or server persistence. The reader always renders the provided example rather than the browser-local draft.

## Reader design

- Mobile-first 320–430 CSS-pixel screens, no horizontal overflow. Editorial masthead, striking but legible display typography, short headlines, spacious readable prose, and approved imagery. Use an original newspaper/magazine-inspired visual language, not a replica of a publisher's layout.
- Desktop can alternate two-column features, reverse image placement, single-column quote or photo-led features. Mobile stacks same content in logical reading order. Font size >=16px prose, comfortable line length, strong contrast; target 44x44 touch controls, visible keyboard focus, accessible labels and reduced motion.
- Use intentional full-width breaks, navigable section groupings, readable captions, time/places only as useful labels, and responsive image sizes. Lazy-load lower images, constrain layout shift, prioritize cover. No generic card grids, repeated decorative numbers or filler badges.
- Themes: warm paper, minimal modern, monochrome editorial, photo-led scrapbook, festive restrained. Typography and accent plus optional white title with appropriately contrasting shadow; respect font licenses and language/diacritic coverage. Avoid exact proprietary designs and assets.
- Locale: independent editable text for each supported language, original proper names, correct writing direction and fonts. Do not regenerate a reviewed translation on each unrelated English edit.

## Studio interaction

- Default to a full-width editable story rather than a tiny split editing box. Tap or click directly on heading, body, caption, quote, label and sign-off; keyboard users can tab/focus them. Plain-text editing, multiline paragraphs, plain paste. No arbitrary HTML injection. Edit the existing node, don't re-render the document or lose caret/IME during typing. On blur normalize whitespace while preserving intentional paragraph boundaries. Escape cancels the active edit; undo restores previous committed field or structural change.
- Show a compact optional Add & arrange panel/drawer: select cover/module, add/remove section/text/photo/gallery/quote/stats/closing, move up/down and optionally drag, change image position/stack, paper tone, photo slot, optional HTTPS link, choose theme/lettering, switch languages.
- Keep section navigation synchronized with edits without moving focus. On mobile prefer drawer or bottom sheet; full reader stays usable. Read-only preview hides edit affordances, and links work normally. Include phone and wide modes if useful. No editor chrome in release.
- Missing photos render a clear captioned placeholder inside draft only, with single-tap replace. Avoid "wrong" stock photos. Gallery/upload supports review of actual files and their alt text.
- Autosave debounce about 0.7–1.2s, clear Saving / Saved / Failed / Conflict indicator, manual Save, undo and private backup download. Never silently claim a failed save worked. For hosted editor persist to server and reload across devices; for local demo explicitly label local-only.
- Maintain active selection/scroll on mode or language changes when possible, and warn on unfinished saves. Provide an accessible import/export JSON workflow. Validate import version and schema, don't execute embedded content.

## State model and concurrency

```
GET /api/draft -> { revision: 12, draft: {...} }
PUT /api/draft { revision: 12, draft: {...} } -> { revision: 13 }
stale revision -> 409; keep unsaved local edits; offer export/reload/merge
```

Require authenticated owner/editor on every draft, metadata, media and write route. Use transactional CAS update (e.g. SQL `WHERE revision = ?` in D1), not just an in-memory check. Verify CSRF protections, content type, size limits, string lengths, allowed URL scheme, locale/module IDs, unique IDs, image references, and strict schema. Never expose a write route to anonymous readers.

Version schema separately from editorial revisions; the user may have a tab open during an update. Migrate saved documents in a deterministic, idempotent way. Preserve custom copy/photos/layout/order/deliberate deletions. A targeted addition can compare a known default paragraph and replace only that exact paragraph, otherwise append a small note to the user-edited version; skip confirmed duplicates. If supporting older editors, validate old inputs then apply migrations, and still enforce revision conflicts. Otherwise reject with an actionable refresh/export message. Snapshot before migration.

## QA acceptance

1. Type a sentence inline and paste two paragraphs; save, refresh and verify exact case and line breaks. Edit a second locale, confirm first unchanged.
2. Undo text; add, move, remove modules; change photo and theme; reload. Deliberate removals must not reappear after deploy.
3. Open two tabs: stale save returns conflict and preserves unsaved text for backup; no silent overwriting.
4. On phone 320, 390, 430 widths and desktop test tap, typing, scroll, drawer, keyboard, headings, focus and read preview. Check image cropping/alt and no layout overflow.
5. Verify the release is a separate approved snapshot, anonymous API/media access is blocked if private, and public reader cannot edit. Verify a deployed URL only from successful deployment or actual live observation. Report any limits.
