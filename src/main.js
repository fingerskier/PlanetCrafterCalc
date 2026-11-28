import './style.css'
import stats from './data/stats.json'
import machines from './data/machines.json'
import modifiers from './data/modifiers.json'
import stages from './data/stages.json'
import { buildCatalog } from './lib/catalog.js'
import { load, save, createStore, encodeShare, decodeShare, sanitize, defaultState } from './lib/state.js'
import { parse } from './lib/units.js'
import { mount, html } from './ui/dom.js'
import { viewModel } from './ui/vm.js'
import { simpleView } from './ui/simple.js'
import { detailedView } from './ui/detailed.js'

const catalog = buildCatalog({ stats, machines, modifiers, stages })

// Shared link (#s=...) wins over local storage once, then is cleared from the URL.
let initial = load()
const m = location.hash.match(/^#s=(.+)$/)
if (m) {
  const shared = decodeShare(m[1])
  if (shared) initial = { ...shared, overrides: initial.overrides }
  history.replaceState(null, '', location.pathname + location.search)
}
const store = createStore(initial, save)

const ui = {
  simpleTab: 'build', simpleEditing: 'current', detailedTab: 'planner',
  filter: '', category: 'all', ownedOnly: false,
  units: Object.fromEntries(Object.entries(catalog.stats).map(([k, s]) => [k, s.ladder[0].unit])),
  openCats: new Set(['energy']),
}
// Default unit per stat: the scale of the current value.
for (const [k, v] of Object.entries(initial.world)) {
  const lad = catalog.stats[k].ladder
  ui.units[k] = [...lad].reverse().find(l => v >= l.factor)?.unit ?? lad[0].unit
}

const wide = matchMedia('(min-width: 960px)')
const root = document.getElementById('app')
const modeBtns = document.querySelectorAll('[data-mode]')

function layout() {
  const mode = store.get().settings.mode
  return mode === 'auto' ? (wide.matches ? 'detailed' : 'simple') : mode
}

function render() {
  const state = store.get()
  const vm = viewModel(state, catalog)
  const l = layout()
  document.body.dataset.layout = l
  modeBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === state.settings.mode)))
  mount(root, l === 'detailed' ? detailedView(state, vm, catalog, ui) : simpleView(state, vm, catalog, ui))
}

store.subscribe(render)
wide.addEventListener('change', render)

const toInt = v => Math.max(0, Math.floor(Number(String(v).replace(/[^\d.]/g, '')) || 0))

root.addEventListener('click', e => {
  const t = e.target.closest('[data-act]')
  if (!t || t.tagName === 'INPUT' || t.tagName === 'SELECT') return
  const { act, id, which, tab } = t.dataset
  switch (act) {
    case 'inc': store.update(s => { s[which][id] = Math.max(0, (s[which][id] ?? 0) + Number(t.dataset.by)); if (!s[which][id]) delete s[which][id] }); break
    case 'simple-tab': ui.simpleTab = tab; render(); break
    case 'detailed-tab': ui.detailedTab = tab; render(); break
    case 'simple-edit': ui.simpleEditing = which; render(); break
    case 'copy-plan': store.update(s => { s.planned = { ...s.current }; s.modsPlanned = { ...s.modsCurrent } }); break
    case 'category': ui.category = t.dataset.cat; render(); break
    case 'target': store.update(s => { s.settings.targetStage = id }); break
    case 'reset-override': store.update(s => { delete s.overrides[id] }); break
  }
})

root.addEventListener('toggle', e => {
  const d = e.target
  if (d.matches?.('details[data-cat]')) d.open ? ui.openCats.add(d.dataset.cat) : ui.openCats.delete(d.dataset.cat)
}, true)

root.addEventListener('input', e => {
  const t = e.target
  if (t.dataset.act === 'filter') { ui.filter = t.value; render() }
})

root.addEventListener('change', e => {
  const t = e.target
  const { act, id, which, stat, key } = t.dataset
  switch (act) {
    case 'count': store.update(s => { const n = toInt(t.value); if (n) s[which][id] = n; else delete s[which][id] }); break
    case 'mod': store.update(s => { const n = toInt(t.value); if (n) s[which][id] = n; else delete s[which][id] }); break
    case 'world': {
      const lad = catalog.stats[stat].ladder
      const v = parse(lad, t.value, ui.units[stat])
      if (Number.isFinite(v) && v >= 0) store.update(s => { s.world[stat] = v })
      else render()
      break
    }
    case 'unit': ui.units[stat] = t.value; render(); break
    case 'setting-num': {
      const v = Number(t.value)
      if (Number.isFinite(v) && v > 0) store.update(s => { s.settings[key] = v }); else render()
      break
    }
    case 'setting-bool': store.update(s => { s.settings[key] = t.checked }); break
    case 'owned-only': ui.ownedOnly = t.checked; render(); break
    case 'override': {
      const v = Number(t.value)
      if (!Number.isFinite(v)) { render(); break }
      store.update(s => {
        const base = catalog.byId[id]
        const o = s.overrides[id] ?? {}
        if (t.dataset.field === 'energy') { if (v === base.energy) delete o.energy; else o.energy = v }
        else { o.out = o.out ?? {}; if (v === base.out[stat]) delete o.out[stat]; else o.out[stat] = v; if (!Object.keys(o.out).length) delete o.out }
        if (Object.keys(o).length) s.overrides[id] = o; else delete s.overrides[id]
      })
      break
    }
  }
})

// Header actions
document.querySelector('header').addEventListener('click', async e => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.mode) return store.update(s => { s.settings.mode = b.dataset.mode })
  switch (b.dataset.act) {
    case 'share': {
      const url = `${location.origin}${location.pathname}#s=${encodeShare(store.get())}`
      try { await navigator.clipboard.writeText(url); toast('Share link copied') } catch { prompt('Copy this link', url) }
      break
    }
    case 'export': {
      const blob = new Blob([JSON.stringify(store.get(), null, 2)], { type: 'application/json' })
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'planetcrafter-plan.json' })
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      break
    }
    case 'import': document.getElementById('import-file').click(); break
    case 'reset': if (confirm('Clear all counts, world values and overrides?')) store.replace(defaultState()); break
  }
})
document.getElementById('import-file').addEventListener('change', async e => {
  const f = e.target.files?.[0]
  if (!f) return
  try { store.replace(sanitize(JSON.parse(await f.text()))); toast('Imported') } catch { toast('Not a valid plan file') }
  e.target.value = ''
})

function toast(msg) {
  const el = document.getElementById('toast')
  el.textContent = msg
  el.hidden = false
  clearTimeout(toast.t)
  toast.t = setTimeout(() => { el.hidden = true }, 2500)
}

// PWA: register SW, offer reload on update.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => {
    const update = registerSW({
      onNeedRefresh() {
        const el = document.getElementById('update')
        el.hidden = false
        el.querySelector('button').onclick = () => update(true)
      },
      onOfflineReady() { toast('Ready to work offline') },
    })
  })
}

render()
