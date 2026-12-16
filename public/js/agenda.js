(function () {
  'use strict';
  var day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Merida' });

  window.splitAgenda = function (events, now = Date.now()) {
    var today = day.format(now);
    var upcoming = [];
    var past = [];
    events.forEach(function (event) {
      if (!event || !event.title) return;
      var start = Date.parse(event.date);
      if (!Number.isFinite(start)) return;
      var end = Date.parse(event.end);
      var finished = end > start ? now >= end : day.format(start) < today;
      (finished ? past : upcoming).push(event);
    });
    upcoming.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    past.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    return { upcoming, past };
  };
})();
