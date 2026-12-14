# Fox Trivia

Trivia from Fox's weekly trivia nights: random questions, category rounds, music rounds with 30-second song clips, and an archive of every night.

## Files

- `index.html`: the site
- `bank.json`: every question, answer and song
- `matcher.js`: checks typed answers (typos and close spellings count)
- `clips.js`: finds 30-second song previews through Apple's free iTunes Search API
- `img/`: pictures for the picture rounds (outlines, symbols, logos)

## Hosting on GitHub Pages

1. Upload these files to the root of the repository.
2. Go to **Settings → Pages**. Under "Build and deployment", set Source to **Deploy from a branch**, choose `main` and `/ (root)`, then Save.
3. After a minute or two the site is live at `https://<username>.github.io/<repo-name>/`.

To update questions, replace `bank.json` with a new version and commit.

## Problem reports

The "Report a problem" button sends reports to a Google Form, so reporters don't need any account.

1. Make a Google Form with one **Paragraph** question (e.g. "Report").
2. In the form's ⋮ menu choose **Get pre-filled link**, type `test` in the box, click **Get link**, and copy it.
3. Paste that link into `config.json` as `"reportForm": "<the link>"` and commit.
4. In the form's **Responses** tab, use ⋮ → **Get email notifications for new responses**.

If `config.json` has no form link, the button falls back to a pre-filled GitHub issue (needs a GitHub account).

## Survival leaderboard

Scores go to a second Google Form and are read back from its response Sheet.

1. Make a Google Form with two **Short answer** questions, in this order: **Name** and **Streak**.
2. ⋮ → **Get pre-filled link**: type `test` for Name and `1` for Streak, click **Get link**, copy it into `config.json` as `"leaderboardForm"`.
3. In the form's **Responses** tab click **Link to Sheets** and create a new sheet.
4. In that sheet click **Share** → General access → **Anyone with the link** (Viewer). Copy the link into `config.json` as `"leaderboardSheet"`.

To remove a score, delete its row in the sheet. Names with slurs or hate terms are blocked when posting and hidden when shown.
