# vite-font-shard — Vite plugin conventions & API research

Date: 2026-12-08. Scope: research only; no code changed. Every factual claim cites a primary source (official
Vite/Rolldown/Rollup docs or source, npm registry mirrors, or the upstream vite-plugin-font repository).

---

## 1. Current Vite landscape and version/peer-dependency conventions

- Current Vite line is **Vite 8**, powered by **Rolldown** (Rust) as the default bundler for both dev and build; latest
  release is **8.4.1** (2026-12-01). Sources: <https://www.npmjs.com/package/vite>,
  <https://github.com/vitejs/vite/releases>
- Vite 8 requires **Node `^20.19.0 || >=22.12.0`** and depends on `rolldown ~1.2.12`. Source:
  <https://unpkg.com/vite@8/package.json>
- Official plugin convention for peer deps (from `@vitejs/plugin-react@6.3.1`):
  `"peerDependencies": { "vite": "^8.0.0" }`, plus `"engines": { "node": "^20.19.0 || >=22.12.0" }`, `"type": "module"`,
  `exports` map, build with `tsdown`, tests with `vitest run`. Source:
  <https://unpkg.com/@vitejs/plugin-react/package.json>
- Naming/discovery conventions (Vite docs): Vite-only plugins use the `vite-plugin-` prefix and the `vite-plugin`
  package.json keyword; framework-agnostic Rolldown plugins use `rolldown-plugin-` and both keywords. Plugins are
  factory functions returning a plugin object; falsy plugins are ignored; plugin arrays may nest presets. Source:
  <https://vite.dev/guide/api-plugin>
- Rollup's authored conventions still apply and are worth following: clear prefixed name, keyword, async hooks wherever
  possible (never `fs.readFileSync` in hooks), virtual module ids prefixed with `\0`. Source:
  <https://rollupjs.org/plugin-development/#conventions>
- **Recommendation for vite-font-shard:** `peerDependencies: { "vite": "^8.0.0" }`, `engines: { "node": ">=22.0.0" }`
  (matches the font-shard binding's own engines), `type: module`, keywords `vite-plugin`, `font-subset`, `woff2`, `cjk`.
  Detect Rolldown-powered Vite at runtime via `this.meta.rolldownVersion` (only present on Vite 8+) if any
  Rolldown-specific path is needed. Source: <https://vite.dev/guide/api-plugin#plugin-context-meta>

## 2. Plugin hooks and ordering for build-time font splitting

Relevant Vite-specific hooks (all documented at <https://vite.dev/guide/api-plugin>):

- `config` (async, sequential) — return a partial config; do not mutate unless merging is impossible. User plugins are
  already resolved when this runs (you cannot inject plugins here).
- `configResolved` (async, parallel) — store the `ResolvedConfig`; gives `command` (`serve` / `build`), `config.base`,
  `config.cacheDir`, `config.build.assetsDir`, `config.publicDir`.
- `configureServer` — add dev middlewares; runs only in dev, so guard other hooks for its absence.
- `transformIndexHtml` — inject tags into HTML entries; context exposes the `ViteDevServer` in dev and the output
  `bundle` at build. Not called when a framework owns entry HTML (e.g. SvelteKit).
- `handleHotUpdate` — custom HMR; return `[]` plus `server.ws.send({ type: 'full-reload' })` to force a reload.
- `closeServer({ reason })` / `closePreviewServer` — dispose resources on server close/restart.
- Plugin ordering: `enforce: 'pre' | 'post'` positions the plugin among core plugins; hooks can additionally declare
  per-hook `order`/`filter`. Hook `filter` (`{ id: ... }` on resolveId/load/transform) is supported by Vite ≥ 6.3 /
  Rolldown and avoids JS↔Rust round-trips; keep an in-handler re-check for compatibility. Sources:
  <https://vite.dev/guide/api-plugin#plugin-ordering>,
  <https://vite.dev/guide/api-plugin#filtering-include-exclude-pattern>,
  <https://rollupjs.org/plugin-development/#build-hooks>

Build-vs-dev constraints that shape the whole design:

- **Output generation hooks (`generateBundle`, `writeBundle`, …) do not run in dev**; `moduleParsed` is not called in
  dev either. Anything emitted with `this.emitFile` exists only at build time. Source:
  <https://vite.dev/guide/api-plugin#rolldown-hooks>
- `resolveId`/`load`/`transform` run in both dev and build, so a font transform hook works in both modes, but the _asset
  files_ it references need a dev story (middleware or fs-served paths).

## 3. `this.emitFile`, stable file names, and `assetFileNames`

`this.emitFile({ type: 'asset', name?, fileName?, source?, originalFileName?, needsCodeReference? })` returns a
`referenceId`:

- With **`fileName`**: used verbatim, conflict = hard error, and the asset is never deduplicated. With **`name`**:
  substituted into `output.assetFileNames` (`[name]` placeholder), so the user's pattern and `[hash]` apply;
  equal-content assets may be deduplicated even across names. Source:
  <https://rollupjs.org/plugin-development/#this-emitfile>
- Asset file names are available from `renderStart` onward (or immediately after a later emit) via
  `this.getFileName(referenceId)`. Chunk names with hashes are only placeholders before `generateBundle`. Source:
  <https://rollupjs.org/plugin-development/#this-emitfile>
- Set **`originalFileName`** when the asset corresponds to a real file: Rollup then watches it in watch mode (no
  separate `addWatchFile` needed) and passes the link through to other plugins. Source:
  <https://rollupjs.org/plugin-development/#this-addwatchfile>
- `needsCodeReference: true` emits the asset only if code actually references it (respects tree-shaking) — useful if
  shard CSS is imported conditionally. Source: <https://rollupjs.org/plugin-development/#this-emitfile>
- Rollup default `assetFileNames` is `assets/[name]-[hash][extname]`; placeholders `[name]`, `[hash]`/`[hash:10]`,
  `[ext]`, `[extname]`, `/` for subdirs. Source: <https://rollupjs.org/configuration-options/#output-assetfilenames>
- Rolldown supports the same placeholders (`[ext]` and `[extname]` both work). Source:
  <https://rolldown.rs/reference/OutputOptions.assetFileNames>
- **Vite overrides the default** (non-lib builds) to nest under `build.assetsDir`:
  `path.posix.join(options.assetsDir, '[name]-[hash].[ext]')` — i.e. default output is `assets/<name>-<hash>.<ext>`;
  users can override via `build.rolldownOptions.output.assetFileNames` (`build.rollupOptions` is a deprecated alias in
  Vite 8). Sources: <https://raw.githubusercontent.com/vitejs/vite/main/packages/vite/src/node/build.ts>,
  <https://vite.dev/config/build-options#build-assetsdir>, <https://vite.dev/config/build-options#build-rollupoptions>

**Recommendation:** emit font shards with `name` (not `fileName`) so `[hash]` and the user's
`assetFileNames`/`assetsDir` apply — content-hashed names give the long-cache stable-URL behavior font sharding wants.
Use `fileName` only if a shard must keep an exact stable path (e.g. externally referenced); document that explicit
`fileName` skips hashing and conflicts hard-error. Never write assets to disk yourself in `generateBundle` — "always use
`this.emitFile`" (<https://rollupjs.org/plugin-development/#generatebundle>).

## 4. CSS emission / injection choices

Three viable strategies:

1. **Virtual CSS module through the Vite pipeline (recommended).** `load()` a `\0`-prefixed or query-suffixed virtual
   CSS module whose content is the generated `@font-face` CSS, with shard URLs written as
   `url(__VITE_ASSET__<referenceId>__)`. Vite replaces these tokens with final URLs (hash + `base` handled). For JS,
   `import.meta.ROLLDOWN_FILE_URL_<referenceId>` is the equivalent. Source:
   <https://vite.dev/guide/api-plugin#referencing-emitted-assets> Caveat: token substitution applies to CSS processed by
   Vite's CSS pipeline (module CSS), not to raw assets emitted via `emitFile({ type: 'asset', source: css })` — verify
   the exact pipeline stage in implementation (see §9).
2. **JS wrapper module that imports the CSS** (`import './x.css'` + `export const css = {...}`) — the vite-plugin-font
   pattern. Gives tree-shakeable font metadata exports and lets Vite's CSS code splitting decide where the CSS lands.
3. **`transformIndexHtml` injection** of a `<link rel="stylesheet">` — simple for "global" fonts but bypasses
   bundling/tree-shaking, is skipped by framework-owned HTML pipelines, and needs manual `base` handling in dev vs
   build. Source: <https://vite.dev/guide/api-plugin#transformindexhtml>

**Recommendation:** strategy 1+2 combined — the font import resolves to a small JS module that imports a virtual CSS
module (pipeline-managed URLs) and re-exports typed metadata (`family`, `weight`, `style`, shard count). No
`transformIndexHtml`, no globals.

## 5. Dev server: middleware, HMR, full reload

- Output hooks don't run in dev (§2), so shards must be materialized in a **cache directory** and served. Register
  middleware via `configureServer(server)`; return a function to run _after_ internal middlewares instead. Source:
  <https://vite.dev/guide/api-plugin#configureserver>
- **Base caveat (from Vite source):** middlewares registered synchronously in `configureServer` run _before_ Vite's
  `baseMiddleware`, which is what strips `config.base` from `req.url` ("this ensures that other middleware does not need
  to consider base being prepended or not"). A font middleware must therefore strip `config.base` itself or register
  URLs base-aware. Sources: <https://raw.githubusercontent.com/vitejs/vite/main/packages/vite/src/node/server/index.ts>
  (configureServer hooks at ~L1112–1121 run before `middlewares.use(baseMiddleware(...))` at ~L1139),
  <https://raw.githubusercontent.com/vitejs/vite/main/packages/vite/src/node/server/middlewares/base.ts>
- HMR: watch the source font and scan inputs; in `handleHotUpdate` either return narrowed modules or invalidate +
  `server.ws.send({ type: 'full-reload' })` and return `[]` (font changes are rare and full-reload is the honest
  semantic). Custom events via `server.ws.send('vite-font-shard:update', …)`
  - `import.meta.hot.on(...)` are available if finer updates are ever wanted; prefix event names. Source:
    <https://vite.dev/guide/api-plugin#handlehotupdate>
- Watch extra files with `this.addWatchFile(id)` from the hook that depends on them; in watch mode a module's
  `transform` result is cached unless its own code or an `addWatchFile`'d file changed. Source:
  <https://rollupjs.org/plugin-development/#this-addwatchfile>
- Cleanup: `closeServer` (dev), `closeBundle` (build) — note Rollup requires JS-API users to call `bundle.close()` for
  `closeBundle` to fire (Vite's CLI does); use `this.meta.watchMode` to retain caches across rebuilds. Sources:
  <https://vite.dev/guide/api-plugin#closeserver>, <https://rollupjs.org/plugin-development/#closebundle>

## 6. base / publicDir / assetsDir / assetFileNames interplay

- `base` (default `/`): emitted-asset URLs generated by Vite (via `import.meta.ROLLDOWN_FILE_URL_…` / `__VITE_ASSET__…`)
  already account for `base`; never prepend `config.base` manually to pipeline URLs. Full-URL bases have their domain
  ignored in dev. Sources: <https://vite.dev/config/shared-options#base>,
  <https://vite.dev/guide/api-plugin#referencing-emitted-assets>
- `publicDir` (default `public`, `false` to disable): copied verbatim to `outDir`, served at `/` in dev, never
  transformed — the wrong place for generated shards; treat fonts found there as opaque inputs (you may read them as
  input, but do not write output there). Source: <https://vite.dev/config/shared-options#publicdir>
- `build.assetsDir` (default `assets`): all emitted assets nest here via the default `assetFileNames` (§3); respect user
  overrides of both. Source: <https://vite.dev/config/build-options#build-assetsdir>
- `cacheDir` (default `node_modules/.vite`): the conventional place for a plugin's dev/build cache subdirectory; respect
  `--force` semantics by keying cache entries on content hash + options hash + algorithm version. Source:
  <https://vite.dev/config/shared-options#cachedir>

## 7. Reference analysis: vite-plugin-font (npm + upstream source)

Package: `vite-plugin-font@8.0.0` (npm latest), part of the cn-font-split monorepo (`packages/vite`). Sources:
<https://unpkg.com/vite-plugin-font/package.json>, <https://www.npmjs.com/package/vite-plugin-font>,
<https://github.com/KonghaYao/cn-font-split/blob/release/packages/vite/README_zh.md>

Public interface:

- Default export is an **unplugin** factory: `Font.vite()`, `Font.webpack()`, `Font.rspack()` for
  Vite/Nuxt/Next/Webpack/Rsbuild. Options: `include` (default `[/\.otf/, /\.ttf/]`), `exclude` (default
  `[/\/node_modules\//]`), `scanFiles` (globs or `{ key: globs }` maps), `cacheDir`, `emptyCacheDir`, `whiteList`, plus
  passthrough cn-font-split `FontSplitProps`. Source:
  <https://raw.githubusercontent.com/KonghaYao/cn-font-split/release/packages/vite/src/unplugin.ts>
- Usage: `import { css, fontFamilyFallback } from './font.ttf'` (optionally `?subsets&key=name`); the `load` hook
  returns generated JS exporting reporter data and importing `result.css` + `metrics.css` from the cache dir. Typing via
  global ambient declarations in `src/font.d.ts` (`declare module '*.ttf'`), opt-in through tsconfig `types`. Sources:
  <https://www.npmjs.com/package/vite-plugin-font?activeTab=readme>,
  <https://raw.githubusercontent.com/KonghaYao/cn-font-split/release/packages/vite/src/font.d.ts>,
  <https://raw.githubusercontent.com/KonghaYao/cn-font-split/release/packages/vite/src/subset/index.ts>

FFI/architecture:

- Splitting runs through `fontSplit()` from **cn-font-split** (Rust core; npm package ships WASM/napi builds) — an async
  prebuild per font file into a cache dir, checked by file-existence (`result.css`, `metrics.css`, `reporter.bin`, …).
  `handleHotUpdate` re-attaches generated modules to changed source files matched against `scanFiles` glob areas.
  Sources: <https://raw.githubusercontent.com/KonghaYao/cn-font-split/release/packages/vite/src/subset/index.ts>,
  <https://raw.githubusercontent.com/KonghaYao/cn-font-split/release/packages/vite/src/subset/SubsetBundlePlugin.ts>

Concrete usability tradeoffs observed (do not copy):

1. **No `this.emitFile` anywhere** — shards live only in `node_modules/.cache/.font` and reach the build via CSS `url()`
   to fs paths. Assets are not bundle-tracked, don't participate in `assetFileNames`/`viteMetadata`, and dev serving
   depends on Vite's fs middleware reaching the cache dir.
2. **Random cache-busting query** (`metrics.css?t=${Math.random()}`) in generated imports defeats dev-server module
   caching on every reload. Source: `createSourceCode()` in
   <https://raw.githubusercontent.com/KonghaYao/cn-font-split/release/packages/vite/src/subset/index.ts>
3. **Cache invalidation by file existence only** — the full-optimization cache path is
   `cacheDir/<basename-with-underscores>`; options or engine-version changes don't invalidate it, hence the manual
   `emptyCacheDir` escape hatch.
4. **Global ambient module declarations** for `*.ttf` pollute the user's type space project-wide and require a manual
   tsconfig `types` entry; there is a typo'd pattern (`'*.otf*?subsets'`). Source:
   <https://raw.githubusercontent.com/KonghaYao/cn-font-split/release/packages/vite/src/font.d.ts>
5. **unplugin lowest-common-denominator** — the factory must serve webpack/rspack too, so nothing Vite-specific
   (emitFile, middleware, `__VITE_ASSET__`, `handleHotUpdate` full-reload) is used where it would help; and there is
   **no `peerDependencies` on `vite`** at all in `vite-plugin-font@8.0.0`, so npm/pnpm can't surface version mismatches.
   Source: <https://unpkg.com/vite-plugin-font/package.json>
6. **Blocking `load` hook**: the full split runs inline in `load` before any CSS exists; first request to a font stalls
   the dev server with only a console log as feedback.

## 8. Recommended interface for vite-font-shard

Backed by the existing async
`fontSplit(input: Buffer, options?) → Promise<{ files: { name, data: Buffer }[], warnings: string[] }>` Node-API binding
(see `src/binding.rs` in this repo — already async via napi `AsyncTask`, already returns in-memory files, so no temp-dir
I/O is needed in the plugin hot path).

Design (Vite-8-only, no unplugin):

```ts
// vite.config.ts
import { fontShard } from 'vite-font-shard'
export default defineConfig({
  plugins: [fontShard({ include: [/\.(ttf|otf)$/], subset: 'auto', css: { fontDisplay: 'swap' } })],
})

// app code — opt-in per font, no global declarations needed
import shanghai from './assets/Shanghai.ttf?shard' // returns CSS URL string
// or, for metadata:
import { css, family } from './assets/Shanghai.ttf?shard'
```

- **`?shard` query, not bare `.ttf` interception.** Bare-extension hooks (vite-plugin-font's choice) fight Vite's
  built-in static-asset handling and need global `declare module '*.ttf'` types. A query suffix keeps default behavior
  intact, types the opt-in narrowly (`declare module '*?shard'`), and composes with `assetsInclude`.
- **Build path:** `transform`/`load` with `filter: { id: /\?shard$/ }` → read file → content-hash+options-hash cache
  lookup under `config.cacheDir` → `await fontSplit(buf, …)` →
  `this.emitFile({ type: 'asset', name: '<font>.<i>.woff2', source })` per shard (§3: `name`, not `fileName`) → emit the
  generated `@font-face` CSS as a virtual CSS module whose `url()`s are `__VITE_ASSET__<ref>__` tokens (§4.1) → return a
  tiny JS wrapper exporting `{ css, family, weight, style }`. Warnings from the binding → `this.warn`.
- **Dev path:** same `load` runs, but since output hooks don't exist in dev, write the (cached) shards to
  `config.cacheDir/vite-font-shard/<hash>/` and serve them through a `configureServer` middleware that strips
  `config.base` itself (§5). URLs in dev CSS point at the middleware route; build CSS uses emitted-asset tokens. Same
  virtual-module surface in both modes.
- **HMR:** `this.addWatchFile(fontPath)`; `handleHotUpdate` on the font or scan inputs → invalidate the wrapper module +
  `full-reload` (fonts change rarely; correctness over cleverness).
- **Options (small):** `include`, `exclude`, `subset` (`'auto' | string[] | false`), `css` (passthrough of the binding's
  `FontSplitCss`), `cacheDir` (default `config.cacheDir + '/vite-font-shard'`), `algorithmVersion` folded into the cache
  key automatically from `fontSplitAlgorithmVersion()`.
- **Package:** `type: module`, `exports` with `types` first, `peerDependencies.vite: "^8.0.0"`,
  `engines.node: ">=22.0.0"`, build with `tsdown` + `vitest run` (official-plugin conventions, §1), dependency on
  `font-shard` (the binding package in this repo).

## 9. Unresolved / to-verify API facts

1. **`__VITE_ASSET__` substitution scope.** Vite's plugin docs state the token works "in CSS or HTML"
   (<https://vite.dev/guide/api-plugin#referencing-emitted-assets>) but don't spell out whether it is resolved inside
   CSS _emitted as an asset_ via `emitFile(source)` or only in CSS that flows through the module pipeline. The
   recommended design assumes the latter (virtual CSS module) — confirm with a spike before committing to emitted-CSS
   assets.
2. **Rolldown parity details.** Docs promise Rollup-compatible `emitFile`/`assetFileNames`, and Rolldown documents the
   same placeholders (<https://rolldown.rs/reference/OutputOptions.assetFileNames>), but edge behavior (asset dedup by
   content, `needsCodeReference` with tree-shaken CSS references) is documented for Rollup, not yet verified against
   Rolldown's implementation.
3. **`build.emitAssets` stability.** Non-client builds skip asset emission by default; the `build.emitAssets` flag
   exists but is tied to the Environment API's stabilization (<https://vite.dev/config/build-options#build-emitassets>).
   If vite-font-shard is ever used in SSR builds, re-check this.
4. **Dev middleware + `server.fs.allow`.** Serving shards from `config.cacheDir` is inside the project root in the
   default case and needs nothing extra, but a custom `cacheDir` outside the root may hit `server.fs` restrictions for
   non-middleware paths — only relevant if the middleware approach is dropped in favor of `/@fs/` URLs.
5. **Vite 9 timeline.** `future` flags are accumulating (<https://vite.dev/config/shared-options#future>); peer range
   `^8.0.0` will need a `|| ^9.0.0` bump after verifying hook compatibility on the next major.
