import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { runCommand } from '#scripts/bench/command'
import { renderCharts } from '#scripts/bench/suite/charts'
import { renderBlocks } from '#scripts/bench/suite/document'
import { gitCommit, parsePreviousResults } from '#scripts/bench/suite/run'
import { syntheticResults } from '#tests/unit/scripts/bench/results-fixture'

describe('the fonts benchmark results file', () => {
  it('reads back without losing a field of what was measured', () => {
    const results = syntheticResults()
    const persisted = parsePreviousResults(JSON.stringify(results))
    expect(persisted).toStrictEqual(results)
    expect(renderBlocks(persisted)).toEqual(renderBlocks(results))
    expect(renderCharts(persisted)).toEqual(renderCharts(results))
  })

  it('rejects a file that is not a benchmark result', () => {
    expect(() => parsePreviousResults('{"schemaVersion": 2}')).toThrow(/not a benchmark results file/)
    expect(() => parsePreviousResults('{"schemaVersion": 1, "fonts": [{"key": "a"}]}')).toThrow(
      /not a benchmark results file/,
    )
    expect(() => parsePreviousResults('not json')).toThrow()
  })
})

describe('the commit stamp of a run', () => {
  let scratch = ''
  let plain = ''

  beforeAll(() => {
    scratch = mkdtempSync(join(tmpdir(), 'font-shard-bench-stamp-'))
    plain = mkdtempSync(join(tmpdir(), 'font-shard-bench-plain-'))
  })

  afterAll(() => {
    rmSync(scratch, { recursive: true, force: true })
    rmSync(plain, { recursive: true, force: true })
  })

  function git(...args: string[]): string {
    const outcome = runCommand(
      'git',
      ['-c', 'user.name=bench', '-c', 'user.email=bench@example.com', '-c', 'commit.gpgsign=false', ...args],
      { cwd: scratch },
    )
    expect(outcome.status, outcome.stderr).toBe(0)
    return outcome.stdout.trim()
  }

  function write(path: string, content = 'x'): void {
    const file = join(scratch, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }

  it('ignores the generated files and flags uncommitted code', () => {
    git('init', '-q')
    git('commit', '-q', '--allow-empty', '-m', 'init')
    const first = git('rev-parse', '--short', 'HEAD')
    expect(gitCommit(scratch)).toBe(first)

    write('packages/font-shard/benchmark/results.json')
    write('packages/font-shard/BENCHMARK.md')
    write('README.md')
    expect(gitCommit(scratch)).toBe(first)

    write('packages/font-shard/src/lib.rs')
    expect(gitCommit(scratch)).toBe(`${first}-dirty`)

    git('add', '.')
    git('commit', '-q', '-m', 'generated')
    const second = git('rev-parse', '--short', 'HEAD')
    expect(gitCommit(scratch)).toBe(second)

    write('packages/font-shard/BENCHMARK.md', 'redrawn')
    write('packages/font-shard/benchmark/results.json', 'redrawn')
    expect(gitCommit(scratch)).toBe(second)

    write('packages/font-shard/scripts/bench/suite/run.ts', 'edited')
    expect(gitCommit(scratch)).toBe(`${second}-dirty`)

    write('packages/font-shard/src/lib.rs', 'edited')
    expect(gitCommit(scratch)).toBe(`${second}-dirty`)
  })

  it('says unknown outside a repository', () => {
    expect(gitCommit(plain)).toBe('unknown')
  })
})
