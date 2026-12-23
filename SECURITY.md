# Security

This is a static site with no backend, accounts or analytics. A party is stored only in
the browser that created it (`localStorage`) and in any backup file the host chooses to save.

## Reporting a problem

Please report a vulnerability privately through
[GitHub's private vulnerability reporting](../../security/advisories/new) rather than in a
public issue.

## How the site protects itself

- It runs under a strict Content-Security-Policy (see `scripts/csp.mjs`): scripts, styles,
  fonts and images come only from the site itself, with no inline scripts, inline styles or
  `eval`. Tests in `test/site-csp.test.js` fail the build if markup would break that policy.
- Nothing is loaded from third parties. Fonts are self-hosted under `site/fonts/`.
- Every piece of text a host types is escaped before it is rendered.
- Saved parties and backup files are treated as untrusted: `normalizeParty` in
  `site/js/storage.js` rebuilds them from known fields only, checks every id, drops
  references that point nowhere and enforces size limits.
- CI runs lint, tests, a secret scan (gitleaks), dependency review and CodeQL. Every
  GitHub Action is pinned to a commit SHA and every npm dependency to an exact version.
