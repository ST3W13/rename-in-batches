# Rename in Batches

Preview a batch rename and download a ZIP of renamed copies, without altering the source files.

1. Choose or drop a batch of files, or click **Try sample files**.
2. Enter a pattern such as `fair_{n}` or `archive_{n}_{name}`. Set the starting number, minimum digits, and ordering.
3. Review the old and new names, fix any conflicts, and choose **Download ZIP**.

`{n}` is the sequence number, and `{name}` is the original basename. The final extension is preserved; for example, `data.tar.gz` has basename `data.tar` and extension `.gz`. Dotfiles such as `.env` have no extension. Case-equivalent names and canonically equivalent Unicode names are conservatively flagged. Extraction respects each ZIP reader's naming rules. The ZIP is flat, uncompressed, and limited to 500 files or 100 MiB combined. Selecting another batch replaces the current selection.

## Run locally

From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1`, then open <http://localhost:8000>. A static HTTP host is required for JavaScript modules; double-clicking the HTML file may not work. The app has no dependencies or build step. From the repository directory, run `npm test` with Node.js 20+.

## Privacy and contributing

Inputs are held in browser memory only. There are no uploads, permission prompts, server-side actions, analytics, or content changes; a ZIP preserves the bytes (and thus any embedded metadata) in the source files. A good first contribution is a synthetic naming test from your platform. Avoid sharing real file names or files in issue reports. Licensed under MIT.
