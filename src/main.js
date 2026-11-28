import './style.css'
import stats from './data/stats.json'
import machines from './data/machines.json'
import modifiers from './data/modifiers.json'
import planets from './data/planets.json'
import contents from './data/contents.json'
import { buildCatalog } from './lib/catalog.js'
import { load, save, createStore, encodeShare, decodeShare, sanitize, defaultState, looksLikeState, isEmpty, mergeShared } from './lib/state.js'
import { parse, parseNumber } from './lib/units.js'
import { mount } from './ui/dom.js'
import { viewModel } from './ui/vm.js'
import { simpleView } from './ui/simple.js'
import { detailedView } from './ui/detailed.js'

const catalog = buildCatalog({ stats, machines, modifiers, planets, contents })
const store = createStore(load(), save)

const ui = {
  simpleTab: 'build', simpleEditing: 'current', detailedTab: 'planner',
  filter: '', category: 'all', ownedOnly: false,
  units: {},
  openCats: new Set(['energy']),
}
// Default display unit per stat: the scale of the current value.
for (const [k, s] of Object.entries(catalog.stats)) {
  const v = store.get().world[k] ?? 0
  ui.units[k] = [...s.ladder].reverse().find(l => v >= l.factor)?.unit ?? s.ladder[0].unit
}

const wide = matchMedia('(min-width: 960px)')
const root = document.getElementById('app')
const header = document.querySelector('header')
const modeBtns = document.querySelectorAll('[data-mode]')

const layout = () => {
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
new ResizeObserver(() => document.documentElement.style.setProperty('--header-h', `${header.offsetHeight}px`)).observe(header)

// ---- share links (#s=...) -----------------------------------------------------------
function applyShareHash() {
  const m = location.hash.match(/^#s=(.+)$/)
  if (!m) return
  history.replaceState(null, '', location.pathname + location.search)
  const shared = decodeShare(m[1])
  if (!shared) return toast('That share link is invalid or from a newer version')
  const local = store.get()
  if (!isEmpty(local) && !confirm('Replace your saved plan with the shared one? (Export first if you want to keep it.)')) return
  store.replace(mergeShared(local, shared))
  toast('Shared plan loaded')
}
window.addEventListener('hashchange', applyShareHash)

// ---- input helpers --------------------------------------------------------------------
/** Non-negative integer from text, or null if invalid. Blank = 0. */
function readCount(text) {
  if (!String(text).trim()) return 0
  const n = parseNumber(text)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null
}
const setCount = (obj, id, n) => { if (n) obj[id] = n; else delete obj[id] }
const revert = t => { t.value = t.defaultValue; render() }

root.addEventListener('click', e => {
  const t = e.target.closest('[data-act]')
  if (!t || t.tagName === 'INPUT' || t.tagName === 'SELECT') return
  const { act, id, which, tab } = t.dataset
  switch (act) {
    case 'inc': store.update(s => setCount(s[which], id, Math.max(0, (s[which][id] ?? 0) + Number(t.dataset.by)))); break
    case 'simple-tab': ui.simpleTab = tab; render(); break
    case 'detailed-tab': ui.detailedTab = tab; render(); break
    case 'simple-edit': ui.simpleEditing = which; render(); break
    case 'copy-plan': store.update(s => { s.planned = { ...s.current }; s.modsPlanned = { ...s.modsCurrent }; s.boostPlanned = structuredClone(s.boostCurrent) }); break
    case 'category': ui.category = t.dataset.cat; render(); break
    case 'target': store.update(s => { s.settings.targetStage = s.settings.targetStage === id ? null : id }); break
    case 'reset-override': store.update(s => { delete s.overrides[id] }); break
    case 'reset-rocket': store.update(s => { delete s.rocketValues[id] }); break
  }
})

root.addEventListener('toggle', e => {
  const d = e.target
  if (d.matches?.('details[data-cat]')) d.open ? ui.openCats.add(d.dataset.cat) : ui.openCats.delete(d.dataset.cat)
}, true)

root.addEventListener('input', e => {
  if (e.target.dataset.act === 'filter') { ui.filter = e.target.value; render() }
})

root.addEventListener('change', e => {
  const t = e.target
  onChange(t)
  // A committed text input keeps focus (Enter), and mount() never rewrites a focused input,
  // so show the normalized stored value explicitly now that the change is applied.
  if (t.matches('input[type=text]') && t.isConnected) t.value = t.getAttribute('value') ?? ''
})

function onChange(t) {
  const { act, id, which, stat, key } = t.dataset
  switch (act) {
    case 'count':
    case 'mod': {
      const n = readCount(t.value)
      if (n == null) return revert(t)
      store.update(s => setCount(s[which], id, n))
      break
    }
    case 'boost': {
      const v = String(t.value).trim() ? parseNumber(t.value) : 1
      if (!(v >= 0)) return revert(t)
      store.update(s => {
        const b = s[which][id] ?? {}
        if (v === 1) delete b[stat]; else b[stat] = v
        if (Object.keys(b).length) s[which][id] = b; else delete s[which][id]
      })
      break
    }
    case 'rocket-value': {
      const blank = !String(t.value).trim()
      const v = blank ? null : parseNumber(t.value)
      if (!blank && !(v > 0)) return revert(t)
      store.update(s => { const base = catalog.modifiers.find(d => d.id === id)?.value; if (blank || v === base) delete s.rocketValues[id]; else s.rocketValues[id] = v })
      break
    }
    case 'world': {
      const v = String(t.value).trim() ? parse(catalog.stats[stat].ladder, t.value, ui.units[stat]) : 0
      if (!(v >= 0)) return revert(t)
      store.update(s => { s.world[stat] = v })
      break
    }
    case 'unit': ui.units[stat] = t.value; render(); break
    case 'setting-num': {
      const v = parseNumber(t.value)
      if (!(v > 0)) return revert(t)
      store.update(s => { s.settings[key] = v })
      break
    }
    case 'setting-str': store.update(s => { s.settings[key] = t.value; s.settings.targetStage = null }); break
    case 'setting-bool': store.update(s => { s.settings[key] = t.checked }); break
    case 'custom-target': {
      const v = String(t.value).trim() ? parse(catalog.stats.ti.ladder, t.value, 'Ti') : null
      if (v !== null && !(v > 0)) return revert(t)
      store.update(s => { s.settings.customTargetTi = v; s.settings.targetStage = v ? 'custom' : null })
      break
    }
    case 'owned-only': ui.ownedOnly = t.checked; render(); break
    case 'override': {
      const blank = !String(t.value).trim()
      const v = blank ? null : parseNumber(t.value)
      if (!blank && !Number.isFinite(v)) return revert(t)
      store.update(s => {
        const base = catalog.byId[id]
        const o = s.overrides[id] ?? {}
        if (!stat) { if (blank || v === base.energy) delete o.energy; else o.energy = v }
        else {
          o.out = o.out ?? {}
          if (blank || v === base.out[stat]) delete o.out[stat]; else o.out[stat] = v
          if (!Object.keys(o.out).length) delete o.out
        }
        if (Object.keys(o).length) s.overrides[id] = o; else delete s.overrides[id]
      })
      break
    }
  }
}

// ---- header actions -----------------------------------------------------------------
header.addEventListener('click', async e => {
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
    case 'reset': if (confirm('Clear all counts, world values and overrides?')) store.replace({ ...defaultState(), settings: { ...defaultState().settings, mode: store.get().settings.mode } }); break
  }
})
document.getElementById('import-file').addEventListener('change', async e => {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (!f) return
  let obj
  try { obj = JSON.parse(await f.text()) } catch { return toast('Not a valid plan file') }
  if (!looksLikeState(obj)) return toast('Not a valid plan file')
  if (!isEmpty(store.get()) && !confirm('Replace your current plan with the imported one?')) return
  store.replace(sanitize(obj))
  toast('Imported')
})

function toast(msg) {
  const el = document.getElementById('toast')
  el.textContent = msg
  el.hidden = false
  clearTimeout(toast.t)
  toast.t = setTimeout(() => { el.hidden = true }, 2500)
}

// ---- PWA: register SW, offer reload on update ------------------------------------------
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => {
    const update = registerSW({
      onNeedRefresh() {
        const el = document.getElementById('update')
        el.hidden = false
        el.querySelector('[data-act="reload"]').onclick = () => update(true)
        el.querySelector('[data-act="dismiss"]').onclick = () => { el.hidden = true }
      },
      onOfflineReady() { toast('Ready to work offline') },
    })
  })
}

render()
applyShareHash()
