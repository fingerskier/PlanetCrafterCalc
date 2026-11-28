// Mobile / simple layout: sticky summary, three tabs (World, Build, Results).
import { html } from './dom.js'
import { CATEGORY_ORDER, CATEGORY_LABEL } from '../lib/catalog.js'
import { fromBase } from '../lib/units.js'
import { fmtStat, fmtRate, fmtKW, fmtEta, outputSummary, STAT_ORDER } from './fmt.js'

export function simpleView(state, vm, catalog, ui) {
  return html`
  <div class="simple">
    ${summaryBar(vm, catalog)}
    <nav class="tabs" role="tablist">
      ${['world', 'build', 'results'].map(t => html`<button role="tab" data-act="simple-tab" data-tab="${t}" aria-selected="${ui.simpleTab === t}" class="${ui.simpleTab === t ? 'on' : ''}">${{ world: 'World', build: 'Build', results: 'Results' }[t]}</button>`)}
    </nav>
    <section class="tab-body">
      ${ui.simpleTab === 'world' ? worldTab(state, vm, catalog, ui) : ui.simpleTab === 'build' ? buildTab(state, vm, catalog, ui) : resultsTab(vm, catalog)}
    </section>
  </div>`
}

function summaryBar(vm, catalog) {
  const e = vm.now.energy, p = vm.plan.energy
  const n = vm.nextPlan
  return html`
  <div class="summary" data-testid="summary">
    <div class="sum-cell ${e.powered ? '' : 'bad'}"><span class="k">Power now</span><b>${fmtKW(e.net)}</b></div>
    <div class="sum-cell ${p.powered ? '' : 'bad'}"><span class="k">Power plan</span><b>${fmtKW(p.net)}</b></div>
    <div class="sum-cell"><span class="k">Ti plan</span><b>${fmtRate(catalog, 'ti', vm.plan.rates.ti)}</b></div>
    <div class="sum-cell"><span class="k">${n ? n.name : 'Next stage'}</span><b>${n ? fmtEta(n.seconds) : '—'}</b></div>
  </div>`
}

export function worldInputs(state, vm, catalog, ui) {
  return html`
  <div class="world-grid">
    ${['oxygen', 'heat', 'pressure', 'plants', 'insects', 'animals'].map(s => {
      const st = catalog.stats[s]
      const unit = ui.units[s] ?? st.ladder[0].unit
      const v = fromBase(st.ladder, state.world[s], unit)
      return html`
      <label class="field">
        <span>${st.label}</span>
        <span class="with-unit">
          <input type="text" inputmode="decimal" data-act="world" data-stat="${s}" data-focus-key="world-${s}" value="${+v.toPrecision(6)}" aria-label="${st.label} value">
          <select data-act="unit" data-stat="${s}" aria-label="${st.label} unit">
            ${st.ladder.map(l => html`<option ${l.unit === unit ? 'selected' : ''}>${l.unit}</option>`)}
          </select>
        </span>
      </label>`
    })}
    <div class="field derived"><span>Biomass</span><b>${fmtStat(catalog, 'biomass', vm.world.biomass)}</b></div>
    <div class="field derived"><span>Terraformation</span><b data-testid="world-ti">${fmtStat(catalog, 'ti', vm.world.ti)}</b></div>
  </div>`
}

function worldTab(state, vm, catalog, ui) {
  return html`
  <p class="hint">Read these from the terraformation screen in-game. Values accept units, e.g. <code>12.5 nK</code>.</p>
  ${worldInputs(state, vm, catalog, ui)}
  <label class="field inline"><span>Terraformation speed (custom game)</span>
    <input type="text" inputmode="decimal" data-act="setting-num" data-key="globalFactor" data-focus-key="gf" value="${state.settings.globalFactor}"> ×</label>`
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
    <details class="cat" ${ui.openCats.has(cat) ? 'open' : ''} data-cat="${cat}">
      <summary>${CATEGORY_LABEL[cat]} <span class="badge">${owned}</span></summary>
      <ul class="mlist">
        ${ms.map(m => {
          const n = counts[m.id] ?? 0
          const d = vm.delta[m.id]
          return html`
          <li class="mrow">
            <div class="mname"><b>${m.name}</b><small>${fmtKW(m.energy)}${outputSummary(catalog, m) ? ' · ' + outputSummary(catalog, m) : ''}</small></div>
            <div class="stepper">
              <button data-act="inc" data-which="${which}" data-id="${m.id}" data-by="-1" aria-label="Remove one ${m.name}" ${n ? '' : 'disabled'}>−</button>
              <input type="text" inputmode="numeric" data-act="count" data-which="${which}" data-id="${m.id}" data-focus-key="c-${which}-${m.id}" value="${n}" aria-label="${m.name} count">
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
    ${!vm.plan.energy.powered ? html`<p class="warn">Plan is short ${fmtKW(-vm.plan.energy.net)}. ${energyFixText(vm)}</p>` : ''}
  </div>
  <div class="card">
    <h3>Rates</h3>
    <table class="cmp"><thead><tr><th></th><th>Now</th><th>Plan</th></tr></thead><tbody>
      ${STAT_ORDER.map(s => row(catalog.stats[s].label, fmtRate(catalog, s, vm.now.rates[s]), fmtRate(catalog, s, vm.plan.rates[s])))}
    </tbody></table>
  </div>
  <div class="card">
    <h3>Next stages</h3>
    <table class="cmp"><thead><tr><th></th><th>Now</th><th>Plan</th></tr></thead><tbody>
      ${vm.etasPlan.filter(e => !e.reached).slice(0, 5).map(e => row(e.name, fmtEta(vm.etasNow.find(x => x.id === e.id).seconds), fmtEta(e.seconds)))}
    </tbody></table>
  </div>`
}

export function energyFixText(vm) {
  const opts = vm.energyFix.filter(f => f.count).slice(0, 3).map(f => `${f.count}× ${f.machine.name}`)
  return opts.length ? `Add any of: ${opts.join(', ')}.` : ''
}
