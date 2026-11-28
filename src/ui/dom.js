const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ESC[c])

/** Tagged template that escapes interpolations unless wrapped with raw(). */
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

/** Re-render a container, keeping focus/caret on the element with the same data-focus-key. */
export function mount(el, tpl) {
  const a = document.activeElement
  const key = a && el.contains(a) ? a.getAttribute('data-focus-key') : null
  const sel = key && 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null
  el.innerHTML = emit(tpl)
  if (key) {
    const n = el.querySelector(`[data-focus-key="${CSS.escape(key)}"]`)
    if (n) {
      n.focus({ preventScroll: true })
      if (sel && n.setSelectionRange) try { n.setSelectionRange(...sel) } catch { /* non-text input */ }
    }
  }
}
