# font-shard

**Shard fonts. Ship only what renders.**

A pnpm monorepo for high-performance font subsetting and build-tool integration.

## Packages

- [`font-shard`](./packages/font-shard): the Rust/Node-API font splitter. It turns TTF, OTF, and WOFF2 input into
  content-addressed WOFF2 shards and a stylesheet with `unicode-range` rules.
- [`vite-font-shard`](./packages/vite-font-shard): the Vite integration. It splits configured fonts during development
  and production builds, emits the shards and CSS, and connects them to the application.

## Development

Requires Node.js 22 or newer, pnpm, stable Rust, and a C/C++ compiler.

```sh
pnpm install
pnpm test
pnpm lint
pnpm build
```

Work on one package with pnpm filters:

```sh
pnpm --filter font-shard test
pnpm --filter vite-font-shard test
```

See each package README for its public interface and package-specific development commands. External dependency ranges
are centralized in the default [pnpm catalog](./pnpm-workspace.yaml). The plugin uses `workspace:*` for its internal
`font-shard` dependency, which pnpm converts to an exact version when packing or publishing.

`font-shard` and `vite-font-shard` are released in lockstep. Their package versions and the Cargo package version must
match the release tag; CI publishes both packages with the same version and npm dist-tag.

## Origin and credits

The native splitter originated from [KonghaYao/cn-font-split](https://github.com/KonghaYao/cn-font-split). See
[CREDIT](./CREDIT) and [LICENSE](./LICENSE).
