// Machine data browser + override editor. Overrides are stored per machine in state.overrides.
import { html } from './dom.js'
import { CATEGORY_ORDER, CATEGORY_LABEL } from '../lib/catalog.js'

const STATS = ['oxygen', 'heat', 'pressure', 'plants', 'insects', 'animals']

export function dataView(state, vm, catalog, ui) {
  const meta = catalog.meta
  return html`
  <div class="card data">
    <h3>Machine data</h3>
    <p class="hint">${meta.note ?? ''} Edit any value to override it locally (saved in this browser; not included in share links). Units are the base in-game units per second.</p>
    <table class="machines datatable">
      <thead><tr><th>Machine</th><th>kW</th>${STATS.map(s => html`<th>${catalog.stats[s].short}<small>${catalog.stats[s].ladder[0].unit}/s</small></th>`)}<th>Confidence</th><th>Sources</th><th></th></tr></thead>
      <tbody>
      ${CATEGORY_ORDER.map(cat => {
        const ms = vm.machines.filter(m => m.category === cat)
        if (!ms.length) return ''
        return html`<tr class="group"><th colspan="${STATS.length + 5}">${CATEGORY_LABEL[cat]}</th></tr>
        ${ms.map(m => {
          const base = catalog.byId[m.id]
          const o = state.overrides[m.id] ?? {}
          const cell = (field, stat) => {
            const v = stat ? m.out[stat] : m.energy
            const changed = stat ? o.out?.[stat] != null : o.energy != null
            return html`<td><input type="text" inputmode="decimal" class="num ${changed ? 'changed' : ''}" data-act="override" data-id="${m.id}" data-field="${field}" data-stat="${stat ?? ''}" data-focus-key="o-${m.id}-${stat ?? 'energy'}" value="${v}" title="Catalog: ${stat ? base.out[stat] : base.energy}" aria-label="${m.name} ${stat ?? 'energy'}"></td>`
          }
          return html`<tr>
            <td>${m.name}${m.notes ? html`<small>${m.notes}</small>` : ''}</td>
            ${cell('energy')}
            ${STATS.map(s => cell('out', s))}
            <td><span class="conf ${base.confidence}">${base.confidence}</span></td>
            <td class="src">${base.sources.map((u, i) => html`<a href="${safeUrl(u)}" target="_blank" rel="noopener noreferrer">[${i + 1}]</a> `)}</td>
            <td>${m.overridden ? html`<button class="link" data-act="reset-override" data-id="${m.id}">reset</button>` : ''}</td>
          </tr>`
        })}`
      })}
      </tbody>
    </table>
  </div>`
}

function safeUrl(u) {
  try {
    const url = new URL(u)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '#'
  } catch { return '#' }
}
