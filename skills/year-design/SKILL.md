---
name: year-design
description: Choose a distinct mobile-first format, editorial theme, typography, visual rhythm and tone for a personal annual story, holiday letter or photo journal. Use to make the story feel custom and reader-friendly without cloning an existing site.
---

# Design the story

Read the [editor contract](../../docs/editor-contract.md#reader-design). Suggest one attractive default based on story tone, then offer a few compact choices the user can switch later. Sandy is the flagship original newspaper format (`theme.format: sandy`); its alternative formats remain selectable. See [Sandy design and integration](../../docs/sandy-theme.md). Examples: long-form newspaper-inspired feature, minimalist personal journal, photo-led scrapbook, short festive letter, printable PDF or accessible standalone HTML.

- Decide title voice, body voice, color palette, typography, image scale and spacing together. Default to legible warm paper, bold editorial headline, serif body and a restrained accent; avoid unnecessary hero clutter, generic stock cards and redundant badges. Distinct from existing publishers.
- Use a cover that reflects the actual year, compact navigation, alternating prose/photo rhythm, season or event breaks, pull quotes and honest photo slots. Keep meaningful text only. If the story is sensitive, use restraint and let authentic photos and words carry it.
- Use licensed fonts or system fallback with locale coverage. Offer lettering controls, including optional white headline with contrasting shadow (black or an accent), accessible contrast and consistent body typography. Avoid overstyled text and gratuitous effects.
- Phone first: 320–430 CSS-pixel screens, no horizontal overflow, >=16px text, 44px touch targets, alt text, focus, reduced motion, legible captions; stack columns logically, preserve story order. Desktop can vary grids and placement. Load optimized approved responsive images with width/height and lazy loading. Never fabricate personal photos.
- Keep the reader visually distinct from editing controls. Default to inline editing and an optional modules drawer; read preview is clean. For print provide readable page breaks and no admin chrome. Design for multilingual copy length and direction.

Provide a design default plus the configurable theme/format/tone values in config/story. Verify mobile and desktop with synthetic or authorized draft content, report unsupported previews. Respect user references as broad editorial inspiration, not exact proprietary replicas.
