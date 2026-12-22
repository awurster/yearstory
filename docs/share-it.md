# Share it

In the [editor](https://eoy-family-update-demo.pages.dev/editor/), choose **Print or share**. On a phone, choose **Preview** first. Check the result before you send it, because anyone who gets a copy can forward it.

| You want | Choose | Effort |
|---|---|---|
| Something for older relatives | Print it | Easy |
| A file for WhatsApp, Telegram or email | Send a PDF | Easy |
| A web page, or a link through Claude or ChatGPT | Make a web page | Some steps |
| Your own web address | Publish your own site | Advanced |

If your assistant gave you an HTML file, open it in a browser to print it. For the last two options, use that file directly.

## Print it

Pick A4 or US Letter, then **Open to print**. The pages are fixed, so they come out the same on every printer. A print shop can use the same file.

## Send a PDF

**Phone** pages suit chats: one column, with larger text. Choose **A4** if people may print it. On a phone, **Share** opens WhatsApp, Telegram and your other apps. If there's no **Share** button, choose **Download PDF** and attach the file.

### Add a password

On a Mac, open the PDF in Preview and choose **File > Export > Permissions**. An assistant that can make files can also do it for you. Use a password you don't use anywhere else, and send it another way, such as by phone.

## Make a web page

**Download web page** gives you one HTML file that works offline. There are three ways to use it:

- **Keep the file.** Send it, or put it on any web host. Some phones and chat apps don't open HTML files well, so a PDF is safer for chats.
- **Claude artifact.** Attach the file to a new chat with the message shown in the editor. Then choose **Share** and who can open it ([Claude's guide](https://support.claude.com/en/articles/9547008-publish-and-share-artifacts)).
- **ChatGPT Site.** The steps are the same, but you need a paid plan ([ChatGPT's guide](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites)). New Sites start private.

Claude and ChatGPT may rebuild the page instead of using it as it is, so compare it with yours. Attaching the file also gives them the names and photos in it.

## Publish your own site

This is for people who are happy using a hosting dashboard. Cloudflare is the only host with steps here so far.

### Behind a private link

If you use a coding assistant such as Claude Code, ask it to follow the [Cloudflare skill](../skills/year-publish-cloudflare/SKILL.md). You get an address like `example.com/newsletters/<random key>/live`. Only people with the full link can open it, but they can forward it. The skill can also turn a spreadsheet of people into email, WhatsApp and Telegram messages for you to send. Your domain needs to be on Cloudflare.

### At an open address

1. Choose **Download site (ZIP)** and leave it zipped.
2. In Cloudflare, go to **Workers & Pages** and choose **Create application**. Pick the Pages option to **drag and drop your files** ([Cloudflare's guide](https://developers.cloudflare.com/pages/get-started/direct-upload/)).
3. Name the project, add the ZIP and choose **Deploy site**.
4. Open the address in a private window to see what other people see.

**Anyone with the address can read, copy and forward it.** The site asks search engines not to list it, but that doesn't keep anyone out. To let in only people you invite, set up [Cloudflare Access](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain) before you send the link. Its first setting protects only preview addresses, so follow all the steps and test in a private window.

Check with the people you name or show, especially in photos. For more on access, see [publishing](publishing.md).

## Making it with someone else

Don't share your chat, because it can hold private photos and passwords. Send this instead:

> I'm making a family newsletter. Want a page in it? Send me 2 or 3 moments from your year, roughly when they happened, and one or two photos you're happy for the family to see. Rough notes are fine!

Add what they send you, and show them their page before it goes out.
