// Mobile / simple layout: sticky summary, three tabs (World, Build, Results).
import { html } from './dom.js'
import { CATEGORY_ORDER, CATEGORY_LABEL } from '../lib/catalog.js'
import { fromBase } from '../lib/units.js'
import { fmtStat, fmtRate, fmtKW, fmtKWAbs, fmtEta, outputSummary, statOrder, OUT_ORDER } from './fmt.js'

export function simpleView(state, vm, catalog, ui) {
  const tabs = { world: 'World', build: 'Build', results: 'Results' }
  return html`
  <div class="simple">
    ${summaryBar(vm, catalog)}
    <nav class="tabs" role="tablist">
      ${Object.entries(tabs).map(([t, label]) => html`<button role="tab" data-key="tab-${t}" data-act="simple-tab" data-tab="${t}" aria-selected="${ui.simpleTab === t}" class="${ui.simpleTab === t ? 'on' : ''}">${label}</button>`)}
    </nav>
    <section class="tab-body" data-key="body-${ui.simpleTab}">
      ${ui.simpleTab === 'world' ? worldTab(state, vm, catalog, ui) : ui.simpleTab === 'build' ? buildTab(state, vm, catalog, ui) : resultsTab(vm, catalog)}
    </section>
  </div>`
}

function summaryBar(vm, catalog) {
  const e = vm.now.energy, p = vm.plan.energy, n = vm.nextPlan
  return html`
  <div class="summary" data-testid="summary">
    <div class="sum-cell ${e.powered || !e.consumed ? '' : 'bad'}"><span class="k">Power now</span><b>${fmtKW(e.net)}</b></div>
    <div class="sum-cell ${p.powered || !p.consumed ? '' : 'bad'}"><span class="k">Power plan</span><b>${fmtKW(p.net)}</b></div>
    <div class="sum-cell"><span class="k">Ti plan</span><b>${fmtRate(catalog, 'ti', vm.plan.rates.ti)}</b></div>
    <div class="sum-cell"><span class="k">${n ? n.name : 'Next stage'}</span><b>${n ? fmtEta(n.seconds) : '—'}</b></div>
  </div>`
}

export function planetSelect(state, catalog) {
  return html`<label class="field"><span>Planet</span>
    <select data-act="setting-str" data-key="planet" aria-label="Planet">
      ${catalog.planets.map(p => html`<option value="${p.id}" ${p.id === state.settings.planet ? 'selected' : ''}>${p.name}</option>`)}
    </select></label>`
}

export function worldInputs(state, vm, catalog, ui) {
  const stats = OUT_ORDER.filter(s => s !== 'purification' || vm.planet.purification)
  return html`
  <div class="world-grid">
    ${stats.map(s => {
      const st = catalog.stats[s]
      const unit = ui.units[s] ?? st.ladder[0].unit
      const v = fromBase(st.ladder, state.world[s], unit)
      return html`
      <label class="field" data-key="w-${s}">
        <span>${st.label}</span>
        <span class="with-unit">
          <input type="text" inputmode="decimal" data-act="world" data-stat="${s}" value="${+v.toPrecision(6)}" aria-label="${st.label} value">
          <select data-act="unit" data-stat="${s}" aria-label="${st.label} unit">
            ${st.ladder.map(l => html`<option ${l.unit === unit ? 'selected' : ''}>${l.unit}</option>`)}
          </select>
        </span>
      </label>`
    })}
    <div class="field derived" data-key="w-bio"><span>Biomass</span><b>${fmtStat(catalog, 'biomass', vm.world.biomass)}</b></div>
    <div class="field derived" data-key="w-ti"><span>Terraformation</span><b data-testid="world-ti">${fmtStat(catalog, 'ti', vm.world.ti)}</b></div>
  </div>`
}

function worldTab(state, vm, catalog, ui) {
  return html`
  <p class="hint">Read these off the in-game terraformation screen. You can type a unit with the number, e.g. <code>12.5 nK</code>.</p>
  ${planetSelect(state, catalog)}
  ${worldInputs(state, vm, catalog, ui)}
  <label class="field inline"><span>Terraformation pace (custom game)</span>
    <input type="text" inputmode="decimal" data-act="setting-num" data-key="globalFactor" value="${state.settings.globalFactor}" aria-label="Terraformation pace"> ×</label>`
}

function buildTab(state, vm, catalog, ui) {
  const which = ui.simpleEditing
  const counts = which === 'current' ? state.current : state.planned
  return html`
  <div class="seg" role="group" aria-label="Edit which build">
    <button data-act="simple-edit" data-which="current" class="${which === 'current' ? 'on' : ''}" aria-pressed="${which === 'current'}">Built now</button>
    <button data-act="simple-edit" data-which="planned" class="${which === 'planned' ? 'on' : ''}" aria-pressed="${which === 'planned'}">Plan</button>
  </div>
  ${which === 'planned' ? html`<button class="link" data-act="copy-plan">Reset plan to current build</button>` : ''}
  ${CATEGORY_ORDER.map(cat => {
    const ms = vm.machines.filter(m => m.category === cat)
    if (!ms.length) return ''
    const owned = ms.reduce((a, m) => a + (counts[m.id] ?? 0), 0)
    return html`
    <details class="cat" data-key="cat-${cat}" ${ui.openCats.has(cat) ? 'open' : ''} data-cat="${cat}">
      <summary>${CATEGORY_LABEL[cat]} <span class="badge">${owned}</span></summary>
      <ul class="mlist">
        ${ms.map(m => {
          const n = counts[m.id] ?? 0
          const d = vm.delta[m.id]
          const summary = outputSummary(catalog, m)
          return html`
          <li class="mrow" data-key="m-${m.id}">
            <div class="mname"><b>${m.name}</b><small>${fmtKW(m.energy)}${summary ? ' · ' + summary : ''}</small></div>
            <div class="stepper">
              <button data-act="inc" data-which="${which}" data-id="${m.id}" data-by="-1" aria-label="Remove one ${m.name}" ${n ? '' : 'disabled'}>−</button>
              <input type="text" inputmode="numeric" data-act="count" data-which="${which}" data-id="${m.id}" value="${n}" aria-label="${m.name} count">
              <button data-act="inc" data-which="${which}" data-id="${m.id}" data-by="1" aria-label="Add one ${m.name}">+</button>
            </div>
            ${which === 'planned' && d ? html`<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${d}</span>` : ''}
          </li>`
        })}
      </ul>
    </details>`
  })}`
}

function resultsTab(vm, catalog) {
  const row = (label, a, b) => html`<tr><th>${label}</th><td>${a}</td><td>${b}</td></tr>`
  return html`
  <div class="card">
    <h3>Power</h3>
    <table class="cmp"><thead><tr><th></th><th>Now</th><th>Plan</th></tr></thead><tbody>
      ${row('Produced', fmtKW(vm.now.energy.produced), fmtKW(vm.plan.energy.produced))}
      ${row('Consumed', fmtKW(-vm.now.energy.consumed), fmtKW(-vm.plan.energy.consumed))}
      ${row('Net', fmtKW(vm.now.energy.net), fmtKW(vm.plan.energy.net))}
    </tbody></table>
    ${powerWarning(vm)}
  </div>
  <div class="card">
    <h3>Rates</h3>
    <table class="cmp"><thead><tr><th></th><th>Now</th><th>Plan</th></tr></thead><tbody>
      ${statOrder(vm).map(s => row(catalog.stats[s].label, fmtRate(catalog, s, vm.now.rates[s]), fmtRate(catalog, s, vm.plan.rates[s])))}
    </tbody></table>
  </div>
  <div class="card">
    <h3>Next stages</h3>
    ${vm.etasPlan.length ? html`<table class="cmp"><thead><tr><th></th><th>Now</th><th>Plan</th></tr></thead><tbody>
      ${vm.etasPlan.filter(e => !e.reached).slice(0, 5).map(e => row(e.name, fmtEta(vm.etasNow.find(x => x.id === e.id).seconds), fmtEta(e.seconds)))}
    </tbody></table>` : html`<p class="hint">No stage data for ${vm.planet.name}. Set a custom target in the Detailed layout.</p>`}
  </div>`
}

export function powerWarning(vm) {
  const p = vm.plan.energy
  if (p.powered || !p.consumed) return ''
  const opts = vm.energyFix.slice(0, 3).map(f => `${f.count}× ${f.machine.name}`)
  return html`<p class="warn" data-testid="power-warning">${p.net === 0 ? 'Plan is exactly balanced. Machines need a surplus, so oxygen, heat and pressure stop.' : `Plan is short ${fmtKWAbs(p.net)}, so oxygen, heat and pressure stop.`} ${opts.length ? `Fix: add any of ${opts.join(', ')}.` : ''}</p>`
}
