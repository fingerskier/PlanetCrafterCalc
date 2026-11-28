// Machine data browser + override editor. Overrides are stored per machine in state.overrides.
import { html } from './dom.js'
import { CATEGORY_ORDER, CATEGORY_LABEL } from '../lib/catalog.js'
import { OUT_ORDER } from './fmt.js'

export function dataView(state, vm, catalog) {
  const stats = OUT_ORDER.filter(s => s !== 'purification' || vm.planet.purification)
  const cols = stats.length + 5
  return html`
  <div class="card data">
    <h3>Machine data</h3>
    <p class="hint">${catalog.meta.note ?? ''} Data: <a href="${safeUrl(catalog.meta.source)}" target="_blank" rel="noopener noreferrer">${catalog.meta.gameVersion ?? 'game files'}</a>.
      Edit a value to override it in this browser only; share links don't include overrides. Clear a cell to go back to the shipped value. Units are in-game base units per second.</p>
    <p class="hint">${catalog.fuseNotes}</p>
    ${rocketTable(state, vm, catalog)}
    ${contentsTable(catalog)}
    <div class="table-wrap"><table class="machines datatable">
      <thead><tr><th>Machine</th><th>kW</th>${stats.map(s => html`<th>${catalog.stats[s].short}<small>${catalog.stats[s].ladder[0].unit}/s</small></th>`)}<th>Confidence</th><th>Sources</th><th></th></tr></thead>
      <tbody>
      ${CATEGORY_ORDER.map(cat => {
        const ms = vm.machines.filter(m => m.category === cat)
        if (!ms.length) return ''
        return html`<tr class="group" data-key="dg-${cat}"><th colspan="${cols}">${CATEGORY_LABEL[cat]}</th></tr>
        ${ms.map(m => {
          const base = catalog.byId[m.id]
          const o = state.overrides[m.id] ?? {}
          const cell = stat => {
            const v = stat ? m.out[stat] : m.energy
            const changed = stat ? o.out?.[stat] != null : o.energy != null
            return html`<td><input type="text" inputmode="decimal" class="num ${changed ? 'changed' : ''}" data-act="override" data-id="${m.id}" data-stat="${stat ?? ''}" value="${v}" title="Shipped: ${stat ? base.out[stat] : base.energy}" aria-label="${m.name} ${stat ?? 'energy'}"></td>`
          }
          return html`<tr data-key="d-${m.id}">
            <td>${m.name}<small>${m.unlock ? `Unlock: ${m.unlock}. ` : ''}${m.notes}</small></td>
            ${cell(null)}
            ${stats.map(s => cell(s))}
            <td><span class="conf ${base.confidence}">${base.confidence}</span></td>
            <td class="src">${base.sources.map((u, i) => html`<a href="${safeUrl(u)}" target="_blank" rel="noopener noreferrer" title="${u}">[${i + 1}]</a> `)}</td>
            <td>${m.overridden ? html`<button class="link" data-act="reset-override" data-id="${m.id}">reset</button>` : ''}</td>
          </tr>`
        })}`
      })}
      </tbody>
    </table></div>
  </div>`
}

function rocketTable(state, vm, catalog) {
  const defs = vm.rocketDefs.filter(d => vm.planet.purification || !d.stats.includes('purification'))
  return html`
  <h4>Rockets (× per rocket)</h4>
  <div class="table-wrap"><table class="machines datatable rockets">
    <thead><tr><th>Rocket</th><th>Stat</th><th>× each</th><th>Confidence</th><th>Notes</th><th></th></tr></thead>
    <tbody>
    ${defs.map(d => {
      const base = catalog.modifiers.find(x => x.id === d.id)
      return html`<tr data-key="rk-${d.id}">
        <td>${d.name}</td><td>${d.stats.map(s => catalog.stats[s].label).join(', ')}</td>
        <td><input type="text" inputmode="decimal" class="num ${d.overridden ? 'changed' : ''}" data-act="rocket-value" data-id="${d.id}" value="${d.value ?? ''}" placeholder="?" title="Shipped: ${base.value ?? 'unknown'}" aria-label="${d.name} multiplier per rocket"></td>
        <td><span class="conf ${base.confidence}">${base.confidence}</span></td>
        <td><small>${base.notes}</small>${base.sources?.map((u, i) => html` <a href="${safeUrl(u)}" target="_blank" rel="noopener noreferrer">[${i + 1}]</a>`)}</td>
        <td>${d.overridden ? html`<button class="link" data-act="reset-rocket" data-id="${d.id}">reset</button>` : ''}</td>
      </tr>`
    })}
    </tbody>
  </table></div>
  <h4>Machines</h4>`
}

function contentsTable(catalog) {
  const kinds = ['fuse', 'seed', 'larva', 'egg', 'food', 'dna']
  const items = [...catalog.contents].sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.stat.localeCompare(b.stat) || a.pct - b.pct)
  return html`
  <details class="contents"><summary>Fuse, seed, larva and egg multipliers (${items.length}, game files via <a href="${safeUrl(catalog.contentsSource)}" target="_blank" rel="noopener noreferrer">pindrop.gg</a>)</summary>
    <div class="table-wrap"><table class="machines datatable">
      <thead><tr><th>Item</th><th>Kind</th><th>Boosts</th><th class="r">%</th><th class="r">× alone</th></tr></thead>
      <tbody>${items.map(c => html`<tr data-key="ct-${c.id}"><td>${c.name}</td><td>${c.kind}</td><td>${catalog.stats[c.stat]?.label ?? c.stat}</td><td class="r">${c.pct}</td><td class="r">${+(c.pct / 100).toPrecision(6)}</td></tr>`)}</tbody>
    </table></div>
  </details>`
}

export function safeUrl(u) {
  try {
    const url = new URL(u)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '#'
  } catch { return '#' }
}
