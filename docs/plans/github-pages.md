# Plan: host the app on GitHub Pages

Status: plan only. Nothing is pushed, created or published. Each step that puts something online waits for the owner's yes.

## What is already right

- `apps/web/vite.config.ts` sets `base: './'`. The built files work under a sub-folder such as `/<repo>/`, which is where Pages serves a project site.
- The web app manifest uses `start_url: './'`. The service worker is registered relative to the page, so its scope is the sub-folder.
- The build has no outside requests. The Content Security Policy is set as a meta tag (`default-src 'self'`), so it works on Pages, which cannot set HTTP headers.
- `?about` is the public page. It works without a project and without workers, so it can be the first screen a visitor sees.
- Licence is Apache-2.0 (`LICENSE`), and the data licence is in `LICENSE-DATA.md`.
- CI already exists: `.github/workflows/ci.yml` runs lint, types, tests, build and end-to-end tests on every push.

## Decisions the owner must make first

1. **Account and repository name.** The repository has no remote yet. The site address will be `https://<account>.github.io/<repo>/`.
2. **Visibility.** Pages on a free account needs a public repository. Public means the code is visible to everyone. A private repository needs a paid GitHub plan for Pages.
3. **Branch to deploy.** `phase-0-foundations` is the working branch, and `main` is not up to date with it. Deploy from `main` only, after the branch is merged. Merge is the owner's call.
4. **Custom domain.** Not in this plan. A later step adds a `CNAME` file to `apps/web/public/` and DNS records owned by the owner.
5. **Go-live moment.** Creating the repository, pushing and turning Pages on are public steps. They need the owner's explicit yes.

## Steps (after the decisions)

1. **Create the repository** under the owner's account, with the name from decision 1 and the visibility from decision 2. Add the remote locally. Push `main` only after the branch is merged (decision 3). Once the code is public, it cannot be fully taken back: copies may already exist.
2. **Add the deploy workflow** `.github/workflows/pages.yml`. Trigger: push to `main`, and manual run. Permissions: `contents: read`, `pages: write`, `id-token: write`. Jobs:
   - `build`: checkout, Node 22 (as in `ci.yml`), `npm ci`, `npm run build`, then upload `apps/web/dist` with `actions/upload-pages-artifact`.
   - `deploy`: needs `build`, environment `github-pages`, uses `actions/deploy-pages`.
   Action versions must be checked on the day: `upload-pages-artifact` had a v5.0.0 release in the search results, and `deploy-pages` v4 is listed as latest on the Marketplace. Sources: [upload-pages-artifact releases](https://github.com/actions/upload-pages-artifact/releases), [deploy-pages on the Marketplace](https://github.com/marketplace/actions/deploy-github-pages-site). Pin the versions checked on the day, not the ones here.
3. **Turn Pages on** in the repository settings: Source = "GitHub Actions". This is a settings change and needs the owner's yes.
4. **Small build changes (in the repo, reversible):**
   - Add an empty `apps/web/public/.nojekyll`, so Pages does not run Jekyll.
   - Copy `index.html` to `404.html` in the build, so an unknown address still opens the app. Pages has no single-page fallback. A Vite plugin or a one-line copy in the build script does this.
5. **Check the live site.** Add an end-to-end run against the deployed address (`PLAYWRIGHT_BASE_URL` in the Playwright config, or a separate job). It checks:
   - `?about` shows the public page, with no console errors.
   - The planner opens, and the service worker registers.
   - No request goes to any other host. Every request is to the site's own origin.
   - The built page passes the same axe check as the other tests.
6. **Record it.** A decision (what is hosted, where, which branch, rollback), a line in `docs/VALIDATION.md` for the live check, and the `CLAUDE.md` state.

## Risks and limits

- **Headers.** Pages cannot set HTTP headers. The CSP is a meta tag only. It cannot set `frame-ancestors` and cannot set HSTS. Pages sets HTTPS for the site itself.
- **Caching.** Pages caches files for a short time. The app updates through its service worker (`registerType: 'autoUpdate'`), so a visitor may see the old version for one reload.
- **Visits are logged by GitHub.** The site has no analytics of its own. GitHub keeps its own access logs for Pages, outside the app. The public page must not promise "nothing is logged anywhere". It can say "the app sends nothing and tracks nothing". This wording needs the owner's check.
- **Public code.** A public repository shows the source, the tests and the docs, including the decisions and the limits. Check that nothing private is in the history before pushing (the git identity is the project name, not a person).
- **Versions.** The Pages action versions above must be checked on the day, as the search results were not conclusive.

## Rollback

- Turn off Pages in the settings, or delete `pages.yml` and push. The site goes offline. The repository stays.
- A bad build: revert the commit on `main`. The workflow deploys again.

## Not in this plan

Custom domain, analytics (none planned), app stores, a separate landing site (decision 93 uses `?about`), translations (decision 88).
