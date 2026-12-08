# font-shard

**Shard fonts. Ship only what renders.**

`font-shard` splits large fonts into browser-ready WOFF2 files and generates a CSS stylesheet with matching `@font-face`
and `unicode-range` rules. Browsers can then download only the shards needed by the text on a page instead of the entire
font. It is designed for CJK fonts and also works with other large Unicode fonts.

The core is written in Rust and exposed to Node.js through Node-API. Subsetting and WOFF2 compression run outside the
JavaScript thread; the JavaScript API returns a promise.

## Features

- Splits TTF, OTF, and WOFF2 input into content-hashed WOFF2 shards.
- Generates `result.css` with `unicode-range`, font metadata, and relative shard URLs.
- Uses language areas, font features, and size-aware automatic chunking.
- Preserves OpenType shaping relationships when assigning glyphs to shards.
- Supports custom file names and CSS metadata.
- Includes TypeScript declarations.

## Requirements

- Node.js 22 or newer.
- A supported prebuilt platform: macOS x64/arm64, Windows x64/arm64, or Linux x64/arm64 with glibc/musl.

The npm package is ESM-only. Your package manager installs only the small runtime package matching your operating
system, CPU, and libc. No `node-gyp`, Python, Rust, install-time binary download, or compiler is needed. For an
unsupported platform, clone the repository and [build from source](#build-from-source).

## Install

```sh
npm install font-shard
```

Or with pnpm:

```sh
pnpm add font-shard
```

## Quick start

```js
import { fontSplit } from 'font-shard'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const input = await readFile('SourceHanSansSC-Regular.otf')
const outputDir = 'public/fonts'

const { files, warnings } = await fontSplit(input, {
  css: {
    fontFamily: 'Source Han Sans SC',
    fontDisplay: 'swap',
  },
  renameOutputFont: '[hash:8].[ext]',
})

await mkdir(outputDir, { recursive: true })
await Promise.all(files.map((file) => writeFile(join(outputDir, file.name), file.data)))

for (const warning of warnings) {
  console.warn(warning)
}

console.log(`Wrote ${files.length} files to ${outputDir}`)
```

This writes multiple `.woff2` files and `result.css`. Deploy all of them to the same public directory, then load the
stylesheet:

```html
<link rel="stylesheet" href="/fonts/result.css" />
```

Use the configured family normally:

```css
body {
  font-family: 'Source Han Sans SC', sans-serif;
}
```

The stylesheet refers to shards with relative URLs such as `./1a2b3c4d.woff2`. Keep `result.css` and the WOFF2 files
together unless you rewrite those URLs.

## API

### `fontSplit(input, options?)`

Splits a font asynchronously.

```ts
function fontSplit(input: Buffer, options?: FontSplitOptions | null): Promise<FontSplitResult>
```

- `input`: the complete TTF, OTF, or WOFF2 file as a Node.js `Buffer`.
- `options`: optional chunking, naming, and CSS settings described below.
- Returns a promise for `{ files, warnings }`.
  - `files`: an array of `{ name, data }`; `data` is a `Buffer` containing either WOFF2 or CSS.
  - `warnings`: non-fatal font-table or processing warnings. Invalid input and other fatal failures reject the promise.

The result is held in memory. For a large font, write the returned files promptly and avoid retaining unnecessary copies
of the input and output buffers.

### `fontSplitAlgorithmVersion()`

```ts
function fontSplitAlgorithmVersion(): string
```

Returns a fingerprint of the splitting algorithm and its bundled CJK tables. Use it as part of a cache key when
persisting generated shards. It is not the npm package version.

## Options

### Font splitting

| Option              | Type           | Default          | Description                                                                            |
| ------------------- | -------------- | ---------------- | -------------------------------------------------------------------------------------- |
| `chunkSize`         | `number`       | `71680`          | Target pre-subset size in bytes. Must be positive; actual compressed shard sizes vary. |
| `languageAreas`     | `boolean`      | `true`           | Create subsets for known Unicode language areas.                                       |
| `subsetRemainChars` | `boolean`      | `true`           | Emit a subset for characters not covered by language areas.                            |
| `autoSubset`        | `boolean`      | `true`           | Automatically divide large subsets using byte and request costs.                       |
| `fontFeature`       | `boolean`      | `true`           | Create subsets for OpenType feature-related glyphs.                                    |
| `reduceMins`        | `boolean`      | `false`          | Combine very small subsets into groups of up to 100 characters.                        |
| `renameOutputFont`  | `string`       | `'[hash].[ext]'` | Output WOFF2 name template; see below.                                                 |
| `css`               | `FontSplitCss` | `{}`             | Stylesheet settings; see below.                                                        |

File name templates support these tags:

| Tag                     | Meaning                                                    |
| ----------------------- | ---------------------------------------------------------- |
| `[hash]` or `[md5]`     | Full MD5 hash of the compressed shard.                     |
| `[hash:8]` or `[md5:8]` | Hash truncated to the requested length; `8` is an example. |
| `[index]`               | Zero-based shard index.                                    |
| `[ext]`                 | Output extension, `woff2`.                                 |

For most deployments, content hashes are preferable to indexes because unchanged shards keep stable cache URLs.

### CSS

Pass these properties under `options.css`:

| Property           | Type       | Default         | Description                                                             |
| ------------------ | ---------- | --------------- | ----------------------------------------------------------------------- |
| `fontFamily`       | `string`   | Font name table | The `font-family` value used in every `@font-face`.                     |
| `fontWeight`       | `string`   | Font metadata   | A weight such as `'400'`, or a variable-font range such as `'100 900'`. |
| `fontStyle`        | `string`   | Font metadata   | For example, `'normal'` or `'italic'`.                                  |
| `fontDisplay`      | `string`   | `'swap'`        | The CSS `font-display` value.                                           |
| `localFamily`      | `string[]` | Font family     | Names emitted as CSS `local()` sources before the WOFF2 URL.            |
| `commentBase`      | `boolean`  | `true`          | Include the generator and creation-time comment.                        |
| `commentNameTable` | `boolean`  | `true`          | Include font name-table metadata in the CSS comment.                    |
| `commentUnicodes`  | `boolean`  | `false`         | Add a character comment above each `@font-face`.                        |
| `compress`         | `boolean`  | `true`          | Minify generated `@font-face` blocks.                                   |
| `fileName`         | `string`   | `'result.css'`  | Name of the generated CSS output file.                                  |

Example with more explicit output settings:

```js
const result = await fontSplit(input, {
  chunkSize: 70 * 1024,
  renameOutputFont: 'noto-sans-[hash:12].[ext]',
  css: {
    fontFamily: 'Noto Sans CJK SC',
    fontWeight: '400',
    fontStyle: 'normal',
    fontDisplay: 'swap',
    fileName: 'noto-sans.css',
    commentBase: false,
    commentNameTable: false,
    compress: true,
  },
})
```

## Build from source

Building the native addon requires a stable Rust toolchain, a C/C++ compiler, Node.js, and pnpm.

```sh
git clone https://github.com/syhily/font-shard.git
cd font-shard
pnpm install
pnpm --filter font-shard build
```

The host-platform addon and JavaScript loader are written to `packages/font-shard/dist/`. You can then import that
directory's `binding.js` directly or create a local npm tarball with `pnpm --filter font-shard pack`.

Useful development commands:

```sh
pnpm --filter font-shard test       # Rust tests and TypeScript unit tests
pnpm --filter font-shard lint       # rustfmt, Clippy, and TypeScript checks
pnpm --filter font-shard pack:check # inspect the npm tarball without publishing
```

See [BENCHMARK.md](./BENCHMARK.md) for performance measurements and reproduction instructions.

## Release versioning

The `packages/font-shard/package.json` manifest is the single version source. Git tags trigger releases; CI never
rewrites or commits version changes. `vite-font-shard` and the Cargo package must use exactly the same version. Cargo
needs it because the version is embedded in generated CSS and native build metadata.

Before publishing, CI verifies all of the following:

- `font-shard/package.json` contains a valid semantic version.
- `vite-font-shard/package.json` and `Cargo.toml` have exactly the same version.
- A release tag is exactly `v<font-shard version>`, such as `v1.1.0` for version `1.1.0`.
- Stable versions publish to the npm `latest` dist-tag; prereleases such as `1.1.0-next.1` publish to `next`.

Run the same source check locally with:

```sh
pnpm release:check
```

To check a planned release tag before pushing it:

```sh
RELEASE_TAG=v1.1.0 pnpm release:check
```

For a release, update the two package manifests and Cargo manifest in one commit, push `main`, create the matching `v*`
tag, and push that tag. A mismatch fails before the native build matrix or any npm publish step. CI publishes the
platform runtimes and `font-shard` first, then publishes `vite-font-shard` with the same version and dist-tag. The
plugin's `workspace:*` dependency becomes an exact dependency on that same `font-shard` version in its published
manifest. Platform package versions and the native package's `optionalDependencies` are generated only inside the
release runner.

npm authentication uses Trusted Publishing through GitHub Actions OIDC. The publish job has `id-token: write` and does
not use a long-lived npm token; the trusted publisher configured on npm must reference this repository's `CI.yml`.

## Origin and credits

`font-shard` originated from [KonghaYao/cn-font-split](https://github.com/KonghaYao/cn-font-split), created by
KonghaYao. The initial port used upstream revision `1650af13`, removed protobuf, and adapted the pipeline into a
Rust/Node-API addon. It was subsequently developed inside Kobato before being extracted as this standalone project.

The original Apache-2.0 license is preserved. See [CREDIT](./CREDIT) and [LICENSE](./LICENSE).

## License

[Apache-2.0](./LICENSE)
