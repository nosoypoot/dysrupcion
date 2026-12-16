(function () {
  'use strict';
  var ui = window.DysUI;
  var TIME_ZONE = 'America/Merida';
  var container = document.getElementById('events-list');
  var form = document.getElementById('event-form');
  var message = document.getElementById('form-message');

  function format(date, options) {
    return new Intl.DateTimeFormat('es-MX', Object.assign({ timeZone: TIME_ZONE }, options)).format(date);
  }

  function renderEvent(event) {
    var date = new Date(event.date);
    var card = ui.el('article', 'event-card');

    var time = ui.el('time', 'event-card__date');
    time.dateTime = date.toISOString();
    time.append(
      ui.el('span', 'event-card__day', format(date, { day: '2-digit' })),
      ui.el('span', 'event-card__month', format(date, { month: 'short' }).replace('.', ''))
    );

    var info = ui.el('div', 'event-card__info');
    time.append(ui.el('span', 'event-card__month', format(date, { year: 'numeric' })));
    var title = ui.el('h3', 'event-card__title');
    var url = ui.safeUrl(event.source_url);
    if (url) {
      var link = ui.el('a', '', event.title + ' ↗');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      title.append(link);
    } else {
      title.textContent = event.title;
    }
    var hour = format(date, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) + ' h';
    info.append(title, ui.el('p', 'event-card__details', [event.location, hour].filter(Boolean).join(' · ')));
    if (url && event.source_platform) info.append(ui.el('p', 'event-card__source', 'vía ' + event.source_platform));

    card.append(time, info);
    if (event.track) card.append(ui.el('span', 'tag tag-cyan', ui.label(event.track)));
    return card;
  }

  async function loadEvents() {
    try {
      var all = (await ui.getJson('/api/events')).events || [];
      var now = Date.now();
      var history = document.getElementById('past-events');
      if (history) {
        var past = all.filter(function (event) { return Date.parse(event.date) <= now; }).reverse();
        history.querySelector('.events-list').replaceChildren(...past.map(renderEvent));
        history.hidden = !past.length;
      }
      var events = all
        .filter(function (event) { return Date.parse(event.date) > now; })
        .sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
      if (events.length) container.replaceChildren.apply(container, events.map(renderEvent));
      else ui.showMessage(container, 'Por ahora no hay fechas anunciadas.');
    } catch (_) {
      ui.showMessage(container, 'No pudimos cargar la agenda.', loadEvents);
    }
  }

  function showFormMessage(type, text) {
    message.className = 'form-message ' + type;
    message.textContent = text;
    message.hidden = false;
  }

  if (form) form.addEventListener('submit', async function (submitEvent) {
    submitEvent.preventDefault();
    if (!form.reportValidity()) return;
    var submit = form.querySelector('button[type="submit"]');
    var data = Object.fromEntries(new FormData(form));
    data.date += ':00-06:00'; // The form asks for Yucatán time, which has no daylight saving.
    submit.disabled = true;
    try {
      var response = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      var result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No pudimos enviar el encuentro. Intenta de nuevo.');
      form.reset();
      showFormMessage('success', result.message || 'Recibimos tu propuesta.');
    } catch (error) {
      showFormMessage('error', error instanceof TypeError || error instanceof SyntaxError
        ? 'No pudimos conectar con el servidor. Intenta de nuevo.'
        : error.message);
    } finally {
      submit.disabled = false;
    }
  });

  loadEvents();
})();
