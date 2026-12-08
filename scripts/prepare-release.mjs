import assert from 'node:assert/strict'
import { copyFile, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const npmDir = join(root, 'npm')
const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const directories = (await readdir(npmDir, { withFileTypes: true })).filter((entry) => entry.isDirectory())
const requireAll = process.argv.includes('--require-all')

if (requireAll) {
  assert.equal(
    directories.length,
    packageJson.napi.targets.length,
    'platform package count does not match napi.targets',
  )
}

let artifactCount = 0
for (const directory of directories) {
  const packageDir = join(npmDir, directory.name)
  const manifestPath = join(packageDir, 'package.json')
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  const expectedArtifact = `${packageJson.napi.binaryName}.${directory.name}.node`
  assert.equal(manifest.name, `${packageJson.name}-${directory.name}`)
  assert.equal(manifest.main, expectedArtifact)

  const artifacts = (await readdir(packageDir)).filter((file) => file.endsWith('.node'))
  if (requireAll) {
    assert.deepEqual(artifacts, [expectedArtifact], `${manifest.name} must contain exactly its expected native addon`)
  } else {
    assert(artifacts.length <= 1, `${manifest.name} contains unexpected native addons`)
    if (artifacts.length === 1) {
      assert.equal(artifacts[0], expectedArtifact)
    }
  }
  artifactCount += artifacts.length

  await Promise.all(
    ['LICENSE', 'CREDIT'].map(async (file) => {
      await copyFile(join(root, file), join(packageDir, file))
    }),
  )
  manifest.files = [expectedArtifact, 'LICENSE', 'CREDIT']
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
}

console.log(`Prepared ${directories.length} platform packages with ${artifactCount} native addons`)
