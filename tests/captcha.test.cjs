const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
const { handleVercel } = require('../src/review/vercel.ts');
const worker = require('../src/index.ts').default;
const config = { TURNSTILE_SITE_KEY: 'test-sitekey', TURNSTILE_SECRET_KEY: 'test-secret',
  SUPABASE_URL: 'https://exampleproject.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test_fixture' };
const application = { nombre: 'Persona prueba', email: 'qa@example.test', whatsapp: '+1 202 555 0147',
  linkedin: 'https://linkedin.com/in/prueba', motivacion: 'Prueba', contrato: true,
  'cf-turnstile-response': 'test-token' };
function request(route = 'register', body = application) {
  return new Request('https://preview.example.test/api/review?reviewPath=' + route,
    { method: 'POST', body: JSON.stringify(body) });
}

test('only the public sitekey is exposed and missing configuration closes submissions', async () => {
  const info = await handleVercel(new Request('https://preview.example.test/api/captcha'), config);
  assert.deepEqual(await info.json(), { sitekey: config.TURNSTILE_SITE_KEY });
  const blocked = await handleVercel(request(), {});
  assert.equal(blocked.status, 503);
  assert.equal((await blocked.json()).stored, false);
});

test('unprotected browser bypasses never reach verification or storage on either platform', async t => {
  const original = global.fetch;
  global.fetch = () => assert.fail('No outbound request permitted');
  t.after(() => { global.fetch = original; });
  for (const token of [undefined, '', ' '.repeat(5), 42, 'x'.repeat(2049)]) {
    for (const route of ['register', 'initiatives', 'events', 'events/scrape']) {
      const response = await handleVercel(request(route, { ...application, 'cf-turnstile-response': token }), config);
      assert.equal(response.status, 400);
    }
    const response = await worker.fetch(new Request('https://preview.example.test/api/register', {
      method: 'POST', body: JSON.stringify({ ...application, 'cf-turnstile-response': token }),
    }), { ...config, DB: { prepare: () => assert.fail('No database call permitted') } }, {});
    assert.equal(response.status, 400);
  }
  const oversized = await handleVercel(request('register', { ...application, junk: 'x'.repeat(33000) }), config);
  assert.equal(oversized.status, 413);
});

test('forged, expired, reused, mismatched-action and mismatched-host tokens cannot save data', async t => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  const results = [
    { success: false, 'error-codes': ['invalid-input-response'] },
    { success: false, 'error-codes': ['timeout-or-duplicate'] },
    { success: true, hostname: 'preview.example.test', action: 'initiative' },
    { success: true, hostname: 'another.example.test', action: 'register' },
    { success: true },
  ];
  for (const result of results) {
    let calls = 0;
    global.fetch = async (url, options) => {
      calls++;
      assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
      const input = JSON.parse(options.body);
      assert.equal(input.secret, config.TURNSTILE_SECRET_KEY);
      assert.equal(input.response, application['cf-turnstile-response']);
      return Response.json(result);
    };
    const response = await handleVercel(request(), config);
    assert.equal(response.status, 403);
    assert.equal((await response.json()).stored, false);
    assert.equal(calls, 1);
  }
});

test('verification outages fail closed and disclose neither secret nor diagnostics', async t => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  for (const failure of [() => { throw new Error(config.TURNSTILE_SECRET_KEY); },
    () => new Response('unavailable', { status: 503 })]) {
    global.fetch = async () => failure();
    const response = await handleVercel(request(), config);
    assert.equal(response.status, 503);
    assert.ok(!(await response.text()).includes(config.TURNSTILE_SECRET_KEY));
  }
});

test('valid verification precedes exactly one database insert and the token is never stored', async t => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push(url);
    if (url.endsWith('/siteverify')) return Response.json({
      success: true, hostname: 'preview.example.test', action: 'register',
    });
    assert.equal(url, config.SUPABASE_URL + '/rest/v1/member_applications');
    const row = JSON.parse(options.body);
    assert.equal(row.email, application.email);
    assert.equal(row['cf-turnstile-response'], undefined);
    return new Response(null, { status: 201 });
  };
  const response = await handleVercel(request(), config);
  assert.equal(response.status, 201);
  assert.equal((await response.json()).stored, true);
  assert.equal(calls.length, 2);
});
