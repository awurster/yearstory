---
name: year-edit-review
description: Build and maintain an editable annual-story staging experience (inline text, modules, photos, languages, undo, autosave, conflict handling and backups); use to review a draft, add corrections, or validate mobile editing.
---

# Edit and review

Read [editor contract](../../docs/editor-contract.md), [story schema](../../schemas/story.schema.json) and [privacy](../../docs/privacy.md). Preserve project identity, approved public snapshot, existing user edits and audience.

1. Open current saved draft or create an owner-only draft if none. Maintain separate story schema version and revision. Save a private checkpoint before migration or structural updates.
2. Inline plain-text editing of actual typeset text: headings, body, labels, captions, quotes/sign-off. Single-line or multiline as appropriate. Keep caret/IME stable; don't rerender while typing. Paste plain text, preserve case and blank lines; escape cancels current session. Debounced autosave, visible status, undo and manual save/JSON backup. Never silently lose changes.
3. Add a compact optional Add & arrange drawer: module order, remove/add, photo assignment/slot, layout, tone, link, locale, font/shadow choice. Labels and story navigation update without focus loss. Read-only preview hides controls; mobile page uses stacked story and working touch buttons.
4. Hosted persistence requires authentication on every route, strict validation, optimistic revision conflict handling against durable storage, private media and backups. On conflict preserve unsaved work and offer export/reload/merge. Do not silently overwrite. The example local editor is only browser-local, not multi-device. Its photo picker accepts stills only, even when a Live Photo is selected. JSON backups contain words/layout and media references, not photo bytes: keep the original selected files and save an offline HTML snapshot before loading another version; re-add missing photos as needed. Do not call a text-only backup a portable media project.
5. For a spoken/copy update, match exact stable module IDs and patch only requested facts. Preserve custom copy/photos/order/translation. For a stock sentence use guarded replacement; otherwise append a small new sentence near the right anchor. Skip confirmed duplicates. Add new sections next to anchors. Migrations must be deterministic and idempotent and protect already-reviewed changes from stale editors.
6. Test actual typing, multiline paste, save/reload, independent locale edits, undo, add/move/remove, responsive width and user-selected photos; test 409/stale writes for hosted mode. Check that release cannot edit or see private evidence. Consolidate unknown names/dates/photos into one private review checklist.

Return the live editable staging link or local draft, verification status, and a concise change log. User can continue refining without requesting a new build for basic edits.
