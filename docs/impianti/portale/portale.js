/* Gli impianti di bordo — avanzamento del percorso (salvato solo in questo browser) */
(function () {
  'use strict';
  var KEY = 'scsi-impianti-percorso-v1';
  var stops = Array.prototype.slice.call(document.querySelectorAll('.stop'));
  var rows = Array.prototype.slice.call(document.querySelectorAll('.status li'));
  var boxes = Array.prototype.slice.call(document.querySelectorAll('[data-done]'));
  var resume = document.getElementById('resume');
  var doneN = document.getElementById('done-n');
  var bar = document.getElementById('bar');
  var barBox = bar ? bar.parentNode : null;
  var mem = {};

  function load() {
    try { var raw = window.localStorage.getItem(KEY); return raw ? JSON.parse(raw) || {} : {}; }
    catch (e) { return mem; }
  }
  function save(state) {
    mem = state;
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* solo in memoria */ }
  }

  function render() {
    var state = load(), n = 0, next = null;
    stops.forEach(function (s) {
      var id = s.getAttribute('data-id'), done = !!state[id];
      if (done) n++;
      else if (!next) next = s;
      s.classList.toggle('done', done);
    });
    stops.forEach(function (s) { s.classList.toggle('next', s === next); });
    rows.forEach(function (r) {
      var id = r.getAttribute('data-id'), done = !!state[id], isNext = next && next.getAttribute('data-id') === id;
      r.classList.toggle('done', done);
      r.classList.toggle('next', !!isNext);
      r.querySelector('.st').textContent = done ? 'fatto' : isNext ? 'prossima' : 'da fare';
    });
    boxes.forEach(function (b) { b.checked = !!state[b.getAttribute('data-done')]; });
    doneN.textContent = n;
    bar.style.width = (n * 10) + '%';
    if (barBox) barBox.setAttribute('aria-valuenow', n);
    if (resume) {
      if (next) {
        var link = next.querySelector('h3 a'), num = stops.indexOf(next) + 1;
        resume.href = link.getAttribute('href');
        resume.innerHTML = '';
        resume.appendChild(document.createTextNode((n ? 'Riprendi dalla tappa ' : 'Comincia dalla tappa ') + num + ': '));
        var b = document.createElement('b'); b.textContent = link.textContent; resume.appendChild(b);
      } else {
        resume.href = '#route-title';
        resume.textContent = 'Percorso completato: ripassa le tappe che vuoi';
      }
    }
  }

  boxes.forEach(function (b) {
    b.addEventListener('change', function () {
      var state = load();
      if (b.checked) state[b.getAttribute('data-done')] = new Date().toISOString().slice(0, 10);
      else delete state[b.getAttribute('data-done')];
      save(state);
      render();
    });
  });
  var reset = document.getElementById('reset');
  if (reset) reset.addEventListener('click', function () { save({}); render(); });
  render();
})();
