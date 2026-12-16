(function () {
  'use strict';
  var ui = window.DysUI;
  var container = document.getElementById('initiatives-list');
  var MAX_DESCRIPTION = 160;
  var TAGS = { Emprendimiento: 'tag-pink', 'Impacto Local': 'tag-yellow' };
  var initiatives = null;
  var track = '';

  function truncate(text) {
    text = text || '';
    return text.length <= MAX_DESCRIPTION ? text : text.slice(0, MAX_DESCRIPTION).trim() + '…';
  }

  function renderInitiative(item) {
    var card = ui.el('article', 'initiative-card');
    var title = ui.el('h2', 'initiative-card__title');
    var url = ui.safeUrl(item.website_url);
    if (url) {
      var link = ui.el('a', '', item.title + ' ↗');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      title.append(link);
    } else {
      title.textContent = item.title;
    }
    card.append(
      ui.el('span', 'tag ' + (TAGS[item.track] || 'tag-cyan'), ui.label(item.track)),
      title,
      ui.el('p', 'initiative-card__tagline', item.tagline),
      ui.el('p', 'initiative-card__description', truncate(item.description)),
      ui.el('p', 'initiative-card__meta', 'Por ' + (item.proposer_name || 'Anónimo'))
    );
    if (item.public_contact) card.append(ui.el('p', 'initiative-card__meta', 'Contacto: ' + item.public_contact));
    if (item.looking_for) card.append(ui.el('p', 'initiative-card__needs', 'Buscan: ' + item.looking_for));
    return card;
  }

  function render() {
    if (!initiatives) return;
    var visible = initiatives.filter(function (item) { return !track || item.track === track; });
    if (visible.length) container.replaceChildren.apply(container, visible.map(renderInitiative));
    else ui.showMessage(container, track ? 'Aún no hay iniciativas en esta línea.' : 'Aún no hay iniciativas publicadas.');
  }

  async function load() {
    try {
      initiatives = (await ui.getJson('/api/initiatives')).initiatives || [];
      render();
    } catch (_) {
      ui.showMessage(container, 'No pudimos cargar las iniciativas.', load);
    }
  }

  ui.trackFilter(function (selected) { track = selected; render(); });
  load();
})();
