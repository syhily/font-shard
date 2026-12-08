export type NpmDistTag = 'latest' | 'next'

export interface ReleaseVersion {
  version: string
  releaseTag: string | null
  npmTag: NpmDistTag
}

const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

export function resolveReleaseVersion(
  packageVersion: string,
  cargoVersion: string,
  releaseTag = '',
  viteVersion = packageVersion,
): ReleaseVersion {
  if (!SEMVER.test(packageVersion)) {
    throw new Error(`package.json version is not valid semver: ${packageVersion}`)
  }
  if (cargoVersion !== packageVersion) {
    throw new Error(`Cargo.toml version ${cargoVersion} does not match package.json version ${packageVersion}`)
  }
  if (viteVersion !== packageVersion) {
    throw new Error(`vite-font-shard version ${viteVersion} does not match font-shard version ${packageVersion}`)
  }
  if (releaseTag !== '') {
    const expectedTag = `v${packageVersion}`
    if (releaseTag !== expectedTag) {
      throw new Error(`release tag ${releaseTag} does not match package.json version; expected ${expectedTag}`)
    }
  }
  return {
    version: packageVersion,
    releaseTag: releaseTag === '' ? null : releaseTag,
    npmTag: packageVersion.includes('-') ? 'next' : 'latest',
  }
}
