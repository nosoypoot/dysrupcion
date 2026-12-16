const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

test('Node loads the emitted Vercel function without a TypeScript loader', t => {
  const root = path.resolve(__dirname, '..');
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'dysrupcion-runtime-'));
  t.after(() => fs.rmSync(output, { recursive: true, force: true }));
  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'),
    '--project', path.join(root, 'tsconfig.json'), '--noEmit', 'false', '--outDir', output],
  { cwd: root, stdio: 'pipe' });

  // A fresh Node process must load the actual compiler output, as Vercel does.
  // The other tests deliberately transpile to CommonJS and cannot catch a mismatch.
  const script = `
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.TURNSTILE_SITE_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;
    const api = require(process.argv[1]).default;
    (async () => {
      const status = await api.fetch(new Request('https://review.example.test/api/review'));
      global.fetch = async () => new Response([
        'BEGIN:VCALENDAR','BEGIN:VEVENT','DTSTART:20251217T010000Z','SUMMARY:Posada',
        '  Dysrupción','DESCRIPTION:Ver https://luma.com/abc','END:VEVENT',
        'BEGIN:VEVENT','DTSTART:20300101T010000Z','SUMMARY:Cancelado','STATUS:CANCELLED',
        'END:VEVENT','END:VCALENDAR'
      ].join('\\r\\n'));
      const events = await api.fetch(new Request('https://review.example.test/api/review?reviewPath=events'));
      const registration = await api.fetch(new Request('https://review.example.test/api/review?reviewPath=register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: 'Runtime Test', email: 'runtime@example.test',
          whatsapp: '+52 999 000 0000', linkedin: 'https://linkedin.com/in/runtime-test',
          motivacion: 'Testing the compiled review function.', contrato: true })
      }));
      process.env.SUPABASE_URL = 'https://exampleproject.supabase.co';
      process.env.SUPABASE_SECRET_KEY = 'sb_secret_runtime_fixture';
      process.env.TURNSTILE_SITE_KEY = 'runtime-sitekey';
      process.env.TURNSTILE_SECRET_KEY = 'runtime-secret';
      let saved;
      global.fetch = async (url, options) => {
        if (url.includes('/siteverify')) return Response.json({
          success: true, hostname: 'review.example.test', action: 'register'
        });
        saved = { url, row: JSON.parse(options.body) };
        return new Response(null, { status: 201 });
      };
      const live = await api.fetch(new Request('https://review.example.test/api/review?reviewPath=register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: 'Runtime Test', email: 'runtime@example.test',
          whatsapp: '+52 999 000 0000', linkedin: 'https://linkedin.com/in/runtime-test',
          motivacion: 'Testing the compiled real registration function.', contrato: true,
          'cf-turnstile-response': 'runtime-test-token' })
      }));
      console.log(JSON.stringify({ status: status.status, events: await events.json(),
        unavailableStatus: registration.status, registration: await registration.json(),
        liveStatus: live.status, live: await live.json(), saved }));
    })().catch(error => { console.error(error); process.exitCode = 1; });
  `;
  const result = JSON.parse(execFileSync(process.execPath,
    ['-e', script, path.join(output, 'api/review.js')], { cwd: output, encoding: 'utf8' }));
  assert.equal(result.status, 200);
  assert.equal(result.events.events.length, 2);
  assert.equal(result.events.events[1].source_url, 'https://luma.com/vst8wyc5');
  assert.equal(result.events.events[0].title, 'Posada Dysrupción');
  assert.equal(result.events.events[0].source_url, 'https://luma.com/abc');
  assert.equal(result.unavailableStatus, 503);
  assert.equal(result.registration.ok, undefined);
  assert.equal(result.registration.review, false);
  assert.equal(result.registration.stored, false);
  assert.equal(result.liveStatus, 201);
  assert.equal(result.live.ok, true);
  assert.equal(result.live.stored, true);
  assert.equal(result.live.review, false);
  assert.equal(result.saved.url, 'https://exampleproject.supabase.co/rest/v1/member_applications');
  assert.equal(result.saved.row.email, 'runtime@example.test');
});
