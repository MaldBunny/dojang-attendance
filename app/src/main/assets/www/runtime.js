/* Small renderer for the design templates: {{holes}}, <sc-for>, <sc-if> and events. */
(function () {
  'use strict';
  const HOLE = /\{\{\s*([\w.]+)\s*\}\}/g, WHOLE = /^\{\{\s*([\w.]+)\s*\}\}$/;
  const parsed = {};
  let uid = 0;
  function number(n) { n.__t = ++uid; for (const c of n.childNodes) number(c); }
  function parse(name) {
    if (!parsed[name]) {
      const t = document.createElement('template');
      t.innerHTML = window.TEMPLATES[name];
      number(t.content);
      parsed[name] = t.content;
    }
    return parsed[name];
  }
  function look(path, scope) {
    let v = scope;
    for (const p of path.split('.')) { if (v == null) return undefined; v = v[p]; }
    return v;
  }
  const fill = (s, scope) => s.replace(HOLE, (_, p) => { const v = look(p, scope); return v == null ? '' : String(v); });

  function listen(el, type) {
    el.__h = el.__h || {};
    if (type in el.__h) return;
    el.__h[type] = null;
    el.addEventListener(type, (e) => { const f = el.__h[type]; if (typeof f === 'function') f(e); });
  }
  /* Old web engines repeat letters when the text is changed while the keyboard is still building a word,
     so there the clean-up waits until the word is finished. */
  function words(el) {
    el.addEventListener('compositionstart', () => { el.__typing = true; });
    el.addEventListener('compositionend', () => { el.__typing = false; const f = el.__h && el.__h.input; if (typeof f === 'function') f({ target: el }); });
  }
  const BOOL = { disabled: 1 };
  function attrs(el, tpl, scope) {
    for (const a of tpl.attributes) {
      const n = a.name;
      if (n.startsWith('data-ev-')) {
        const type = n.slice(8), m = WHOLE.exec(a.value);
        listen(el, type);
        el.__h[type] = m ? look(m[1], scope) : null;
        continue;
      }
      const m = WHOLE.exec(a.value);
      const v = m ? look(m[1], scope) : fill(a.value, scope);
      if (BOOL[n]) { const on = m ? !!v : true; if (el[n] !== on) el[n] = on; continue; }
      if (n === 'value' && el.tagName === 'INPUT') { if (el.__typing) continue; const s = v == null ? '' : String(v); if (el.value !== s) el.value = s; continue; }
      const s = v == null ? '' : String(v);
      if ((OLD && n === 'style') || el.getAttribute(n) !== s) el.setAttribute(n, s);
    }
  }
  function build(tplNodes, scope, path, out) {
    for (const t of tplNodes) {
      if (t.nodeType === 3) { out.push({ k: t.__t + path, t: t, text: fill(t.data, scope) }); continue; }
      if (t.nodeType !== 1) continue;
      if (t.localName === 'sc-if') {
        if (look(WHOLE.exec(t.getAttribute('value'))[1], scope)) build(t.childNodes, scope, path, out);
        continue;
      }
      if (t.localName === 'sc-for') {
        const list = look(WHOLE.exec(t.getAttribute('list'))[1], scope) || [], as = t.getAttribute('as');
        list.forEach((item, i) => {
          const inner = Object.create(scope); inner[as] = item;
          build(t.childNodes, inner, path + ':' + (item && item.key != null ? item.key : i), out);
        });
        continue;
      }
      out.push({ k: t.__t + path, t: t, scope: scope, path: path });
    }
  }
  function patch(parent, tplNodes, scope, path) {
    const want = [], have = new Map();
    build(tplNodes, scope, path, want);
    const keys = new Set(want.map((w) => w.k));
    for (const c of Array.from(parent.childNodes)) { if (c.__k) have.set(c.__k, c); else c.remove(); }
    let at = parent.firstChild;
    for (const w of want) {
      let n = have.get(w.k);
      if (n) have.delete(w.k);
      else {
        n = w.t.nodeType === 3 ? document.createTextNode('') : document.createElementNS(w.t.namespaceURI, w.t.localName);
        n.__k = w.k;
        if (OLD && w.t.localName === 'input') words(n);
      }
      while (at && at !== n && !keys.has(at.__k)) { const next = at.nextSibling; have.delete(at.__k); at.remove(); at = next; }
      if (n === at) at = at.nextSibling; else parent.insertBefore(n, at);
      if (w.t.nodeType === 3) { if (n.data !== w.text) n.data = w.text; }
      else { if (OLD && !w.t.hasAttribute('style')) n.removeAttribute('style'); attrs(n, w.t, w.scope); patch(n, w.t.childNodes, w.scope, w.path); }
    }
    for (const c of have.values()) c.remove();
    if (OLD) spread(parent);
  }
  /* Old web engines ignore "gap" between flex items, so the same space is added as margins. */
  const OLD = window.FORCE_OLD || !(function () {
    const d = document.createElement('div'); d.style.cssText = 'display:flex;flex-direction:column;gap:1px;position:absolute;visibility:hidden';
    d.appendChild(document.createElement('div')); d.appendChild(document.createElement('div'));
    document.body.appendChild(d); const ok = d.scrollHeight === 1; d.remove(); return ok;
  })();
  function spread(box) {
    const st = box.style;
    if (!st || !/flex$/.test(st.display)) return;
    const g = /(?:^|[\s;])gap:\s*(\d+)px/.exec(box.getAttribute('style') || '');
    if (!g) return;
    const gap = +g[1], col = /^column/.test(st.flexDirection);
    if (window.FORCE_OLD) st.gap = '0px';
    const add = (el, side) => { if (el.style[side] !== 'auto') el.style[side] = (parseFloat(el.style[side]) || 0) + gap + 'px'; };
    let last = null;
    for (const c of box.childNodes) {
      if (c.nodeType === 3 && !c.data.trim()) continue;
      if (c.nodeType === 1 && c.style.position === 'absolute') continue;
      if (last) { if (c.nodeType === 1) add(c, col ? (st.flexDirection === 'column' ? 'marginTop' : 'marginBottom') : 'marginLeft'); else if (last.nodeType === 1) add(last, col ? 'marginBottom' : 'marginRight'); }
      last = c;
    }
  }
  window.render = function (root, name, vals) { patch(root, parse(name).childNodes, vals, ''); };
  document.addEventListener('keydown', (e) => {
    const el = e.target;
    if (e.key === 'Enter' && el.getAttribute && el.getAttribute('role') === 'button' && el.tagName !== 'BUTTON') el.click();
  });
})();
