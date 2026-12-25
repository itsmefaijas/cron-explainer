/* 5-field cron: parse, explain, next runs. Browser: window.Cron. Node: require('./cron.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Cron = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  var DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var FIELDS = [
    { name: 'minute', min: 0, max: 59 }, { name: 'hour', min: 0, max: 23 }, { name: 'day of month', min: 1, max: 31 },
    { name: 'month', min: 1, max: 12, names: MONTHS, base: 1 }, { name: 'day of week', min: 0, max: 7, names: DAYS, base: 0 }
  ];
  var MACROS = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
  function num(s, f) {
    var u = s.toUpperCase();
    if (f.names && f.names.indexOf(u) >= 0) return f.names.indexOf(u) + f.base;
    if (!/^\d+$/.test(s)) throw new Error('"' + s + '" is not valid in the ' + f.name + ' field');
    var n = +s; if (n < f.min || n > f.max) throw new Error(s + ' is out of range for ' + f.name + ' (' + f.min + '–' + f.max + ')');
    return n;
  }
  function field(src, f) {
    var set = {};
    src.split(',').forEach(function (part) {
      if (!part) throw new Error('Empty value in the ' + f.name + ' field');
      var m = /^(.+?)(?:\/(\d+))?$/.exec(part), range = m[1], step = m[2] ? +m[2] : 1, lo, hi;
      if (step < 1) throw new Error('Step must be at least 1 in ' + f.name);
      if (range === '*' || range === '?') { lo = f.min; hi = f.max === 7 ? 6 : f.max; }
      else if (range.indexOf('-') > 0) { var r = range.split('-'); lo = num(r[0], f); hi = num(r[1], f); if (lo > hi) throw new Error('Range ' + range + ' goes backwards in ' + f.name); }
      else { lo = num(range, f); hi = m[2] ? (f.max === 7 ? 6 : f.max) : lo; }
      for (var i = lo; i <= hi; i += step) set[f.max === 7 && i === 7 ? 0 : i] = true;
    });
    return Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
  }
  function parse(expr) {
    var e = String(expr || '').trim().replace(/\s+/g, ' ');
    if (MACROS[e.toLowerCase()]) e = MACROS[e.toLowerCase()];
    var parts = e.split(' ');
    if (parts.length !== 5) return { ok: false, message: 'A cron expression needs 5 fields: minute hour day-of-month month day-of-week (found ' + (e ? parts.length : 0) + ')' };
    try {
      var sets = parts.map(function (p, i) { return field(p, FIELDS[i]); });
      return { ok: true, expr: e, parts: parts, minute: sets[0], hour: sets[1], dom: sets[2], month: sets[3], dow: sets[4], domAny: parts[2] === '*' || parts[2] === '?', dowAny: parts[4] === '*' || parts[4] === '?' };
    } catch (err) { return { ok: false, message: err.message }; }
  }
  function dayMatches(c, dom, dow) {
    var a = c.dom.indexOf(dom) >= 0, b = c.dow.indexOf(dow) >= 0;
    if (c.domAny && c.dowAny) return true;
    if (c.domAny) return b; if (c.dowAny) return a;
    return a || b; // classic cron: either field may match
  }
  /** next `count` run times (ms) after `from` (ms), in wall time shifted by offsetMin (e.g. 240 for Gulf time) */
  function next(c, from, count, offsetMin) {
    if (!c.ok) return [];
    var off = (offsetMin || 0) * 60000, out = [], t = new Date(Math.floor((from + off) / 60000) * 60000 + 60000), guard = 0;
    while (out.length < count && guard++ < 200000) {
      if (c.month.indexOf(t.getUTCMonth() + 1) < 0) { t = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 1)); continue; }
      if (!dayMatches(c, t.getUTCDate(), t.getUTCDay())) { t = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 1)); continue; }
      if (c.hour.indexOf(t.getUTCHours()) < 0) { t = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), t.getUTCHours() + 1)); continue; }
      if (c.minute.indexOf(t.getUTCMinutes()) < 0) { t = new Date(t.getTime() + 60000); continue; }
      out.push(t.getTime() - off); t = new Date(t.getTime() + 60000);
    }
    return out;
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function list(words) { return words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]; }
  function describePart(src, f, label) {
    if (src === '*' || src === '?') return null;
    var step = /^\*\/(\d+)$/.exec(src);
    if (step) return 'every ' + step[1] + ' ' + label + 's';
    var nm = function (v) { v = num(v, f); if (f.name === 'month') return MONTH_NAMES[v - 1]; if (f.name === 'day of week') return DAY_NAMES[v % 7]; return String(v); };
    return list(src.split(',').map(function (p) {
      var m = /^(.+?)(?:\/(\d+))?$/.exec(p), r = m[1];
      if (r.indexOf('-') > 0) { var x = r.split('-'); return (m[2] ? 'every ' + m[2] + ' ' + label + 's from ' : '') + nm(x[0]) + ' to ' + nm(x[1]); }
      return (m[2] ? 'every ' + m[2] + ' ' + label + 's from ' : '') + nm(r);
    }));
  }
  function explain(expr) {
    var c = parse(expr); if (!c.ok) return c.message;
    var p = c.parts, s;
    if (/^\d+$/.test(p[0]) && /^\d+$/.test(p[1])) s = 'At ' + pad(p[1]) + ':' + pad(p[0]);
    else if (/^\d+$/.test(p[0]) && /^[\d,]+$/.test(p[1])) s = 'At ' + list(p[1].split(',').map(function (h) { return pad(h) + ':' + pad(p[0]); }));
    else {
      var mi = p[0] === '*' ? 'Every minute' : /^\*\/\d+$/.test(p[0]) ? 'Every ' + p[0].slice(2) + ' minutes' : 'At minute ' + describePart(p[0], FIELDS[0], 'minute');
      var hr = describePart(p[1], FIELDS[1], 'hour'), hrr = /^(\d+)-(\d+)$/.exec(p[1]);
      if (hrr) hr = 'between ' + pad(hrr[1]) + ':00 and ' + pad(hrr[2]) + ':59';
      s = mi + (hr ? (/^(every|between)/.test(hr) ? ', ' + hr : ', during hour ' + hr) : (p[0] === '*' || /^\*\//.test(p[0]) ? '' : ' of every hour'));
    }
    var dom = describePart(p[2], FIELDS[2], 'day'), mon = describePart(p[3], FIELDS[3], 'month'), dow = describePart(p[4], FIELDS[4], 'day');
    if (dom) s += ', on day ' + dom + ' of the month';
    if (dow) s += (dom ? ', or on ' : ', on ') + dow;
    if (mon) s += /^every/.test(mon) ? ', ' + mon : ', in ' + mon;
    return s + '.';
  }
  return { parse: parse, next: next, explain: explain, MACROS: MACROS };
});
