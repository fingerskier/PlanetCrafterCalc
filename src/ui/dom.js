const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ESC[c])

/** Tagged template that escapes interpolations unless they are html()/raw() results. */
export function html(strings, ...vals) {
  let out = ''
  strings.forEach((s, i) => {
    out += s
    if (i < vals.length) out += emit(vals[i])
  })
  return { __html: out }
}
function emit(v) {
  if (v == null || v === false) return ''
  if (Array.isArray(v)) return v.map(emit).join('')
  if (typeof v === 'object' && '__html' in v) return v.__html
  return esc(v)
}
export const raw = s => ({ __html: s })
export const toString = t => emit(t)

/**
 * Render a template into `el` by morphing the existing DOM in place: unchanged nodes are kept,
 * so focus, caret, open <details>, and in-flight clicks survive re-renders.
 * Keyed by data-key when present, otherwise by position + tag.
 */
export function mount(el, tpl) {
  const next = document.createElement(el.tagName)
  next.innerHTML = emit(tpl)
  morphChildren(el, next)
}

function sameNode(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false
  if (a.nodeType !== 1) return true
  const ka = a.getAttribute('data-key'), kb = b.getAttribute('data-key')
  return ka === kb && (a.tagName !== 'INPUT' || a.type === b.type)
}

function morphChildren(from, to) {
  const target = [...to.childNodes]
  let cur = from.firstChild
  for (const t of target) {
    if (cur && sameNode(cur, t)) {
      morphNode(cur, t)
      cur = cur.nextSibling
    } else {
      // Look ahead for a keyed match to move instead of recreating.
      const key = t.nodeType === 1 ? t.getAttribute('data-key') : null
      let found = null
      if (key != null) for (let n = cur; n; n = n.nextSibling) if (n.nodeType === 1 && n.getAttribute('data-key') === key && sameNode(n, t)) { found = n; break }
      if (found) { from.insertBefore(found, cur); morphNode(found, t) }
      else from.insertBefore(t, cur)
    }
  }
  while (cur) { const n = cur.nextSibling; from.removeChild(cur); cur = n }
}

function morphNode(a, b) {
  if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return }
  if (a.nodeType !== 1) return
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name)
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value)
  const tag = a.tagName
  if (tag === 'INPUT') {
    if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked')
    // Never clobber what the user is typing.
    else if (document.activeElement !== a && a.value !== (b.getAttribute('value') ?? '')) a.value = b.getAttribute('value') ?? ''
    return
  }
  if (tag === 'DETAILS') a.open = b.hasAttribute('open')
  morphChildren(a, b)
  if (tag === 'SELECT') {
    const sel = [...b.options].findIndex(o => o.hasAttribute('selected'))
    if (sel >= 0 && a.selectedIndex !== sel) a.selectedIndex = sel
  }
}
