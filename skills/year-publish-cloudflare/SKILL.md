---
name: year-publish-cloudflare
description: For advanced users. Publish a finished annual letter or static site to the user's own domain on Cloudflare, locked with a secret link, a password, or email/Google sign-in, then prepare messages for a recipient spreadsheet, email or WhatsApp. Use when someone asks for their own web address, Cloudflare, a locked site, or help sending the link.
---

# Publish to Cloudflare

Read [privacy](../../docs/privacy.md) and [publishing](../../docs/publishing.md) first. Input: a finished, approved folder with `index.html`. For one HTML file, put it in a new folder and name it `index.html`. For the editor's ZIP, unpack it into a new folder.

## 1. Ask

Ask these in one message. Skip what you already know, and offer the default.

1. **Host.** Cloudflare is the only one supported for now. They need an account with their domain on it.
2. **Address.** Suggest a new subdomain, such as `letter.example.com`. Certificates are listed publicly, so leave surnames and private details out of the name.
3. **Lock.** Explain the difference in plain words:

| Choice | Reader does | Good for | Limits |
|---|---|---|---|
| `link` (default) | Taps the link | Big families, WhatsApp, older relatives | Anyone it's forwarded to can read it, like "anyone with the link" in Google Drive |
| `password` | Types one shared password | Printed cards, or sending the address and password separately | It can be passed on too |
| `access` | Signs in with Google, or a code sent by email | Knowing exactly who can read it | You keep a list of addresses. Cloudflare's free plan allows 50 people, so check the current limit |
| `public` | Nothing | Letters with nothing private in them | Needs a clear yes to "anyone can read this" |

A link that works only once isn't offered: chat apps open links to make previews, which would use it up, and people couldn't come back to read more.

4. **Sending.** Email, WhatsApp, or a spreadsheet of people? In which languages?

Before going on, tell them about anything sensitive you find in the site: home address, children, health, other people's names. Ask whether it stays.

## 2. Package

Check that the address is free: `dig +short letter.example.com` should print nothing. If it's in use, choose another. Never replace an existing site or DNS record without asking.

```sh
python3 tools/build_cloudflare.py SITE --output PRIVATE_FOLDER --name letter-2026 --domain letter.example.com --access link
```

It refuses files that don't belong on a website, files over the size limit, and photos or clips that may contain a location. It uploads nothing. The output holds the keys and the family's content, so keep it out of Git and don't print `secrets.json`. The link or password is in `share.txt`; let the user open that file rather than pasting it into the chat.

## 3. Deploy

Confirm the address, the lock and the Cloudflare account, and get a clear yes.

1. The user signs in themselves with `npx wrangler login`. Check the account with `npx wrangler whoami`. Never ask for a password or token in chat.
2. In the output folder, run `npx wrangler deploy --secrets-file secrets.json`. This uploads the site and its lock together, so it's never open in between. For `access` and `public`, leave out `--secrets-file secrets.json`.

### Sign-in with `access`

The first deploy stays locked for everyone. Then, in Cloudflare Zero Trust:

1. Add a login method: **One-time PIN** (a code by email, for any address) or **Google** (needs a [Google OAuth client](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/google/)). One-time PIN is less work.
2. Create a self-hosted application for the exact address, with no path. Add an **Allow** policy listing each person's email. Don't use "Everyone" or a shared domain such as gmail.com.
3. Copy the application's AUD tag and team address. Package again with `--team your-team.cloudflareaccess.com --audience AUD_TAG`, then deploy again.

The site checks Cloudflare's signature itself, so it stays locked if the application is removed.

## 4. Check before sharing

A new address can take a few minutes. Without signing in, the first page, a photo, a video and an invented path must all be refused. Check these with `curl -I`. Then open the link or enter the password in a private window and check the pages, photos, video and languages on a phone. A **Copy link** button inside the site may copy the plain address, which won't open for anyone else.

Don't call it live until these pass.

## 5. Share

Cloudflare has no mailing list or WhatsApp tool. Its [Email Service](https://developers.cloudflare.com/email-service/) is meant for automatic messages such as receipts, and needs a paid plan to write to anyone who hasn't confirmed their address. Use the user's own accounts:

- **A few people:** draft one short message to paste into WhatsApp or email.
- **A spreadsheet:** export it as CSV with the columns `name`, `email`, `phone` (with country code) and `language`, then run the command below. It makes a private page with a filled-in email and WhatsApp button for each person. The user sends each one.
- **Hundreds of people:** use the mail merge in their own email service, with the same link for everyone. Check its daily limit.

```sh
python3 tools/share_list.py people.csv --link @PRIVATE_FOLDER/share.txt --output messages.html --message message.txt --message es=message-es.txt
```

Message files can start with `Subject: ...` and use `{name}` and `{link}`. For a password, write the message without it and send it another way. Never send messages, or upload the spreadsheet anywhere, without a clear yes to the final text and the list.

## Later

- **Change the letter:** run the same package command, then deploy. The link or password stays the same.
- **The link got out:** add `--rotate`, then deploy. The old link or password stops working and everyone is signed out. Pages already saved or copied can't be taken back.
- **Take it down:** `npx wrangler delete` in the output folder, after a clear yes.

Report the address, who can open it, what you tested, what you didn't, and where the private folder is.
