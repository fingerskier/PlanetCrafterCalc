// Desktop / detailed layout: world + boosts | machine table | results, plus a Machine data tab.
import { html } from './dom.js'
import { CATEGORY_ORDER, CATEGORY_LABEL } from '../lib/catalog.js'
import { fmtStat, fmtRate, fmtKW, fmtEta, fmtX, outputSummary, signed, statOrder, inputValue } from './fmt.js'
import { boostableStats } from '../lib/catalog.js'
import { worldInputs, planetSelect, powerWarning } from './simple.js'
import { dataView } from './data.js'

export function detailedView(state, vm, catalog, ui) {
  const tabs = { planner: 'Planner', data: 'Machine data' }
  return html`
  <div class="detailed">
    <nav class="tabs top" role="tablist">
      ${Object.entries(tabs).map(([t, label]) => html`<button role="tab" data-key="dtab-${t}" data-act="detailed-tab" data-tab="${t}" aria-selected="${ui.detailedTab === t}" class="${ui.detailedTab === t ? 'on' : ''}">${label}</button>`)}
    </nav>
    <div data-key="dbody-${ui.detailedTab}">${ui.detailedTab === 'data' ? dataView(state, vm, catalog, ui) : planner(state, vm, catalog, ui)}</div>
  </div>`
}

function planner(state, vm, catalog, ui) {
  const st = state.settings
  return html`
  ${multDatalists(catalog)}
  <div class="cols">
    <aside class="col left">
      <div class="card"><h3>World now</h3>${planetSelect(state, catalog)}${worldInputs(state, vm, catalog, ui)}</div>
      ${rocketsCard(state, vm, catalog)}
      <div class="card"><h3>Settings</h3>
        <label class="field inline"><span>Terraformation pace</span>
          <input type="text" inputmode="decimal" class="num" data-act="setting-num" data-key="globalFactor" value="${st.globalFactor}" aria-label="Terraformation pace"> ×</label>
        <label class="field inline"><span>Power consumption</span>
          <input type="text" inputmode="decimal" class="num" data-act="setting-num" data-key="powerFactor" value="${st.powerFactor}" aria-label="Power consumption factor"> ×</label>
        <label class="check"><input type="checkbox" data-act="setting-bool" data-key="haltWhenUnpowered" ${st.haltWhenUnpowered ? 'checked' : ''}> Apply power cutoff (O₂/heat/pressure stop without surplus)</label>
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

function rocketsCard(state, vm, catalog) {
  const defs = vm.rocketDefs.filter(d => vm.planet.purification || !d.stats.includes('purification'))
  if (!defs.length) return ''
  return html`
  <div class="card"><h3>Rockets launched</h3>
    <p class="hint">Each rocket multiplies its stat across the planet. Rockets of the same kind add up (one gives ×10, two give ×20).</p>
    <table class="mods"><thead><tr><th>Rocket</th><th>Now</th><th>Plan</th></tr></thead><tbody>
    ${defs.map(d => html`
      <tr data-key="r-${d.id}" title="${d.notes ?? ''}">
        <td>${d.name}<small>${d.value == null ? 'value unknown (set it in Machine data)' : `${fmtX(d.value)} ${d.stats.map(s => catalog.stats[s].short).join('/')} each`} · <span class="conf ${d.overridden ? 'ovr' : d.confidence}">${d.overridden ? 'edit' : d.confidence}</span></small></td>
        <td><input type="text" inputmode="numeric" class="num" data-act="mod" data-which="modsCurrent" data-id="${d.id}" value="${state.modsCurrent[d.id] ?? 0}" aria-label="${d.name} now"></td>
        <td><input type="text" inputmode="numeric" class="num" data-act="mod" data-which="modsPlanned" data-id="${d.id}" value="${state.modsPlanned[d.id] ?? 0}" aria-label="${d.name} plan"></td>
      </tr>`)}
    </tbody></table>
  </div>`
}

function machineTable(state, vm, catalog, ui) {
  const q = ui.filter.trim().toLowerCase()
  if (ui.category !== 'all' && !vm.machines.some(m => m.category === ui.category)) ui.category = 'all'
  const rows = vm.machines.filter(m =>
    (ui.category === 'all' || m.category === ui.category) &&
    (!q || m.name.toLowerCase().includes(q)) &&
    (!ui.ownedOnly || state.current[m.id] || state.planned[m.id]))
  const cats = CATEGORY_ORDER.filter(c => vm.machines.some(m => m.category === c))
  if (ui.category !== 'all' && !cats.includes(ui.category)) ui.category = 'all'
  return html`
  <div class="card">
    <div class="toolbar">
      <input type="search" placeholder="Filter machines…" data-act="filter" value="${ui.filter}" aria-label="Filter machines">
      <div class="chips">
        ${['all', ...cats].map(c => html`<button class="chip ${ui.category === c ? 'on' : ''}" data-key="chip-${c}" data-act="category" data-cat="${c}" aria-pressed="${ui.category === c}">${c === 'all' ? 'All' : CATEGORY_LABEL[c]}</button>`)}
      </div>
      <label class="check"><input type="checkbox" data-act="owned-only" ${ui.ownedOnly ? 'checked' : ''}> Owned/planned only</label>
      <button class="link" data-act="copy-plan">Plan = current</button>
    </div>
    <p class="hint">× is a machine's multiplier for each stat: the % of the seeds, larvae, eggs or fuses boosting it, added up and divided by 100. The game uses it in place of ×1, so one O₂ fuse is ×5 and two are ×10. A fuse boosts only its own stat; for example, a pressure fuse on a T5 Heater raises pressure, not heat. Machines that need seeds or larvae produce nothing when empty; enter ×0 for those. Each × field suggests values from the game files; the full list is in Machine data.</p>
    <div class="table-wrap"><table class="machines" data-testid="machine-table">
      <thead><tr><th>Machine</th><th class="r">Energy</th><th>Output /s (each)</th><th class="r">Now</th><th class="r">×</th><th class="r">Plan</th><th class="r">×</th><th class="r">Δ</th><th title="Data confidence">Data</th></tr></thead>
      <tbody>
      ${CATEGORY_ORDER.map(cat => {
        const ms = rows.filter(m => m.category === cat)
        if (!ms.length) return ''
        return html`<tr class="group" data-key="g-${cat}"><th colspan="9">${CATEGORY_LABEL[cat]}</th></tr>
        ${ms.map(m => {
          const d = vm.delta[m.id] ?? 0
          return html`<tr data-key="m-${m.id}">
            <td>${m.name}${m.slots ? html` <span class="tag" title="Item slots: seeds, larvae, eggs etc. Their multipliers add up.">${m.slots} slot${m.slots > 1 ? 's' : ''}</span>` : ''}${vm.locked[m.id] === false ? html` <span class="tag locked" title="Not unlocked at your current world values">locked</span>` : ''}${m.unlock ? html`<small>Unlock: ${m.unlock}</small>` : ''}</td>
            <td class="r ${m.energy > 0 ? 'pos' : m.energy < 0 ? 'neg' : ''}">${fmtKW(m.energy)}</td>
            <td class="out">${outputSummary(catalog, m) || (m.energy > 0 ? 'Energy' : '—')}</td>
            <td class="r">${countCell('current', m, state.current[m.id] ?? 0)}</td>
            <td class="r">${boostCell('boostCurrent', m, state.boostCurrent[m.id])}</td>
            <td class="r">${countCell('planned', m, state.planned[m.id] ?? 0)}</td>
            <td class="r">${boostCell('boostPlanned', m, state.boostPlanned[m.id])}</td>
            <td class="r delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d ? signed(d) : ''}</td>
            <td><span class="conf ${m.overridden ? 'ovr' : m.confidence}" title="${m.overridden ? 'Your override' : `${m.confidence} confidence. Sources are in Machine data.`}">${m.overridden ? 'edit' : m.confidence}</span></td>
          </tr>`
        })}`
      })}
      </tbody>
    </table></div>
  </div>`
}

function countCell(which, m, n) {
  const label = which === 'current' ? 'now' : 'plan'
  return html`<span class="stepper sm">
    <button data-act="inc" data-which="${which}" data-id="${m.id}" data-by="-1" aria-label="Remove one ${m.name} (${label})" ${n ? '' : 'disabled'}>−</button>
    <input type="text" inputmode="numeric" data-act="count" data-which="${which}" data-id="${m.id}" value="${n}" aria-label="${m.name} ${label}">
    <button data-act="inc" data-which="${which}" data-id="${m.id}" data-by="1" aria-label="Add one ${m.name} (${label})">+</button>
  </span>`
}

function boostCell(which, m, b = {}) {
  const stats = boostableStats(m)
  const label = which === 'boostCurrent' ? 'now' : 'plan'
  return html`<span class="boosts">${stats.map(s => html`<label class="boost" title="${s} multiplier">${stats.length > 1 ? html`<small>${s.slice(0, 4)}</small>` : ''}<input type="text" inputmode="decimal" class="num xs" list="mult-${s}" data-act="boost" data-which="${which}" data-id="${m.id}" data-stat="${s}" value="${b[s] ?? 1}" aria-label="${m.name} ${s} multiplier (${label})"></label>`)}</span>`
}

function energyCard(vm) {
  const n = vm.now.energy, p = vm.plan.energy
  const pct = e => (e.produced ? Math.min(100, (e.consumed / e.produced) * 100) : e.consumed ? 100 : 0)
  return html`
  <div class="card"><h3>Power</h3>
    <table class="cmp"><thead><tr><th></th><th>Now</th><th>Plan</th><th>Δ</th></tr></thead><tbody>
      <tr><th>Produced</th><td>${fmtKW(n.produced)}</td><td>${fmtKW(p.produced)}</td><td>${fmtKW(p.produced - n.produced)}</td></tr>
      <tr><th>Consumed</th><td>${fmtKW(-n.consumed)}</td><td>${fmtKW(-p.consumed)}</td><td>${fmtKW(n.consumed - p.consumed)}</td></tr>
      <tr><th>Net</th><td class="${n.powered ? 'pos' : n.consumed ? 'neg' : ''}" data-testid="net-now">${fmtKW(n.net)}</td><td class="${p.powered ? 'pos' : p.consumed ? 'neg' : ''}" data-testid="net-plan">${fmtKW(p.net)}</td><td>${fmtKW(p.net - n.net)}</td></tr>
    </tbody></table>
    <div class="meter" title="Plan load"><div style="width:${pct(p).toFixed(1)}%" class="${p.powered ? '' : 'over'}"></div></div>
    ${powerWarning(vm)}
  </div>`
}

function ratesCard(vm, catalog) {
  return html`
  <div class="card"><h3>Rates /s</h3>
    <table class="cmp"><thead><tr><th></th><th>Now</th><th>Plan</th><th>Change</th></tr></thead><tbody>
      ${statOrder(vm).map(s => {
        const a = vm.now.rates[s], b = vm.plan.rates[s]
        return html`<tr data-key="rate-${s}"><th>${catalog.stats[s].label}</th><td>${fmtRate(catalog, s, a)}</td><td>${fmtRate(catalog, s, b)}</td><td>${a > 0 ? fmtX(b / a) : b > 0 ? 'new' : ''}</td></tr>`
      })}
    </tbody></table>
  </div>`
}

function stagesCard(state, vm, catalog) {
  return html`
  <div class="card"><h3>Stages · ${vm.planet.name}</h3>
    ${vm.planet.stagesNote ? html`<p class="hint">${vm.planet.stagesNote}</p>` : ''}
    <table class="cmp stages"><thead><tr><th>Stage</th><th>At</th><th>Now</th><th>Plan</th></tr></thead><tbody>
      ${vm.etasPlan.map(e => {
        const en = vm.etasNow.find(x => x.id === e.id)
        const on = vm.chosenTarget === e.id
        return html`<tr data-key="st-${e.id}" class="${e.reached ? 'done' : ''} ${vm.target?.id === e.id ? 'target' : ''}">
          <th><button class="link" data-act="target" data-id="${e.id}" aria-pressed="${on}" title="${on ? 'Clear solver target' : 'Use as solver target'}">${e.name}</button>${e.confidence && e.confidence !== 'high' ? html` <span class="conf ${e.confidence}">${e.confidence}</span>` : ''}</th>
          <td>${fmtStat(catalog, e.stat, e.threshold)}</td><td>${fmtEta(en.seconds)}</td><td>${fmtEta(e.seconds)}</td></tr>`
      })}
    </tbody></table>
    <label class="field inline"><span>Custom target</span>
      <input type="text" inputmode="decimal" data-act="custom-target" value="${state.settings.customTargetTi ? inputValue(catalog.stats.ti.ladder, state.settings.customTargetTi) : ''}" placeholder="e.g. 5 GTi" aria-label="Custom Ti target"></label>
  </div>`
}

function solverCard(state, vm, catalog) {
  const s = vm.solver
  if (!s) return ''
  return html`
  <div class="card"><h3>Reach ${s.target.name} in
    <input type="text" inputmode="decimal" class="num" data-act="setting-num" data-key="targetHours" value="${state.settings.targetHours}" aria-label="Target hours"> h</h3>
    <p class="hint">Extra machines of a single type to add on top of the plan, using the × set in its Plan column. Options that keep power positive come first; "Net after" shows power once they're added.</p>
    <label class="check"><input type="checkbox" data-act="setting-bool" data-key="solverUnlockedOnly" ${state.settings.solverUnlockedOnly ? 'checked' : ''}> Only machines unlocked at current world values</label>
    ${s.onTrack ? html`<p class="ok" data-testid="solver-ok">The plan already gets there in time (${fmtEta(vm.etasPlan.find(e => e.id === s.target.id)?.seconds)}).</p>`
      : s.rows.length ? '' : html`<p class="hint">No machine can get there alone. Try more time${s.onlyUnlocked ? ', or include locked machines' : ''}.</p>`}
    <table class="cmp" data-testid="solver"><thead><tr><th>Machine</th><th>Add</th><th>Energy</th><th>Net after</th></tr></thead><tbody>
      ${s.rows.slice(0, 8).map(r => html`<tr data-key="sv-${r.machine.id}"><th>${r.machine.name}</th><td>${r.need.count}</td><td>${fmtKW(r.need.energy)}</td><td class="${r.powered ? 'pos' : 'neg'}">${fmtKW(r.netAfter)}</td></tr>`)}
    </tbody></table>
    <p class="hint">Needs ${fmtRate(catalog, s.target.stat, s.needRate)} of ${catalog.stats[s.target.stat].label}; the plan makes ${fmtRate(catalog, s.target.stat, vm.plan.potentialRates[s.target.stat])} when powered.</p>
  </div>`
}

/** Suggestions for × inputs: each fuse / seed / larva / egg's multiplier for that stat. */
function multDatalists(catalog) {
  const by = {}
  for (const c of catalog.contents) (by[c.stat] ??= []).push(c)
  return html`<div hidden>${['energy', 'oxygen', 'heat', 'pressure', 'plants', 'insects', 'animals', 'purification'].map(s => html`
    <datalist id="mult-${s}">
      <option value="0" label="Empty (no item)"></option>
      <option value="1" label="Base"></option>
      ${(by[s] ?? []).sort((a, b) => a.pct - b.pct).map(c => html`<option value="${+(c.pct / 100).toPrecision(6)}" label="${c.name} (${c.kind})"></option>`)}
    </datalist>`)}</div>`
}
