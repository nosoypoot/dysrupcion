const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../public/js/captcha.js'), 'utf8');

async function setup(fail = false) {
  const submit = { disabled: false, before(...nodes) { this.nodes = nodes; } };
  const form = { id: 'register-form', querySelector(selector) {
    if (selector.startsWith('button')) return submit;
    return selector.includes('status') ? submit.nodes[0] : submit.nodes[1];
  } };
  let options, token = '', resets = 0;
  const browser = {
    window: { turnstile: {
      render(_, settings) { options = settings; return 'widget'; },
      getResponse() { return token; },
      reset() { token = ''; resets++; },
    } },
    document: {
      querySelectorAll() { return [form]; },
      createElement() { return { dataset: {}, setAttribute() {} }; },
      head: { append(script) { browser.script = script; } },
    },
    fetch: async () => ({ ok: !fail, json: async () => ({ sitekey: 'public-key' }) }),
  };
  vm.runInNewContext(source, browser);
  await new Promise(setImmediate);
  return { browser, submit, form, get options() { return options; },
    get resets() { return resets; }, setToken(value) { token = value; } };
}

test('the widget keeps submit disabled until verified and resets consumed or expired tokens', async () => {
  const ui = await setup();
  assert.equal(ui.submit.disabled, true);
  assert.ok(ui.browser.script.src.startsWith('https://challenges.cloudflare.com/turnstile/'));
  ui.browser.window.dysCaptchaLoaded();
  assert.equal(ui.options.action, 'register');
  assert.equal(ui.options.sitekey, 'public-key');
  assert.equal(ui.browser.window.DysCaptcha.ready(ui.form), false);
  ui.setToken('test-token');
  ui.options.callback();
  assert.equal(ui.submit.disabled, false);
  assert.equal(ui.browser.window.DysCaptcha.ready(ui.form), true);
  ui.browser.window.DysCaptcha.reset(ui.form);
  assert.equal(ui.submit.disabled, true);
  assert.equal(ui.resets, 1);
  assert.equal(ui.browser.window.DysCaptcha.ready(ui.form), false);
  ui.setToken('another-token');
  ui.options.callback();
  ui.options['expired-callback']();
  assert.equal(ui.submit.disabled, true);
  assert.equal(ui.resets, 2);
  ui.options['error-callback']();
  assert.match(ui.submit.nodes[0].textContent, /Recarga/);
});

test('configuration failure leaves submit disabled with an actionable message', async () => {
  const ui = await setup(true);
  assert.equal(ui.submit.disabled, true);
  assert.equal(ui.browser.script, undefined);
  assert.match(ui.submit.nodes[0].textContent, /intenta más tarde/);
});
