# Contributing

Ideas, problem reports and pull requests are all welcome.

**Everything here is public.** Never include real family names, stories, photos, email addresses or chat extracts. Use invented people, or the sample story.

## Report a problem or suggest an idea

[Open an issue](https://github.com/awurster/yearstory/issues/new/choose), or choose **Send feedback** in the [editor](https://eoy-family-update-demo.pages.dev/editor/). If you use an assistant, it can draft the issue for you.

For a security problem, don't open an issue. [Report it privately](https://github.com/awurster/yearstory/security/advisories/new) instead.

## Send a pull request

For anything large, open an issue first so we can agree on the approach. Small fixes can go straight to a pull request.

1. Fork the repository and make a branch.
2. Read [AGENTS.md](AGENTS.md). It applies to people and assistants.
3. Make one focused change, and add a test if behavior changes.
4. Run the checks:

   ```sh
   python3 -m pip install 'jsonschema>=4.23,<5' Pillow 'playwright>=1.50,<2' 'pypdfium2>=4,<6'
   python3 -m playwright install chromium
   python3 tools/validate_kit.py
   python3 -m unittest discover -s tests
   python3 tools/browser_qa.py
   ```

5. Open a pull request against `main`. Say what changed, why, and what you didn't test. Say so if an assistant wrote it.

The checks also run on GitHub. If it's your first contribution, a maintainer has to approve that run, so it may not start right away.

By contributing, you agree to release your work under the [MIT License](LICENSE). Only add photos, fonts or code that you have the right to share, and include their license.
