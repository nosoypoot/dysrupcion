(function () {
  'use strict';
  var ui = window.DysUI;
  var container = document.getElementById('metrics-dashboard');

  function card(title, value) {
    var node = ui.el('div', 'metric-card');
    node.append(ui.el('dt', 'metric-card__label', title), ui.el('dd', 'metric-card__value', value));
    return node;
  }

  function chart(title, counts) {
    var keys = Object.keys(counts);
    var total = keys.reduce(function (sum, key) { return sum + counts[key]; }, 0);
    var max = Math.max.apply(null, keys.map(function (key) { return counts[key]; }));
    var section = ui.el('section', 'chart-card');
    section.append(ui.el('h2', '', title));
    if (!total) {
      section.append(ui.el('p', 'text-muted', 'Aún no hay datos.'));
      return section;
    }
    var list = ui.el('ul');
    keys.forEach(function (key) {
      var row = ui.el('li', 'bar-row');
      var track = ui.el('span', 'bar-track');
      var fill = ui.el('span', 'bar-fill');
      fill.style.width = (counts[key] / max) * 100 + '%';
      track.append(fill);
      row.append(
        ui.el('span', 'bar-label', ui.label(key)),
        track,
        ui.el('span', 'bar-value', counts[key] + ' · ' + Math.round((counts[key] / total) * 100) + '%')
      );
      list.append(row);
    });
    section.append(list);
    return section;
  }

  function render(data) {
    // The Worker nests snake_case fields under "metrics"; the review API returns camelCase.
    var metrics = data.metrics || data;
    var cards = ui.el('dl', 'metrics-grid');
    [
      ['Integrantes', metrics.total_members ?? metrics.totalMembers],
      ['Iniciativas activas', metrics.active_initiatives ?? metrics.activeInitiatives],
      ['Próximos encuentros', metrics.upcoming_events],
      ['Encuentros este mes', metrics.eventsThisMonth]
    ].forEach(function (item) {
      if (item[1] != null) cards.append(card(item[0], item[1]));
    });

    var charts = ui.el('div', 'charts-grid');
    [
      ['Integrantes por origen', metrics.members_by_origin || metrics.membersByOrigin],
      ['Integrantes por línea', metrics.members_by_track],
      ['Iniciativas por línea', metrics.initiativesByTrack]
    ].forEach(function (item) {
      if (item[1]) charts.append(chart(item[0], item[1]));
    });
    container.replaceChildren(cards, charts);
  }

  async function load() {
    try {
      render(await ui.getJson('/api/metrics'));
    } catch (_) {
      ui.showMessage(container, 'No pudimos cargar las métricas.', load);
    }
  }
  load();
})();
