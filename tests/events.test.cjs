const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(outputText, filename);
};
const { handleEvents } = require('../src/routes/events.ts');
const { parseLuma } = require('../src/review/luma.ts');
const context = { window: {} };
require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname, '../public/js/agenda.js'), 'utf8'), context);
const { splitAgenda } = context.window;

test('the independent Posada stays current until 23:00 in Mérida and appears only once', () => {
  const { withIndependentEvents } = require('../src/review/luma.ts');
  const old = { title: 'Posada Dysrupción', date: '2025-12-17T01:00:00Z', source_url: 'https://luma.com/old' };
  const events = withIndependentEvents([old]);
  const agenda = splitAgenda(events, Date.parse('2026-12-17T04:59:59Z'));
  assert.equal(agenda.past[0], old);
  assert.equal(agenda.upcoming[0].source_url, 'https://luma.com/vst8wyc5');
  assert.equal(withIndependentEvents(events).length, 2);
  assert.equal(splitAgenda(events, Date.parse('2026-12-17T05:00:00Z')).past.length, 2);
});

test('a Luma listing stays current until its published end', () => {
  const events = parseLuma(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'SUMMARY:Posada Dysrupción',
    'DTSTART:20261217T010000Z', 'DTEND:20261217T040000Z', 'END:VEVENT', 'END:VCALENDAR'].join('\n'));
  const active = splitAgenda(events, Date.parse('2026-12-17T03:00:00Z'));
  assert.equal(active.upcoming.length, 1);
  assert.equal(active.upcoming[0], events[0]);
  const ended = splitAgenda(events, Date.parse('2026-12-17T04:00:00Z'));
  assert.equal(ended.upcoming.length, 0);
  assert.equal(ended.past[0], events[0]);
});
const { handleAdmin } = require('../src/routes/admin.ts');

function setup(t) {
  const db = new DatabaseSync(':memory:');
  const directory = path.join(__dirname, '../migrations');
  for (const file of fs.readdirSync(directory).filter(f => f.endsWith('.sql')).sort()) {
    db.exec(fs.readFileSync(path.join(directory, file), 'utf8'));
  }
  t.after(() => db.close());
  const env = {
    DB: { prepare: sql => ({ bind: (...values) => ({
      run: async () => ({ success: true, meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
      all: async () => ({ results: db.prepare(sql).all(...values) }),
    }) }) },
    SITE_URL: 'http://localhost', ADMIN_EMAIL: 'qa@example.test',
  };
  const ctx = { waitUntil(promise) { promise.catch(() => {}); } };
  const request = (route, method = 'GET', body) => new Request('http://localhost' + route, {
    method, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    db,
    submit: body => handleEvents(request('/api/events', 'POST', body), env, ctx),
    agenda: async () => (await (await handleEvents(request('/api/events'), env, ctx)).json()).events,
    admin: (route, method) => handleAdmin(request('/api/admin/events' + route, method), env, ctx, { email: 'admin@example.test' }),
  };
}
const event = (overrides = {}) => ({
  title: 'Encuentro de prueba', date: '2999-01-02T18:00:00-06:00', location: 'Mérida',
  source_url: 'https://www.meetup.com/x', track: 'Eventos', ...overrides,
});

test('a submitted event stays private until the team approves it', async t => {
  const { submit, agenda, admin } = setup(t);
  assert.equal((await submit(event())).status, 201);
  assert.deepEqual(await agenda(), []);

  const pending = (await (await admin('')).json()).events;
  assert.equal(pending.length, 1);
  assert.equal((await admin(`/${pending[0].id}/approve`, 'POST')).status, 200);

  const [published] = await agenda();
  assert.equal(published.date, '2999-01-03T00:00:00.000Z');
  assert.equal(published.source_platform, 'meetup.com');
  assert.equal(published.reviewed_by, undefined);
});

test('rejected and past events never reach the agenda', async t => {
  const { db, submit, agenda, admin } = setup(t);
  await submit(event());
  await admin('/1/reject', 'POST');
  await submit(event());
  await admin('/2/approve', 'POST');
  db.exec("UPDATE events SET date = '2020-01-01T00:00:00.000Z' WHERE id = 2");
  assert.deepEqual(await agenda(), []);
  assert.equal((await admin('/99/approve', 'POST')).status, 404);
});

test('invalid events are refused and nothing is saved', async t => {
  const { db, submit } = setup(t);
  const cases = [null, [], event({ title: ' ' }), event({ title: 5 }), event({ date: 'nope' }),
    event({ date: '2020-01-01T10:00:00-06:00' }), event({ track: 'Otro' }),
    event({ source_url: 'javascript:alert(1)' }), event({ location: 'x'.repeat(201) })];
  for (const body of cases) assert.equal((await submit(body)).status, 400, JSON.stringify(body));
  assert.equal(db.prepare('SELECT count(*) AS count FROM events').get().count, 0);
});

test('a storage failure is reported instead of confirmed', async t => {
  const { db, submit } = setup(t);
  db.exec('DROP TABLE events');
  assert.equal((await submit(event())).status, 500);
});
