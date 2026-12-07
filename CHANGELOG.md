# Changelog

## 0.1.0-alpha.6 (2026-12-06)

Synced to the E2B JavaScript SDK `e2b` 2.64.0 (was 2.61.0; see `UPSTREAM.md`). Upstream's changes
in 2.62.0 to 2.64.0 are in `CHANGELOG-E2B.md`; in short:

- `commands.run`: `shell` option (default `['/bin/bash', '-l', '-c']`); `retainOutput` option on
  `commands.run` and `commands.connect` (default `true`).
- `files.write` streams `AsyncIterable<Uint8Array>` and `ReadableStream` data instead of buffering
  it, and accepts `Uint8Array` (including `Buffer`) in `files.write`, `files.writeFiles` and
  `Volume.writeFile`. Breaking (upstream): stream data is refused with `useOctetStream: false`, in
  browsers that cannot stream request bodies and with envd older than 0.5.7; `gzip: true` with
  `useOctetStream: false` is rejected.
- `files.write` uploads go over HTTP/1.1 on their own connection pool, sized by the new variable
  `BOXFAB_ENVD_UPLOAD_CONNECTIONS` (default 50); an envd HTTP/2 session that runs out of memory is
  replaced instead of failing later requests.
- `pause({ strict })`; sandbox info `envdUnresponsiveAtPause`; resuming such a snapshot without
  `onResume: 'reboot'` throws the new `GuestUnresponsiveError`.
- `Template.list()` (a `TemplatePaginator` of `TemplateInfo`) and `Template.delete()`;
  `Sandbox.deleteSnapshot` shares its implementation and throws `TemplateError` on failure.
- Resizable templates: build with `maxCpuCount`, pick `cpuCount` per sandbox.
- The API client accepts an `Authorization` header (through `apiHeaders`) in place of an API key
  (upstream OAuth support; BoxFab uses API keys via `BOXFAB_API_KEY`).
- Template builds hash `copy()` files in 1 MB chunks (hashes unchanged).
- Dependencies as in `e2b` 2.64.0: `@connectrpc/connect` and `@connectrpc/connect-web` `^2.3.0`,
  `@e2b/dockerfile-utils` `^0.1.2`, `undici` `^8.12.3`; `glob` `^14.0.3` is now upstream's own.
- `@boxfab/code-interpreter`: regenerated from `@e2b/code-interpreter` 2.9.1 (stays at
  `0.1.0-alpha.2`, not released yet; see `UPSTREAM.md`). `@boxfab/desktop`: unchanged.

Verified live against `us-west.boxfab.dev`: `integration/live.test.mjs` (12/12) plus
`Template.list()`, `commands.run` (`shell`, `retainOutput: false`), `files.write` (`Uint8Array`,
streaming `AsyncIterable`, concurrent uploads), and `pause({ strict: true })` / resume. Not
live-tested here: `Template.delete()`, resizable template builds (`maxCpuCount` / `cpuCount`),
`onResume: 'reboot'`, and `Volume.writeFile`.

## 0.1.0-alpha.5 (2026-11-16)

- Dependency `glob` `^14.0.3` (was `^13.0.6`), with `minimatch` 11: fixes the moderate advisories
  GHSA-3g3m-2fjr-6pw4 (`glob`) and GHSA-g3hv-75wg-m249 (`minimatch`) that `npm audit` reports for
  0.1.0-alpha.4 and older. The same change upstream made in `e2b` 2.63.0; no code changes.

## 0.1.0-alpha.4 (2026-11-16)

- Default domain `us-west.boxfab.dev`: BoxFab's first region. `boxfab.io` (the previous default)
  does not serve the API, so 0.1.0-alpha.3 and older need `BOXFAB_DOMAIN=us-west.boxfab.dev`.
  `@boxfab/desktop` and `@boxfab/code-interpreter` follow in their own releases, after this one.
- Dashboard links point to `https://dashboard.us-west.boxfab.io`, docs links to
  `https://boxfab.io/docs`; the package homepage is `https://boxfab.io`.
- The `defaultBuildLogger` doc example in `src/template/logger.ts` imports from `boxfab`, not `e2b`.
- New package `@boxfab/code-interpreter` in `code-interpreter/` (Jupyter-style code execution),
  generated in the same sync run as `boxfab`; released separately with `code-interpreter-v*` tags
  through `publish-code-interpreter.yml`. CI job `code-interpreter`.
- New package `@boxfab/desktop` in `desktop/` (virtual Linux desktop for computer-use agents),
  generated in the same sync run as `boxfab`; released separately with `desktop-v*` tags through
  `publish-desktop.yml`. CI job `desktop`.

## 0.1.0-alpha.3 (2026-11-13)

- One `LICENSE` file: the MIT text with the upstream copyright line (FOUNDRYLABS, INC.) and
  ContextFab's; `LICENSE-E2B` is merged into it.
- README: "Under the hood" section (Firecracker, the E2B open-source infrastructure and SDK, and how
  to use the E2B SDKs and CLI with BoxFab, with the versions tested); the License section names
  the upstream SDK.
- No code changes from the previous release.

## 0.1.0-alpha.2 (2026-11-03)

- First release published by the GitHub Actions workflow (npm trusted publishing, with
  provenance). No code changes from 0.1.0-alpha.1.

## 0.1.0-alpha.1 (2026-11-03)

First BoxFab release, derived from the E2B JavaScript SDK `e2b` 2.61.0 (see `UPSTREAM.md`).

- Package `boxfab`; client class `BoxFab` (`E2B` kept as an alias, as is `E2BClientOpts`).
- Reads `BOXFAB_*` environment variables only (`BOXFAB_API_KEY`, `BOXFAB_DOMAIN`, ...); default
  domain `boxfab.io`.
- User-Agent `boxfab-js-sdk/<version>`; error messages and doc comments point to BoxFab.
