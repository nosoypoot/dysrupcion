(function () {
  'use strict';
  var ui = window.DysUI;
  var container = document.getElementById('members-list');
  var COLORS = { local: 'cyan', foraneo: 'pink', extranjero: 'yellow' };
  var members = null;
  var track = '';

  function initials(name) {
    return name.split(' ').slice(0, 2).map(function (word) { return word.charAt(0).toUpperCase(); }).join('');
  }

  function renderMember(member) {
    var color = COLORS[member.origin] || 'cyan';
    var row = ui.el('li', 'member-row');
    var avatar = ui.el('span', 'member-avatar member-avatar--' + color, initials(member.name));
    avatar.setAttribute('aria-hidden', 'true');
    var info = ui.el('div', 'member-info');
    info.append(ui.el('span', 'member-name', member.name), ui.el('span', 'member-role', member.role));
    row.append(avatar, info);
    if (member.origin) row.append(ui.el('span', 'tag tag-' + color, ui.label(member.origin)));
    return row;
  }

  function render() {
    if (!members) return;
    var visible = members.filter(function (member) { return !track || member.track === track; });
    if (!visible.length) {
      ui.showMessage(container, track ? 'Aún no hay integrantes en esta línea.' : 'Aún no hay integrantes en el directorio.');
      return;
    }
    var list = ui.el('ul');
    list.append.apply(list, visible.map(renderMember));
    container.replaceChildren(list);
  }

  async function load() {
    try {
      members = (await ui.getJson('/api/members')).members || [];
      render();
    } catch (_) {
      ui.showMessage(container, 'No pudimos cargar el directorio.', load);
    }
  }

  ui.trackFilter(function (selected) { track = selected; render(); });
  load();
})();
