---
name: year-publish-cloudflare
description: For advanced users. Publish a finished annual letter or static site on the user's own Cloudflare domain behind an unguessable link, such as example.com/newsletters/KEY/live, then prepare email, WhatsApp and Telegram messages, including from a recipient spreadsheet. Use when someone asks for their own web address, Cloudflare, a private link, or help sending it.
---

# Publish to Cloudflare

Read [privacy](../../docs/privacy.md) and [publishing](../../docs/publishing.md) first. Input: a finished, approved folder with `index.html`. For one HTML file, put it in a new folder and name it `index.html`. For the editor's ZIP, unpack it into a new folder.

The result is `https://example.com/newsletters/<key>/live`. The key is 32 random characters, and every page, photo and video needs it. The rest of the domain stays as it is.

## 1. Ask

Ask these in one message. Skip what you already know, and offer the default.

1. **Host.** Cloudflare is the only one supported for now. They need an account with their domain on it.
2. **Domain.** Which one, such as `example.com`?
3. **Version.** `live` is the default, and always shows the latest letter. Another tag, such as `2026-12-24`, keeps a fixed copy next to it.
4. **Link preview.** Chat apps show a card under the link. Suggest a title, one or two sentences and a cover photo.
5. **Sending.** WhatsApp, Telegram, email, or a spreadsheet of people? In which languages?

Explain the lock: it works like "anyone with the link" in Google Drive. Anyone it's forwarded to can read the letter, and you can replace the link later. If they need a password or sign-in, say that isn't supported yet ([roadmap](../../docs/roadmap.md#publishing-ideas)) and offer a PDF with a password from [share it](../../docs/share-it.md) instead.

Before going on, tell them about anything sensitive you find in the site: home address, children, health, other people's names. Ask whether it stays.

## 2. Package

Check that `https://example.com/newsletters/` isn't already used. The Worker is called `newsletters` and takes over everything under that path. Never replace an existing page or Worker without asking.

```sh
python3 tools/build_cloudflare.py SITE --output PRIVATE_FOLDER --domain example.com --letter family-2026
```

For the link preview, add `--summary "Stories and photos from our year." --cover cover.jpg`, and `--title` if the page's own title isn't right. Use a JPEG of at most 300 KB, ideally 1200 x 630. If the site has its own `og:` tags, leave these out; the tool only completes the picture's address.

**The card shows before anyone opens the letter**, to everyone in the chat, and the chat app may keep a copy. Leave out news the family should read first, children, and addresses. Get a yes to the photo and text. Apps don't run scripts, so a page that switches language by itself previews in the language of `index.html`. With a second page such as `en.html`, send `…/live?lang=en` for that language and its own preview.

Add `--version TAG` for a version other than `live`. Use the same output folder for every letter on that domain, or the next deploy would remove the earlier ones.

**Everyone with a letter's link can open all its versions** by changing the last part of the address. For a private draft, use another `--letter` name, which gets its own key.

The tool refuses files that don't belong on a website, files over the size limit, and photos or clips that may contain a location. It uploads nothing. Keep the output folder out of Git, and let the user open `link-<letter>.txt` rather than pasting the link into the chat.

## 3. Deploy

Confirm the domain and the Cloudflare account, and get a clear yes.

1. The user signs in themselves with `npx wrangler login`. Check the account with `npx wrangler whoami`, and that it has no other Worker called `newsletters`. Never ask for a password or token in chat.
2. In the output folder, run `npx wrangler deploy --secrets-file secrets.json`.

The domain needs a proxied DNS record in Cloudflare. A domain that already shows a site through Cloudflare has one.

## 4. Check before sharing

- The home page of the domain still works.
- `/newsletters/`, a wrong key, and a photo with a wrong key all give "not found". Check these with `curl -I`.
- The preview looks right when the user sends the link to themselves. WhatsApp and Telegram remember old previews; for Telegram, send the link to `@WebpageBot` to refresh it.
- The real link opens in a private window on a phone, with its photos, video and languages.

Don't call it live until these pass.

## 5. Share

Cloudflare has no mailing list, WhatsApp or Telegram tool. Its [Email Service](https://developers.cloudflare.com/email-service/) is meant for automatic messages such as receipts, and needs a paid plan to write to anyone who hasn't confirmed their address. Use the user's own accounts:

- **A few people or a group:** draft one short message to paste into WhatsApp, Telegram or email.
- **A spreadsheet:** export it as CSV with the columns `name`, `email`, `phone` (with country code), `telegram` (a username, or `yes` to use the phone number) and `language`. The command below makes a private page with filled-in messages for each person. The user sends each one.
- **Hundreds of people:** use the mail merge in their own email service. Check its daily limit.

```sh
python3 tools/share_list.py people.csv --link @PRIVATE_FOLDER/link-family-2026.txt --output messages.html --message message.txt --message es=message-es.txt
```

Message files can start with `Subject: ...` and use `{name}` and `{link}`. For one language, write `{link}?lang=es`. Never send messages, or upload the spreadsheet anywhere, without a clear yes to the final text and the list.

## Later

- **Change the letter:** run the same package command, then deploy. The link stays the same.
- **The link got out:** add `--rotate`, then deploy. The old link stops working for all versions. Copies people saved can't be taken back.
- **Remove a version:** delete its folder in `public/`, then deploy.
- **Take everything down:** `npx wrangler delete` in the output folder, after a clear yes.

Report who can open it, what you tested, what you didn't, and where the private folder is.
