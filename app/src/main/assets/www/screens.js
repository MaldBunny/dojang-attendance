/* Screens. The markup comes from the agreed design (templates.js); this file fills it with real data. */
(function () {
  'use strict';
  const N = window.Native || null, S = window.Store;
  const INK = '#1B2A4A', RED = '#A1162B', AMBER = '#7A4F00', GREY = '#5A6478', GREEN = '#1E6B34';
  const BELT = { 'No belt': 'transparent', White: '#FFFFFF', Yellow: '#F5CE2E', Green: '#2E9E4F', Blue: '#2F6FD6', Red: '#C8102E', Black: '#1B1B1B' };
  const beltText = (b) => (!b || b === 'No belt' ? 'No belt' : b + ' belt');
  const beltColor = (b) => BELT[b] || 'transparent';
  const initials = (n) => n.trim().split(/\s+/).map((w) => w.replace(/[\x00-@\[-`{-\u00BF\u2000-\u2BFF]/g, '')[0] || '').filter(Boolean).slice(0, 2).join('').toUpperCase();
  const num = (n) => (n < 0 ? '−' + -n : String(n));
  const word = (n) => (n === 1 ? ' credit' : ' credits');
  const signed = (n) => (n > 0 ? '+' : '−') + Math.abs(n) + (Math.abs(n) === 1 ? ' credit' : ' credits');
  const creditColor = (n) => (n <= 0 ? RED : n <= 2 ? AMBER : INK);
  const rm = (n) => 'RM ' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const phoneText = (p) => { const a = p[0] === '1' ? 2 : 1; return p.length < 8 ? '+60 ' + p : '+60 ' + p.slice(0, a) + '-' + p.slice(a, -4) + ' ' + p.slice(-4); };
  const recent = (a, b) => b.date.localeCompare(a.date) || String(b.at).localeCompare(String(a.at));
  function monthsPaid(text) {
    const k = text.split(',').map(S.parseMonth).filter((x) => x != null).sort((a, b) => a - b);
    if (!k.length) return 'Paid';
    return k.length > 1 ? k.length + ' months paid' : D.MON[k[0] % 12] + ' paid';
  }
  /* whole numbers only, up to 99 */
  const typedCredits = (e) => Number((/^\d+/.exec(e.target.value.trim()) || ['0'])[0].slice(0, 2));
  /* a payment for several months is one line per month in the student's history */
  const payLines = (p) => {
    const k = p.credits ? [] : p.months.split(',').map(S.parseMonth).filter((x) => x != null).sort((a, b) => a - b);
    return k.length ? k.map((x) => ({ key: p.id + '|' + x, right: D.MON[x % 12] + (Math.floor(x / 12) < Number(p.date.slice(0, 4)) ? ' ' + Math.floor(x / 12) : '') + ' paid' })) : [{ key: p.id, right: payRight(p) }];
  };
  const paidBy = (p) => (p.type === 'Payment' ? p.provider || p.method : '');
  const payRight = (p) => (p.credits ? signed(p.credits) : monthsPaid(p.months));

  /* ---- Navigation ---- */
  const appEl = document.getElementById('app'), layerEl = document.getElementById('layer'), splashEl = document.getElementById('splash');
  const roots = {};
  let stack = [], layer = null;
  const top = () => stack[stack.length - 1];
  function mount(s) { s.el = document.createElement('div'); s.el.className = 'screen'; appEl.appendChild(s.el); }
  function show() { stack.forEach((s) => { if (s !== top() && s.leave) s.leave(); s.el.classList.toggle('on', s === top()); }); Object.values(roots).forEach((s) => { if (s !== top()) s.el.classList.remove('on'); }); draw(); }
  function draw() {
    const s = top(); if (!s) return;
    render(s.el, s.tpl, Object.assign({ nav: nav, moreFade: s.more ? 1 : 0, fadeH: Math.min(200, Math.round(innerHeight * 0.24)), onScroll: () => measure(s) }, s.vals()));
    measure(s);
    if (layer) render(layerEl, layer.tpl, layer.vals()); else layerEl.textContent = '';
    bars(s);
  }
  /* the long fade shows only while there is more to scroll to */
  function measure(s) {
    const b = s.el.querySelector('[data-scroll]'); if (!b) return;
    const more = b.scrollHeight - b.scrollTop - b.clientHeight > 24;
    if (more !== !!s.more) { s.more = more; if (top() === s) draw(); }
  }
  /* keep the box being typed in clear of the floating button */
  function clear() {
    const e = document.activeElement, b = e && e.tagName === 'INPUT' && e.closest('[data-scroll]'); if (!b) return;
    const over = e.getBoundingClientRect().bottom + 16 - (innerHeight - 80); if (over > 0) b.scrollTop += over;
  }
  document.addEventListener('focusin', () => setTimeout(clear, 60));
  let barKey = '';
  function bars(s) {
    const b = splashEl.firstChild ? ['#000000', '#000000', false] : (s.bars && s.bars()) || ((layer || s.dim()) ? ['#929AAB', s.sheet() ? '#FFFFFF' : '#929AAB', true] : ['#F4F5F8', '#F4F5F8', true]);
    if (N && b.join() !== barKey) { barKey = b.join(); N.bars(b[0], b[1], b[2]); }
  }
  function tab(name) {
    stack.slice(1).forEach((s) => s.el.remove());
    if (!roots[name]) { roots[name] = new ({ Main, Students, Payments, Stock, Settings })[name](); mount(roots[name]); }
    const to = TABS.indexOf(name) * 100, slide = nav.x !== to;
    stack = [roots[name]]; if (stack[0].enter) stack[0].enter(); nav.move = 'none'; show();
    if (slide) { roots[name].el.offsetWidth; nav.x = to; nav.move = 'transform 0.45s cubic-bezier(0.3, 1.45, 0.5, 1)'; draw(); }
  }
  function push(s) { blur(); mount(s); stack.push(s); show(); }
  function pop() { blur(); if (stack.length < 2) return; const s = stack.pop(); s.el.remove(); show(); }
  const blur = () => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); };
  const TABS = ['Main', 'Students', 'Payments', 'Stock', 'Settings'];
  const blurs = !!(window.CSS && CSS.supports && (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)'))) && !window.FORCE_OLD;
  const nav = { x: 0, move: 'none', glass: blurs ? 'linear-gradient(180deg, rgba(255,255,255,0.62), rgba(255,255,255,0.34))' : 'rgba(255,255,255,0.95)', Main: () => tab('Main'), Students: () => tab('Students'), Payments: () => tab('Payments'), Stock: () => tab('Stock'), Settings: () => tab('Settings') };
  window.onBack = function () {
    if (splashEl.firstChild) return;
    if (layer) { const l = layer; closeLayer(); if (l.onNo) l.onNo(); return; }
    if (top().closeOne && top().closeOne()) return;
    if (stack.length > 1) pop(); else if (top() !== roots.Main) tab('Main'); else if (N) N.exit();
  };
  const closeLayer = () => { layer = null; draw(); };
  function ask(o) {
    layer = { tpl: 'Dialog', onNo: o.onNo, vals: () => ({
      dlgCancel: true, dlgUndo: false, dlgIconBg: '#FDE8EA', dlgTitle: o.title, dlgBody: o.body, dlgNoText: o.no, dlgYesText: o.yes, dlgYesBg: '#C8102E', dlgCan: !!o.yes,
      dlgNo: () => { closeLayer(); if (o.onNo) o.onNo(); }, dlgYes: () => { closeLayer(); o.onYes(); } }) };
    draw();
  }

  class Screen {
    constructor(tpl, state) { this.tpl = tpl; this.state = state || {}; }
    set(o) { Object.assign(this.state, o); if (top() === this) draw(); }
    dim() { return false; }
    sheet() { return false; }
  }

  /* Swipe a payment row right to left to remove it */
  function swipe(screen, p, name) {
    const d = screen.state.drag, mine = d && d.id === p.id, x = mine ? d.x : 0;
    const up = () => {
      const g = screen.state.drag; if (!g || g.id !== p.id) return;
      if (g.x > -90) { screen.moved = g.x < -6; screen.set({ drag: null }); return; }
      screen.moved = true; screen.set({ drag: { id: p.id, x: -96, held: true } });
      const back = p.credits > 0 ? (p.credits === 1 ? '1 credit' : p.credits + ' credits') + ' will be taken off.' : p.credits < 0 ? (p.credits === -1 ? '1 credit' : -p.credits + ' credits') + ' will be put back.' : p.months + ' will go back to unpaid.';
      ask({ title: 'Remove this payment?', body: name + ', ' + D.dmy(p.date) + (p.type === 'Payment' ? ', ' + rm(p.amount) : '') + '. ' + back, no: 'Keep', yes: 'Remove',
        onNo: () => screen.set({ drag: null }), onYes: () => { screen.state.drag = null; S.removePayment(p.id); } });
    };
    return {
      key: p.id, x: x, trans: mine && !d.held ? 'none' : 'transform 0.2s ease', swipeBg: x < 0 ? '#C8102E' : 'transparent', swipeFg: x < 0 ? '#FFFFFF' : 'transparent',
      down: (e) => { screen.moved = false; screen.start = { id: p.id, x: e.clientX }; },
      move: (e) => {
        const s0 = screen.start; if (!s0 || s0.id !== p.id || (screen.state.drag && screen.state.drag.held)) return;
        const nx = Math.max(-140, Math.min(0, e.clientX - s0.x));
        if (nx > -8 && !screen.state.drag) return;
        if (!screen.state.drag && e.currentTarget.setPointerCapture) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* finger already up */ } }
        screen.set({ drag: { id: p.id, x: nx } });
      },
      up: () => { screen.start = null; up(); }, cancel: () => { screen.start = null; if (screen.state.drag && !screen.state.drag.held) screen.set({ drag: null }); }
    };
  }

  function calendar(screen, picked, isClassDay, pick, lastDay) {
    const V = screen.state.view, t = D.today();
    const first = new Date(V[0], V[1], 1), lead = (first.getDay() + 6) % 7, count = new Date(V[0], V[1] + 1, 0).getDate(), days = [];
    const gap = () => ({ num: '', vis: 'hidden', bg: 'transparent', fg: INK, weight: 400, dot: 'transparent', aria: '', pick: null });
    for (let k = 0; k < lead; k++) days.push(gap());
    for (let n = 1; n <= count; n++) {
      const ds = V[0] + '-' + D.pad(V[1] + 1) + '-' + D.pad(n), sel = ds === picked, off = lastDay && ds > lastDay, cls = isClassDay(ds);
      days.push({ num: String(n), vis: 'visible', bg: sel ? INK : 'transparent', fg: sel ? '#FFFFFF' : off ? '#B9C0CE' : ds === t ? '#C8102E' : INK, weight: sel || ds === t ? 700 : 500,
        dot: cls ? (sel ? '#FFFFFF' : '#C8102E') : 'transparent', aria: n + ' ' + D.FULL[V[1]] + (cls ? ', class day' : ''), pick: off ? null : () => pick(ds) });
    }
    while (days.length % 7) days.push(gap());
    const shift = (d) => () => { const m = new Date(V[0], V[1] + d, 1); screen.set({ view: [m.getFullYear(), m.getMonth()] }); };
    return { monthLabel: D.FULL[V[1]] + ' ' + V[0], days: days, prevMonth: shift(-1), nextMonth: shift(1) };
  }
  const viewOf = (ds) => { const d = D.day(ds); return [d.getFullYear(), d.getMonth()]; };

  /* ---- Today ---- */
  class Main extends Screen {
    constructor() { super('Main', { date: null, opened: null, venue: null, slot: null, venueOpen: false, calOpen: false, drag: null, confirm: null, off: null, pickCoach: false, view: null, pickerOpen: false, picked: [], query: '' }); }
    enter() { const t = D.today(); if (this.state.opened !== t) Object.assign(this.state, { opened: t, date: t, venue: null, slot: null }); }
    venues() {
      const m = new Map();
      S.classes().forEach((c) => { const v = m.get(c.venue) || { name: c.venue, days: [] }; if (v.days.indexOf(c.day) < 0) v.days.push(c.day); m.set(c.venue, v); });
      const order = (d) => (D.WK.indexOf(d) + 6) % 7;
      return Array.from(m.values()).map((v) => { v.days.sort((a, b) => order(a) - order(b)); return v; }).sort((a, b) => a.name.localeCompare(b.name));
    }
    runs(name, date) { return S.classesOn(date, name).length > 0; }
    pickVenue(vs) {
      const st = this.state;
      const runs = (n) => this.runs(n, st.date), other = vs.find((v) => runs(v.name));
      /* a venue with no class on the date gives way to one that has a class; when none has, it stays */
      if (st.venue && vs.some((v) => v.name === st.venue) && (!other || runs(st.venue))) return st.venue;
      if (st.venue && other) return (st.venue = other.name);
      const t = D.today(), wk = D.WK[D.now().getDay()], today = S.classes().filter((c) => c.day === wk);
      const next = today.find((c) => !S.ended(t, c)) || today[today.length - 1];
      const v = st.date !== t && other ? other.name : next ? next.venue : vs.some((x) => x.name === S.s.venue) ? S.s.venue : vs.length ? vs[0].name : null;
      return (st.venue = v);
    }
    dim() { return this.state.confirm || this.state.pickerOpen; }
    sheet() { return this.state.pickerOpen; }
    closeOne() { const s = this.state; if (s.pickerOpen) { this.set({ pickerOpen: false }); return true; } if (s.confirm) { this.set({ confirm: null }); return true; } if (s.venueOpen || s.calOpen) { this.set({ venueOpen: false, calOpen: false }); return true; } return false; }
    vals() {
      const st = this.state; if (!st.date) this.enter();
      const vs = this.venues(), venue = this.pickVenue(vs), t = D.today(), isToday = st.date === t, future = st.date > t;
      const list = venue ? S.classesOn(st.date, venue) : [];
      let slot = list.findIndex((c) => c.id === st.slot);
      if (slot < 0) { slot = isToday ? list.findIndex((c) => !S.ended(t, c)) : 0; if (slot < 0) slot = list.length - 1; }
      const c = list[slot], off = !!c && S.isCancelled(st.date, c.id);
      const mk = D.monthKey(st.date), mon = D.MON[mk % 12];
      const rows = (c ? S.roster(st.date, c) : []).map((s) => {
        const on = S.present(st.date, c.id, s.id) && !off, left = S.credits(s.id);
        let planText, planColor = GREY, planWeight = 500;
        if (S.isCoach(s)) planText = 'Coach'; /* was a student on that day */
        else if (s.plan === 'Monthly') { const paid = S.paidMonth(s.id, mk); planText = mon + (paid ? ' paid' : ' unpaid'); if (!paid) { planColor = RED; planWeight = 600; } }
        else { planText = num(left) + word(left) + ' left'; if (left <= 2) { planColor = creditColor(left); planWeight = 600; } }
        if (off) { planColor = GREY; planWeight = 500; }
        return { key: s.id, name: s.name, initials: initials(s.name), belt: beltText(s.belt), beltColor: beltColor(s.belt), planText, planColor, planWeight,
          border: on ? INK : '#E2E5EC', btnBg: on ? INK : '#FFFFFF', btnFg: on ? '#FFFFFF' : '#B9C0CE', btnBorder: on ? INK : '#D5D9E2',
          aria: (on ? 'Unmark ' : 'Mark present: ') + s.name, opacity: off ? 0.5 : 1, filter: off ? 'grayscale(1)' : 'none', rowBg: off ? '#EEF0F4' : '#FFFFFF', disabled: off, canMark: !future,
          open: () => { if (s.active) push(new Student(s.id)); }, toggle: () => S.tick(st.date, c, s) };
      });
      const MAX = Math.max(120, appEl.clientWidth - 40 - 2 - 6 - 48), rest = off ? MAX : 0;
      const x = st.drag ? st.drag.x : st.confirm === 'cancel' ? MAX : st.confirm === 'undo' ? 0 : rest;
      const settle = (nx) => { if (!off && nx >= MAX * 0.9) this.set({ drag: null, confirm: 'cancel' }); else if (off && nx <= MAX * 0.1) this.set({ drag: null, confirm: 'undo' }); else this.set({ drag: null }); };
      const du = st.confirm === 'coach', dc = st.confirm === 'cancel' || du, who = du ? S.student(st.off) : null;
      const taught = c && !future ? S.coachesOn(st.date, c) : [], pc = st.pickCoach, extra = !st.pickerOpen || !c ? [] : pc ? taught.map((s) => s.id) : S.extras(st.date, c), q = st.query.trim().toLowerCase();
      const taughtIds = taught.map((s) => s.id), inClass = {}; if (st.pickerOpen && c && pc) S.roster(st.date, c).forEach((s) => { inClass[s.id] = 1; });
      const own = {}; if (st.pickerOpen && c && !pc) S.roster(st.date, c).forEach((s) => { if (extra.indexOf(s.id) < 0) own[s.id] = 1; });
      const pick = st.pickerOpen && c ? S.people().filter((s) => S.isCoach(s) === pc && !own[s.id] && !(pc ? inClass[s.id] : taughtIds.indexOf(s.id) >= 0) && (!q || s.name.toLowerCase().indexOf(q) >= 0)).map((s) => { const on = st.picked.indexOf(s.id) >= 0, at = pc ? S.busy(st.date, c, s.id) : null; return { key: s.id, name: s.name, belt: beltText(s.belt) + (at ? ' · ' + at.venue : ''), color: beltColor(s.belt), on: on, off: !!at, fg: at ? '#A3ABBA' : INK, subFg: at ? '#A3ABBA' : GREY, edge: on ? INK : at ? '#E2E5EC' : '#C3C9D6', dot: on ? 1 : 0, dotS: on ? 'scale(1)' : 'scale(0.4)', toggle: () => { if (!at) this.set({ picked: on ? st.picked.filter((x) => x !== s.id) : st.picked.concat([s.id]) }); } }; }) : [];
      const dateLabel = (isToday ? 'Today, ' : D.WK[D.day(st.date).getDay()] + ', ') + D.dmy(st.date);
      const out = {
        canAdd: !!c && !off && !future, pickerOpen: st.pickerOpen && !!c, pick: pick, noPick: !pick.length, pickAria: pc ? 'Assign coach' : 'Add students', noPickText: pc ? (q ? 'No coach found' : 'No coaches yet') : 'No students found', query: st.query,
        showCoach: !!c && !off && !future, coaches: taught.map((s) => ({ key: s.id, name: s.name, initials: initials(s.name), tap: () => this.set({ confirm: 'coach', off: s.id }) })),
        openCoach: () => this.set({ pickerOpen: true, pickCoach: true, picked: taught.map((s) => s.id), query: '', venueOpen: false, calOpen: false }), setQuery: (e) => this.set({ query: e.target.value }),
        openPicker: () => this.set({ pickerOpen: true, pickCoach: false, picked: S.extras(st.date, c), query: '', venueOpen: false, calOpen: false }), closePicker: () => { blur(); this.set({ pickerOpen: false }); },
        doneText: st.picked.length === extra.length && st.picked.every((x) => extra.indexOf(x) >= 0) ? 'Done' : 'Save',
        donePicker: () => { blur(); st.pickerOpen = false; if (pc) S.setCoaches(st.date, c, st.picked); else S.setExtras(st.date, c, st.picked); },
        venueName: venue || 'Today', hasVenues: vs.length > 0, dateLabel: dateLabel, timeLabel: c ? (list.length > 1 ? '' : D.span(c.start, c.end)) : '',
        multi: list.length > 1, rows: rows, hasClass: !!c, empty: rows.length === 0, emptyText: !vs.length ? 'No classes yet' : c ? 'No students in this class' : 'No class on this day',
        slots: list.map((k, i) => ({ key: k.id, label: D.span(k.start, k.end), on: i === slot, aria: D.span(k.start, k.end), bg: i === slot ? INK : '#FFFFFF', fg: i === slot ? '#FFFFFF' : INK, border: i === slot ? INK : '#D5D9E2', pick: () => this.set({ slot: k.id }) })),
        venueOpen: st.venueOpen, calOpen: st.calOpen,
        toggleVenue: () => this.set({ venueOpen: !st.venueOpen, calOpen: false }), toggleCal: () => this.set({ calOpen: !st.calOpen, venueOpen: false, view: viewOf(st.date) }),
        closeAll: () => this.set({ venueOpen: false, calOpen: false }),
        venues: vs.map((v) => { const on = this.runs(v.name, st.date); return { key: v.name, name: v.name, days: v.days.join(', '), on: v.name === venue, off: !on, fg: on ? INK : '#A3ABBA', subFg: on ? GREY : '#A3ABBA', bg: v.name === venue ? '#E2E5EC' : '#FFFFFF', pick: () => { if (!on) return; S.s.venue = v.name; S.persist(); this.set({ venue: v.name, venueOpen: false, slot: null }); } }; }),
        pickToday: () => this.set({ date: t, calOpen: false, slot: null }),
        knobX: 3 + x, fillW: x + 54, sliderPct: Math.round(x / MAX * 100), knobTransition: st.drag ? 'none' : 'left 0.2s ease',
        labelPad: off ? '0 54px 0 14px' : '0 58px', trackW: MAX + 54, fillTransition: st.drag ? 'none' : 'width 0.2s ease', knobBg: greyToDark(x / MAX),
        sliderLabel: off ? 'Class cancelled · slide back to undo' : 'Cancel Class', sliderAria: off ? 'Undo cancel class: slide left' : 'Cancel class: slide right', isCancelled: off, notCancelled: !off,
        knobDown: (e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch (z) { /* no capture */ } this.set({ drag: { start: e.clientX, from: rest, x: rest } }); },
        knobMove: (e) => { const d = this.state.drag; if (d) this.set({ drag: Object.assign({}, d, { x: Math.max(0, Math.min(MAX, d.from + e.clientX - d.start)) }) }); },
        knobUp: (e) => { const d = this.state.drag; if (d) settle(e && e.type === 'pointerup' ? Math.max(0, Math.min(MAX, d.from + e.clientX - d.start)) : d.x); }, /* where the finger lifted, so a quick swipe counts too */
        knobKey: (e) => { if (e.key === 'Enter') this.set({ confirm: off ? 'undo' : 'cancel' }); },
        confirmOpen: !!st.confirm, dlgCancel: dc, dlgUndo: !dc,
        dlgTitle: du ? 'Unassign this coach?' : dc ? (isToday ? 'Cancel today’s class?' : 'Cancel this class?') : 'Undo cancellation?',
        dlgBody: du ? (who ? who.name : '') + ' will be removed from this class at ' + venue + ', ' + dateLabel + (c ? ', ' + D.span(c.start, c.end) : '') + '.' : dc ? venue + ', ' + dateLabel + (list.length > 1 && c ? ', ' + D.span(c.start, c.end) : '') + '. All students will be greyed out and no credits will be used.' : 'The class at ' + venue + ' goes back on, and you can mark attendance again.',
        dlgNoText: du ? 'Keep' : dc ? 'Keep class' : 'Keep cancelled', dlgYesText: du ? 'Unassign' : dc ? 'Cancel class' : 'Undo', dlgYesBg: dc ? '#C8102E' : INK, dlgIconBg: dc ? '#FDE8EA' : '#E9ECF3',
        dlgNo: () => this.set({ confirm: null }), dlgYes: () => { st.confirm = null; if (du) S.setCoaches(st.date, c, taught.map((s) => s.id).filter((id) => id !== st.off)); else if (dc) S.cancelClass(st.date, c); else S.undoCancel(st.date, c); }
      };
      if (st.calOpen) { Object.assign(out, calendar(this, st.date, (ds) => vs.some((v) => v.days.indexOf(D.WK[D.day(ds).getDay()]) >= 0), (ds) => this.set({ date: ds, calOpen: false, slot: null }))); }
      return out;
    }
  }

  /* ---- Members: students and coaches ---- */
  class Students extends Screen {
    constructor() { super('Students', { filter: null, query: '', lowFirst: false }); }
    vals() {
      const st = this.state, nowK = D.monthKey(D.today()), all = S.people(), q = st.query.trim().toLowerCase();
      const list = all.filter((s) => (!st.filter || (st.filter === 'Request' ? S.waitingFor(s.id).length > 0 : st.filter === 'Student' || st.filter === 'Coach' ? S.isCoach(s) === (st.filter === 'Coach') : s.plan === st.filter)) && (!q || s.name.toLowerCase().indexOf(q) >= 0));
      if (st.filter === 'Credits' && st.lowFirst) list.sort((a, b) => S.credits(a.id) - S.credits(b.id) || a.name.localeCompare(b.name));
      return {
        rows: list.map((s) => {
          const r = { key: s.id, name: s.name, initials: initials(s.name), belt: beltText(s.belt), beltColor: beltColor(s.belt), plan: S.isCoach(s) ? 'Coach' : s.plan, smallSize: '11px', smallWeight: 500, smallGap: '1px', open: () => push(new Student(s.id)) };
          /* waiting for: the first two items, then how many more */
          if (st.filter === 'Request') { const w = S.waitingFor(s.id); return Object.assign(r, { dir: 'column', bigSize: '13px', big: w[0], small: w.length > 2 ? w[1] + ' +' + (w.length - 2) : w[1] || '', color: INK, smallColor: INK, smallSize: '13px', smallWeight: 700, smallGap: '3px' }); }
          if (S.isCoach(s)) return Object.assign(r, { dir: 'column', big: '', bigSize: '14px', small: '', color: INK, smallColor: GREY });
          if (s.plan === 'Credits') { const c = S.credits(s.id); return Object.assign(r, { dir: 'column', big: num(c), bigSize: '17px', small: word(c).trim(), smallColor: GREY, color: creditColor(c) }); }
          const paid = S.paidMonth(s.id, nowK);
          return Object.assign(r, { dir: 'column', bigSize: '14px', big: D.MON[nowK % 12] + (paid ? ' paid' : ' unpaid'), small: '', color: paid ? INK : RED, smallColor: GREY });
        }),
        filters: [['Student', 'Student'], ['Coach', 'Coach'], ['Monthly', 'Monthly'], ['Credits', 'Credit'], ['Request', 'Request']].map((d) => { const on = st.filter === d[0]; return { label: d[1], on: on, pick: () => this.set({ filter: on ? null : d[0], lowFirst: false }), bg: on ? INK : '#FFFFFF', fg: on ? '#FFFFFF' : INK, border: on ? INK : '#D5D9E2' }; }),
        query: st.query, setQuery: (e) => this.set({ query: e.target.value }), empty: list.length === 0,
        emptyText: !all.length ? 'No members yet' : q ? 'No members match "' + st.query.trim() + '".' : st.filter === 'Request' ? 'No pending requests' : st.filter === 'Coach' ? 'No coaches yet' : 'No students yet',
        showSort: st.filter === 'Credits', sortLabel: st.lowFirst ? 'Lowest credits' : 'A to Z', sortAria: st.lowFirst ? 'Sorted by lowest credits. Tap to sort A to Z' : 'Sorted A to Z. Tap to sort by lowest credits',
        toggleSort: () => this.set({ lowFirst: !st.lowFirst }), add: () => push(new StudentForm(null))
      };
    }
  }

  /* grey to dark, as the delete slider moves */
  const greyToDark = (k) => 'rgb(' + [[90, 27], [100, 42], [120, 74]].map((c) => Math.round(c[0] + (c[1] - c[0]) * k)).join(',') + ')';
  /* Slide to delete: a full slide asks to confirm (screen.askDelete), anything less slides back */
  function deleteSlider(screen) {
    const st = screen.state, END = Math.max(120, appEl.clientWidth - 32 - 2 - 6 - 48), dx = st.drag ? st.drag.x : st.asking ? END : 0;
    return {
      delW: END + 54, delFill: dx + 54, delX: 3 + dx, delPct: Math.round(dx / END * 100), delColor: greyToDark(dx / END), delFillMove: st.drag ? 'none' : 'width 0.2s ease', delKnobMove: st.drag ? 'none' : 'left 0.2s ease',
      delDown: (e) => { blur(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch (z) { /* no capture */ } screen.set({ drag: { start: e.clientX, x: 0 } }); },
      delMove: (e) => { const d = st.drag; if (d) screen.set({ drag: { start: d.start, x: Math.max(0, Math.min(END, e.clientX - d.start)) } }); },
      delUp: (e) => { const d = st.drag; if (!d) return; st.drag = null; if (Math.max(d.x, e && e.type === 'pointerup' ? e.clientX - d.start : 0) >= END * 0.9) screen.askDelete(); else screen.set({}); }, delCancel: () => screen.set({ drag: null }),
      delKey: (e) => { if (e.key === 'Enter') screen.askDelete(); }
    };
  }
  const barWidth = (n) => Math.max(0, Math.min(100, n * 10)), barColor = (n) => (n <= 2 ? '#E0A100' : INK);
  const listed = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  /* the last 6 digits stay hidden */
  const maskIc = (ic) => ic.slice(0, 6) + '••••••';
  class StudentForm extends Screen {
    constructor(id) {
      const s = id && S.student(id);
      super('AddStudent', s ? { role: S.isCoach(s) ? 'Coach' : 'Student', name: s.name, plan: s.plan || null, credits: 0, phone: s.phone, belt: s.belt, confirm: false, ic: s.ic || '', tm: s.tm || '', icOn: !s.ic } : { role: 'Student', name: '', plan: null, credits: 0, phone: '', belt: null, confirm: false, ic: '', tm: '', icOn: true });
      this.id = id;
    }
    dim() { return !!this.state.confirm; }
    closeOne() { if (this.state.confirm) { this.set({ confirm: false }); return true; } return false; }
    vals() {
      const MAX = 40, st = this.state, edit = !!this.id, name = st.name.trim(), old = edit ? S.student(this.id) : null, left = edit ? S.credits(this.id) : 0, full = st.name.length >= MAX, ahead = edit ? S.paidFrom(this.id, D.monthKey(D.today())) : [], icPart = st.ic.length > 0 && st.ic.length < 12, coach = st.role === 'Coach', was = edit && S.isCoach(old) ? 'Coach' : 'Student', toCoach = st.confirm === 'Coach', icTwice = st.ic.length === 12 && S.usedBy('ic', st.ic, this.id), tmTwice = S.usedBy('tm', st.tm.toUpperCase(), this.id), ok = /[A-Za-z]/.test(name) && (coach || !!st.plan) && !icPart && !icTwice && !tmTwice;
      return Object.assign({
        name: st.name, nameMax: MAX, nameCount: st.name.length + '/' + MAX, countColor: full ? '#C8102E' : '#8A93A6', nameBorder: full ? '#C8102E' : '#E2E5EC',
        setName: (e) => this.set({ name: e.target.value.replace(/[^A-Za-z !-\/:-@\[-`{-~\u2018\u2019\u201C\u201D\u2013\u2014\u2026\u2022\u00B7\u20AC\u00A3\u00A5]/g, '').replace(/ {2,}/g, ' ').replace(/^[ ']+/, '').slice(0, MAX) }),
        isStudent: !coach,
        roles: ['Student', 'Coach'].map((n) => { const on = st.role === n; return { label: n, on: on, border: on ? INK : '#D5D9E2', borderW: on ? '2px' : '1px', pick: () => { if (on) return; blur(); if (edit && was === 'Student' && n === 'Coach') this.set({ confirm: 'Coach' }); else this.set({ role: n, plan: edit ? old.plan || null : st.plan }); } }; }),
        plans: ['Credits', 'Monthly'].map((p) => { const on = st.plan === p; return { label: p, on: on, border: on ? INK : '#D5D9E2', borderW: on ? '2px' : '1px', pick: () => { if (on) return; if (edit && old.plan === 'Credits' && p === 'Monthly' && left !== 0) { blur(); this.set({ confirm: 'Monthly' }); } else if (edit && old.plan === 'Monthly' && p === 'Credits' && ahead.length) { blur(); this.set({ confirm: 'Credits' }); } else this.set({ plan: p }); } }; }),
        showCredits: !edit && !coach && st.plan === 'Credits', title: (edit ? 'Edit ' : 'Add ') + st.role.toLowerCase(), saveText: edit ? 'Save changes' : 'Save ' + st.role.toLowerCase(), back: pop,
        confirmOpen: !!st.confirm, confirmTitle: 'Switch to ' + st.confirm + '?', confirmKeep: toCoach ? 'Keep Student' : st.confirm === 'Credits' ? 'Keep Monthly' : 'Keep Credits',
        confirmBody: toCoach ? (name || 'This student') + ' will leave every class' + (left ? ', and the ' + num(left) + word(left) + ' left will be cleared to 0' : '') + '. Past attendance and payments stay.' : st.confirm === 'Credits' ? (name || 'This student') + ' has paid for ' + listed(ahead.map(S.monthText)) + '. Credits will start from 0. The payments stay in the payment history.' : (name || 'This student') + ' has ' + num(left) + word(left) + ' left. Switching to Monthly will clear ' + (Math.abs(left) === 1 ? 'it' : 'them') + ' to 0. This cannot be undone.',
        keepCredits: () => this.set({ confirm: false }), switchMonthly: () => this.set(toCoach ? { confirm: false, role: 'Coach' } : { confirm: false, plan: st.confirm }),
        creditsText: st.credits ? String(st.credits) : '', setCredits: (e) => this.set({ credits: typedCredits(e) }), creditDown: () => this.set({ credits: Math.max(0, st.credits - 1) }), creditUp: () => this.set({ credits: Math.min(99, st.credits + 1) }),
        phone: st.phone, setPhone: (e) => { let d = e.target.value.replace(/\D/g, ''); if (d.length > 10 && d.indexOf('60') === 0) d = d.slice(2); this.set({ phone: d.replace(/^0+/, '').slice(0, 10) }); },
        ic: st.ic, icPart: icPart, icCount: st.ic.length + '/12', icTwice: icTwice, tmTwice: tmTwice, tmBorder: tmTwice ? '#C8102E' : '#E2E5EC', icBorder: icPart || icTwice ? '#C8102E' : '#E2E5EC', icOpen: st.icOn, icMasked: !st.icOn, icMask: maskIc(st.ic), icEye: st.ic.length === 12, icAria: st.icOn ? 'Hide IC number' : 'Show IC number',
        toggleIc: () => { blur(); this.set({ icOn: !st.icOn }); }, setIc: (e) => this.set({ ic: e.target.value.replace(/\D/g, '').slice(0, 12) }),
        /* shown in capitals by its style: changing the text itself while the keyboard is typing makes some phones repeat letters */
        tm: st.tm, setTm: (e) => this.set({ tm: e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 20) }),
        belts: Object.keys(BELT).map((b) => { const on = st.belt === b; return { name: b, color: BELT[b], span: b === 'No belt' ? 'span 3' : 'auto', swatchStyle: b === 'No belt' ? 'dashed' : 'solid', on: on, border: on ? INK : '#D5D9E2', borderW: on ? '2px' : '1px', pick: () => this.set({ belt: on ? null : b }) }; }),
        canSave: ok, cannotSave: !ok, canDelete: edit,
        save: () => { if (!ok || this.done) return; this.done = true; S.saveStudent(this.id, st); pop(); },
      }, deleteSlider(this));
    }
    askDelete() {
      this.state.asking = true;
      ask({ title: 'Delete this ' + (S.isCoach(S.student(this.id)) ? 'coach' : 'student') + '?', body: S.student(this.id).name + ' will be removed from the app' + (S.isCoach(S.student(this.id)) ? '. Past classes stay.' : ' and from every class.'), no: 'Keep', yes: 'Delete', onNo: () => this.set({ asking: false }), onYes: () => { const id = this.id; pop(); pop(); S.removeStudent(id); } });
    }
  }

  /* ---- Student profile ---- */
  class Student extends Screen {
    constructor(id) { super('Student', { tab: 'att', adjustOpen: false, delta: 0, drag: null, icOn: false, copied: null, req: null }); this.id = id; }
    leave() { this.state.icOn = false; }
    openReq(q) { const k = q.stock && S.s.stock[q.stock]; this.set({ req: { id: q.id, group: k && k.active ? k.group : null, stock: q.stock || null, fixed: k && k.active ? null : [q.item, q.variety || q.detail], status: q.status } }); }
    dim() { return this.state.adjustOpen || !!this.state.req; }
    sheet() { return !!this.state.req; }
    closeOne() { if (this.state.items) { this.set({ items: false }); return true; } if (this.state.req) { this.set({ req: null }); return true; } if (this.state.adjustOpen) { this.set({ adjustOpen: false }); return true; } return false; }
    vals() {
      const st = this.state, s = S.student(this.id);
      if (!s) { setTimeout(() => { if (top() === this) pop(); }, 0); return { tabs: [], items: [] }; }
      const c = S.credits(s.id), diff = st.delta, after = c + diff, k = D.monthKey(D.today()), paid = S.paidMonth(s.id, k), low = diff <= -99;
      const R = st.req, bad = !R || (!R.fixed && !R.stock) || (R.status === 'Completed' && !S.canComplete(R.id, R.stock)), setR = (o) => { if (st.req) this.set({ req: Object.assign({}, st.req, o) }); };
      /* changing to something with none left takes a Completed request back to Pending */
      const pickStock = (k) => setR({ stock: k, status: R.status === 'Completed' && !S.canComplete(R.id, k) ? 'Pending' : R.status });
      const pickItem = (i) => { if (R.group === i.id) return; R.group = i.id; if (i.rows.length === 1) pickStock(i.rows[0].id); else setR({ stock: null }); };
      const list = R && !R.fixed ? S.items() : [], chosen = list.find((i) => i.id === R.group);
      const opt = (label, on, pick) => ({ label: label, on: on, pick: pick, border: on ? INK : '#D5D9E2', borderW: on ? '2px' : '1px' });
      /* the same bars as the Stock page; one can be chosen */
      const pickRow = (label, on, z, pick) => Object.assign({ key: z ? z.id : label, label: z ? label : '', plain: z ? '' : label, aria: (label + (z ? ' ' + z.left : '')).trim(), on: on, edge: on ? INK : 'transparent', weight: on ? 600 : 500, level: !!z, pick: pick }, z ? { left: String(z.left), fg: creditColor(z.left), w: barWidth(z.left), bar: barColor(z.left) } : {});
      const sizes = R && R.fixed ? (R.fixed[1] ? [pickRow(R.fixed[1], true, null, null)] : []) : !chosen ? [] : chosen.rows.map((z) => pickRow(z.name, R.stock === z.id, z, () => pickStock(z.id)));
      const copy = (f) => { if (N) N.copy(s[f]); this.set({ copied: f }); clearTimeout(this.ct); this.ct = setTimeout(() => this.set({ copied: null }), 1500); };
      const reqs = st.tab === 'req' ? S.requests(s.id) : [], stateColor = { Pending: RED, Completed: GREEN, Cancelled: GREY };
      const coach = S.isCoach(s);
      const items = st.tab === 'req' ? [] : coach ? S.coachClasses(s.id).map((a) => ({ key: a.id, title: a.venue, sub: D.wdm(a.date) + ' · ' + a.time, right: '', color: INK, x: 0, trans: 'none', swipeBg: 'transparent', swipeFg: 'transparent' })) : st.tab === 'att'
        ? S.att(s.id).sort((a, b) => b.date.localeCompare(a.date) || b.label.localeCompare(a.label)).map((a) => ({ key: a.id, title: S.statusOf(a), sub: D.wdm(a.date), right: a.used ? '−' + a.used + word(a.used) : '', color: a.present ? INK : GREY, x: 0, trans: 'none', swipeBg: 'transparent', swipeFg: 'transparent' }))
        : [].concat(...S.pays(s.id).sort(recent).map((p) => payLines(p).map((l) => Object.assign({ title: D.dmy(p.date), sub: paidBy(p), tag: p.type === 'Payment' ? '' : p.type, color: p.credits < 0 ? RED : GREEN }, swipe(this, p, s.name), l))));
      return {
        who: s.name, initials: initials(s.name), beltText: beltText(s.belt) + (coach ? ' · Coach' : ''), beltBg: beltColor(s.belt), back: pop, isCoach: coach, isStudent: !coach, tabCols: 'repeat(' + (coach ? 2 : 3) + ', minmax(0, 1fr))',
        report: () => push(new Report(s.id)), edit: () => push(new StudentForm(s.id)), pay: () => push(new Pay(s.id)),
        isCredits: s.plan === 'Credits', isMonthly: s.plan === 'Monthly', credits: num(c), creditColor: creditColor(c),
        monthLabel: paid ? 'Paid' : 'Unpaid', monthLabelColor: paid ? GREY : RED, monthValue: S.monthText(k), monthColor: paid ? INK : RED,
        hasPhone: !!s.phone, noPhone: !s.phone, phoneText: phoneText(s.phone), call: () => { if (N) N.dial('+60' + s.phone); },
        tabs: [['att', coach ? 'Classes' : 'Attendance'], ['pay', 'Payments'], ['req', 'Requests']].filter((d) => !coach || d[0] !== 'pay').map((d) => ({ label: d[1], on: st.tab === d[0], pick: () => this.set({ tab: d[0], drag: null }), bg: st.tab === d[0] ? '#FFFFFF' : 'transparent', weight: st.tab === d[0] ? '600' : '500' })),
        items: items, noItems: st.tab !== 'req' && !items.length,
        hasIds: !!(s.ic || s.tm), hasIc: !!s.ic, hasTm: !!s.tm, tmLine: s.ic ? '1px solid #E2E5EC' : '0', tmText: s.tm || '', icText: !s.ic ? '' : st.icOn ? s.ic : maskIc(s.ic),
        icHidden: !st.icOn, icShown: st.icOn, icAria: st.icOn ? 'Hide IC number' : 'Show IC number', toggleIc: () => this.set({ icOn: !st.icOn }),
        copied: st.copied === 'ic', notCopied: st.copied !== 'ic', tmCopied: st.copied === 'tm', tmNotCopied: st.copied !== 'tm', copyIc: () => copy('ic'), copyTm: () => copy('tm'),
        isReq: st.tab === 'req', noReqs: !reqs.length,
        requests: reqs.map((q) => ({ key: q.id, title: q.item, sub: (q.variety || q.detail ? (q.variety || q.detail) + ' · ' : '') + D.dmy(S.shown(q)), status: q.status, color: stateColor[q.status], open: () => this.openReq(q) })),
        addReq: () => { /* opens on the first item, so its counts always show */
          const f = S.items()[0]; this.set({ req: { id: null, group: f ? f.id : null, stock: f && f.rows.length === 1 ? f.rows[0].id : null, fixed: null, status: 'Pending' }, drag: null }); }, closeReq: () => { blur(); this.set({ req: null }); },
        reqOpen: !!R, reqEditing: !!R && !!R.id, reqAria: R && R.id ? 'Edit request' : 'Add request',
        /* a request from before Stock, or for something since deleted, keeps its own text: only its status can change */
        itemText: !R ? '' : R.fixed ? R.fixed[0] : chosen ? chosen.name : 'No items yet', itemFixed: !chosen, itemFree: !!chosen, itemBg: chosen ? '#FFFFFF' : '#EEF0F4', itemFg: chosen ? INK : GREY,
        itemsOpen: !!R && !!st.items, closeItems: () => this.set({ items: false }),
        openItems: () => { const b = document.querySelector('.screen.on [role="dialog"] [aria-label="Choose item"]'); if (b) b.parentNode.parentNode.scrollTop = 0; this.set({ items: true }); const e = document.querySelector('.screen.on [role="listbox"] [aria-selected="true"]'); if (e) e.parentNode.scrollTop = e.offsetTop - 100; },
        reqItems: list.map((i) => ({ key: i.id, label: i.name, on: i === chosen, bg: i === chosen ? '#E2E5EC' : '#FFFFFF', pick: () => { st.items = false; if (i === chosen) this.set({}); else pickItem(i); } })),
        reqSized: !!sizes.length, reqSizes: sizes, reqPick: sizes.length > 1, reqSizeLabel: sizes.length === 1 && !sizes[0].label && !sizes[0].plain ? 'Balance' : 'Variety',
        reqStates: S.STATES.map((n) => { const off = !!R && ((n === 'Completed' && !S.canComplete(R.id, R.stock)) || (n === 'Pending' && R.status !== n && S.gone(R.stock))); return Object.assign(opt(n, !!R && R.status === n, () => { if (!off) setR({ status: n }); }), { off: off, bg: off ? '#F4F5F8' : '#FFFFFF', fg: off ? '#B9C0CE' : INK }); }),
        reqBad: bad, reqSaveBg: bad ? '#E2E5EC' : '#C8102E', reqSaveFg: bad ? '#8A93A6' : '#FFFFFF',
        saveReq: () => { if (bad || !st.req) return; blur(); Object.assign(st, { req: null, tab: 'req' }); S.saveRequest(R.id, s.id, R); },
        noItemsText: coach ? 'No classes yet' : st.tab === 'att' ? 'No attendance yet' : 'No payments yet',
        adjustOpen: st.adjustOpen, after: num(after), deltaText: diff > 0 ? '+' + diff : num(diff), deltaLabel: Math.abs(diff) === 1 ? 'credit' : 'credits',
        openAdjust: () => this.set({ adjustOpen: true, delta: 0 }), closeAdjust: () => this.set({ adjustOpen: false }),
        adjDown: () => this.set({ delta: Math.max(-99, diff - 1) }), adjUp: () => this.set({ delta: Math.min(99, diff + 1) }),
        downDisabled: low, downBg: low ? '#F4F5F8' : '#FFFFFF', downFg: low ? '#B9C0CE' : INK, downCursor: 'pointer',
        changeColor: diff > 0 ? GREEN : diff < 0 ? RED : INK, saveDisabled: diff === 0, saveBg: diff === 0 ? '#E2E5EC' : '#C8102E', saveFg: diff === 0 ? '#8A93A6' : '#FFFFFF', saveCursor: 'pointer',
        saveAdjust: () => { if (!diff) return; Object.assign(st, { adjustOpen: false, delta: 0 }); S.adjust(s.id, diff); }
      };
    }
  }

  /* ---- Record payment ---- */
  const BANKS = ['Maybank', 'CIMB Bank', 'Public Bank', 'RHB Bank', 'Hong Leong Bank', 'AmBank', 'Bank Islam', 'Bank Rakyat', 'BSN', 'Alliance Bank', 'Affin Bank', 'OCBC Bank', 'UOB Malaysia', 'HSBC Malaysia', 'Standard Chartered', 'Bank Muamalat', 'Agrobank', 'Other bank'];
  const WALLETS = ['Touch \'n Go eWallet', 'GrabPay', 'Boost', 'ShopeePay', 'MAE by Maybank', 'BigPay', 'Setel', 'Other e-wallet'];
  class Pay extends Screen {
    constructor(id) {
      const t = D.today(), k = D.monthKey(t);
      super('AddPayment', { amount: '', credits: 0, sel: S.paidMonth(id, k) ? [] : [k], viewYear: Math.floor(k / 12), method: null, provider: {}, pickerOpen: false, calOpen: false, date: t, view: viewOf(t) });
      this.id = id;
    }
    dim() { return this.state.pickerOpen || this.state.calOpen; }
    sheet() { return this.state.pickerOpen; }
    closeOne() { const s = this.state; if (s.pickerOpen || s.calOpen) { this.set({ pickerOpen: false, calOpen: false }); return true; } return false; }
    vals() {
      const st = this.state, s = S.student(this.id) || { name: '', plan: 'Credits' }, monthly = s.plan === 'Monthly', c = S.credits(this.id);
      const show = (r) => { if (!r) return ''; const p = r.split('.'); return (p[0] || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (p.length > 1 ? '.' + p[1] : ''); };
      const value = parseFloat(st.amount) || 0, needs = st.method === 'Bank transfer' || st.method === 'E-wallet', prov = needs ? st.provider[st.method] : null, bank = st.method === 'Bank transfer';
      const free = !!st.amount && value === 0; /* RM 0.00: free credits or a free month, no way of paying needed */
      const ok = (value > 0 || free) && (monthly ? st.sel.length > 0 : st.credits > 0) && (st.method || free) && (!needs || prov);
      const out = {
        student: s.name, back: pop, mustPay: !free, isCredits: !monthly, isMonthly: monthly, amountText: show(st.amount),
        setAmount: (e) => {
          let v = e.target.value.replace(/[^0-9.]/g, ''); const i = v.indexOf('.');
          if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, '').slice(0, 2);
          v = v.replace(/^0+(?=\d)/, ''); if (v.split('.')[0].length > 6) v = st.amount;
          this.set({ amount: v });
        },
        blurAmount: () => { if (st.amount) this.set({ amount: value.toFixed(2) }); },
        creditsText: st.credits ? String(st.credits) : '', setCredits: (e) => this.set({ credits: typedCredits(e) }),
        creditDown: () => this.set({ credits: Math.max(0, st.credits - 1) }), creditUp: () => this.set({ credits: Math.min(99, st.credits + 1) }),
        downBg: st.credits === 0 ? '#F4F5F8' : '#FFFFFF', downFg: st.credits === 0 ? '#B9C0CE' : INK, footLabel: 'Credits after saving', footFrom: num(c), footTo: num(c + st.credits),
        year: st.viewYear, prevYear: () => this.set({ viewYear: st.viewYear - 1 }), nextYear: () => this.set({ viewYear: st.viewYear + 1 }),
        monthCells: D.MON.map((m, i) => { const key = st.viewYear * 12 + i, paid = S.paidMonth(this.id, key), on = !paid && st.sel.indexOf(key) >= 0;
          return { label: m, on: on, paid: paid, aria: D.FULL[i] + ' ' + st.viewYear + (paid ? ', already paid' : ''), bg: on ? INK : paid ? '#E3F3E8' : '#FFFFFF', fg: on ? '#FFFFFF' : paid ? GREEN : INK, border: on ? INK : paid ? '#E3F3E8' : '#D5D9E2', cursor: 'pointer', toggle: () => { if (!paid) this.set({ sel: on ? st.sel.filter((x) => x !== key) : st.sel.concat([key]) }); } }; }),
        methods: ['Cash', 'Bank transfer', 'E-wallet'].map((m) => { const on = st.method === m; return { label: m, on: on, border: on ? INK : '#D5D9E2', borderW: on ? '2px' : '1px', pick: () => { blur(); this.set({ method: m }); } }; }),
        needsProvider: needs, providerValue: prov || (bank ? 'Choose bank' : 'Choose e-wallet'), providerColor: prov ? INK : '#8A93A6', openPicker: () => { blur(); this.set({ pickerOpen: true }); }, closePicker: () => this.set({ pickerOpen: false }),
        pickerOpen: st.pickerOpen, pickerTitle: bank ? 'Choose bank' : 'Choose e-wallet',
        options: (bank ? BANKS : WALLETS).map((n) => ({ key: n, name: n, on: n === prov, bg: n === prov ? '#E2E5EC' : '#FFFFFF', pick: () => this.set({ provider: Object.assign({}, st.provider, { [st.method]: n }), pickerOpen: false }) })),
        dateText: D.dmy(st.date), openCal: () => { blur(); this.set({ calOpen: true, view: viewOf(st.date) }); }, closeCal: () => this.set({ calOpen: false }), calOpen: st.calOpen,
        canSave: !!ok, cannotSave: !ok,
        save: () => {
          if (!ok || this.done) return; blur();
          const sel = st.sel.filter((x) => !S.paidMonth(this.id, x)).sort((a, b) => a - b), p = { student: this.id, date: st.date, amount: value, credits: monthly ? 0 : st.credits, months: monthly ? sel : [], method: st.method || '', provider: prov };
          const rows = [['Student', s.name], ['Amount', rm(value)], monthly ? [sel.length > 1 ? 'Months' : 'Month', sel.map(S.monthText).join(', ')] : ['Credits', signed(st.credits).replace(/ credits?$/, '')], ['Paid by', prov || st.method], ['Date', D.dmy(st.date)]].filter((r) => r[1]);
          layer = { tpl: 'PayConfirm', vals: () => ({ dlgTitle: 'Save this payment?', dlgRows: rows.map((r) => ({ key: r[0], label: r[0], value: r[1] })), dlgNoText: 'Cancel', dlgYesText: 'Save', dlgYesBg: '#C8102E',
            dlgNo: () => closeLayer(), dlgYes: () => { if (this.done) return; this.done = true; layer = null; S.pay(p); pop(); } }) };
          draw();
        }
      };
      if (st.calOpen) Object.assign(out, calendar(this, st.date, () => false, (ds) => this.set({ date: ds, calOpen: false }), D.today()));
      return out;
    }
  }

  /* ---- Payment log ---- */
  class Payments extends Screen {
    constructor() { const k = D.monthKey(D.today()); super('Payments', { sel: k, viewYear: Math.floor(k / 12), pickerOpen: false, drag: null }); }
    closeOne() { if (this.state.pickerOpen) { this.set({ pickerOpen: false }); return true; } return false; }
    vals() {
      const st = this.state, y = Math.floor(st.sel / 12);
      const list = S.allPays().filter((p) => p.type === 'Payment' && D.monthKey(p.date) === st.sel).sort(recent);
      return {
        monthLabel: D.FULL[st.sel % 12] + ' ' + y, total: rm(list.reduce((a, p) => a + p.amount, 0)), empty: !list.length,
        rows: list.map((p) => { const s = S.student(p.student) || { name: 'Unknown', active: false }; return Object.assign({ name: s.name, initials: initials(s.name), date: D.dmy(p.date) + (paidBy(p) ? ' · ' + paidBy(p) : ''), amount: rm(p.amount), what: payRight(p), open: () => { if (!this.moved && s.active) push(new Student(s.id)); this.moved = false; } }, swipe(this, p, s.name)); }),
        venues: () => push(new VenueReport(st.sel)),
        pickerOpen: st.pickerOpen, viewYear: st.viewYear, togglePicker: () => this.set({ pickerOpen: !st.pickerOpen, viewYear: y }), closePicker: () => this.set({ pickerOpen: false }),
        prevYear: () => this.set({ viewYear: st.viewYear - 1 }), nextYear: () => this.set({ viewYear: st.viewYear + 1 }),
        months: D.MON.map((m, i) => { const key = st.viewYear * 12 + i, on = key === st.sel; return { label: m, on: on, bg: on ? INK : '#FFFFFF', fg: on ? '#FFFFFF' : INK, border: on ? INK : '#D5D9E2', pick: () => this.set({ sel: key, pickerOpen: false }) }; })
      };
    }
  }

  /* ---- Venue report ---- */
  class VenueReport extends Screen {
    constructor(k) {
      const v = S.venues(), last = VenueReport.last || S.s.venue;
      super('VenueReport', { sel: k, viewYear: Math.floor(k / 12), pickerOpen: false, venueOpen: false, venue: v.indexOf(last) >= 0 ? last : v[0] || '' });
    }
    closeOne() { if (this.state.pickerOpen || this.state.venueOpen) { this.set({ pickerOpen: false, venueOpen: false }); return true; } return false; }
    data() {
      const st = this.state, d = S.venueMonth(st.venue, st.sel), y = Math.floor(st.sel / 12), m = st.sel % 12;
      const end = st.sel === D.monthKey(D.today()) ? D.day(D.today()).getDate() : new Date(y, m + 1, 0).getDate();
      return {
        kind: 'venue', venue: st.venue, range: '01-' + D.pad(end) + '/' + D.pad(m + 1) + '/' + y, generated: D.dmy(D.today()),
        file: (st.venue.trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '') || 'Venue') + '_' + D.MON[m] + '_' + y + '.pdf',
        count: d.count, paid: d.monthly.filter((r) => r.paid).length, used: d.credit.reduce((n, r) => n + r.used, 0),
        monthly: d.monthly.map((r) => ({ id: r.id, active: r.active, name: r.name, also: r.also, present: r.present, absent: r.absent, paid: r.paid, amount: r.paid ? rm(r.amount) : '' })),
        credit: d.credit
      };
    }
    vals() {
      const st = this.state, d = this.data(), y = Math.floor(st.sel / 12), mon = D.MON[st.sel % 12], nm = d.monthly.length, nc = d.credit.length;
      const base = (r) => ({ key: r.id, name: r.name, initials: initials(r.name), present: r.present, absent: r.absent, absentFg: r.absent ? '#C8102E' : GREY, other: r.also, open: () => { if (r.active) push(new Student(r.id)); } });
      return {
        back: pop, venue: st.venue || 'No venue yet', mon: mon + ' ' + y, monthLabel: D.FULL[st.sel % 12] + ' ' + y, any: d.count > 0, empty: !d.count, hasM: nm > 0, hasC: nc > 0,
        count: d.count, nm: nm, nc: nc, np: d.paid, nu: nm - d.paid, used: d.used, gap_nm: nm && nc ? 3 : 0, gap_np: d.paid && d.paid < nm ? 3 : 0,
        monthly: d.monthly.map((r) => Object.assign(base(r), { big: r.amount, what: mon + (r.paid ? ' paid' : ' unpaid'), fg: r.paid ? GREEN : '#C8102E' })),
        credit: d.credit.map((r) => Object.assign(base(r), { big: String(r.used), what: r.used === 1 ? 'credit used' : 'credits used', fg: GREY })),
        share: () => { if (N) N.share(JSON.stringify(this.data())); },
        venueOpen: st.venueOpen, toggleVenue: () => { if (S.venues().length) this.set({ venueOpen: !st.venueOpen, pickerOpen: false }); }, closeVenue: () => this.set({ venueOpen: false }),
        venues: S.venues().map((v) => ({ key: v, name: v, on: v === st.venue, bg: v === st.venue ? '#E9ECF3' : 'transparent', w: v === st.venue ? 700 : 500, pick: () => { VenueReport.last = v; this.set({ venue: v, venueOpen: false }); } })),
        pickerOpen: st.pickerOpen, viewYear: st.viewYear, togglePicker: () => this.set({ pickerOpen: !st.pickerOpen, venueOpen: false, viewYear: y }), closePicker: () => this.set({ pickerOpen: false }),
        prevYear: () => this.set({ viewYear: st.viewYear - 1 }), nextYear: () => this.set({ viewYear: st.viewYear + 1 }),
        months: D.MON.map((l, i) => { const key = st.viewYear * 12 + i, on = key === st.sel; return { label: l, on: on, bg: on ? INK : '#FFFFFF', fg: on ? '#FFFFFF' : INK, border: on ? INK : '#D5D9E2', pick: () => this.set({ sel: key, pickerOpen: false }) }; })
      };
    }
  }

  /* ---- Send report ---- */
  class Report extends Screen {
    constructor(id) { super('ShareReport', { period: 0, previewOpen: false, pages: [] }); this.id = id; }
    bars() { return this.state.previewOpen ? ['#2A3550', '#2A3550', false] : null; }
    closeOne() { if (this.state.previewOpen) { this.set({ previewOpen: false, pages: [] }); return true; } return false; }
    data() {
      const s = S.student(this.id), last = D.monthKey(D.today()), first = this.state.period ? last - 2 : last, M = (k) => D.MON[k % 12], Y = (k) => Math.floor(k / 12);
      const span = first === last ? M(last) + '_' + Y(last) : Y(first) === Y(last) ? M(first) + '-' + M(last) + '_' + Y(last) : M(first) + '_' + Y(first) + '-' + M(last) + '_' + Y(last);
      /* 01-26/12/2026, 01/10-26/12/2026 or 01/11/2026-26/01/2027 */
      const mm = (k) => '/' + D.pad(k % 12 + 1), yy = (k) => '/' + Y(k), range = '01' + (first === last ? '' : mm(first) + (Y(first) === Y(last) ? '' : yy(first))) + '-' + D.pad(D.day(D.today()).getDate()) + mm(last) + yy(last);
      const name = s.name.trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '');
      if (S.isCoach(s)) return { kind: 'coach', file: name + '_Classes_' + span + '.pdf', name: s.name, range: range, generated: D.dmy(D.today()),
        classes: S.coachClasses(s.id).filter((a) => { const k = D.monthKey(a.date); return k >= first && k <= last; }).reverse().map((a) => Object.assign({ date: D.wdmy(a.date), venue: a.venue, time: a.time }, S.classRecord(a.date, a.cls))) };
      const rows = S.att(s.id).filter((a) => { const k = D.monthKey(a.date); return k >= first && k <= last && S.isOver(a); }).sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));
      return { file: name + '_Attendance_' + span + '.pdf', name: s.name, credits: s.plan === 'Credits' || rows.some((a) => a.used > 0), range: range, generated: D.dmy(D.today()),
        rows: rows.map((a) => ({ date: D.wdmy(a.date), status: S.statusOf(a), present: a.present, credit: a.used ? '−' + a.used : '' })) };
    }
    vals() {
      const st = this.state, d = this.data(), k = D.monthKey(D.today()), share = () => { if (N) N.share(JSON.stringify(this.data())); };
      return {
        student: d.name, role: d.kind === 'coach' ? 'Coach' : 'Student', back: pop, fileName: d.file, previewOpen: st.previewOpen, pages: st.pages,
        periods: [D.FULL[k % 12] + ' ' + Math.floor(k / 12), 'Last 3 months'].map((l, i) => { const on = st.period === i; return { label: l, on: on, border: on ? INK : '#E2E5EC', borderW: on ? '2px' : '1px', icon: on ? '#C8102E' : '#8A93A6', pick: () => this.set({ period: i }) }; }),
        openPreview: () => { let p = []; if (N) p = JSON.parse(N.preview(JSON.stringify(d))); this.set({ previewOpen: true, pages: p.map((src, i) => ({ src: src, alt: 'Page ' + (i + 1) })) }); },
        closePreview: () => this.closeOne(), openShare: share, shareFromPreview: share
      };
    }
  }

  /* ---- Stock ---- */
  const level = (z) => ({ key: z.id, size: z.name, n: String(z.left), fg: creditColor(z.left), w: barWidth(z.left), bar: barColor(z.left) });
  class Stock extends Screen {
    constructor() { super('Stock'); }
    vals() {
      const list = S.items();
      return { add: () => push(new ItemForm(null)), empty: !list.length, items: list.map((i) => ({ key: i.id, name: i.name, sizes: i.rows.map(level), open: () => push(new StockItem(i.id)) })) };
    }
  }
  class StockItem extends Screen {
    constructor(id) { super('StockItem'); this.id = id; }
    vals() {
      const i = S.item(this.id);
      if (!i) { setTimeout(() => { if (top() === this) pop(); }, 0); return { sizes: [], rows: [] }; }
      return { name: i.name, back: pop, edit: () => push(new ItemForm(i.id)), sizes: i.rows.map(level),
        rows: S.itemHistory(i.id).map((h) => ({ key: h.key, title: h.title, sub: (h.variety ? h.variety + ' · ' : '') + D.dmy(h.date), n: (h.n > 0 ? '+' : '−') + Math.abs(h.n), fg: h.n > 0 ? GREEN : RED })) };
    }
  }
  class ItemForm extends Screen {
    constructor(id) {
      const i = id && S.item(id);
      super(i ? 'StockEdit' : 'StockAdd', { name: i ? i.name : '', rows: i ? i.rows.map((z, k) => ({ k: k, id: z.id, name: z.name, bal: String(z.left) })) : [{ k: 0, id: null, name: '', bal: '' }] });
      this.id = id; this.next = this.state.rows.length;
    }
    /* something students are waiting for can't be deleted; something with stock left asks first */
    check(ids, what, left, kind, yes, no) {
      const w = S.waiting(ids); blur();
      if (w.length) ask({ title: 'This ' + kind + ' can’t be deleted yet', body: listed(w) + (w.length > 1 ? ' have pending requests for ' : ' has a pending request for ') + what + '. Complete or cancel ' + (w.length > 1 ? 'them' : 'it') + ' first.', no: 'OK', onNo: no });
      else if (left > 0 || kind === 'item') ask({ title: 'Delete this ' + kind + '?', body: (left > 0 ? what + ' still has ' + left + ' left. It' : what) + ' will be removed from Stock. Past requests stay.', no: 'Keep', yes: 'Delete', onNo: no, onYes: yes });
      else yes();
    }
    vals() {
      const st = this.state, R = st.rows, many = R.length > 1, low = (x) => S.clean(x).toLowerCase(), twice = (w) => !!low(w.name) && R.filter((x) => low(x.name) === low(w.name)).length > 1;
      const nameTwice = !!low(st.name) && S.items().some((i) => i.id !== this.id && low(i.name) === low(st.name));
      const can = !!low(st.name) && !nameTwice && !R.some(twice) && (!many || R.every((w) => low(w.name))), put = (k, v) => this.set({ rows: R.map((w) => (w.k === k ? Object.assign({}, w, v) : w)) });
      const gone = (k) => this.set({ rows: this.state.rows.filter((x) => x.k !== k) });
      return Object.assign({
        back: pop, name: st.name, count: st.name.length + '/20', setName: (e) => this.set({ name: e.target.value.slice(0, 20) }), nameTwice: nameTwice, nameEdge: nameTwice ? '#C8102E' : '#E2E5EC',
        many: many, add: () => { blur(); this.set({ rows: R.concat([{ k: this.next++, id: null, name: '', bal: '' }]) }); },
        rows: R.map((w) => ({ key: w.k, name: w.name, count: w.name.length + '/12', border: twice(w) ? '#C8102E' : '#E2E5EC', bal: w.bal, setName: (e) => put(w.k, { name: e.target.value.slice(0, 12) }), setBal: (e) => put(w.k, { bal: e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 3) }),
          drop: () => { if (w.id) this.check([w.id], st.name + ' ' + w.name, S.left(w.id), 'variety', () => gone(w.k)); else gone(w.k); } })),
        can: can, cannot: !can, canDelete: !!this.id, save: () => { if (!can || this.done) return; this.done = true; S.saveItem(this.id, st); pop(); }
      }, deleteSlider(this));
    }
    askDelete() {
      const i = S.item(this.id); this.state.asking = true;
      this.check(i.rows.map((z) => z.id), i.name, i.rows.reduce((n, z) => n + z.left, 0), 'item', () => { const id = this.id; pop(); pop(); S.removeItem(id); }, () => this.set({ asking: false }));
    }
  }

  /* ---- Settings ---- */
  const upd = { state: 'idle', text: '', version: '' };
  window.onUpdate = function (state, info) { upd.state = state; upd.text = info || ''; if (state === 'found') upd.version = info; if (top()) draw(); };
  class Settings extends Screen {
    constructor() { super('Settings', { spin: 0 }); }
    vals() {
      const st = this.state, all = S.classes(), con = S.connected(), bad = con && (S.failed() || S.oldScript() || !S.s.lastSync), last = S.s.lastSync;
      const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const L = { idle: ['Check update', ''], checking: ['Checking', ''], latest: ['Check update', 'You have the latest version'], found: ['Update', 'Version ' + upd.version + ' is ready'], loading: ['Updating', 'Downloading ' + upd.text + '%'], ready: ['Install', 'Tap Install to finish'], error: ['Check update', upd.text || 'No internet'] }[upd.state];
      const hot = upd.state === 'found' || upd.state === 'ready', busy = upd.state === 'checking' || upd.state === 'loading';
      return {
        add: () => push(new ClassForm(null)),
        week: names.map((d, i) => { const cs = all.filter((c) => c.day === d); return { name: d, none: !cs.length, line: i === 6 ? '0' : '1px solid #EEF0F4', classes: cs.map((c, j) => ({ key: c.id, venue: c.venue, time: D.span(c.start, c.end), line: j ? '1px dashed #E2E5EC' : '0', open: () => push(new ClassForm(c.id)) })) }; }),
        syncText: S.syncing() ? 'Syncing' : !last ? 'Never synced' : 'Last synced ' + (last.slice(0, 10) === D.today() ? 'today' : D.wdm(last).slice(5)) + ', ' + D.clock(last.slice(11, 16)),
        pill: !con ? 'Not connected' : bad ? 'Not synced' : 'Connected', pillBg: !con || bad ? '#FFF3D5' : '#E3F3E8', pillFg: !con || bad ? AMBER : GREEN, spin: st.spin,
        doSync: () => { if (!con) connect(); else { this.set({ spin: st.spin + 360 }); S.sync(); } }, openConnect: connect,
        version: N ? N.version() : '1.0.0', updateText: L[1], updateLabel: L[0], updateColor: upd.state === 'error' ? RED : GREY, updateBusy: busy, updBg: hot ? '#C8102E' : '#FFFFFF', updBorder: hot ? '#C8102E' : '#D5D9E2', updFg: hot ? '#FFFFFF' : busy ? '#8A93A6' : INK,
        checkUpdate: () => { if (!N || busy) return; if (hot) { if (upd.state === 'found') window.onUpdate('loading', '0'); N.installUpdate(); } else { window.onUpdate('checking'); N.checkUpdate(); } }
      };
    }
  }
  function connect() {
    const st = { code: '', error: '', busy: false };
    layer = { tpl: 'Connect', vals: () => {
      const off = !st.code.trim() || st.busy;
      return { dlgTitle: 'Connect Google Sheet', code: st.code, setCode: (e) => { st.code = e.target.value; st.error = ''; draw(); }, error: st.error, fieldBorder: st.error ? '#C8102E' : '#D5D9E2', busy: off,
        dlgNoText: 'Cancel', dlgYesText: st.busy ? 'Connecting' : 'Connect', dlgYesBg: off ? '#B9C0CE' : INK, dlgNo: closeLayer,
        dlgYes: () => {
          if (!N) return; blur();
          if (!N.connect(st.code)) { st.error = 'This code is not complete'; draw(); return; }
          st.busy = true; window.onSyncDone = (ok) => { window.onSyncDone = null; if (ok) { N.keepConnection(); closeLayer(); } else { N.dropConnection(); st.busy = false; st.error = 'Could not connect with this code'; draw(); } };
          if (!S.sync()) { window.onSyncDone(false); }
        } };
    } };
    draw();
  }

  /* ---- Add / edit class ---- */
  class ClassForm extends Screen {
    constructor(id) {
      const c = id && S.s.classes[id];
      super('ClassSetup', { name: c ? c.venue : '', day: c ? c.day : null, start: c ? c.start : '19:00', end: c ? c.end : '20:00', roster: c ? S.members(id).map((m) => m.student) : [], pickerOpen: false, picked: [], query: '', time: null, sheet: null, old: null, typed: '', added: [] });
      this.id = id;
    }
    dim() { return this.state.pickerOpen || !!this.state.time || !!this.state.sheet; }
    sheet() { return this.dim(); }
    closeOne() { if (this.state.sheet) { if (this.state.sheet === 'type') this.vals().backToVenues(); else this.set({ sheet: null }); return true; } if (this.state.time) { this.set({ time: null }); return true; } if (this.state.pickerOpen) { this.set({ pickerOpen: false }); return true; } return false; }
    vals() {
      const st = this.state, names = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
      const nameOk = !!st.name, timeOk = st.end.padStart(5, '0') > st.start.padStart(5, '0'), twice2 = nameOk && !!st.day && timeOk && S.sameClass(this.id, { venue: st.name, day: st.day, start: st.start, end: st.end }), ok = nameOk && !!st.day && timeOk && !twice2;
      const own = Array.from(new Set(S.classes().map((c) => c.venue).concat(st.added, st.name ? [st.name] : []))).sort((a, b) => a.localeCompare(b));
      const typed = S.clean(st.typed), twice = !!typed && own.some((v) => v !== st.old && v.toLowerCase() === typed.toLowerCase()), vbad = !typed || twice;
      const time = (k) => () => { blur(); this.set({ time: Object.assign({ of: k }, wheelOpen(st[k])) }); }, edge = (k) => (st.time && st.time.of === k ? INK : timeOk && !twice2 ? '#D5D9E2' : '#C8102E');
      const q = st.query.trim().toLowerCase(), roster = st.roster.map(S.student).filter((s) => s && s.active).sort((a, b) => a.name.localeCompare(b.name));
      const same = st.picked.length === st.roster.length && st.picked.every((x) => st.roster.indexOf(x) >= 0);
      return Object.assign({
        title: this.id ? 'Edit class' : 'Add class', back: pop, venueText: st.name || 'Choose venue', venueFg: nameOk ? INK : '#8A93A6', venueW: nameOk ? 600 : 500,
        venueOpen: !!st.sheet, venueList: st.sheet === 'list', venueTyping: st.sheet === 'type', openVenues: () => { blur(); this.set(own.length ? { sheet: 'list' } : { sheet: 'type', old: null, typed: '' }); }, closeVenues: () => { blur(); this.set({ sheet: null }); },
        venues: st.sheet ? own.map((v) => ({ key: v, name: v, on: v === st.name, bg: v === st.name ? '#E2E5EC' : 'transparent', pick: () => this.set({ name: v, sheet: null }), edit: () => this.set({ sheet: 'type', old: v, typed: v }) })) : [],
        newVenue: () => this.set({ sheet: 'type', old: null, typed: '' }), backToVenues: () => { blur(); this.set({ sheet: own.length ? 'list' : null }); },
        venueName: st.typed, setVenueName: (e) => this.set({ typed: e.target.value.slice(0, 30) }), venueCount: st.typed.length + '/30', venueTwice: twice, venueEdge: twice ? '#C8102E' : '#E2E5EC',
        venueBad: vbad, venueBtn: vbad ? '#E2E5EC' : '#C8102E', venueBtnFg: vbad ? '#8A93A6' : '#FFFFFF',
        saveVenue: () => {
          if (vbad) return; blur();
          const was = st.old, now = (was && was.toLowerCase() === typed.toLowerCase()) ? typed : S.sameVenue(typed) || typed; /* a venue used before gets its old spelling back */
          if (!was) { this.set({ added: st.added.concat([now]), name: now, sheet: null }); return; }
          Object.assign(st, { added: st.added.map((v) => (v === was ? now : v)), name: st.name === was ? now : st.name, sheet: 'list' });
          if (now !== was) { if (VenueReport.last === was) VenueReport.last = now; if (roots.Main && roots.Main.state.venue === was) roots.Main.state.venue = now; S.renameVenue(was, now); } else this.set({});
        },
        days: Object.keys(names).map((d) => { const on = st.day === d; return { short: d, on: on, bg: on ? INK : '#FFFFFF', fg: on ? '#FFFFFF' : INK, border: on ? INK : '#D5D9E2', toggle: () => { blur(); this.set({ day: d }); } }; }),
        slots: st.day ? [{ name: names[st.day], start: D.clock(st.start), end: D.clock(st.end), borderStart: edge('start'), borderEnd: edge('end'), pickStart: time('start'), pickEnd: time('end') }] : [], hasSlots: !!st.day, classTwice: twice2,
        roster: roster.map((s) => ({ key: s.id, name: s.name, initials: initials(s.name), belt: beltText(s.belt), color: beltColor(s.belt), plan: s.plan, aria: 'Remove ' + s.name + ' from this class', remove: () => this.set({ roster: st.roster.filter((x) => x !== s.id) }) })), noRoster: !roster.length,
        canSave: ok, cannotSave: !ok, save: () => { if (!ok || this.done) return; this.done = true; S.saveClass(this.id, { venue: st.name, day: st.day, start: st.start, end: st.end, roster: st.roster }); pop(); }, canDelete: !!this.id,
        timeOpen: !!st.time, timeTitle: st.time && st.time.of === 'end' ? 'End time' : 'Start time', closeTime: () => this.set({ time: null }), wheels: st.time ? timeWheels(() => st.time, (t) => { if (st.time) this.set({ time: t }); }) : [],
        saveTime: () => this.set({ [st.time.of]: wheelTime(st.time), time: null }),
        pickerOpen: st.pickerOpen, openPicker: () => { blur(); this.set({ pickerOpen: true, picked: roster.map((s) => s.id), roster: roster.map((s) => s.id), query: '' }); }, closePicker: () => this.set({ pickerOpen: false }),
        query: st.query, setQuery: (e) => this.set({ query: e.target.value }),
        pick: st.pickerOpen ? S.students().filter((s) => !q || s.name.toLowerCase().indexOf(q) >= 0).map((s) => { const on = st.picked.indexOf(s.id) >= 0; return { key: s.id, name: s.name, belt: beltText(s.belt), color: beltColor(s.belt), on: on, edge: on ? INK : '#C3C9D6', dot: on ? 1 : 0, dotS: on ? 'scale(1)' : 'scale(0.4)', toggle: () => this.set({ picked: on ? st.picked.filter((x) => x !== s.id) : st.picked.concat([s.id]) }) }; }) : [],
        doneText: same ? 'Done' : 'Save', donePicker: () => { blur(); this.set({ pickerOpen: false, roster: st.picked.slice() }); }
      }, deleteSlider(this));
    }
    askDelete() {
      const st = this.state; st.asking = true;
      ask({ title: 'Delete this class?', body: st.name + ', ' + D.span(st.start, st.end) + ' will be removed from the schedule.', no: 'Keep', yes: 'Delete', onNo: () => this.set({ asking: false }), onYes: () => { const id = this.id; pop(); S.removeClass(id); } });
    }
  }

  /* ---- Start ---- */
  S.onChange(() => { if (top()) draw(); });
  window.onAppResume = function () { S.begin(); if (top() && top().leave) top().leave(); if (roots.Main) roots.Main.enter(); if (top()) draw(); if (!splashEl.firstChild) S.sync(); };
  setInterval(() => { S.begin(); const e = document.activeElement; if (top() && !(e && e.tagName === 'INPUT') && !(top().state.drag)) draw(); }, 60000);
  window.addEventListener('resize', () => { if (top()) draw(); clear(); });
  const css = document.createElement('style'); css.textContent = window.SPLASH_CSS; document.head.appendChild(css);
  const go = () => { if (!splashEl.firstChild) return; splashEl.textContent = ''; document.body.className = 'open'; draw(); S.sync(); if (N && N.askNotify) N.askNotify(); };
  if (window.NO_SPLASH) { document.body.className = 'open'; S.begin(); tab('Main'); S.sync(); }
  else {
    render(splashEl, 'Splash', {});
    const last = setTimeout(go, 3000);
    try { S.begin(); tab('Main'); } finally { requestAnimationFrame(() => setTimeout(() => { clearTimeout(last); go(); }, 1550)); }
  }
  /* the update notification was tapped: go to Settings and look for the update. A half-filled form is never thrown away. */
  window.openUpdate = function () {
    if (splashEl.firstChild) { setTimeout(window.openUpdate, 300); return; }
    if (layer || top() instanceof StudentForm || top() instanceof Pay || top() instanceof ClassForm || top() instanceof ItemForm) return;
    tab('Settings');
    const nv = top().el.querySelector('nav'), box = Array.from(top().el.querySelectorAll('div')).find((d) => d.style.overflowY === 'auto' && !d.contains(nv)); if (box) box.scrollTop = box.scrollHeight;
    if (N && ['checking', 'loading', 'found', 'ready'].indexOf(upd.state) < 0) { window.onUpdate('checking'); N.checkUpdate(); }
  };
  if (N) N.ready();
})();
