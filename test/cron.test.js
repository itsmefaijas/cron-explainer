const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../cron.js');
const iso = ms => new Date(ms).toISOString().slice(0, 16);

test('parse fields', () => {
  const c = C.parse('*/15 9-17 * JAN-MAR mon-fri');
  assert.deepEqual(c.minute, [0, 15, 30, 45]); assert.deepEqual(c.hour.length, 9);
  assert.deepEqual(c.month, [1, 2, 3]); assert.deepEqual(c.dow, [1, 2, 3, 4, 5]);
  assert.deepEqual(C.parse('0 0 * * 7').dow, [0]);
  assert.deepEqual(C.parse('0 0 * * 5/1').dow, [5, 6]);
  assert.equal(C.parse('@daily').expr, '0 0 * * *');
  assert.match(C.parse('60 * * * *').message, /out of range/);
  assert.match(C.parse('* * *').message, /5 fields/);
});

test('next runs', () => {
  const from = Date.UTC(2026, 11, 26, 10, 7); // Sat 26 Dec 2026 10:07 UTC
  assert.deepEqual(C.next(C.parse('*/15 * * * *'), from, 2).map(iso), ['2026-12-26T10:15', '2026-12-26T10:30']);
  assert.deepEqual(C.next(C.parse('0 9 * * 0-4'), from, 2).map(iso), ['2026-12-27T09:00', '2026-12-28T09:00']);
  assert.deepEqual(C.next(C.parse('0 0 29 2 *'), from, 1).map(iso), ['2028-02-29T00:00']);
  // 9:00 Gulf time (+4) = 05:00 UTC
  assert.deepEqual(C.next(C.parse('0 9 * * *'), from, 1, 240).map(iso), ['2026-12-27T05:00']);
  // dom OR dow
  assert.deepEqual(C.next(C.parse('0 0 1 * 1'), from, 3).map(iso), ['2026-12-28T00:00', '2027-01-01T00:00', '2027-01-04T00:00']);
});

test('explain', () => {
  assert.equal(C.explain('30 9 * * 0-4'), 'At 09:30, on Sunday to Thursday.');
  assert.equal(C.explain('*/5 * * * *'), 'Every 5 minutes.');
  assert.equal(C.explain('0 8,20 1 * *'), 'At 08:00 and 20:00, on day 1 of the month.');
  assert.equal(C.explain('0 */2 * DEC *'), 'At minute 0, every 2 hours, in December.');
});

test('explain ranges and steps', () => {
  assert.equal(C.explain('*/10 9-17 * * 1-5'), 'Every 10 minutes, between 09:00 and 17:59, on Monday to Friday.');
  assert.equal(C.explain('0 0 1 */2 *'), 'At 00:00, on day 1 of the month, every 2 months.');
});

test('local time to UTC', () => {
  assert.deepEqual(C.toUtc('0 9 * * 0-4', 240), { ok: true, expr: '0 5 * * 0-4', note: 'Same day in UTC.' });
  const early = C.toUtc('30 2 * * 0-4', 240);
  assert.equal(early.expr, '30 22 * * 0-3,6'); assert.match(early.note, /day before/);
  assert.equal(C.toUtc('0 2 1 * *', 240).ok, false);
  assert.equal(C.toUtc('0 1,9 * * *', 240).ok, false);
  assert.equal(C.toUtc('30 9 * * *', 330).expr, '0 4 * * *');
  assert.equal(C.toUtc('0 */6 * * *', 240).expr, '0 2-23/6 * * *');
  assert.equal(C.toUtc('15 * * * *', 240).expr, '15 * * * *');
  assert.equal(C.toUtc('0 9 * * *', 0).expr, '0 9 * * *');
  // the UTC schedule really runs at the same moments
  const from = Date.UTC(2026, 11, 26), a = C.next(C.parse('30 2 * * 0-4'), from, 6, 240), b = C.next(C.parse(early.expr), from, 6, 0);
  assert.deepEqual(a, b);
});

test('count, warnings, snippets', () => {
  const from = Date.UTC(2027, 0, 1);
  assert.equal(C.countRuns(C.parse('0 9 * * *'), from, 7).runs, 7);
  assert.equal(C.countRuns(C.parse('*/15 * * * *'), from, 1).runs, 96);
  assert.match(C.warnings('0 0 0 * * *')[0], /seconds/);
  assert.match(C.warnings('*/2 * * * *').join(' '), /every 5 minutes/);
  assert.match(C.warnings('0 * * * *').join(' '), /busiest/);
  assert.match(C.warnings('0 0 1 * 1').join(' '), /either matches/);
  assert.match(C.warnings('0 0 30 2 *').join(' '), /never runs/);
  assert.deepEqual(C.warnings('17 5 * * 0-4'), []);
  const s = C.snippets('@daily', 'node job.js');
  assert.equal(s.github, "on:\n  schedule:\n    - cron: '0 0 * * *'\n  workflow_dispatch:");
  assert.equal(s.crontab, '0 0 * * * node job.js >> /var/log/job.log 2>&1');
});
