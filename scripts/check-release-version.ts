import { appendFileSync, readFileSync } from 'node:fs'
import z from 'zod'

import { resolveReleaseVersion } from '#scripts/release-version'

const manifestSchema = z.looseObject({ version: z.string() })

function readVersions(): { packageVersion: string; cargoVersion: string } {
  const packageJson = manifestSchema.parse(
    JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')),
  )
  const cargoToml = readFileSync(new URL('../Cargo.toml', import.meta.url), 'utf8')
  const cargoVersion = /^version\s*=\s*"([^"]+)"\s*$/m.exec(cargoToml)?.[1]
  if (cargoVersion === undefined) {
    throw new Error('Cargo.toml package version is missing')
  }
  return { packageVersion: packageJson.version, cargoVersion }
}

const { packageVersion, cargoVersion } = readVersions()
const releaseTag = process.env.RELEASE_TAG?.trim() ?? ''
const release = resolveReleaseVersion(packageVersion, cargoVersion, releaseTag)
const source = release.releaseTag === null ? 'source check' : release.releaseTag
console.log(`${source}: font-shard@${release.version}, npm dist-tag ${release.npmTag}`)
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `version=${release.version}\nnpm-tag=${release.npmTag}\nrelease-tag=${release.releaseTag ?? ''}\n`,
  )
}
