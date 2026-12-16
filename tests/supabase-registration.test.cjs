const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
const { handleSupabaseRegistration, CODE_OF_CONDUCT_VERSION } = require('../src/review/registration.ts');
const { handleVercel } = require('../src/review/vercel.ts');
const env = { SUPABASE_URL: 'https://exampleproject.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test_fixture' };
const application = { nombre: '  Persona de prueba  ', email: ' QA@EXAMPLE.TEST ',
  whatsapp: '+52 999 123 4567', linkedin: 'https://linkedin.com/in/prueba',
  motivacion: 'Aprender y compartir.', contrato: true };
const request = (body = application, route = '/api/register') => new Request('https://review.example.test' + route, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

test('saves only validated fields and uses the server key as apikey, never as a JWT', async () => {
  let calls = 0;
  const response = await handleSupabaseRegistration(request({ ...application,
    status: 'approved', id: 'forged', codigo_conducta_version: 'forged', contrato_accepted_at: 'forged',
    directorio_accepted_at: 'forged', created_at: 'forged', reviewed_by: 'forged',
  }), env, async (url, options) => {
    calls++;
    assert.equal(url, 'https://exampleproject.supabase.co/rest/v1/member_applications');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.apikey, env.SUPABASE_SECRET_KEY);
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.headers.Prefer, 'return=minimal');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    const row = JSON.parse(options.body);
    assert.equal(row.nombre, 'Persona de prueba');
    assert.equal(row.email, 'qa@example.test');
    assert.equal(row.acepta_contrato, true);
    assert.equal(row.codigo_conducta_version, CODE_OF_CONDUCT_VERSION);
    assert.equal(row.directorio_publico, false);
    assert.equal(row.directorio_accepted_at, null);
    assert.equal(row.github, null);
    for (const field of ['id', 'status', 'contrato_accepted_at', 'created_at', 'reviewed_by']) {
      assert.equal(row[field], undefined);
    }
    return new Response(null, { status: 201 });
  });
  assert.equal(calls, 1);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true, stored: true, review: false,
    message: 'Solicitud recibida. El equipo la revisará y te contactará.' });
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('stores optional directory consent separately with a server timestamp', async () => {
  const start = Date.now();
  const response = await handleSupabaseRegistration(request({ ...application, directorio: true,
    directorio_accepted_at: '2000-01-01', referred_by: ' Comunidad ' }), env, async (_, options) => {
    const row = JSON.parse(options.body);
    assert.equal(row.directorio_publico, true);
    assert.ok(Date.parse(row.directorio_accepted_at) >= start);
    assert.equal(row.referred_by, 'Comunidad');
    return new Response(null, { status: 201 });
  });
  assert.equal(response.status, 201);
});

test('missing or unsafe configuration fails closed without an outbound call', async () => {
  for (const config of [{}, { ...env, SUPABASE_SECRET_KEY: 'sb_publishable_not_a_server_secret' },
    { ...env, SUPABASE_URL: 'https://attacker.example' },
    { ...env, SUPABASE_URL: 'https://exampleproject.supabase.co@attacker.example' },
    { ...env, SUPABASE_URL: 'http://exampleproject.supabase.co' },
    { ...env, SUPABASE_URL: 'https://exampleproject.supabase.co/other' }]) {
    const response = await handleSupabaseRegistration(request(), config, () => assert.fail('No outbound request'));
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.stored, false);
    assert.equal(body.ok, undefined);
  }
});

test('invalid or oversized submissions cannot reach storage', async () => {
  const submit = req => handleSupabaseRegistration(req, env, () => assert.fail('No outbound request'));
  for (const body of [null, [], {}, { ...application, contrato: false },
    { ...application, email: 'invalid' }, { ...application, directorio: 'yes' }]) {
    assert.equal((await submit(request(body))).status, 400);
  }
  assert.equal((await submit(new Request('https://review.example.test/api/register', {
    method: 'POST', body: '{invalid',
  }))).status, 400);
  assert.equal((await submit(request({ ...application, extra: 'x'.repeat(32768) }))).status, 413);
  const method = await submit(new Request('https://review.example.test/api/register'));
  assert.equal(method.status, 405);
  assert.equal(method.headers.get('allow'), 'POST');
});

test('duplicates, missing schema, rejected credentials and network errors cannot report success or leak details', async t => {
  const logs = [];
  const originalError = console.error;
  console.error = (...values) => logs.push(values);
  t.after(() => { console.error = originalError; });
  const detail = `private DB diagnostic ${application.email} ${env.SUPABASE_SECRET_KEY}`;
  for (const [status, code, expected] of [[409, '23505', 409], [409, 'other', 503],
    [404, 'PGRST205', 503], [401, 'PGRST301', 503], [500, 'XX000', 503], [200, '', 503]]) {
    const response = await handleSupabaseRegistration(request(), env, async () =>
      Response.json({ code, message: detail }, { status }));
    assert.equal(response.status, expected);
    const body = await response.json();
    assert.equal(body.ok, undefined);
    assert.equal(body.stored, false);
    assert.ok(!JSON.stringify(body).includes(detail));
    assert.ok(!JSON.stringify(body).includes(env.SUPABASE_SECRET_KEY));
  }
  const response = await handleSupabaseRegistration(request(), env, async () => { throw new Error(detail); });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).stored, false);
  assert.ok(logs.some(entry => entry[1]?.code === 'PGRST205'));
  assert.ok(!JSON.stringify(logs).includes(env.SUPABASE_SECRET_KEY));
  assert.ok(!JSON.stringify(logs).includes(application.email));
});

test('rewritten registration fails closed while the other Vercel review endpoints remain simulated', async () => {
  for (const route of ['/api/register', '/api/review?reviewPath=register', '/api/review?reviewPath=/register/']) {
    const response = await handleVercel(request(application, route), {});
    assert.equal(response.status, 503);
    assert.equal((await response.json()).review, false);
  }
  const status = await handleVercel(new Request('https://review.example.test/api/review'), env);
  const info = await status.json();
  assert.equal(info.registration.configured, true);
  assert.ok(!JSON.stringify(info).includes(env.SUPABASE_SECRET_KEY));
  const simulated = await handleVercel(request({ title: 'Propuesta', date: '2040-01-01' }, '/api/events'), env);
  const result = await simulated.json();
  assert.equal(simulated.status, 503);
  assert.equal(result.ok, undefined);
  assert.equal(result.review, false);
  assert.equal(result.stored, false);
});
