// Desktop / detailed layout: world + modifiers | machine table | results, plus a Data tab.
import { html } from './dom.js'
import { CATEGORY_ORDER, CATEGORY_LABEL } from '../lib/catalog.js'
import { fmtStat, fmtRate, fmtKW, fmtEta, outputSummary, signed, STAT_ORDER } from './fmt.js'
import { worldInputs, energyFixText } from './simple.js'
import { dataView } from './data.js'

export function detailedView(state, vm, catalog, ui) {
  return html`
  <div class="detailed">
    <nav class="tabs top" role="tablist">
      ${['planner', 'data'].map(t => html`<button role="tab" data-act="detailed-tab" data-tab="${t}" aria-selected="${ui.detailedTab === t}" class="${ui.detailedTab === t ? 'on' : ''}">${{ planner: 'Planner', data: 'Machine data' }[t]}</button>`)}
    </nav>
    ${ui.detailedTab === 'data' ? dataView(state, vm, catalog, ui) : planner(state, vm, catalog, ui)}
  </div>`
}

function planner(state, vm, catalog, ui) {
  return html`
  <div class="cols">
    <aside class="col left">
      <div class="card"><h3>World now</h3>${worldInputs(state, vm, catalog, ui)}</div>
      ${modifiersCard(state, catalog)}
      <div class="card"><h3>Settings</h3>
        <label class="field inline"><span>Terraformation speed</span>
          <input type="text" inputmode="decimal" data-act="setting-num" data-key="globalFactor" data-focus-key="gf" value="${state.settings.globalFactor}"> ×</label>
        <label class="check"><input type="checkbox" data-act="setting-bool" data-key="haltWhenUnpowered" ${state.settings.haltWhenUnpowered ? 'checked' : ''}> Powered machines stop on energy deficit</label>
      </div>
    </aside>
    <main class="col mid">${machineTable(state, vm, catalog, ui)}</main>
    <aside class="col right">
      ${energyCard(vm)}
      ${ratesCard(vm, catalog)}
      ${stagesCard(state, vm, catalog)}
      ${solverCard(state, vm, catalog)}
    </aside>
  </div>`
}

function modifiersCard(state, catalog) {
  if (!catalog.modifiers.length) return ''
  return html`
  <div class="card"><h3>Boosts</h3>
    <table class="mods"><thead><tr><th>Boost</th><th>Now</th><th>Plan</th></tr></thead><tbody>
    ${catalog.modifiers.map(d => html`
      <tr title="${d.notes ?? ''}">
        <td>${d.name}<small>${d.value == null ? 'value unknown' : `${d.mode === 'multiplicative' ? '×' : '+'}${d.value}% ${d.stats.map(s => catalog.stats[s].short).join('/')}`}</small></td>
        <td><input type="text" inputmode="numeric" class="num" data-act="mod" data-which="modsCurrent" data-id="${d.id}" data-focus-key="mc-${d.id}" value="${state.modsCurrent[d.id] ?? 0}" aria-label="${d.name} now"></td>
        <td><input type="text" inputmode="numeric" class="num" data-act="mod" data-which="modsPlanned" data-id="${d.id}" data-focus-key="mp-${d.id}" value="${state.modsPlanned[d.id] ?? 0}" aria-label="${d.name} plan"></td>
      </tr>`)}
    </tbody></table>
  </div>`
}

function machineTable(state, vm, catalog, ui) {
  const q = ui.filter.trim().toLowerCase()
  const rows = vm.machines.filter(m =>
    (ui.category === 'all' || m.category === ui.category) &&
    (!q || m.name.toLowerCase().includes(q)) &&
    (!ui.ownedOnly || state.current[m.id] || state.planned[m.id]))
  return html`
  <div class="card">
    <div class="toolbar">
      <input type="search" placeholder="Filter machines…" data-act="filter" data-focus-key="filter" value="${ui.filter}" aria-label="Filter machines">
      <div class="chips">
        ${['all', ...CATEGORY_ORDER].map(c => html`<button class="chip ${ui.category === c ? 'on' : ''}" data-act="category" data-cat="${c}">${c === 'all' ? 'All' : CATEGORY_LABEL[c]}</button>`)}
      </div>
      <label class="check"><input type="checkbox" data-act="owned-only" ${ui.ownedOnly ? 'checked' : ''}> Owned/planned only</label>
      <button class="link" data-act="copy-plan">Plan = current</button>
    </div>
    <table class="machines" data-testid="machine-table">
      <thead><tr><th>Machine</th><th class="r">Energy</th><th>Output /s (each)</th><th class="r">Now</th><th class="r">Plan</th><th class="r">Δ</th><th title="Data confidence">Data</th></tr></thead>
      <tbody>
      ${CATEGORY_ORDER.map(cat => {
        const ms = rows.filter(m => m.category === cat)
        if (!ms.length) return ''
        return html`<tr class="group"><th colspan="7">${CATEGORY_LABEL[cat]}</th></tr>
        ${ms.map(m => {
          const d = vm.delta[m.id] ?? 0
          return html`<tr>
            <td>${m.name}${m.unlock ? html`<small>Unlock: ${m.unlock}</small>` : ''}</td>
            <td class="r ${m.energy > 0 ? 'pos' : m.energy < 0 ? 'neg' : ''}">${m.energyKnown || m.overridden ? fmtKW(m.energy) : '?'}</td>
            <td class="out">${outputSummary(catalog, m) || '—'}</td>
            <td class="r">${countCell('current', m, state.current[m.id] ?? 0)}</td>
            <td class="r">${countCell('planned', m, state.planned[m.id] ?? 0)}</td>
            <td class="r delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d ? signed(d) : ''}</td>
            <td><span class="conf ${m.overridden ? 'ovr' : m.confidence}" title="${m.overridden ? 'Your override' : `${m.confidence} confidence — see Machine data`}">${m.overridden ? 'edit' : m.confidence}</span></td>
          </tr>`
        })}`
      })}
      </tbody>
    </table>
  </div>`
}

function countCell(which, m, n) {
  return html`<span class="stepper sm">
    <button data-act="inc" data-which="${which}" data-id="${m.id}" data-by="-1" aria-label="Remove one ${m.name} (${which})" ${n ? '' : 'disabled'}>−</button>
    <input type="text" inputmode="numeric" data-act="count" data-which="${which}" data-id="${m.id}" data-focus-key="d-${which}-${m.id}" value="${n}" aria-label="${m.name} ${which === 'current' ? 'now' : 'plan'}">
    <button data-act="inc" data-which="${which}" data-id="${m.id}" data-by="1" aria-label="Add one ${m.name} (${which})">+</button>
  </span>`
}

function energyCard(vm) {
  const n = vm.now.energy, p = vm.plan.energy
  const pct = e => (e.produced ? Math.min(100, (e.consumed / e.produced) * 100) : e.consumed ? 100 : 0)
  return html`
  <div class="card"><h3>Power</h3>
    <table class="cmp"><thead><tr><th></th><th>Now</th><th>Plan</th><th>Δ</th></tr></thead><tbody>
      <tr><th>Produced</th><td>${fmtKW(n.produced)}</td><td>${fmtKW(p.produced)}</td><td>${fmtKW(p.produced - n.produced)}</td></tr>
      <tr><th>Consumed</th><td>${fmtKW(-n.consumed)}</td><td>${fmtKW(-p.consumed)}</td><td>${fmtKW(n.consumed - p.consumed)}</td></tr>
      <tr><th>Net</th><td class="${n.powered ? 'pos' : 'neg'}" data-testid="net-now">${fmtKW(n.net)}</td><td class="${p.powered ? 'pos' : 'neg'}" data-testid="net-plan">${fmtKW(p.net)}</td><td>${fmtKW(p.net - n.net)}</td></tr>
    </tbody></table>
    <div class="meter" title="Plan load"><div style="width:${pct(p).toFixed(1)}%" class="${p.powered ? '' : 'over'}"></div></div>
    ${!p.powered ? html`<p class="warn">Plan short ${fmtKW(-p.net)}. ${energyFixText(vm)}</p>` : ''}
  </div>`
}

function ratesCard(vm, catalog) {
  return html`
  <div class="card"><h3>Rates /s</h3>
    <table class="cmp"><thead><tr><th></th><th>Now</th><th>Plan</th><th>×</th></tr></thead><tbody>
      ${STAT_ORDER.map(s => {
        const a = vm.now.rates[s], b = vm.plan.rates[s]
        return html`<tr><th>${catalog.stats[s].label}</th><td>${fmtRate(catalog, s, a)}</td><td>${fmtRate(catalog, s, b)}</td><td>${a > 0 ? (b / a).toFixed(2) : b > 0 ? 'new' : ''}</td></tr>`
      })}
    </tbody></table>
  </div>`
}

function stagesCard(state, vm, catalog) {
  return html`
  <div class="card"><h3>Stages</h3>
    <table class="cmp stages"><thead><tr><th>Stage</th><th>At</th><th>Now</th><th>Plan</th></tr></thead><tbody>
      ${vm.etasPlan.map(e => {
        const en = vm.etasNow.find(x => x.id === e.id)
        return html`<tr class="${e.reached ? 'done' : ''} ${vm.target?.id === e.id ? 'target' : ''}">
          <th><button class="link" data-act="target" data-id="${e.id}" title="Use as solver target">${e.name}</button></th>
          <td>${fmtStat(catalog, e.stat, e.threshold)}</td><td>${fmtEta(en.seconds)}</td><td>${fmtEta(e.seconds)}</td></tr>`
      })}
    </tbody></table>
  </div>`
}

function solverCard(state, vm, catalog) {
  const s = vm.solver
  if (!s) return ''
  return html`
  <div class="card"><h3>Reach ${s.target.name} in
    <input type="text" inputmode="decimal" class="num" data-act="setting-num" data-key="targetHours" data-focus-key="th" value="${state.settings.targetHours}" aria-label="Target hours"> h</h3>
    <p class="hint">Extra machines needed on top of the plan (one type alone), with energy cost.</p>
    <table class="cmp"><thead><tr><th>Machine</th><th>Add</th><th>Energy</th></tr></thead><tbody>
      ${s.rows.slice(0, 8).map(r => html`<tr><th>${r.machine.name}</th><td>${r.need.count}</td><td>${fmtKW(r.need.energy)}</td></tr>`)}
    </tbody></table>
    <p class="hint">Needs ${fmtRate(catalog, s.target.stat, s.rows[0]?.need.needRate ?? 0)} ${catalog.stats[s.target.stat].label}.</p>
  </div>`
}
