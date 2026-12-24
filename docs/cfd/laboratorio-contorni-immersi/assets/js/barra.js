/* ============================================================================
   BARRA COMUNE
   Inserisce in testa alla pagina la barra con il marchio, il titolo e i collegamenti ai moduli.
   La pagina dichiara su <html> la radice della webapp (data-root, per esempio "../../") e il proprio
   identificativo (data-modulo). Gestisce anche la scelta fra tema chiaro e scuro.
   ============================================================================ */
(function () {
  'use strict';
  var html = document.documentElement, root = html.getAttribute('data-root') || '', cur = html.getAttribute('data-modulo') || '', app = window.IBM_APP;
  function get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* senza memoria locale la scelta vale per la sola pagina */ } }
  var saved = get('ibm-tema'); if (saved === 'dark' || saved === 'light') html.setAttribute('data-theme', saved);
  function isDark() { var t = html.getAttribute('data-theme'); return t ? t === 'dark' : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); }
  function el(tag, attrs, text) { var e = document.createElement(tag), k; for (k in (attrs || {})) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }

  function build() {
    if (!app || document.querySelector('header.mast[data-comune]')) return;
    var mod = null; app.moduli.forEach(function (m) { if (m.id === cur) mod = m; });
    var bar = el('header', { 'class': 'mast', 'data-comune': '1' });
    bar.appendChild(el('a', { 'class': 'mark', href: root + 'index.html', 'aria-label': 'Torna al menu', title: 'Menu' }, 'BR'));
    var who = el('div', { 'class': 'who' }); who.appendChild(el('b', null, app.titolo)); who.appendChild(el('span', null, app.autore + (mod ? ' · ' + mod.titolo : ' · metodo dei contorni immersi')));
    bar.appendChild(who);
    var nav = el('nav', { 'class': 'modnav', 'aria-label': 'Moduli' }), a = el('a', { href: root + 'index.html' }, 'Menu'); if (!cur) a.setAttribute('aria-current', 'page'); nav.appendChild(a);
    app.moduli.forEach(function (m) { var l = el('a', { href: root + m.percorso, title: m.titolo }, m.breve); if (m.id === cur) l.setAttribute('aria-current', 'page'); nav.appendChild(l); });
    var th = el('button', { type: 'button', 'aria-label': 'Cambia tema chiaro o scuro' }, isDark() ? 'Chiaro' : 'Scuro');
    th.addEventListener('click', function () { var d = !isDark(); html.setAttribute('data-theme', d ? 'dark' : 'light'); set('ibm-tema', d ? 'dark' : 'light'); th.textContent = d ? 'Chiaro' : 'Scuro'; window.dispatchEvent(new Event('ibm-tema')); });
    nav.appendChild(th); bar.appendChild(nav);
    document.body.insertBefore(bar, document.body.firstChild);
  }
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
})();
