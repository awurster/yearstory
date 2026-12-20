---
name: year-story
description: Build a personal annual story, year-in-review, holiday letter or visual memory recap with minimal input from authorized sources. Use when planning or assembling the complete workflow, from highlights through an editable draft and approved publishing; route specific tasks to companion skills.
---

# Run the annual story

Start with the user's own year and intent, not a template full of questions. Read [workflow](../../docs/workflow.md) and [privacy](../../docs/privacy.md). Use the actual available connectors; if a connector is absent, offer a selected export or manual notes without pretending it works.

1. Infer year, local timezone, audience, languages and likely voice. Ask one compact question only for unknown source permission or audience. Show enabled/disabled sources, and default to owner-private draft. Use the user's supplied transcript/context immediately; no need to repeat known answers.
2. Run [year-context](../year-context/SKILL.md) for private verified highlights. If authorized, run [year-photos](../year-photos/SKILL.md) to curate candidate memories (prefer a highlights album; provide an event checklist, accept photos later) and [year-travel-stats](../year-travel-stats/SKILL.md) for defensible metrics. If unavailable, keep clearly marked slots and omit unsupported stats.
3. Run [year-structure](../year-structure/SKILL.md) to recommend a grouping and compose a first-person narrative, and [year-design](../year-design/SKILL.md) to select an editable editorial format. Propose a strong default rather than requesting every option.
4. Save the canonical private draft using stable IDs and the [schema](../../schemas/story.schema.json). Open an owner-only staging editor or local equivalent with [year-edit-review](../year-edit-review/SKILL.md). Handle subsequent spoken corrections as small, non-destructive patches; do not rescan everything on one correction.
5. Present a short consolidated review: uncertain names/dates, missing/unchecked photos, sensitive facts, groupings, title and actual available sources. Let the user revise inline on phone or desktop.
6. Only after audience and content approval, use [year-publish](../year-publish/SKILL.md) to create a clean approved reader at the chosen target. Do not treat "start a draft" as permission to publish the final letter or widen permissions.

Deliver private staging link/export, review checklist, actual source coverage and next action. When a release is requested, report actual deployed URL and verified access plus a private editable backup. All private material stays out of the reusable repo. Keep the system honest: a tool being named is not a working integration.
