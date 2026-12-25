#!/usr/bin/env node
/** Validate the generated index with the official format-1 validator and check local icon files. */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'
import { parseMarketIndex } from '@deepseek-ai/dsh-plugin-market-index'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIST_DIR = join(ROOT, 'dist')

try {
  const config = parseYaml(readFileSync(join(ROOT, 'store', 'store.yaml'), 'utf8'))
  const indexUrl = new URL('index.json', config.site.url).href
  const index = JSON.parse(readFileSync(join(DIST_DIR, 'index.json'), 'utf8'))
  const parsed = parseMarketIndex(index, indexUrl)
  let versionCount = 0
  for (const plugin of parsed.plugins) {
    versionCount += plugin.versions.length
    if (plugin.icon && !/^(?:data:|https?:)/u.test(plugin.icon)) {
      const iconFile = resolve(DIST_DIR, plugin.icon)
      if (!iconFile.startsWith(DIST_DIR + sep) || !existsSync(iconFile)) {
        throw new Error(`icon file missing for ${plugin.name}: ${plugin.icon}`)
      }
    }
  }
  console.log(`Valid index: ${parsed.plugins.length} plugin(s), ${versionCount} version(s) at ${indexUrl}`)
} catch (error) {
  console.error(`validate-index: ${error.message}`)
  process.exitCode = 1
}

