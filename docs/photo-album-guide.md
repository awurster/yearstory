# Adding photos

## Start here: attach them in the chat

1. Open the chat on the phone that has your photos.
2. Tap **+** or the paperclip, then **Photos**.
3. Pick one or two, and send. Once that works, send about five at a time.

Two or three photos for each memory is plenty. If you use the editor instead, tap **Add a photo** on any story.

**If an iPhone photo won't open,** it's probably a HEIC file. On a Mac, open Photos and choose **File > Export > Export Photos**, then set **Photo Kind** to **JPEG** ([Apple's steps](https://support.apple.com/guide/photos/export-photos-videos-and-slideshows-pht6e157c5f/mac)).

**Live Photos are added as still pictures.** The movement and sound are left out, and they wouldn't work on paper or in a PDF anyway. Pick a Live Photo as you would any other. To use a different moment from it, change it on your iPhone first: open it in Photos, tap **Edit**, tap the Live Photo button, slide to the moment you want and tap **Make Key Photo**.

For the assistant: leave out receipts, screenshots and near-duplicates, and say which ones you left out. If a photo's date or place doesn't match the story, ask. Check before using photos of children or of anyone who might mind.

The rest of this page is optional. It helps with a large collection, or when an authorized photo connector is available.

# Optional: the highlights album

The simplest supported workflow starts with a **private album of candidate photos** chosen by the user. It works even when no AI connector is installed. No one needs to sort or name individual files, write captions, or choose the final layout. Album selection authorizes review of the submitted candidates only, not public publication or the rest of the library.

## Offer two paths, not a long configuration form

> **How would you like to add your photos?**
>
> - **Choose a highlights album (recommended):** pick a handful from each meaningful event on your phone, and share those selected photos with me through an available private upload.
> - **Let me help find them:** if a trusted photo connector is available, authorize me to look in a specific album or date range and propose candidates for you to review.
>
> You can add photos later; I'll build the story with placeholders in the meantime.

If the user already has an album, skip album creation. If neither path is available, request an export/attachments or continue without photos. Never require a public sharing link or whole-library permission.

## Apple Photos (iPhone or iPad)

1. In Photos, go to Collections / Albums and create a regular album named e.g. **2026 Highlights**. Exact controls vary with OS version; see [Apple's album instructions](https://support.apple.com/guide/iphone/create-and-work-with-photo-albums-iphc0fc668ab/ios).
2. Search by date, place, event, existing albums, favorites or Memories. Use the draft's proposed events as a quick checklist. Select the photos worth considering and add them to the album. An existing Highlights album is equally useful.
3. Open the album and select its photos. Use the system photo picker in the AI app or select/share the items to a private supported destination (such as Save to Files, then upload an export/folder). Supply the files in manageable batches if the chat has size limits. No need to rename or manually caption them. Use originals or high-quality exports if available; explicit compatible JPEG exports are useful if HEIC cannot be decoded. [Add photos to albums](https://support.apple.com/guide/iphone/add-delete-find-photos-videos-albums-iphee7aff030/ios).
4. Collaborating with a partner? A private invite-only Shared Album is an optional way to pool candidates; do not make a public website from it. Both people should review their selection. Actual access requires an authorized account/device or exported files. Shared items can have reduced quality or missing metadata depending on OS versions and export behavior. Keep the originals and fetch higher-quality copies of finalists when necessary. [Apple Shared Albums](https://support.apple.com/en-euro/108314).

## Apple Photos on Mac / Claude Desktop

A local desktop extension or Model Context Protocol (MCP) server may offer authorized Apple Photos access via a supported macOS interface. Claude Desktop supports local MCP extensions; an installed extension is not proof that it exposes Photos or album selection. Check the actual tool list and its capabilities; ask for explicit permission before reading personal photos. Prefer a trusted, audited connector with album-scoped selection and metadata-first read-only operations. Verify the developer, code/permissions and privacy policy; Photos access may need macOS consent. If OS permission is broader than the selected album, constrain the tool calls to the approved album, explain the difference, and do not read other photos. Avoid whole-disk access, raw Photos database scraping, credential capture, undocumented/private APIs, or automatically installing an unknown extension.

- With a suitable extension: locate the named album, enumerate only its approved items, get candidate thumbnails/coarse metadata, then fetch originals or derivatives for selected finalists as needed. If no album filter is available, ask the user to export the chosen album instead.
- Without one: select the album in Photos and export the selected files to a folder, then share/upload privately. [Export on Mac](https://support.apple.com/guide/photos/export-photos-videos-and-slideshows-pht6e157c5f/mac).

[Claude Desktop local MCP documentation](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop) describes the extension mechanism; this repository does **not** endorse a specific third-party Apple Photos connector or claim to have installed/tested one. Desktop extensions are a desktop workflow, not automatically available on phones.

## Google Photos and other libraries

Create or select a highlights album, then use an available [Google Photos Picker](https://developers.google.com/photos/picker/guides/picking-experience) session: search by album title and select the intended items. If no Picker integration exists, use a selected album export, uploaded photos or a folder. A shared album URL may not provide authenticated API access. A link accessible by anyone who holds it is not private identity-based access. Do not ask for public links; where a user already provides one, verify authorized access and explain link visibility, never silently widen it. Keep links out of the repo and published story.

## Make the selection easy

After context discovery, return a short, date-ordered prompt with major events and a few suggested shots: e.g. spring celebrations (group photo), summer trip (place + people), autumn milestone (a candid moment). Do not ask users to reproduce their entire calendar or year of photographs. Suggest roughly 25–60 candidate photos for a typical annual story, adjustable to the number of events and user preference; a dozen is fine for a short letter. No rigid quota. Add more if needed.

For the user, the only required decision is which photos are eligible. The agent deduplicates, clusters, matches to the story, proposes captions based on known facts, ranks for visual quality and narrative relevance, and chooses a manageable shortlist. Present a mobile-friendly contact sheet by chapter with approve, replace, exclude and add-more actions. Group unresolved slots into one request; use placeholders until filled. Keep selection metadata and rejected photos private, let shared albums remain private, and publish no image until the release is approved.

## Ingestion contract (future adapters)

The same photo manifest and downstream curation rules apply to all inputs. Retain the authorized album identifier privately, intake method, coverage, missing metadata warnings, stable media IDs/hash, candidate selection date, review state and approved derivative paths. Respect capture versus export timestamps. Do not issue network requests to arbitrary imported asset URLs or use a source link as a published media URL. Retrieve and validate permitted image types and sizes in bounded batches; strip sensitive metadata from published copies.
