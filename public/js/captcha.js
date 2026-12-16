(function () {
  'use strict';
  var actions = { 'register-form': 'register', 'initiative-form': 'initiative', 'event-form': 'event' };
  var widgets = new Map();
  var forms = Array.from(document.querySelectorAll('form')).filter(form => actions[form.id]);
  if (!forms.length) return;

  function message(form, text) {
    form.querySelector('[data-captcha-status]').textContent = text;
  }
  window.DysCaptcha = {
    ready: function (form) {
      var id = widgets.get(form);
      if (id !== undefined && window.turnstile && window.turnstile.getResponse(id)) return true;
      message(form, 'Completa la verificación de seguridad antes de enviar.');
      return false;
    },
    reset: function (form) {
      var id = widgets.get(form);
      if (id !== undefined && window.turnstile) {
        form.querySelector('button[type="submit"]').disabled = true;
        message(form, 'Renovando verificación de seguridad…');
        window.turnstile.reset(id);
      }
    }
  };
  forms.forEach(function (form) {
    var submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    var status = document.createElement('p');
    status.className = 'input-hint';
    status.dataset.captchaStatus = '';
    status.setAttribute('role', 'status');
    status.textContent = 'Cargando verificación de seguridad…';
    var widget = document.createElement('div');
    widget.dataset.captchaWidget = '';
    submit.before(status, widget);
  });

  fetch('/api/captcha').then(async function (response) {
    if (!response.ok) throw new Error('Unavailable');
    var config = await response.json();
    if (!config.sitekey) throw new Error('Unavailable');
    window.dysCaptchaLoaded = function () {
      forms.forEach(function (form) {
        var submit = form.querySelector('button[type="submit"]');
        var id = window.turnstile.render(form.querySelector('[data-captcha-widget]'), {
          sitekey: config.sitekey, action: actions[form.id], size: 'flexible',
          callback: function () { submit.disabled = false; message(form, 'Verificación completada.'); },
          'expired-callback': function () {
            submit.disabled = true;
            message(form, 'La verificación venció. Complétala de nuevo.');
            window.DysCaptcha.reset(form);
          },
          'error-callback': function () {
            submit.disabled = true;
            message(form, 'No pudimos cargar la verificación. Recarga la página e intenta de nuevo.');
          }
        });
        widgets.set(form, id);
      });
    };
    var script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=dysCaptchaLoaded';
    script.async = true;
    script.onerror = unavailable;
    document.head.append(script);
  }).catch(unavailable);

  function unavailable() {
    forms.forEach(form => message(form, 'La verificación no está disponible. Recarga la página o intenta más tarde.'));
  }
})();
