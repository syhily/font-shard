import type { FontSplitOptions } from 'font-shard'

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
  fallback?: string | readonly string[]
}
