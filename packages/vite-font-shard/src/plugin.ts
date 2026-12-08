import type { HtmlTagDescriptor, Plugin, ResolvedConfig, ViteDevServer } from 'vite'

import { fontSplit } from 'font-shard'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { posix, resolve, relative } from 'node:path'
import { normalizePath } from 'vite'

import type { FontShardFont, FontShardOptions } from './types'

const DEV_PREFIX = '/@font-shard'
const STYLE_FILE = 'styles.css'
const DEFAULT_FALLBACK = ['system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'] as const

interface PreparedAsset {
  data: Buffer
  fileName: string
  originalFileName: string
}

interface PreparedFont {
  cssFileName: string
  devCssPath: string
}

interface PreparedFonts {
  assets: PreparedAsset[]
  devFiles: Map<string, Buffer>
  fonts: PreparedFont[]
}

function validateOptions(options: FontShardOptions): void {
  if (!Array.isArray(options.fonts) || options.fonts.length === 0) {
    throw new Error('vite-font-shard requires at least one font')
  }
  if (options.directory !== undefined) {
    const directory = options.directory
    if (directory === '' || posix.isAbsolute(directory) || directory.split('/').includes('..')) {
      throw new Error('vite-font-shard directory must be a non-empty relative path inside build.assetsDir')
    }
  }
  const fallback = typeof options.fallback === 'string' ? [options.fallback] : options.fallback
  if (fallback !== undefined && (fallback.length === 0 || fallback.some((family) => family.trim() === ''))) {
    throw new Error('vite-font-shard fallback must contain non-empty font family values')
  }
  const fonts = new Set<string>()
  for (const font of options.fonts) {
    if (font.src.trim() === '' || font.family.trim() === '') {
      throw new Error('vite-font-shard fonts require non-empty src and family values')
    }
    const key = `${font.src}\0${font.family}`
    if (fonts.has(key)) {
      throw new Error(`vite-font-shard font is configured more than once: ${font.family}`)
    }
    fonts.add(key)
  }
}

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'font'
  )
}

function fontVariables(options: FontShardOptions): string {
  const fallback = (
    typeof options.fallback === 'string' ? [options.fallback] : (options.fallback ?? DEFAULT_FALLBACK)
  ).join(', ')
  const families = [...new Set(options.fonts.map((font) => font.family))]
  const declarations = [`--font-shard:${[...families.map((family) => JSON.stringify(family)), fallback].join(', ')}`]
  const variables = new Set<string>()
  for (const font of options.fonts) {
    const name = `--font-shard-${slug(font.family)}`
    if (variables.has(name)) continue
    variables.add(name)
    declarations.push(`${name}:${JSON.stringify(font.family)}, ${fallback}`)
  }
  return `:root{${declarations.join(';')};}`
}

function contentType(fileName: string): string {
  if (fileName.endsWith('.css')) return 'text/css; charset=utf-8'
  if (fileName.endsWith('.woff2')) return 'font/woff2'
  return 'application/octet-stream'
}

function baseHref(base: string, fileName: string): string {
  return `${base.endsWith('/') ? base : `${base}/`}${fileName}`
}

function devBasePath(base: string): string {
  if (base.startsWith('/')) return base
  try {
    return new URL(base).pathname
  } catch {
    return '/'
  }
}

export function createFontShardPlugin(options: FontShardOptions): Plugin {
  validateOptions(options)
  let config: ResolvedConfig
  let prepared: Promise<PreparedFonts> | null = null
  let sources = new Set<string>()

  async function prepare(): Promise<PreparedFonts> {
    if (prepared !== null) return prepared
    prepared = prepareFonts().catch((error: unknown) => {
      prepared = null
      throw error
    })
    return prepared
  }

  async function prepareFonts(): Promise<PreparedFonts> {
    const assets: PreparedAsset[] = []
    const devFiles = new Map<string, Buffer>()
    const fonts: PreparedFont[] = []
    const seenFiles = new Set<string>()

    for (const font of options.fonts) {
      const absoluteSource = resolve(config.root, font.src)
      const input = await readFile(absoluteSource)
      const sourceName = normalizePath(relative(config.root, absoluteSource))
      const id = `${slug(font.family)}-${createHash('sha256').update(sourceName).digest('hex').slice(0, 8)}`
      const result = await splitFont(font, input)
      for (const warning of result.warnings) {
        config.logger.warn(`[vite-font-shard] ${font.family}: ${warning}`)
      }

      const outputDirectory = posix.join(config.build.assetsDir, options.directory ?? 'fonts', id)
      const cssFileName = posix.join(outputDirectory, STYLE_FILE)
      for (const file of result.files) {
        const fileName = file.name === STYLE_FILE ? cssFileName : posix.join(outputDirectory, file.name)
        if (seenFiles.has(fileName)) {
          throw new Error(`vite-font-shard generated the same asset twice: ${fileName}`)
        }
        seenFiles.add(fileName)
        assets.push({ data: file.data, fileName, originalFileName: absoluteSource })
        const devName = file.name === STYLE_FILE ? STYLE_FILE : file.name
        devFiles.set(`${DEV_PREFIX}/${id}/${devName}`, file.data)
      }
      fonts.push({ cssFileName, devCssPath: `${DEV_PREFIX}/${id}/${STYLE_FILE}` })
    }
    const firstFont = fonts[0]!
    const stylesheet = assets.find((asset) => asset.fileName === firstFont.cssFileName)!
    stylesheet.data = Buffer.concat([stylesheet.data, Buffer.from(fontVariables(options))])
    devFiles.set(firstFont.devCssPath, stylesheet.data)
    return { assets, devFiles, fonts }
  }

  async function splitFont(font: FontShardFont, input: Buffer) {
    try {
      return await fontSplit(input, {
        ...font.split,
        renameOutputFont: '[hash].[ext]',
        css: {
          fontFamily: font.family,
          fontWeight: font.weight === undefined ? undefined : String(font.weight),
          fontStyle: font.style,
          fontDisplay: font.display,
          commentBase: false,
          fileName: STYLE_FILE,
        },
      })
    } catch (error) {
      throw new Error(`vite-font-shard could not split ${font.src}`, { cause: error })
    }
  }

  function tags(prepared: PreparedFonts, command: 'build' | 'serve'): HtmlTagDescriptor[] {
    if (options.inject === false) return []
    return prepared.fonts.map((font) => ({
      tag: 'link',
      attrs: {
        rel: 'stylesheet',
        href: command === 'build' ? baseHref(config.base, font.cssFileName) : font.devCssPath,
        'data-font-shard': '',
      },
      injectTo: 'head-prepend',
    }))
  }

  function changed(file: string): boolean {
    if (!sources.has(file)) return false
    prepared = null
    return true
  }

  return {
    name: 'vite-font-shard',
    configResolved(resolved) {
      config = resolved
      sources = new Set(options.fonts.map((font) => resolve(config.root, font.src)))
    },
    buildStart() {
      if (config.command !== 'build') return
      for (const source of sources) this.addWatchFile(source)
      return prepare().then((result) => {
        for (const source of sources) this.addWatchFile(source)
        for (const asset of result.assets) {
          this.emitFile({
            type: 'asset',
            fileName: asset.fileName,
            originalFileName: asset.originalFileName,
            source: asset.data,
          })
        }
      })
    },
    configureServer(server: ViteDevServer) {
      server.watcher.add([...sources])
      server.middlewares.use(async (request, response, next) => {
        let pathname = new URL(request.url ?? '/', 'http://vite.local').pathname
        const base = devBasePath(config.base)
        if (base !== '/' && pathname.startsWith(base)) pathname = `/${pathname.slice(base.length)}`
        if (!pathname.startsWith(`${DEV_PREFIX}/`)) return next()
        try {
          const result = await prepare()
          const data = result.devFiles.get(pathname)
          if (data === undefined) return next()
          response.statusCode = 200
          response.setHeader('Content-Type', contentType(pathname))
          response.setHeader('Content-Length', data.byteLength)
          response.setHeader('Cache-Control', 'no-cache')
          response.end(data)
        } catch (error) {
          next(error)
        }
      })
    },
    handleHotUpdate(context) {
      if (changed(context.file)) {
        context.server.ws.send({ type: 'full-reload', path: '*' })
        return []
      }
    },
    watchChange(id) {
      changed(id)
    },
    async transformIndexHtml() {
      const result = await prepare()
      return tags(result, config.command)
    },
  }
}
