import { describe, expect, it } from 'vitest'

import { resolveReleaseVersion } from '#scripts/release-version'

describe('release version resolution', () => {
  it('uses the package version for a matching stable tag and npm latest', () => {
    expect(resolveReleaseVersion('1.2.3', '1.2.3', 'v1.2.3')).toEqual({
      version: '1.2.3',
      releaseTag: 'v1.2.3',
      npmTag: 'latest',
    })
  })

  it('publishes a matching prerelease tag to npm next', () => {
    expect(resolveReleaseVersion('1.3.0-next.1', '1.3.0-next.1', 'v1.3.0-next.1')).toEqual({
      version: '1.3.0-next.1',
      releaseTag: 'v1.3.0-next.1',
      npmTag: 'next',
    })
  })

  it('checks source versions without requiring a tag outside releases', () => {
    expect(resolveReleaseVersion('1.2.3', '1.2.3')).toEqual({
      version: '1.2.3',
      releaseTag: null,
      npmTag: 'latest',
    })
  })

  it('rejects a tag that does not match the package version', () => {
    expect(() => resolveReleaseVersion('1.2.3', '1.2.3', 'v1.2.4')).toThrow(
      'release tag v1.2.4 does not match package.json version; expected v1.2.3',
    )
    expect(() => resolveReleaseVersion('1.2.3', '1.2.3', '1.2.3')).toThrow('expected v1.2.3')
  })

  it('rejects a Cargo version that differs from the package version', () => {
    expect(() => resolveReleaseVersion('1.2.3', '1.2.2', 'v1.2.3')).toThrow(
      'Cargo.toml version 1.2.2 does not match package.json version 1.2.3',
    )
  })

  it('rejects a Vite plugin version that differs from the native package', () => {
    expect(() => resolveReleaseVersion('1.2.3', '1.2.3', 'v1.2.3', '1.2.2')).toThrow(
      'vite-font-shard version 1.2.2 does not match font-shard version 1.2.3',
    )
  })

  it('rejects invalid package versions before publishing', () => {
    expect(() => resolveReleaseVersion('1.2', '1.2', 'v1.2')).toThrow('package.json version is not valid semver')
    expect(() => resolveReleaseVersion('01.2.3', '01.2.3')).toThrow('package.json version is not valid semver')
  })
})
