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

  function shiftList(src, f, by) {
    // shift a plain number list/range field by `by`, wrapping; returns null if not plain
    if (src === '*' || src === '?') return src;
    if (!/^[\d,\-]+$/.test(src) && !(f.names && /^[A-Za-z,\-]+$/.test(src))) return null;
    var vals = field(src, f), size = f.max === 7 ? 7 : f.max - f.min + 1;
    var out = vals.map(function (v) { return ((v - f.min + by) % size + size) % size + f.min; }).sort(function (a, b) { return a - b; });
    return compact(out);
  }
  function compact(vals) {
    var parts = [], i = 0;
    while (i < vals.length) { var j = i; while (j + 1 < vals.length && vals[j + 1] === vals[j] + 1) j++; parts.push(j - i >= 2 ? vals[i] + '-' + vals[j] : j > i ? vals[i] + ',' + vals[j] : String(vals[i])); i = j + 1; }
    return parts.join(',');
  }
  /** Turn a schedule written in a local zone into UTC (for GitHub Actions). offsetMin: e.g. 240 for Gulf time. */
  function toUtc(expr, offsetMin) {
    var c = parse(expr); if (!c.ok) return c;
    var p = c.parts.slice(), off = Number(offsetMin) || 0;
    if (!off) return { ok: true, expr: c.expr, note: 'Already in UTC.' };
    if (off % 60) {
      if (!/^[\d,]+$/.test(p[0]) || !/^[\d,]+$/.test(p[1])) return { ok: false, message: 'With a half-hour zone, write fixed minutes and hours (like 30 9) so the time can be moved.' };
      var times = []; c.hour.forEach(function (h) { c.minute.forEach(function (m) { times.push(h * 60 + m - off); }); });
      var days = times.map(function (t) { return Math.floor(t / 1440); }); var dShift = days[0];
      if (days.some(function (d) { return d !== dShift; })) return { ok: false, message: 'These times fall on different UTC days. Split it into two schedules.' };
      var ms = {}, hs = {}; times.forEach(function (t) { t = ((t % 1440) + 1440) % 1440; ms[t % 60] = 1; hs[Math.floor(t / 60)] = 1; });
      if (Object.keys(ms).length * Object.keys(hs).length !== times.length) return { ok: false, message: 'These times cannot be written as one UTC schedule. Split it into one schedule per time.' };
      p[0] = compact(Object.keys(ms).map(Number).sort(function (a, b) { return a - b; })); p[1] = compact(Object.keys(hs).map(Number).sort(function (a, b) { return a - b; }));
      return dayShift(p, c, dShift);
    }
    var hShift = -off / 60;
    if (p[1] === '*' || /^\*\/\d+$/.test(p[1])) {
      if (/^\*\/\d+$/.test(p[1]) && 24 % Number(p[1].slice(2))) return { ok: false, message: 'An hour step that does not divide 24 cannot be moved cleanly.' };
      if (/^\*\/\d+$/.test(p[1])) { var st = Number(p[1].slice(2)), start = ((hShift % st) + st) % st; p[1] = start ? start + '-23/' + st : '*/' + st; }
      return { ok: true, expr: p.join(' '), note: c.dowAny && c.domAny ? 'Same pattern; only the hours were moved.' : 'Hours moved. Check the first and last run of each day, since days start at a different hour in UTC.' };
    }
    if (!/^[\d,\-]+$/.test(p[1])) return { ok: false, message: 'Write the hours as numbers, ranges or lists to move them.' };
    var hrs = c.hour.map(function (h) { return h + hShift; }), dd = hrs.map(function (h) { return Math.floor(h / 24); });
    if (dd.some(function (d) { return d !== dd[0]; })) return { ok: false, message: 'These hours fall on different UTC days. Split it into two schedules, one for each UTC day.' };
    p[1] = compact(hrs.map(function (h) { return ((h % 24) + 24) % 24; }).sort(function (a, b) { return a - b; }));
    return dayShift(p, c, dd[0]);
  }
  function dayShift(p, c, by) {
    if (!by) return { ok: true, expr: p.join(' '), note: 'Same day in UTC.' };
    if (!c.domAny) return { ok: false, message: 'In UTC this runs on the day ' + (by < 0 ? 'before' : 'after') + ', and a day-of-month cannot be moved safely across month ends. Choose a later local time or use day of week.' };
    if (!c.dowAny) { var s = shiftList(p[4], FIELDS[4], by); if (s == null) return { ok: false, message: 'Write the weekdays as numbers or names to move them.' }; p[4] = s; }
    return { ok: true, expr: p.join(' '), note: 'In UTC this runs on the day ' + (by < 0 ? 'before' : 'after') + (c.dowAny ? '.' : ', so the weekdays were moved too.') };
  }

  /** How many runs in the next `days` days (capped). */
  function countRuns(c, from, days, offsetMin) {
    var end = from + days * 86400000, n = 0, list = next(c, from, 5000, offsetMin);
    for (var i = 0; i < list.length && list[i] <= end; i++) n++;
    return { runs: n, capped: list.length === 5000 && list[list.length - 1] <= end };
  }

  /** Warnings worth knowing before you use the schedule. */
  function warnings(expr) {
    var raw = String(expr || '').trim().split(/\s+/);
    if (raw.length === 6) return ['Six fields usually means seconds come first (Quartz, Spring, node-cron). Standard cron and GitHub Actions use five: drop the first field.'];
    var c = parse(expr), w = []; if (!c.ok) return w;
    var p = c.parts;
    if (p[0] === '*' || (/^\*\/(\d+)$/.test(p[0]) && Number(p[0].slice(2)) < 5)) w.push('GitHub Actions runs schedules at most every 5 minutes; shorter steps are skipped.');
    if (p[0] === '0' && (p[1] === '*' || /^\*\//.test(p[1]))) w.push('The top of the hour is the busiest time on GitHub Actions and runs can start late. A minute like 17 is usually on time.');
    if (!c.domAny && !c.dowAny) w.push('Both a day of month and a weekday are set, so it runs when either matches, not only when both do.');
    if (c.dom.length && c.dom.every(function (d) { return d > 28; }) && !c.domAny) w.push('Days 29 to 31 do not exist in every month, so some months have no run.');
    if (c.month.length === 1 && c.month[0] === 2 && c.dom.length && c.dom.every(function (d) { return d >= 30; }) && !c.domAny) w.push('February never has this day, so this never runs.');
    return w;
  }

  /** Ready-to-paste text for GitHub Actions and crontab. */
  function snippets(expr, command) {
    var c = parse(expr); if (!c.ok) return null;
    return {
      github: 'on:\n  schedule:\n    - cron: \'' + c.expr + '\'\n  workflow_dispatch:',
      crontab: c.expr + ' ' + (command || '/path/to/script.sh') + ' >> /var/log/job.log 2>&1'
    };
  }

  return { parse: parse, next: next, explain: explain, toUtc: toUtc, countRuns: countRuns, warnings: warnings, snippets: snippets, MACROS: MACROS };
});
