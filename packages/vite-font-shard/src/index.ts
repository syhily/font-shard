import type { Plugin } from 'vite'

import type { FontShardOptions } from './types'

import { createFontShardPlugin } from './plugin'

export type { FontShardFont, FontShardOptions, FontShardSplitOptions } from './types'

export function fontShard(options: FontShardOptions): Plugin {
  return createFontShardPlugin(options)
}

export default fontShard
