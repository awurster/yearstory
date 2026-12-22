---
name: year-photos
description: Curate a photo-led memory story from a user-selected highlights album, Apple Photos/iCloud exports, trusted desktop connectors, Google Photos Picker or authorized local media. Use to identify memorable clusters, deduplicate images, select photo slots and prepare safe web derivatives.
---

# Build a photo memory shortlist

Read [integrations](../../docs/integrations.md#photo-collection) and [privacy](../../docs/privacy.md). Never promise unattended access to an entire iCloud or Google Photos library. Use an existing supported, approved connector, local Photos permissions/export, official Google Photos Picker selection, or a provided folder. Ask once for scope; if inaccessible, return intended photo slots rather than inventing images.

**Start with photos attached in the chat,** a few at a time, as in [adding photos](../../docs/photo-album-guide.md). For a large collection, offer the highlights album. Reuse an existing highlights album or help the user create one with an event-based checklist, then accept the selected photos via the private picker/upload/export path. They do not need to label or organize files; suggest about 25–60 candidates, adjustable. If a trusted desktop Photos MCP/extension or native connector is already available, offer a read-only album-scoped assisted selection instead; verify actual capabilities and user authorization, and fall back to selected exports if unsupported. Candidate sharing never authorizes publication.

1. Inventory selected files read-only, preferably metadata first; record stable opaque ID, capture date/timezone confidence, width/height, file hash, optional private coarse location, source ref and collection/album. Keep originals local and untouched. Handle export-side dates as low-confidence; match Live Photo pairs instead of counting them twice.
2. Deduplicate exact hashes, near duplicates by perceptual difference when supported, bursts and edits. Retain the best reviewed original; never delete alternatives. Recognize receipts/screenshots and irrelevant duplicates; do not infer named faces or private relationships from appearances.
3. Cluster by date proximity (adjust window from hours to trip days), coarse geography when authorized, albums and corroborating candidate events. Group a trip or celebration rather than one image per day. Mark confidence; photo capture alone is not proof of a named event.
4. Make a shortlist balancing significance, technical quality, visual variety, story fit and representation across the year. Favor candid human moments, a context wide shot and a few detail photos. Use a simple cap (e.g. 1–4 picks per module) and avoid overwhelming the narrative. Provide a replace/approve option; photos of minors or sensitive third parties require explicit review.
5. Create a private manifest: source ref, cluster/event ID, score/reason, proposed alt text/caption, approved flag, crop/focal point, asset dimensions and derivative filename. Captions describe confirmed content only. Mark missing real photos with intentional placeholders.
6. Generate only approved derivatives; responsive JPEG/WebP or compatible format, aspect ratios and focal crop, alt text, size budget, metadata stripping (including GPS/EXIF/IPTC). Keep original bytes and private photo manifest out of the shared release. Verify derivative metadata and appearance before release.

Use an Apple-Memories-like *workflow* (time/place/event curation), not copied Apple artwork, UI, proprietary rankings, or invented personal imagery. Return a reviewed contact sheet or lightweight mobile shortlist and unresolved slots. `tools/build_reader.py` converts HEIC where the system can. Otherwise tell the user in one line: on a Mac, Photos > File > Export, Photo Kind: JPEG.
