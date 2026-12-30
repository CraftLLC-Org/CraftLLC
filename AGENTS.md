# Repository Guidelines

## Project Structure & Module Organization

This repository is a static website served by a Cloudflare Worker. Root-level HTML files provide the home page and shared error/metadata pages; feature pages live in folders such as `recipes/`, `account/`, and `contacts/`. The Worker entry point is `_worker.js`, with deployment and asset settings in `wrangler.jsonc`. Shared browser code is in `static/js/`, stylesheets in `static/css/`, and images in `static/img/`. Snow rendering and physics modules are grouped under `static/js/snow/`. There is no separate test directory.

## Build, Test, and Development Commands

There is no package manifest or project build step. Install Wrangler if it is not already available, then use:

- `npx wrangler dev` — run the Worker and static assets locally.
- `npx wrangler deploy` — publish using the settings in `wrangler.jsonc` (only for authorized deployments).

For frontend changes, open the affected page in a browser and check its layout, interactions, and console for errors. Worker or API changes should also be checked against the local Worker runtime and configured bindings.

## Coding Style & Naming Conventions

Use the existing vanilla HTML, CSS, and modern JavaScript patterns; do not introduce a framework or build tool without a clear need. Match nearby indentation and formatting. Keep styles in the relevant stylesheet and scripts in `static/js/`, rather than adding large inline blocks to HTML. Use descriptive kebab-case names for CSS classes and asset files, and camelCase for JavaScript variables and functions. Keep page-specific code near the page feature and reusable behavior in shared modules.

## Testing Guidelines

No automated test framework or coverage requirement is configured. For each change, manually verify the affected page at desktop and narrow viewport sizes. Exercise relevant navigation, buttons, forms, and account/recipe flows; check browser devtools for JavaScript and network errors. For seasonal or animated effects, verify both the intended state and ordinary page content beneath the effect.

## Commit & Pull Request Guidelines

Recent commits use short, action-oriented subjects, mostly in English (for example, `Improve snow collisions across page elements`), without a required prefix. Write commit subjects in English, keep commits focused, and describe the user-visible change. When an AI assistant authors a commit, add the matching trailer: ChatGPT Codex uses `Co-authored-by: Codex <codex@openai.com>`; Claude uses `Co-authored-by: Claude <noreply@anthropic.com>`. Pull requests should summarize the change, list manual checks performed, link related issues when applicable, and include before/after screenshots for visual changes. Call out any Worker binding or deployment configuration changes.

## Security & Configuration Tips

Do not commit secrets, tokens, or local credentials. Keep Cloudflare resource identifiers and bindings consistent with `wrangler.jsonc`; never replace production database settings as part of unrelated frontend work. Validate user-controlled data in Worker/API code and avoid exposing private account data in client-side assets.
