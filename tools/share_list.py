#!/usr/bin/env python3
"""Turn a recipient spreadsheet (CSV) into a private page of ready-to-send messages.

Each person gets a button for each way you can reach them: email, WhatsApp or Telegram. It sends
nothing: you check and send each message yourself. CSV columns: name, email, phone, telegram,
language (all but name optional). "telegram" is a username, or "yes" to use the phone number.
"""
import argparse
import csv
import html
import io
import re
from pathlib import Path
from urllib.parse import quote

DEFAULT = "Subject: Our family letter\n\nHi {name},\n\nOur family letter is ready. You can read it here:\n{link}\n\nPlease keep the link to yourself.\n"


def read_people(raw):
    text = raw.decode("utf-8-sig")
    first = text.split("\n", 1)[0]
    delimiter = max(",;\t", key=first.count)
    rows = csv.DictReader(io.StringIO(text), delimiter=delimiter)
    people, problems, seen = [], [], set()
    for number, row in enumerate(rows, 2):
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items() if isinstance(v, (str, type(None)))}
        if not any(row.values()):
            continue
        name, email = row.get("name", ""), row.get("email", "")
        phone = re.sub(r"[\s().-]", "", row.get("phone", ""))
        phone = "+" + phone[2:] if phone.startswith("00") else phone
        if not name:
            problems.append(f"Row {number}: no name")
        if email and not re.fullmatch(r"[^\s@,;<>?&]+@[^\s@,;<>?&]+\.[^\s@,;<>?&]+", email):
            problems.append(f"Row {number}: check the email address")
            email = ""
        if phone and not re.fullmatch(r"\+[1-9]\d{6,14}", phone):
            problems.append(f"Row {number}: the phone number needs its country code, such as +34")
            phone = ""
        telegram = row.get("telegram", "").lstrip("@")
        if telegram.lower() in {"yes", "y", "x", "true"}:
            telegram = phone
        elif telegram.lower() in {"no", "n", "false"}:
            telegram = ""
        if telegram and telegram != phone and not re.fullmatch(r"[A-Za-z]\w{3,31}", telegram, re.A):
            problems.append(f"Row {number}: check the Telegram username")
            telegram = ""
        if not email and not phone and not telegram:
            problems.append(f"Row {number}: no way to reach this person")
            continue
        if (email.lower(), phone, telegram.lower()) in seen:
            problems.append(f"Row {number}: same contact details as an earlier row, so it was skipped")
            continue
        seen.add((email.lower(), phone, telegram.lower()))
        people.append({"name": name, "email": email, "phone": phone, "telegram": telegram, "language": row.get("language", "").lower()})
    return people, problems


def build(people, link, messages):
    cards = []
    for person in people:
        template = messages.get(person["language"], messages[""])
        # Fill in both at once, so a name that contains "{link}" stays just a name.
        text = re.sub(r"\{(name|link)\}", lambda m: person["name"] if m[1] == "name" else link, template)
        subject, body = "Our family letter", text
        if text.lower().startswith("subject:"):
            head, _, body = text.partition("\n")
            subject = head[8:].strip()
        body = body.strip()
        buttons = ""
        if person["email"]:
            mail = f"mailto:{quote(person['email'], safe='@')}?subject={quote(subject)}&body={quote(body.replace(chr(10), chr(13) + chr(10)))}"
            buttons += f'<a href="{html.escape(mail)}">Email</a>'
        if person["phone"]:
            chat = f"https://wa.me/{person['phone'][1:]}?text={quote(body)}"
            buttons += f'<a href="{html.escape(chat)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>'
        if person["telegram"]:
            chat = f"https://t.me/{person['telegram']}?text={quote(body)}"
            buttons += f'<a href="{html.escape(chat)}" target="_blank" rel="noopener noreferrer">Telegram</a>'
        cards.append(f'<li><label><input type="checkbox"> {html.escape(person["name"])}</label><span>{buttons}</span><details><summary>Message</summary><pre>{html.escape(body)}</pre></details></li>')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><meta name="referrer" content="no-referrer"><title>Messages to send</title>
<style>:root{{color-scheme:light dark}}body{{font:17px/1.5 system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem}}ul{{list-style:none;padding:0}}li{{padding:.75rem 0;border-bottom:1px solid #8886;display:flex;flex-wrap:wrap;justify-content:space-between;gap:.5rem}}li a{{display:inline-block;padding:.6rem 1rem;margin-left:.5rem;border:1px solid;border-radius:.5rem;text-decoration:none}}details{{width:100%}}pre{{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}}</style></head>
<body><h1>Messages to send</h1><p>{len(people)} people. Each button opens a filled-in message for you to check and send. Tick people off as you go; the ticks are lost when you close the page.</p><p><strong>Keep this page private.</strong> It holds contact details and the link.</p><ul>{''.join(cards)}</ul></body></html>
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("people", help="CSV file. In Excel or Google Sheets, export or download as CSV")
    parser.add_argument("--link", required=True, help="Link to send, or @FILE to read its first line")
    parser.add_argument("--output", required=True, help="Private HTML page to make")
    parser.add_argument("--message", action="append", default=[], metavar="[LANGUAGE=]FILE",
                        help="Message text with {name} and {link}. Repeat for each language, such as es=message-es.txt")
    args = parser.parse_args()
    link = args.link
    if link.startswith("@"):
        link = Path(link[1:]).expanduser().read_text().splitlines()[0].strip()
    if not re.fullmatch(r"https://\S+", link):
        raise SystemExit("--link must start with https://")
    output = Path(args.output).expanduser().resolve()
    if any((folder / ".git").exists() for folder in output.parents):
        raise SystemExit("The page holds contact details, so it can't be inside a Git repository.")
    if output.exists():
        raise SystemExit(f"{output} already exists. Choose a new name.")
    messages = {"": DEFAULT}
    for item in args.message:
        match = re.fullmatch(r"(?:([A-Za-z-]{2,10})=)?(.+)", item)
        content = Path(match[2]).expanduser().read_text(encoding="utf-8")
        if "{link}" not in content:
            raise SystemExit(f"{match[2]} doesn't contain {{link}}.")
        messages[(match[1] or "").lower()] = content
    try:
        people, problems = read_people(Path(args.people).expanduser().read_bytes())
    except UnicodeDecodeError:
        raise SystemExit("Save the spreadsheet as CSV UTF-8 and try again.")
    if not people:
        raise SystemExit("No one to write to. The first row needs the headings name, email, phone, telegram, language.")
    output.touch(mode=0o600)
    output.write_text(build(people, link, messages), encoding="utf-8")
    print(f"Made messages for {len(people)} people in {output}. Nothing was sent.")
    for problem in problems:
        print("CHECK:", problem)


if __name__ == "__main__":
    main()
