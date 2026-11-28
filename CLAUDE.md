# oscaralexander.com

Portfolio site on Craft CMS 5 (Lite), running locally in DDEV. Front-end built with Vite (SCSS + vanilla JS). Two sites: Dutch (primary, `/`) and English (`/en/`).

## Commands

Run everything through DDEV, never bare on the host:

- `ddev npm run build`: production build into `web/dist`
- `ddev npm run serve`: Vite dev server (HMR)
- `ddev craft …`: Craft CLI, e.g. `ddev craft project-config/apply`, `ddev craft db/backup`

## Built assets are committed

The production server can't run npm, so `web/dist` (CSS, JS, fonts and the Vite manifest Craft reads) is in git. **After any change to `src/` (CSS, JS, fonts, icons), run `ddev npm run build` and commit `web/dist` together with the source change.** A commit that changes `src/` without a matching `web/dist` ships stale assets.

## Conventions

- CSS class names: BEM in kebab-case (`block__element--modifier`, `is-`/`has-` states, `js-` hooks, `u-` utilities). See the `css-naming` skill.
- SCSS layout: ITCSS-style `src/css/1-settings` … `5-utils`, one block per file in `4-components`, everything imported in `src/css/style.scss`. See the `css-structure` skill.
- JS components live in `src/js/components` and are bound in `src/js/index.js` by name: `textSplit` binds to `.js-text-split`. See the `js-components` skill.

## Content lives outside git

- Craft schema (fields, entry types, sections) is project config in `config/project`; edit it in the CP or in YAML and apply with `ddev craft project-config/apply`.
- Entries, translations and asset relations are in the database; `web/uploads` is gitignored. Moving content to production means a database dump (`storage/backups`) plus the uploads folder.
