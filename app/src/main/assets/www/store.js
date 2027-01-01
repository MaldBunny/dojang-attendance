/* All data lives on the phone and is copied to the Google Sheet. Every change is saved here first,
   queued, and sent when there is internet. */
(function () {
  'use strict';
  const N = window.Native || null;
  const pad = (n) => String(n).padStart(2, '0');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const now = () => (window.TEST_NOW ? new Date(window.TEST_NOW) : new Date());
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const stamp = (d) => iso(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  const day = (s) => { const p = String(s).slice(0, 10).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const today = () => iso(now());
  const D = {
    MON, FULL, WK, pad, now, iso, day, today, stamp,
    dmy: (s) => { const d = day(s); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); },
    wdm: (s) => { const d = day(s); return WK[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()] + (d.getFullYear() === now().getFullYear() ? '' : ' ' + d.getFullYear()); },
    wdmy: (s) => WK[day(s).getDay()] + ', ' + D.dmy(s),
    clock: (t) => { const p = t.split(':').map(Number); return (p[0] % 12 || 12) + ':' + pad(p[1]) + ' ' + (p[0] >= 12 ? 'PM' : 'AM'); },
    span: (a, b) => { const x = D.clock(a), y = D.clock(b); return (x.slice(-2) === y.slice(-2) ? x.slice(0, -3) : x) + ' to ' + y; },
    monthKey: (s) => { const d = day(s); return d.getFullYear() * 12 + d.getMonth(); }
  };

  /* Sheet tab -> [field on the phone, column heading, kind] */
  const TABLES = {
    students: { sheet: 'Students', cols: [['id', 'Student ID'], ['name', 'Name'], ['belt', 'Belt'], ['plan', 'Plan'], ['phone', 'Phone'], ['joined', 'Joined'], ['active', 'Active', 'bool'], ['ic', 'IC No.', 'opt'], ['tm', 'TM No.', 'opt'], ['role', 'Role', 'opt']] },
    classes: { sheet: 'Classes', cols: [['id', 'Class ID'], ['venue', 'Venue'], ['day', 'Day'], ['start', 'Start'], ['end', 'End'], ['since', 'Since'], ['active', 'Active', 'bool']] },
    members: { sheet: 'Class students', cols: [['id', 'ID'], ['cls', 'Class ID'], ['student', 'Student ID'], ['added', 'Added']] },
    attendance: { sheet: 'Attendance', cols: [['id', 'ID'], ['date', 'Date'], ['label', 'Class'], ['cls', 'Class ID'], ['student', 'Student ID'], ['present', 'Present', 'bool'], ['used', 'Credits used', 'num']] },
    cancelled: { sheet: 'Cancelled classes', cols: [['id', 'ID'], ['date', 'Date'], ['label', 'Class'], ['cls', 'Class ID'], ['ticked', 'Ticked before']] },
    coaching: { sheet: 'Class coaches', cols: [['id', 'ID'], ['date', 'Date'], ['label', 'Class'], ['cls', 'Class ID'], ['coach', 'Coach ID'], ['at', 'Recorded at']] },
    payments: { sheet: 'Payments', cols: [['id', 'ID'], ['date', 'Date'], ['student', 'Student ID'], ['type', 'Type'], ['provider', 'Bank or e-wallet'], ['months', 'Month covered'], ['amount', 'Amount (RM)', 'num'], ['credits', 'Credits added', 'num'], ['method', 'Method'], ['at', 'Recorded at']] },
    requests: { sheet: 'Requests', cols: [['id', 'ID'], ['date', 'Date'], ['student', 'Student ID'], ['item', 'Item'], ['detail', 'Details'], ['status', 'Status'], ['at', 'Recorded at'], ['variety', 'Variety', 'opt'], ['done', 'Completed date', 'optdate'], ['stock', 'Stock ID', 'opt']] },
    stock: { sheet: 'Stock', cols: [['id', 'ID'], ['group', 'Item ID'], ['item', 'Item'], ['variety', 'Variety'], ['active', 'Active', 'bool']] },
    stocklog: { sheet: 'Stock history', cols: [['id', 'ID'], ['date', 'Date'], ['stock', 'Stock ID'], ['item', 'Item'], ['variety', 'Variety'], ['change', 'Change', 'num'], ['reason', 'Reason'], ['at', 'Recorded at']] }
  };
  const STATES = ['Pending', 'Completed', 'Cancelled'];
  const NAMES = Object.keys(TABLES);
  /* One ID is either a Coach or a student (empty). A coach has no way of paying. */
  const isCoach = (s) => !!s && s.role === 'Coach';
  const settleRole = (r) => { r.role = /^coach$/i.test(r.role || '') ? 'Coach' : ''; r.plan = r.role ? '' : r.plan === 'Monthly' ? 'Monthly' : 'Credits'; };
  const blank = () => { const s = { queue: [], lastSync: null, venue: null }; NAMES.forEach((t) => { s[t] = {}; }); return s; };

  const raw = N ? N.load() : localStorage.getItem('dojang');
  /* IC numbers are kept locked in the phone's own file too. ic: '' = none, digits = known, null = not known here */
  const locked = {};
  const hide = (v) => (!v || !N ? v : locked[v] || (locked[v] = N.hide(v)));
  const show = (v) => { if (!v || !N) return v; const p = N.unhide(v); if (!/^\d{12}$/.test(p || '')) return null; locked[p] = v; return p; };
  let S = blank();
  try { if (raw) S = Object.assign(S, JSON.parse(raw)); Object.values(S.students).forEach((s) => { s.ic = s.ic === undefined ? null : show(s.ic); }); } catch (e) { /* unreadable file: start clean, the sheet refills it */ }

  let unread = {}, index = null, sending = 0, failed = false, oldScript = false, timer = null;
  const relocked = {};
  const listeners = [];
  const changed = () => { index = null; listeners.forEach((f) => f()); };
  const persist = () => { const j = JSON.stringify(S, (k, v) => (k === 'ic' ? hide(v) : v)); if (N) N.save(j); else localStorage.setItem('dojang', j); };
  function enqueue(t, id, del) {
    S.queue = S.queue.filter((q) => !(q.t === t && q.id === id && q.n > sending));
    S.queue.push({ n: (S.seq = (S.seq || 0) + 1), t: t, id: id, del: !!del });
  }
  function put(t, row) { S[t][row.id] = row; enqueue(t, row.id); index = null; }
  function del(t, id) { if (S[t][id]) { delete S[t][id]; enqueue(t, id, true); index = null; } }
  function commit() { persist(); changed(); clearTimeout(timer); timer = setTimeout(sync, 1200); }
  const newId = (p) => p + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();

  function toRow(t, r) { const o = {}; TABLES[t].cols.forEach((c) => { if (/^opt/.test(c[2]) && r[c[0]] == null) return; o[c[1]] = r[c[0]] == null ? '' : r[c[0]]; }); return o; } /* an IC this phone doesn't know is left as it is in the Sheet */
  /* The Sheet can hand a date over as text, a day number or a time stamp, depending on how its column is formatted. */
  function isoDate(v) {
    if (v == null || v === '') return '';
    const s = String(v).trim();
    let m = /^(\d{4}-\d\d-\d\d)T/.exec(s);
    if (m) { const d = new Date(s); return isNaN(d) ? m[1] : iso(d); }
    m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s); if (m) return m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]);
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s); if (m) return m[3] + '-' + pad(+m[2]) + '-' + pad(+m[1]);
    if (/^\d{5}(\.\d+)?$/.test(s)) { const d = new Date(1899, 11, 30); d.setDate(d.getDate() + Math.floor(+s)); return iso(d); }
    return '';
  }
  function fromRow(t, o) {
    const r = {};
    TABLES[t].cols.forEach((c) => {
      let v = o[c[1]];
      if (c[2] === 'opt') { r[c[0]] = v == null ? null : String(v).trim(); return; }
      if (c[2] === 'optdate') { r[c[0]] = v == null ? null : isoDate(v); return; }
      if (c[2] === 'num') v = Number(v) || 0;
      else if (c[2] === 'bool') v = v === true || String(v).toUpperCase() === 'TRUE';
      else if (c[0] === 'date' || c[0] === 'joined') v = isoDate(v);
      else v = v == null ? '' : String(v).trim();
      r[c[0]] = v;
    });
    if (t === 'students') { settleRole(r); r.phone = r.phone.replace(/\D/g, '').replace(/^60(?=\d{8})/, '').replace(/^0+/, ''); if (r.tm) r.tm = r.tm.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 20); if (!r.name) return null; }
    if (t === 'requests') { if (STATES.indexOf(r.status) < 0) r.status = 'Pending'; if (!r.item) r.item = 'Other'; }
    if (t === 'stock') { if (!r.item) return null; if (!r.group) r.group = r.id; }
    if (t === 'classes' && (!/^\d{1,2}:\d\d$/.test(r.start) || !/^\d{1,2}:\d\d$/.test(r.end) || WK.indexOf(r.day) < 0)) return null;
    if ((t === 'attendance' || t === 'payments' || t === 'cancelled' || t === 'coaching' || t === 'requests' || t === 'stocklog') && !/^\d{4}-\d\d-\d\d/.test(r.date)) return null;
    return r.id ? r : null;
  }

  /* ---- Google Sheet ---- */
  function sync() {
    clearTimeout(timer);
    if (sending || !N || !N.connected()) return false;
    sending = S.seq || 1;
    const ops = S.queue.map((q) => q.del ? { sheet: TABLES[q.t].sheet, id: q.id, del: true } : { sheet: TABLES[q.t].sheet, id: q.id, row: toRow(q.t, S[q.t][q.id]) });
    changed();
    N.sync(JSON.stringify(ops));
    return true;
  }
  window.onSync = function (ok, text) {
    const upTo = sending; sending = 0;
    let data = null, v = 1;
    try { const r = JSON.parse(text); if (ok && r.ok) { data = r.data; v = r.v || 1; } } catch (e) { /* not our script's answer */ }
    if (data) {
      failed = false;
      /* an older Sheet script can't store the newer things: they stay on the phone, waiting. 2 brought IC, TM and requests; 3 brought stock and coaches */
      oldScript = v < 3;
      const waits = (q) => oldScript && !q.del && (q.t === 'stock' || q.t === 'stocklog' || q.t === 'coaching' || (q.t === 'students' && isCoach(S.students[q.id])) || (q.t === 'requests' && (v < 2 || (S.requests[q.id] && (S.requests[q.id].stock || S.requests[q.id].done)))) || (v < 2 && q.t === 'students' && S.students[q.id] && (S.students[q.id].ic || S.students[q.id].tm)));
      S.queue = S.queue.filter((q) => q.n > upTo || waits(q));
      const keep = S.queue.filter((q) => !q.del).map((q) => [q.t, S[q.t][q.id]]);
      unread = {};
      const again = [];
      NAMES.forEach((t) => {
        if (!data[TABLES[t].sheet]) return;
        const next = {};
        (data[TABLES[t].sheet] || []).forEach((o) => {
          const r = fromRow(t, o), id = r ? r.id : String(o[TABLES[t].cols[0][1]] || '').trim();
          if (r) next[id] = r;
          if (r && t === 'students') {
            const had = S.students[id] || {};
            if (v < 3) { r.role = had.role; settleRole(r); }
            if (v < 2) { r.ic = had.ic === undefined ? null : had.ic; r.tm = had.tm; }
            else if (o['IC typed']) again.push(id); /* typed into the Sheet by hand: send it back locked */
            else if (r.ic === null && had.ic && !relocked[id]) { r.ic = had.ic; relocked[id] = 1; again.push(id); }
          }
          /* a row that cannot be read never wipes what the phone has, and is never replaced by an Absent */
          if (!r && id) { unread[t + id] = 1; if (S[t][id]) next[id] = S[t][id]; }
        });
        S[t] = next;
      });
      keep.forEach((k) => { S[k[0]][k[1].id] = k[1]; });
      S.queue.filter((q) => q.del).forEach((q) => { delete S[q.t][q.id]; });
      again.forEach((id) => { if (!S.queue.some((q) => q.t === 'students' && q.id === id)) enqueue('students', id); });
      S.lastSync = stamp(now());
      index = null; settle();
    } else failed = true;
    persist(); changed();
    clearTimeout(timer);
    if (failed || S.queue.some((q) => q.n > upTo)) timer = setTimeout(sync, failed ? 60000 : 1200);
    if (window.onSyncDone) window.onSyncDone(!!data);
  };

  /* ---- Lookups ---- */
  function idx() {
    if (index) return index;
    const x = { stock: {}, reqs: {}, bought: {}, used: {}, months: {}, members: {}, pays: {}, att: {}, byClassDate: {}, coached: {}, coachOn: {} };
    for (const id in S.payments) {
      const p = S.payments[id];
      x.bought[p.student] = (x.bought[p.student] || 0) + p.credits;
      (x.pays[p.student] = x.pays[p.student] || []).push(p);
      if (p.months) p.months.split(',').forEach((m) => { const k = parseMonth(m); if (k != null) (x.months[p.student] = x.months[p.student] || {})[k] = true; });
    }
    for (const id in S.attendance) {
      const a = S.attendance[id];
      x.used[a.student] = (x.used[a.student] || 0) + a.used;
      (x.att[a.student] = x.att[a.student] || []).push(a);
      const k = a.date + '|' + a.cls; (x.byClassDate[k] = x.byClassDate[k] || []).push(a);
    }
    for (const id in S.coaching) { const a = S.coaching[id], k = a.date + '|' + a.cls; (x.coached[a.coach] = x.coached[a.coach] || []).push(a); (x.coachOn[k] = x.coachOn[k] || []).push(a); }
    for (const id in S.stocklog) { const l = S.stocklog[id]; x.stock[l.stock] = (x.stock[l.stock] || 0) + l.change; }
    for (const id in S.requests) { const q = S.requests[id]; if (q.stock && q.status === 'Completed') x.stock[q.stock] = (x.stock[q.stock] || 0) - 1; (x.reqs[q.student] = x.reqs[q.student] || []).push(q); }
    for (const id in S.members) { const m = S.members[id]; (x.members[m.cls] = x.members[m.cls] || []).push(m); }
    return (index = x);
  }
  const parseMonth = (m) => { const p = m.trim().split(' '); const i = MON.indexOf(p[0].slice(0, 3)); return i < 0 || !+p[1] ? null : +p[1] * 12 + i; };
  const monthText = (k) => MON[k % 12] + ' ' + Math.floor(k / 12);
  const student = (id) => S.students[id];
  const byName = (a, b) => a.name.localeCompare(b.name);
  const people = () => Object.values(S.students).filter((s) => s.active).sort(byName);
  const students = () => people().filter((s) => !isCoach(s));
  const credits = (id) => (idx().bought[id] || 0) - (idx().used[id] || 0);
  const paidMonth = (id, k) => !!(idx().months[id] || {})[k];
  /* last month of the unbroken paid run that starts this month, or null when this month is not paid */
  function paidUntil(id) { let k = D.monthKey(today()); if (!paidMonth(id, k)) return null; while (paidMonth(id, k + 1)) k++; return k; }
  const classes = () => Object.values(S.classes).filter((c) => c.active).sort((a, b) => a.start.padStart(5, '0').localeCompare(b.start.padStart(5, '0')) || a.venue.localeCompare(b.venue));
  const label = (c) => c.venue + ', ' + c.day + ' ' + D.span(c.start, c.end);
  const members = (cid) => (idx().members[cid] || []).filter((m) => S.students[m.student] && S.students[m.student].active && !isCoach(S.students[m.student]));
  const attId = (date, cid, sid) => date + '|' + cid + '|' + sid;
  const isCancelled = (date, cid) => !!S.cancelled[date + '|' + cid];
  const ended = (date, c) => { const e = c.end.split(':').map(Number), d = day(date); d.setHours(e[0], e[1], 0, 0); return now() >= d; };
  /* Every record keeps the class as it was on that day ("Taman Desa Hall, Tue 7:00 to 8:00 PM"), so editing a class only changes the ones still to come. */
  const was = {};
  function readLabel(t) {
    if (was[t] !== undefined) return was[t];
    const m = /^(.*), (Sun|Mon|Tue|Wed|Thu|Fri|Sat) (\d{1,2}):(\d\d)(?: (AM|PM))? to (\d{1,2}):(\d\d) (AM|PM)$/.exec(t || '');
    const at = (h, n, x) => (+h % 12) + (x === 'PM' ? 12 : 0) + ':' + n;
    return (was[t] = m ? { venue: m[1], day: m[2], start: at(m[3], m[4], m[5] || m[8]), end: at(m[6], m[7], m[8]) } : null);
  }
  const old = (a) => readLabel(a.label) || S.classes[a.cls];
  const isOver = (a) => { const c = old(a); return c ? ended(a.date, c) : a.date <= today(); };
  const recordOn = (date, cid) => { const k = date + '|' + cid, x = idx(); return (x.byClassDate[k] || [])[0] || (x.coachOn[k] || [])[0] || S.cancelled[k]; };
  /* the class as it ran on a date: from its records when there are any */
  const asOn = (date, c) => { const r = recordOn(date, c.id), o = r && readLabel(r.label); return o ? Object.assign({}, c, o) : c; };
  /* "since" gets this mark when a class is edited: before that day it ran differently */
  const CHANGED = ' (changed)';
  const changedOn = (c) => (String(c.since).slice(-CHANGED.length) === CHANGED ? c.since.slice(0, 10) : '');
  const endStamp = (date, c) => date + ' ' + c.end.padStart(5, '0');
  /* classes at a venue on a date: the weekly ones, plus any older class that has records that day */
  function classesOn(date, venue) {
    const wk = WK[day(date).getDay()];
    return Object.values(S.classes).filter((c) => recordOn(date, c.id) || (c.active && c.day === wk && date >= changedOn(c))).map((c) => asOn(date, c)).filter((c) => c.venue === venue)
      .sort((a, b) => a.start.padStart(5, '0').localeCompare(b.start.padStart(5, '0')));
  }
  /* Students added to one class on one date only: they have a record that day but are not in the class list. */
  function extras(date, c) {
    const own = {};
    if (c.active) members(c.id).forEach((m) => { own[m.student] = 1; });
    return (idx().byClassDate[date + '|' + c.id] || []).map((a) => a.student).filter((id) => !own[id] && S.students[id]);
  }
  function setExtras(date, c, ids) {
    const have = extras(date, c);
    have.filter((id) => ids.indexOf(id) < 0).forEach((id) => del('attendance', attId(date, c.id, id)));
    ids.filter((id) => have.indexOf(id) < 0).forEach((id) => put('attendance', { id: attId(date, c.id, id), date: date, label: label(c), cls: c.id, student: id, present: false, used: 0 }));
    commit();
  }
  /* Coaches belong to no class: they are assigned to one class on one date, today or before. Assigned and the class is on = the coach was there.
     A cancelled class keeps its rows, so undoing the cancellation brings the coaches back. */
  const coachesOn = (date, c) => (isCancelled(date, c.id) ? [] : (idx().coachOn[date + '|' + c.id] || []).filter((a) => S.students[a.coach]).sort((a, b) => a.at.localeCompare(b.at) || byName(S.students[a.coach], S.students[b.coach])).map((a) => S.students[a.coach]));
  /* the other class a coach is already in at that time, if any */
  const mins = (t) => { const p = t.split(':').map(Number); return p[0] * 60 + p[1]; };
  const busy = (date, c, id) => (idx().coached[id] || []).filter((a) => a.date === date && a.cls !== c.id && !isCancelled(date, a.cls)).map(old).find((o) => o && mins(o.start) < mins(c.end) && mins(c.start) < mins(o.end)) || null;
  /* a class that comes back or moves gives up a coach who is meanwhile in another class at that time */
  const noClash = (date, c) => { if (!isCancelled(date, c.id)) (idx().coachOn[date + '|' + c.id] || []).slice().forEach((a) => { if (busy(date, c, a.coach)) del('coaching', a.id); }); };
  function setCoaches(date, c, ids) {
    if (date > today() || isCancelled(date, c.id)) return;
    ids = ids.filter((id) => !busy(date, c, id));
    const have = coachesOn(date, c).map((s) => s.id);
    have.filter((id) => ids.indexOf(id) < 0).forEach((id) => del('coaching', attId(date, c.id, id)));
    ids.filter((id) => have.indexOf(id) < 0).forEach((id) => put('coaching', { id: attId(date, c.id, id), date: date, label: label(c), cls: c.id, coach: id, at: stamp(now()) + ':' + pad(now().getSeconds()) }));
    commit();
  }
  const coachClasses = (id) => (idx().coached[id] || []).filter((a) => isOver(a) && !isCancelled(a.date, a.cls)).map((a) => ({ id: a.id, date: a.date, cls: a.cls, venue: venueOf(a), time: a.label.replace(/^.*, (Sun|Mon|Tue|Wed|Thu|Fri|Sat) /, ''), start: (old(a) || { start: '' }).start.padStart(5, '0') }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start) || a.id.localeCompare(b.id));
  /* Who was there in one class: Present = ticked, Absent = not ticked once the class is over. Same rule as the student's own page. */
  const classRecord = (date, cid) => {
    const list = (idx().byClassDate[date + '|' + cid] || []).filter((a) => S.students[a.student] && isOver(a)).map((a) => ({ name: S.students[a.student].name, present: a.present })).sort(byName);
    return { present: list.filter((a) => a.present).map((a) => a.name), absent: list.filter((a) => !a.present).map((a) => a.name) };
  };
  function roster(date, c) {
    const ids = {}, off = S.cancelled[date + '|' + c.id];
    if (off && off.ticked) off.ticked.split(',').forEach((x) => { const id = x.replace('~', ''); if (S.students[id] && S.students[id].active && !isCoach(S.students[id])) ids[id] = 1; });
    const taught = {}; (idx().coachOn[date + '|' + c.id] || []).forEach((a) => { taught[a.coach] = 1; });
    if (c.active) members(c.id).forEach((m) => { if (!taught[m.student]) ids[m.student] = 1; });
    (idx().byClassDate[date + '|' + c.id] || []).forEach((a) => { if (S.students[a.student]) ids[a.student] = 1; });
    return Object.keys(ids).map(student).sort(byName);
  }

  /* When a class is over, everyone in it who was not ticked is recorded as Absent. */
  function settle() {
    const n = now(), t = today();
    let made = 0;
    classes().forEach((c) => {
      const ms = members(c.id);
      if (!ms.length || !c.since) return;
      const d = day(c.since), want = WK.indexOf(c.day);
      while (d.getDay() !== want) d.setDate(d.getDate() + 1);
      for (; iso(d) <= t; d.setDate(d.getDate() + 7)) {
        const date = iso(d);
        const v = asOn(date, c);
        if (!ended(date, v) || endStamp(date, v) <= c.since) continue;
        ms.forEach((m) => {
          const id = attId(date, c.id, m.student);
          if (S.attendance[id] || unread['attendance' + id] || (m.added && endStamp(date, v) <= m.added)) return;
          S.attendance[id] = { id: id, date: date, label: label(v), cls: c.id, student: m.student, present: false, used: 0 };
          enqueue('attendance', id); made++;
        });
      }
    });
    if (made) index = null;
    return made;
  }
  function tick(date, c, s) {
    if (date > today()) return; /* attendance is for today and past dates only */
    const id = attId(date, c.id, s.id), a = S.attendance[id];
    if (a && a.present) {
      if (ended(date, c) || extras(date, c).indexOf(s.id) >= 0 || changedOn(c) === date) put('attendance', Object.assign({}, a, { present: false, used: 0 })); else del('attendance', id);
    } else put('attendance', { id: id, date: date, label: a ? a.label : label(c), cls: c.id, student: s.id, present: true, used: s.plan === 'Credits' ? 1 : 0 });
    commit();
  }
  /* Cancelling keeps one row per student with no credit used; together with the cancelled-class entry it reads as "Class Cancelled". */
  const row = (date, c, sid, on, plan) => ({ id: attId(date, c.id, sid), date: date, label: label(c), cls: c.id, student: sid, present: on, used: on && plan === 'Credits' ? 1 : 0 });
  /* a student who joined after that class has nothing to do with it */
  const wasIn = (date, c, list) => { const from = {}; members(c.id).forEach((m) => { from[m.student] = m.added || ''; }); return list.filter((s) => S.attendance[attId(date, c.id, s.id)] || (from[s.id] !== undefined && from[s.id] < endStamp(date, c))); };
  function cancelClass(date, c) {
    const list = wasIn(date, c, roster(date, c)), on = list.filter((s) => { const a = S.attendance[attId(date, c.id, s.id)]; return a && a.present; });
    put('cancelled', { id: date + '|' + c.id, date: date, label: label(c), cls: c.id, ticked: on.map((s) => s.id).join(',') });
    list.forEach((s) => put('attendance', row(date, c, s.id, false)));
    commit();
  }
  function undoCancel(date, c) {
    const x = S.cancelled[date + '|' + c.id], was = {}, own = {};
    (x && x.ticked ? x.ticked.split(',') : []).forEach((k) => { was[k.replace('~', '')] = k[0] !== '~'; });
    if (c.active) members(c.id).forEach((m) => { own[m.student] = 1; });
    const list = wasIn(date, c, roster(date, c));
    del('cancelled', date + '|' + c.id); noClash(date, c);
    list.forEach((s) => {
      if (was[s.id]) put('attendance', row(date, c, s.id, true, s.plan));
      else if (own[s.id] && !ended(date, c)) del('attendance', attId(date, c.id, s.id));
      else put('attendance', row(date, c, s.id, false));
    });
    settle(); commit();
  }
  const ledger = (sid, type, n) => put('payments', { id: newId('P'), date: today(), student: sid, type: type, provider: '', months: '', amount: 0, credits: n, method: '', at: stamp(now()) + ':' + pad(now().getSeconds()) });
  /* a class that isn't over yet doesn't count: its records go */
  const dropOpen = (mine) => ['attendance', 'coaching'].forEach((t) => Object.values(S[t]).filter((a) => mine(a) && !isOver(a)).forEach((a) => del(t, a.id)));
  const leaveClasses = (id) => Object.values(S.members).filter((m) => m.student === id).forEach((m) => del('members', m.id));
  function saveStudent(id, f) {
    const old = id && student(id), coach = f.role === 'Coach';
    if (old && coach && !isCoach(old)) settle(); /* classes already over are recorded before they leave */
    const s = Object.assign({ id: id || newId('S'), joined: today(), active: true }, old || {}, { name: f.name.trim(), belt: f.belt || 'No belt', role: coach ? 'Coach' : '', plan: coach ? '' : f.plan, phone: f.phone, tm: (f.tm || '').toUpperCase(), ic: f.ic || (old && old.ic === null ? null : '') });
    put('students', s);
    if (!old && s.plan === 'Credits' && f.credits > 0) ledger(s.id, 'Starting credits', f.credits);
    if (old && isCoach(old) !== coach) {
      if (coach) leaveClasses(id);
      dropOpen((a) => a.student === id || a.coach === id);
      const c = credits(id); if (c) ledger(id, 'Switched to ' + (coach ? 'Coach' : 'Student'), -c); /* either way credits start from 0 */
    } else if (old && old.plan === 'Credits' && f.plan === 'Monthly') { const c = credits(id); if (c) ledger(id, 'Switched to Monthly', -c); }
    else if (old && old.plan === 'Monthly' && f.plan === 'Credits') { const c = credits(id); if (c) ledger(id, 'Switched to Credits', -c); } /* credits start from 0 */
    commit();
    return s.id;
  }
  function removeStudent(id) {
    settle();
    leaveClasses(id); dropOpen((a) => a.student === id || a.coach === id);
    put('students', Object.assign({}, student(id), { active: false, ic: '' })); /* the IC is erased, the rest stays as history */
    commit();
  }
  /* ---- Requests and stock. What is left of a variety = starting balance + added - removed - completed requests. It is always worked out from
     those records, never stored on its own, so the Stock page and the student's page can't disagree. ---- */
  const clean = (t) => t.trim().replace(/\s+/g, ' ').replace(/^[=+\-@'\s]+/, '');
  const shown = (q) => (q.status === 'Completed' && q.done) || q.date; /* a completed request shows the day it was completed */
  /* Pending first, then the newest */
  const requests = (sid) => (idx().reqs[sid] || []).slice().sort((a, b) => (b.status === 'Pending') - (a.status === 'Pending') || shown(b).localeCompare(shown(a)) || String(b.at).localeCompare(String(a.at)) || b.id.localeCompare(a.id));
  const left = (id) => idx().stock[id] || 0;
  /* can this request be Completed with this variety? One that already is Completed has its own piece. */
  const gone = (stock) => !!stock && !(S.stock[stock] && S.stock[stock].active); /* deleted in Stock: an old request for it can't be opened again */
  const canComplete = (rid, stock) => { const o = rid && S.requests[rid]; if (gone(stock)) return !!o && o.status === 'Completed' && o.stock === stock; return !stock || left(stock) + (o && o.status === 'Completed' && o.stock === stock ? 1 : 0) > 0; };
  function saveRequest(id, sid, f) {
    const old = id && S.requests[id], k = f.stock && S.stock[f.stock];
    if (f.status === 'Completed' && !canComplete(id, f.stock)) return false;
    if (f.status === 'Pending' && gone(f.stock) && !(old && old.status === 'Pending')) return false;
    const done = f.status !== 'Completed' ? '' : old && old.status === 'Completed' ? old.done || '' : today();
    put('requests', Object.assign({ id: id || newId('R'), date: today(), student: sid, detail: '', at: stamp(now()) + ':' + pad(now().getSeconds()) }, old || {}, k ? { item: k.item, variety: k.variety, stock: k.id, detail: '' } : {}, { status: f.status, done: done }));
    commit(); return true;
  }
  /* items in the order they were added, each with its varieties */
  function items() {
    const by = {}, list = [];
    Object.values(S.stock).filter((k) => k.active).sort((a, b) => a.id.localeCompare(b.id)).forEach((k) => {
      if (!by[k.group]) list.push(by[k.group] = { id: k.group, name: k.item, rows: [] });
      by[k.group].rows.push({ id: k.id, name: k.variety, left: left(k.id) });
    });
    return list;
  }
  const item = (group) => items().find((i) => i.id === group);
  function itemHistory(group) {
    const mine = (id) => S.stock[id] && S.stock[id].group === group;
    return Object.values(S.stocklog).filter((l) => mine(l.stock)).map((l) => ({ key: l.id, title: l.reason, variety: l.variety, date: l.date, at: l.at, n: l.change }))
      .concat(Object.values(S.requests).filter((q) => q.status === 'Completed' && mine(q.stock)).map((q) => ({ key: q.id, title: (S.students[q.student] || { name: 'Unknown' }).name, variety: q.variety, date: shown(q), at: q.at, n: -1 })))
      .sort((a, b) => b.date.localeCompare(a.date) || (a.title === 'Starting balance') - (b.title === 'Starting balance') || String(b.at).localeCompare(String(a.at)) || a.key.localeCompare(b.key));
  }
  /* names of students still waiting for any of these varieties */
  const waiting = (ids) => Array.from(new Set(Object.values(S.requests).filter((q) => q.status === 'Pending' && ids.indexOf(q.stock) >= 0 && S.students[q.student] && S.students[q.student].active).map((q) => S.students[q.student].name))).sort();
  const order = (n) => Date.now().toString(36).toUpperCase() + String(n).padStart(3, '0') + Math.random().toString(36).slice(2, 4).toUpperCase();
  let logs = 0;
  const move = (k, n, reason) => { if (n) put('stocklog', { id: 'H' + order(logs++ % 1000), date: today(), stock: k.id, item: k.item, variety: k.variety, change: n, reason: reason, at: stamp(now()) + ':' + pad(now().getSeconds()) }); };
  function drop(k) { move(k, -left(k.id), 'Removed'); put('stock', Object.assign({}, k, { active: false })); }
  /* f: { name, rows: [{ id, name, bal }] }. A changed balance writes its own history line. */
  function saveItem(group, f) {
    const g = group || 'I' + order(0), name = clean(f.name), keep = {};
    f.rows.forEach((w, n) => {
      const old = w.id && S.stock[w.id], variety = clean(w.name), bal = Number(w.bal) || 0;
      const k = Object.assign({ id: 'K' + order(n), group: g, active: true }, old || {}, { item: name, variety: variety });
      keep[k.id] = 1;
      if (!old) { put('stock', k); move(k, bal, 'Starting balance'); return; }
      if (old.item !== name || old.variety !== variety) {
        put('stock', k);
        ['requests', 'stocklog'].forEach((t) => Object.values(S[t]).forEach((x) => { if (x.stock === k.id) put(t, Object.assign({}, x, { item: name, variety: variety })); }));
      }
      const d = bal - left(k.id); move(k, d, d > 0 ? 'Added' : 'Removed');
    });
    Object.values(S.stock).filter((k) => k.group === g && k.active && !keep[k.id]).forEach(drop);
    commit(); return g;
  }
  function removeItem(group) { Object.values(S.stock).filter((k) => k.group === group && k.active).forEach(drop); commit(); }
  /* Past classes, and one already going on, stay as they were. The ones still to come follow the edit; on another day they are gone. */
  function moveOn(from, to) {
    const all = (t) => Object.values(S[t]).filter((a) => a.cls === from.id), t = today(), on = asOn(t, from);
    const going = !ended(t, on) && !isCancelled(t, from.id) && (on.day === WK[now().getDay()]) && (stamp(now()) >= t + ' ' + on.start.padStart(5, '0') || all('attendance').some((a) => a.date === t && a.present));
    if (going) members(from.id).forEach((m) => { const id = attId(t, from.id, m.student); if (!S.attendance[id]) put('attendance', row(t, on, m.student, false)); });
    ['attendance', 'coaching', 'cancelled'].forEach((k) => all(k).filter((a) => !isOver(a) && !(going && a.date === t)).forEach((a) => { if (from.day !== to.day) del(k, a.id); else put(k, Object.assign({}, a, { label: label(to) })); }));
  }
  const sameClass = (id, f) => classes().some((c) => c.id !== id && c.venue.toLowerCase() === clean(f.venue).toLowerCase() && c.day === f.day && mins(c.start) === mins(f.start) && mins(c.end) === mins(f.end));
  function saveClass(id, f) {
    if (sameClass(id, f)) return false;
    settle();
    const old = id && S.classes[id], at = stamp(now());
    const c = Object.assign({ id: id || newId('C'), since: at, active: true }, old || {}, { venue: clean(f.venue), day: f.day, start: f.start, end: f.end });
    if (old && label(old) !== label(c)) { c.since = at + CHANGED; moveOn(old, c); }
    put('classes', c); if (old) noClash(today(), asOn(today(), c));
    const have = {};
    (idx().members[c.id] || []).slice().forEach((m) => { if (f.roster.indexOf(m.student) < 0) { del('members', m.id); const a = S.attendance[attId(today(), c.id, m.student)]; if (a && !a.present && !isOver(a)) del('attendance', a.id); } else have[m.student] = 1; });
    f.roster.forEach((sid) => { if (!have[sid]) put('members', { id: c.id + '|' + sid, cls: c.id, student: sid, added: at }); });
    commit();
  }
  /* a venue's name is the same in every class that runs there, past ones included, so the report never splits it in two */
  const sameVenue = (name) => venues().find((v) => v.toLowerCase() === clean(name).toLowerCase());
  function renameVenue(from, to) {
    Object.values(S.classes).filter((c) => c.venue === from).forEach((c) => put('classes', Object.assign({}, c, { venue: to })));
    ['attendance', 'coaching', 'cancelled'].forEach((t) => Object.values(S[t]).filter((a) => a.label.indexOf(from + ', ') === 0).forEach((a) => put(t, Object.assign({}, a, { label: to + a.label.slice(from.length) }))));
    if (S.venue === from) S.venue = to;
    commit();
  }
  function removeClass(id) {
    settle();
    Object.values(S.members).filter((m) => m.cls === id).forEach((m) => del('members', m.id));
    dropOpen((a) => a.cls === id); Object.values(S.cancelled).filter((a) => a.cls === id && !isOver(a)).forEach((a) => del('cancelled', a.id));
    put('classes', Object.assign({}, S.classes[id], { active: false }));
    commit();
  }
  function pay(p) {
    put('payments', { id: newId('P'), date: p.date, student: p.student, type: 'Payment', provider: p.provider || '', months: p.months.slice().sort((a, b) => a - b).map(monthText).join(', '), amount: p.amount, credits: p.credits, method: p.method, at: stamp(now()) + ':' + pad(now().getSeconds()) });
    commit();
  }

  /* ---- Venue report: who has a Present or Absent at one venue in one month. Facts only: nothing here guesses what a credit is worth. ---- */
  const venueOf = (a) => { const c = old(a); return c ? c.venue : a.label; };
  function venues() {
    const x = {};
    Object.values(S.classes).forEach((c) => { if (c.active) x[c.venue] = 1; });
    Object.values(S.attendance).forEach((a) => { x[venueOf(a)] = 1; });
    return Object.keys(x).filter((v) => v).sort((a, b) => a.localeCompare(b));
  }
  function venueMonth(venue, k) {
    const by = {};
    Object.values(S.attendance).forEach((a) => {
      if (D.monthKey(a.date) !== k || a.date > today() || isCancelled(a.date, a.cls) || !isOver(a) || !S.students[a.student]) return;
      const r = by[a.student] || (by[a.student] = { here: [], also: {} }), v = venueOf(a);
      if (v === venue) r.here.push(a); else r.also[v] = 1;
    });
    const monthly = [], credit = [];
    const line = (s, list, also) => ({ id: s.id, name: s.name, active: s.active, also: also, present: list.filter((a) => a.present).length, absent: list.filter((a) => !a.present).length });
    const ids = Object.keys(by).filter((id) => by[id].here.length);
    ids.map(student).sort(byName).forEach((s) => {
      const r = by[s.id], also = Object.keys(r.also).sort().join(', '), used = r.here.filter((a) => a.used > 0), paid = paidMonth(s.id, k);
      /* by the month that was paid for, never by the day it was paid; several months at once count one share each */
      let amount = 0;
      if (paid) (idx().pays[s.id] || []).forEach((p) => { const m = p.months ? p.months.split(',').map(parseMonth).filter((x) => x != null) : []; if (m.indexOf(k) >= 0) amount += p.amount / m.length; });
      /* someone who changed plan during the month keeps the credits already used */
      const isMonthly = paid || (s.plan === 'Monthly' && !used.length), rest = isMonthly && used.length ? r.here.filter((a) => !(a.used > 0)) : r.here;
      if (isMonthly) monthly.push(Object.assign(line(s, rest, also), { paid: paid, amount: Math.round(amount * 100) / 100 }));
      if (!isMonthly || used.length) credit.push(Object.assign(line(s, isMonthly ? used : r.here, also), { used: used.reduce((n, a) => n + a.used, 0) }));
    });
    return { count: ids.length, monthly: monthly, credit: credit };
  }

  window.D = D;
  window.Store = {
    get s() { return S; }, student, students, people, isCoach, coachesOn, setCoaches, busy, gone, sameClass, coachClasses, usedBy: (k, v, id) => !!v && people().some((s) => s.id !== id && s[k] === v), classRecord, inClass: (id) => Object.values(S.members).some((m) => m.student === id), credits, paidMonth, paidUntil, classes, classesOn, roster, members, label, isCancelled, ended, settle, tick, cancelClass, undoCancel,
    saveStudent, removeStudent, saveClass, removeClass, pay, monthText, parseMonth, sync, persist, put,
    /* not ticked only counts as Absent once the class is over */
    att: (sid) => (idx().att[sid] || []).filter((a) => a.present || isOver(a) || isCancelled(a.date, a.cls)),
    isOver, statusOf: (a) => (isCancelled(a.date, a.cls) ? 'Class Cancelled' : a.present ? 'Present' : 'Absent'),
    extras, setExtras, pays: (sid) => (idx().pays[sid] || []).slice(),
    present: (date, cid, sid) => { const a = S.attendance[attId(date, cid, sid)]; return !!(a && a.present); },
    paidFrom: (sid, k) => Object.keys(idx().months[sid] || {}).map(Number).filter((m) => m >= k).sort((a, b) => a - b),
    adjust: (sid, n) => { ledger(sid, 'Manual adjustment', n); commit(); },
    requests, saveRequest, shown, canComplete, left, items, item, itemHistory, waiting, saveItem, removeItem, clean, sameVenue, renameVenue, STATES, waitingFor: (sid) => requests(sid).filter((q) => q.status === 'Pending').map((q) => q.item), oldScript: () => oldScript,
    removePayment: (id) => { del('payments', id); commit(); },
    venues, venueMonth, allPays: () => Object.values(S.payments),
    connected: () => !!(N && N.connected()), syncing: () => !!sending, failed: () => failed,
    onChange: (f) => listeners.push(f), begin: () => { if (settle()) persist(); index = null; }
  };
})();
