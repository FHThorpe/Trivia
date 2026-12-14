# Fox Trivia

Trivia from Fox's weekly trivia nights: random questions, category rounds, music rounds with 30-second song clips, and an archive of every night.

## Files

- `index.html`: the site
- `bank.json`: every question, answer and song
- `matcher.js`: checks typed answers (typos and close spellings count)
- `clips.js`: finds 30-second song previews through Apple's free iTunes Search API

## Hosting on GitHub Pages

1. Upload these files to the root of the repository.
2. Go to **Settings → Pages**. Under "Build and deployment", set Source to **Deploy from a branch**, choose `main` and `/ (root)`, then Save.
3. After a minute or two the site is live at `https://<username>.github.io/<repo-name>/`.

To update questions, replace `bank.json` with a new version and commit.
