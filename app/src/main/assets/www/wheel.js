/* Scroll-style time picker: three wheels (hour, minute, AM/PM). Drag or flick a wheel, or tap a number. */
var WHEEL_ROW = 44, WHEEL_H = 220;
/* "19:05" -> what each wheel stands on. Minutes go in steps of 5; an odd time already saved is kept in the list. */
function wheelOpen(time) {
  var p = time.split(':').map(Number), mins = [];
  for (var i = 0; i < 60; i += 5) mins.push(i);
  if (p[1] % 5) { mins.push(p[1]); mins.sort(function (a, b) { return a - b; }); }
  return { h: (p[0] + 11) % 12, m: mins.indexOf(p[1]), p: p[0] >= 12 ? 1 : 0, mins: mins, drag: null };
}
function wheelTime(t) {
  var h = (t.h + 1) % 12 + (t.p ? 12 : 0), m = t.mins[t.m];
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}
/* get() gives the wheels as they are now, set(t) keeps the new ones */
function timeWheels(get, set) {
  var t = get(), hours = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  var cols = [['h', 'Hour', hours.map(String)], ['m', 'Minute', t.mins.map(function (n) { return (n < 10 ? '0' : '') + n; })], ['p', 'AM or PM', ['AM', 'PM']]];
  return cols.map(function (col) {
    var c = col[0], names = col[2], last = names.length - 1, on = !!t.drag && t.drag.c === c, pos = on ? t.drag.pos : t[c];
    var fit = function (n) { return Math.max(0, Math.min(last, n)); };
    var keep = function (o) { set(Object.assign({}, get(), o)); };
    var stop = function (n) { var o = { drag: null }; o[c] = fit(Math.round(n)); keep(o); };
    return {
      key: c, label: col[1], now: fit(Math.round(pos)), max: last, text: names[fit(Math.round(pos))],
      y: Math.round(((WHEEL_H - WHEEL_ROW) / 2 - pos * WHEEL_ROW) * 10) / 10, move: on ? 'none' : 'transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1)',
      items: names.map(function (n, i) { var d = Math.abs(i - pos), mid = d < 0.5; return { key: n, text: n, color: mid ? '#1B2A4A' : '#5A6478', size: 20, weight: mid ? 600 : 500, fade: mid ? 1 : Math.max(0.25, 1 - d * 0.32).toFixed(2) }; }),
      down: function (e) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch (z) { /* no capture */ } keep({ drag: { c: c, from: e.clientY, y: e.clientY, at: Date.now(), v: 0, base: get()[c], pos: get()[c], far: 0 } }); },
      drag: function (e) {
        var d = get().drag; if (!d || d.c !== c) return;
        var now = Date.now(), gap = Math.max(1, now - d.at);
        keep({ drag: { c: c, from: d.from, base: d.base, y: e.clientY, at: now, v: d.v * 0.4 + (e.clientY - d.y) / gap * 0.6, far: Math.max(d.far, Math.abs(e.clientY - d.from)), pos: Math.max(-0.4, Math.min(last + 0.4, d.base - (e.clientY - d.from) / WHEEL_ROW)) } });
      },
      up: function (e) {
        var d = get().drag; if (!d || d.c !== c) return;
        if (d.far < 6) { var r = e.currentTarget.getBoundingClientRect(); stop(d.base + Math.round((e.clientY - r.top) / r.height * WHEEL_H / WHEEL_ROW - WHEEL_H / WHEEL_ROW / 2)); return; }
        stop(d.pos - (Date.now() - d.at > 80 ? 0 : d.v * 150 / WHEEL_ROW));
      },
      cancel: function () { var d = get().drag; if (d && d.c === c) stop(d.pos); },
      arrow: function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); stop(get()[c] + (e.key === 'ArrowDown' ? 1 : -1)); } }
    };
  });
}
