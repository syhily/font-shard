import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { BenchmarkResults } from '#scripts/bench/suite/types'

import { formatFile, replaceBlocks } from '#scripts/bench/markdown'
import { renderCharts } from '#scripts/bench/suite/charts'
import { renderBlocks } from '#scripts/bench/suite/document'
import { benchmarkDir, benchmarkDocument, repoRoot, resultsFile } from '#scripts/bench/suite/paths'

export function renderBenchmark(results: BenchmarkResults): void {
  for (const [name, svg] of renderCharts(results)) {
    writeFileSync(join(benchmarkDir, name), svg)
  }
  writeFileSync(benchmarkDocument, replaceBlocks(readFileSync(benchmarkDocument, 'utf8'), renderBlocks(results)))
  formatFile(repoRoot, benchmarkDocument)
  formatFile(repoRoot, resultsFile)
}
