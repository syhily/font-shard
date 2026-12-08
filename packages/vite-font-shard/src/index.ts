import type { FontSplitOptions } from 'font-shard'
import type { Plugin } from 'vite'

import { createFontShardPlugin } from './plugin.js'

export type FontShardSplitOptions = Omit<FontSplitOptions, 'css' | 'renameOutputFont'>

export interface FontShardFont {
  src: string
  family: string
  weight?: string | number
  style?: string
  display?: string
  split?: FontShardSplitOptions
}

export interface FontShardOptions {
  fonts: readonly FontShardFont[]
  directory?: string
  inject?: boolean
}

export function fontShard(options: FontShardOptions): Plugin {
  return createFontShardPlugin(options)
}

export default fontShard
