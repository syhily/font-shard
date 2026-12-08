# vite-font-shard

Split large fonts into browser-ready WOFF2 shards during Vite development and production builds.

`vite-font-shard` uses the async Node-API interface from [`font-shard`](../font-shard). It has no FFI layer, no
postinstall downloader, and no font-processing subprocess. Generated files are tracked as Vite/Rollup assets in
production instead of being left behind in a cache directory.

## Requirements

- Vite 8
- Node.js 22.12 or newer
- A platform supported by `font-shard`: macOS x64/arm64, Windows x64/arm64, or Linux x64/arm64 with glibc/musl

## Install

```sh
npm install --save-dev vite-font-shard
```

## Quick start

Declare each font with its source file and the CSS family name your application will use:

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { fontShard } from 'vite-font-shard'

export default defineConfig({
  plugins: [
    fontShard({
      fonts: [
        {
          src: './src/fonts/SourceHanSansSC-Regular.otf',
          family: 'Source Han Sans SC',
          weight: 400,
          display: 'swap',
        },
      ],
    }),
  ],
})
```

Use the generated default font stack anywhere without repeating the family name:

```css
body {
  font-family: var(--font-shard);
}
```

For one specific configured font, use its family-based variable:

```css
.editor {
  font-family: var(--font-shard-source-han-sans-sc);
}
```

The same variables work in inline styles and JavaScript:

```js
document.body.style.fontFamily = 'var(--font-shard)'
```

The plugin appends a `:root` rule to the automatically injected stylesheet. `--font-shard` contains every configured
family in array order followed by the fallback stack. Each `--font-shard-<family-slug>` contains one family followed by
the fallback stack. No JavaScript runtime import or automatic element styling is added.

During `vite build`, the plugin:

1. Reads and splits each configured font with `font-shard`.
2. Emits content-hashed WOFF2 files into the Vite bundle.
3. Emits a `styles.css` containing `@font-face`, `unicode-range`, and generated font-family variables.
4. Injects a stylesheet link into transformed HTML entries.

The default output resembles:

```text
dist/
├── assets/
│   └── fonts/
│       └── source-han-sans-sc-1a2b3c4d/
│           ├── 01d580015dc0249dbb305c17950408a3.woff2
│           ├── 1190d146d073a6f96c8d61b8c2942a74.woff2
│           └── styles.css
└── index.html
```

The directory suffix comes from the configured source path, not an absolute machine path. WOFF2 names come from their
contents. The generated CSS and shards stay together, so its relative URLs work with custom output directories and
deployment bases.

## Options

### `fontShard(options)`

| Option      | Type                 | Default      | Description                                                  |
| ----------- | -------------------- | ------------ | ------------------------------------------------------------ |
| `fonts`     | `FontShardFont[]`    | required     | Fonts to split. At least one is required.                    |
| `directory` | `string`             | `'fonts'`    | Output directory relative to Vite's `build.assetsDir`.       |
| `inject`    | `boolean`            | `true`       | Inject stylesheet links into HTML entries processed by Vite. |
| `fallback`  | `string \| string[]` | System stack | Families appended to every generated CSS variable.           |

The default fallback stack is `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`. Override it with
`fallback: ['ui-serif', 'serif']` or a preformatted string.

Each entry in `fonts` accepts:

| Property  | Type                    | Default                    | Description                                                                      |
| --------- | ----------------------- | -------------------------- | -------------------------------------------------------------------------------- |
| `src`     | `string`                | required                   | Font path, resolved from Vite's project root. TTF, OTF, and WOFF2 are supported. |
| `family`  | `string`                | required                   | The `font-family` value in generated CSS.                                        |
| `weight`  | `string \| number`      | Font metadata              | A weight such as `400` or a variable-font range such as `'100 900'`.             |
| `style`   | `string`                | Font metadata              | For example, `'normal'` or `'italic'`.                                           |
| `display` | `string`                | `'swap'` from `font-shard` | The CSS `font-display` value.                                                    |
| `split`   | `FontShardSplitOptions` | Native defaults            | Advanced chunking options described below.                                       |

### Advanced splitting

The `split` object exposes the native chunking controls without exposing CSS file naming or low-level addon calls:

```ts
fontShard({
  fonts: [
    {
      src: './src/fonts/NotoSansCJKsc-Regular.otf',
      family: 'Noto Sans CJK SC',
      weight: '100 900',
      split: {
        chunkSize: 70 * 1024,
        languageAreas: true,
        subsetRemainChars: true,
        autoSubset: true,
        fontFeature: true,
        reduceMins: false,
      },
    },
  ],
})
```

See the [`font-shard` README](../font-shard#options) for the meaning of these options. File naming and generated-time
comments are controlled by the plugin so output stays deterministic.

## Development server and HMR

Vite's production output hooks do not run in development. The plugin therefore keeps the generated files in memory and
serves them through a `/@font-shard/` middleware. Stylesheet links work with a configured Vite `base`.

Configured font files are added to the watcher. A font change invalidates the generated files and triggers a full page
reload; the next request performs a fresh split. Failed splits reject the build or produce a development-server error
with the original native error as its cause.

## HTML injection and `base`

Production stylesheet links include Vite's `base`, including subdirectory and absolute-URL bases. If an integration owns
its HTML pipeline and does not run Vite's `transformIndexHtml` hook, set `inject: false` and link the emitted
`styles.css` from that integration. All font and CSS assets are still emitted into the bundle.

The plugin does not write generated files into `publicDir`, intercept every `.ttf`/`.otf` import, install ambient module
declarations, or require `?shard` imports. Only explicitly configured fonts are processed.

## Package development

From the monorepo root:

```sh
pnpm --filter font-shard build
pnpm --filter vite-font-shard test
pnpm --filter vite-font-shard build
pnpm --filter vite-font-shard pack:check
```

The tests run a real Vite production build and start a real development server, checking both generated files and HTTP
responses.

External dependency ranges come from the workspace pnpm catalog. `vite-font-shard` and `font-shard` use lockstep
versions: a release tag is accepted only when both package manifests and the Cargo manifest have the same version. CI
publishes `font-shard` before this plugin with the same npm dist-tag. The published plugin manifest replaces
`font-shard: workspace:*` with that exact shared version.

## License and credits

[Apache-2.0](./LICENSE). The underlying splitter originated from
[KonghaYao/cn-font-split](https://github.com/KonghaYao/cn-font-split); see [CREDIT](./CREDIT).
