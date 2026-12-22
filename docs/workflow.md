# Workflow and data contracts

## The low-input journey

Use a mobile-first wizard or conversational flow. The opening question should fit on a single screen:

- Year (recommended default) and audience: private draft, invited family/friends, or public after review.
- Sources to connect: current context / chat export, personal calendar, personal Gmail, photos, optional timeline. Show only capabilities actually available. Checkbox means consent to the described bounded read; use provider authorization if required.
- Optional: language(s), "let the agent decide" grouping/style, or specific requests. Skip unnecessary questions.

For photos, start with ones [attached in the chat](photo-album-guide.md); offer a highlights album for large collections and an authorized desktop connector as a shortcut. No photo selection is required before drafting the story.

Ask only for unavailable inputs or consequential choices. Provide a starter even with one source. Let the user speak naturally, interrupt, correct a name, add a missing event or remove a sensitive item.

## Phases and outputs

| Phase | Artifact | Gate |
|---|---|---|
| 0. Scope | `private/config.json`, source consent matrix | Explicit source authorization |
| 1. Discover | `private/evidence.json` | Record source range and gaps, not raw dumps |
| 2. Reconcile | Evidence-linked event candidates, uncertainty list | User corrections beat unsupported provider/agent inference |
| 3. Curate | `private/photos.json`, `private/travel.json`, `private/stats.json` | Inspect shortlist; measured vs estimated separation |
| 4. Compose | `private/story.json` conforming to story schema | Grouped narrative, no invented details |
| 5. Stage | Owner-only editable reader/editor + backups | Auto-save, revision, review checklist |
| 6. Release | Approved story, approved resized photos, deployment metadata | Explicit publication and audience confirmation |
| 7. Handoff | Sanitized source template, approved content export when requested, change log | No raw data or secrets bundled |

Keep checkpointed revisions. An editing session should not require rescanning sources. When the user adds a detail, update the matching event and module; if necessary patch only an exact default string or append a short sentence to edited copy. Preserve the user's custom order and all unaffected fields.

## Evidence model

`schemas/evidence.schema.json` describes private records. Keep a source reference (connector item ID or local, opaque reference), observed date/range, human-readable fact, status (`confirmed`, `reported`, `inferred`, `planned`, `contradicted`) and sensitivity decision. Minimum necessary data; source snippets are private. Separate event dates from upload/email sent dates. Deduplicate syndicated events across sources by normalized date span, place, people and title, not fuzzy title alone. Retain all corroborating source IDs. Preserve an explicit correction trail; do not reintroduce a previously removed item.

Create event candidates with a stable ID, start/end local date (null when the exact date is unknown, with an explicit datePrecision and human-readable dateLabel), optional city/country, participants as supplied, themes, evidence IDs, certainty, photo IDs, and review flags. Empty calendar months need not become chapters. A booking is planned unless actual travel is evidenced. A photo is a visual lead, not identity proof.

## Story contract

`schemas/story.schema.json` defines the canonical private story. It uses `schemaVersion` for format evolution, independent from a server `revision` used for concurrent edits. Stable module IDs and locale maps keep design, evidence, photo placement and translation separate. Use the `section`, `text`, `photo`, `gallery`, `quote`, `stats`, and `closing` kinds purposefully. The order of the modules is user-editable; grouping labels can be moved or removed. Stats and photos are references to approved private records, not guesses.

The public edition must be a projection of approved copy, approved media derivatives, safe stats, typography and layout; exclude evidence IDs, private source references, review notes, admin actions and unused content. A full export of the private draft is an owner-only backup, not a shareable edition.

## Review checklist: one screen

1. Names/spellings/date conflicts, unknown participants, and inferred memories.
2. Actual photos selected or clear intended slots.
3. Travel metric definitions and coverage, not false completeness.
4. Sensitive data and audience choices.
5. Confirm the release after inspecting phone and desktop layouts.

Record completion and open items. Leave private staging accessible to the owner while a previously approved release remains untouched.
