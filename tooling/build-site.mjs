#!/usr/bin/env node
/** Copies the static catalog template into dist/ after the index is built. */
import { cpSync, existsSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIST_DIR = join(ROOT, 'dist')

try {
  if (!existsSync(join(DIST_DIR, 'index.json')) || !existsSync(join(DIST_DIR, 'catalog.json'))) {
    throw new Error('dist/index.json or dist/catalog.json is missing; run "npm run build:index" first')
  }
  cpSync(join(ROOT, 'site'), DIST_DIR, { recursive: true })
  writeFileSync(join(DIST_DIR, '.nojekyll'), '')
  console.log('Built dist/ site files (index.html, styles.css, app.js)')
} catch (error) {
  console.error(`build-site: ${error.message}`)
  process.exitCode = 1
}

