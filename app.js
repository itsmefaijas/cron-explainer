(function () {
  'use strict';
  var C = window.Cron, $ = function (id) { return document.getElementById(id); };
  var EXAMPLES = ['*/5 * * * *', '0 * * * *', '0 9 * * 0-4', '30 18 * * 5', '0 0 1 * *', '0 6,18 * * *', '@daily'];
  EXAMPLES.forEach(function (e) { var b = document.createElement('button'); b.type = 'button'; b.textContent = e; b.onclick = function () { $('expr').value = e; render(); }; $('chips').appendChild(b); });
  var q = new URLSearchParams(location.search).get('cron'); if (q) $('expr').value = q;
  function offOf(v, at) { return v === 'local' ? -new Date(at || Date.now()).getTimezoneOffset() : Number(v); }
  function stamp(ms, off) {
    var d = new Date(ms + off * 60000), p = function (n) { return String(n).padStart(2, '0'); };
    var days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var sign = off >= 0 ? '+' : '-', a = Math.abs(off);
    return days[d.getUTCDay()] + ' ' + d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ' (UTC' + (off ? sign + Math.floor(a / 60) + (a % 60 ? ':' + p(a % 60) : '') : '') + ')';
  }
  function render() {
    var expr = $('expr').value, c = C.parse(expr);
    $('err').hidden = true;
    if (!c.ok) { $('say').textContent = ''; $('err').textContent = c.message; $('err').hidden = false; $('runs').textContent = ''; return; }
    $('say').textContent = C.explain(expr);
    var runOff = offOf($('tz').value), showOff = $('show').value === 'same' ? runOff : offOf($('show').value);
    var ol = $('runs'); ol.textContent = '';
    C.next(c, Date.now(), 8, runOff).forEach(function (ms) { var li = document.createElement('li'); li.textContent = stamp(ms, showOff); ol.appendChild(li); });
    try { history.replaceState(null, '', '?cron=' + encodeURIComponent(expr)); } catch (e) {}
  }
  $('build').addEventListener('click', function () {
    var t = ($('bTime').value || '09:00').split(':'), h = +t[0], m = +t[1], e;
    switch ($('bType').value) {
      case 'weekdays': e = m + ' ' + h + ' * * 0-4'; break;
      case 'monfri': e = m + ' ' + h + ' * * 1-5'; break;
      case 'weekly': e = m + ' ' + h + ' * * ' + $('bDow').value; break;
      case 'monthly': e = m + ' ' + h + ' ' + Math.min(31, Math.max(1, +$('bDom').value || 1)) + ' * *'; break;
      case 'hourly': e = m + ' * * * *'; break;
      case 'minutes': e = '*/' + Math.min(59, Math.max(1, +$('bN').value || 15)) + ' * * * *'; break;
      default: e = m + ' ' + h + ' * * *';
    }
    $('expr').value = e; render();
  });
  ['expr', 'tz', 'show'].forEach(function (id) { $(id).addEventListener('input', render); $(id).addEventListener('change', render); });
  render();
})();
