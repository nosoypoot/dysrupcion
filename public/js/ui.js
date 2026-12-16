/** Shared helpers for the inner pages (events, initiatives, directory, metrics). */
window.DysUI = (function () {
  'use strict';

  var LABELS = { Educacion: 'Educación', local: 'Local', foraneo: 'Foráneo', extranjero: 'Extranjero' };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  // Data uses unaccented keys; people should read proper Spanish.
  function label(key) {
    return LABELS[key] || key || '';
  }

  function safeUrl(value) {
    try {
      var url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch (_) {
      return null;
    }
  }

  function showMessage(container, text, retry) {
    var panel = el('div', 'list-message');
    panel.append(el('p', '', text));
    if (retry) {
      var button = el('button', 'inline-link', 'Reintentar ↻');
      button.type = 'button';
      button.addEventListener('click', retry);
      panel.append(button);
    }
    container.replaceChildren(panel);
  }

  async function getJson(url) {
    var response = await fetch(url);
    if (!response.ok) throw new Error('Request failed: ' + url);
    return response.json();
  }

  // Calls onChange with the selected track, or '' for all of them.
  function trackFilter(onChange) {
    var buttons = document.querySelectorAll('.filter-btn');
    buttons.forEach(function (button) {
      button.addEventListener('click', function () {
        buttons.forEach(function (other) {
          other.classList.toggle('active', other === button);
          other.setAttribute('aria-pressed', String(other === button));
        });
        onChange(button.dataset.track);
      });
    });
  }

  return { el: el, label: label, safeUrl: safeUrl, showMessage: showMessage, getJson: getJson, trackFilter: trackFilter };
})();
