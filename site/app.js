/* dsh-india static catalog. No dependencies, no external requests, no tracking. */

const state = { catalog: null, pages: {}, query: '', category: 'all', sort: 'index' }

const $ = selector => document.querySelector(selector)

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(attributes)) {
    if (key === 'class') node.className = value
    else if (key === 'text') node.textContent = value
    else if (value === null || value === undefined || value === false) continue
    else if (value === true) node.setAttribute(key, '')
    else node.setAttribute(key, String(value))
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue
    node.append(child instanceof Node ? child : document.createTextNode(String(child)))
  }
  return node
}

const language = (navigator.language || 'en').toLowerCase().startsWith('hi') ? 'hi' : 'en'

function localize(value) {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object') return ''
  return value[language] ?? value.en ?? Object.values(value)[0] ?? ''
}

function safeHttpUrl(value) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

async function copyText(text, button) {
  const label = button.dataset.label ?? button.textContent
  button.dataset.label = label
  let copied = false
  try {
    await navigator.clipboard.writeText(text)
    copied = true
  } catch {
    const area = el('textarea', { 'aria-hidden': 'true', tabindex: '-1' })
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    try { copied = document.execCommand('copy') } catch { copied = false }
    area.remove()
  }
  button.textContent = copied ? 'Copied' : 'Copy failed'
  window.clearTimeout(button._copyTimer)
  button._copyTimer = window.setTimeout(() => { button.textContent = label }, 1500)
}

function copyButton(text, label = 'Copy') {
  const button = el('button', { class: 'copy', type: 'button', 'aria-label': label, text: label })
  button.dataset.label = label
  button.addEventListener('click', () => { void copyText(text, button) })
  return button
}

function categoryTitle(id) {
  const declared = state.catalog.metadata.categories[id]
  return declared ? localize(declared.title) : id
}

function pluginInstallCommand(version) {
  return `dsh plugin --profile web add "${version.install.spec}"`
}

function pluginSearchText(plugin) {
  const labels = (plugin.metadata.labels ?? [])
    .map(id => `${id} ${localize(state.catalog.metadata.labels[id]?.title ?? '')}`)
    .join(' ')
  const versions = plugin.versions.map(version => `${version.version} ${version.engines?.dsh ?? ''}`).join(' ')
  return [
    plugin.name,
    localize(plugin.title),
    localize(plugin.description),
    plugin.author ?? '',
    ...(plugin.metadata.keywords ?? []),
    labels,
    plugin.metadata.category ?? '',
    categoryTitle(plugin.metadata.category),
    versions,
  ].join(' ').toLowerCase()
}

function renderHero() {
  const { catalog } = state
  document.title = localize(catalog.title)
  $('#brand-name').textContent = catalog.name
  $('#hero-title').textContent = localize(catalog.title)
  $('#hero-desc').textContent = localize(catalog.description)
  $('#dsh-version').textContent = `DSH ${catalog.dshVersion}`
  $('#index-url').textContent = catalog.indexUrl
}

function renderCategories() {
  const counts = new Map()
  for (const plugin of state.catalog.plugins) {
    const id = plugin.metadata.category ?? 'uncategorized'
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const chips = []
  const addChip = (id, label) => {
    const button = el('button', {
      class: 'chip',
      type: 'button',
      'aria-pressed': String(state.category === id),
      text: label,
    })
    button.addEventListener('click', () => {
      state.category = id
      renderCategories()
      renderCards()
    })
    chips.push(button)
  }
  addChip('all', `${language === 'hi' ? 'सभी' : 'All'} (${state.catalog.plugins.length})`)
  for (const id of Object.keys(state.catalog.metadata.categories)) {
    const count = counts.get(id)
    if (count) addChip(id, `${categoryTitle(id)} (${count})`)
  }
  $('#categories').replaceChildren(...chips)
}

function visiblePlugins() {
  const tokens = state.query.toLowerCase().split(/\s+/u).filter(Boolean)
  const filtered = state.catalog.plugins.filter(plugin => {
    if (state.category !== 'all' && plugin.metadata.category !== state.category) return false
    if (tokens.length === 0) return true
    const haystack = pluginSearchText(plugin)
    return tokens.every(token => haystack.includes(token))
  })
  if (state.sort === 'name') {
    filtered.sort((a, b) => localize(a.title).localeCompare(localize(b.title), language))
  } else if (state.sort === 'newest') {
    const timestamp = plugin => Math.max(...plugin.versions.map(version => version.publishTimestamp ?? 0))
    filtered.sort((a, b) => timestamp(b) - timestamp(a))
  }
  return filtered
}

function renderCard(plugin) {
  const latest = plugin.versions[0]
  const title = localize(plugin.title) || plugin.name

  const iconBox = el('div', { class: 'icon', 'aria-hidden': 'true', text: title.slice(0, 1).toUpperCase() })
  if (plugin.icon) {
    const image = el('img', { src: plugin.icon, alt: '', width: '36', height: '36', loading: 'lazy' })
    image.addEventListener('error', () => image.remove(), { once: true })
    iconBox.textContent = ''
    iconBox.append(image)
  }

  const tags = el('div', { class: 'tags' })
  if (plugin.metadata.category) {
    tags.append(el('span', { class: 'label cat', text: categoryTitle(plugin.metadata.category) }))
  }
  for (const labelId of plugin.metadata.labels ?? []) {
    const labelTitle = localize(state.catalog.metadata.labels[labelId]?.title ?? '') || labelId
    const className = labelId === 'sensitive' ? 'label sensitive' : 'label'
    tags.append(el('span', { class: className, text: labelTitle }))
  }

  const links = el('div', { class: 'card-links' })
  const repository = safeHttpUrl(plugin.repository?.url)
  if (repository) {
    links.append(el('a', { href: repository, target: '_blank', rel: 'noopener noreferrer', text: 'Source code' }))
  }
  const homepage = safeHttpUrl(plugin.homepage)
  if (homepage && homepage !== repository) {
    links.append(el('a', { href: homepage, target: '_blank', rel: 'noopener noreferrer', text: 'Homepage' }))
  }
  const page = state.pages[plugin.name]
  if (page && typeof page.path === 'string' && /^plugins\/[a-z0-9-]+\/$/u.test(page.path)) {
    links.append(el('a', { href: page.path, text: 'Use cases & details →' }))
  }

  const versions = el('div', { class: 'versions' })
  for (const version of plugin.versions) {
    const command = pluginInstallCommand(version)
    const published = new Date((version.publishTimestamp ?? 0) * 1000).toISOString().slice(0, 10)
    const engine = version.engines?.dsh ? el('span', { class: 'meta', text: `DSH ${version.engines.dsh}` }) : null
    versions.append(el('div', { class: 'version' },
      el('div', { class: 'version-head' },
        el('strong', { text: `v${version.version}` }),
        engine,
        el('span', { class: 'meta', text: published }),
      ),
      el('div', { class: 'copy-row' },
        el('code', { class: 'cmd', text: command }),
        copyButton(command),
      ),
    ))
  }

  return el('article', { class: 'card', id: plugin.name },
    el('div', { class: 'card-head' },
      iconBox,
      el('div', { class: 'card-titles' },
        el('h3', { class: 'card-title', text: title }),
        el('code', { class: 'pkg', text: plugin.name }),
      ),
    ),
    el('p', { class: 'card-desc', text: localize(plugin.description) }),
    tags,
    links,
    el('details', { class: 'install' },
      el('summary', { text: `Install v${latest.version}` }),
      versions,
    ),
  )
}

function renderCards() {
  const plugins = visiblePlugins()
  $('#cards').replaceChildren(...plugins.map(renderCard))
  $('#count').textContent = `${plugins.length} of ${state.catalog.plugins.length} plugin${state.catalog.plugins.length === 1 ? '' : 's'}`
  $('#empty').hidden = plugins.length !== 0
}

function bindControls() {
  $('#search').addEventListener('input', event => {
    state.query = event.target.value.trim()
    renderCards()
  })
  $('#sort').addEventListener('change', event => {
    state.sort = event.target.value
    renderCards()
  })
  const copyIndex = $('#copy-index')
  copyIndex.addEventListener('click', () => { void copyText(state.catalog.indexUrl, copyIndex) })
}

async function loadPageManifest() {
  const pages = {}
  try {
    const response = await fetch('plugin-pages.json', { cache: 'no-cache' })
    if (!response.ok) return pages
    const manifest = await response.json()
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return pages
    for (const [name, entry] of Object.entries(manifest)) {
      if (entry && typeof entry.path === 'string' && /^plugins\/[a-z0-9-]+\/$/u.test(entry.path)) {
        pages[name] = entry
      }
    }
  } catch {
    // Detail-page links are optional; the catalog still works without them.
  }
  return pages
}

async function start() {
  try {
    const [response, pages] = await Promise.all([
      fetch('catalog.json', { cache: 'no-cache' }),
      loadPageManifest(),
    ])
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    state.catalog = await response.json()
    state.pages = pages
  } catch (error) {
    console.error('dsh-india: could not load catalog.json', error)
    $('#count').textContent = ''
    $('#cards').replaceChildren(el('p', { class: 'empty', text: 'Could not load catalog.json. Serve this site over HTTPS or a local HTTP server, then refresh.' }))
    return
  }
  renderHero()
  renderCategories()
  renderCards()
  bindControls()
}

void start()

