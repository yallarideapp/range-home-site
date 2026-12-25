// The owner's list of customers who made an account: name, email, mobile, date, how many orders, and removing
// one who asks. One plain script for every copy of the panel.
//   ShopperAdmin.mount(el, { api, lang, date, cls, signedOut })
//   api.list(q, before) and api.remove(id): ShopperAdmin.live on the live site, a ShopperDemo in the demo.
(function () {
  'use strict';
  var W = {
    title: ['الزبائن', 'Customers'], about: ['الزبائن الذين أنشؤوا حساباً. الضيوف لا يظهرون هنا، وبياناتهم داخل طلباتهم.', 'People who made an account. Guests are not listed; their details are in their orders.'],
    demo: ['نسخة عرض: هذه حسابات هذا المتصفح فقط.', 'Demo: these are this browser’s accounts only.'],
    find: ['الاسم أو البريد أو الموبايل', 'Name, email or mobile'], label: ['ابحث في الزبائن', 'Search the customers'], none: ['لا حسابات بعد.', 'No accounts yet.'], miss: ['لا نتائج.', 'No customers match.'], wait: ['لحظة…', 'Loading…'],
    fail: ['تعذّر تحميل القائمة. تأكّد من الاتصال.', 'The list could not be loaded. Check the connection.'], orders: ['الطلبات:', 'Orders:'], older: ['حسابات أقدم', 'Older accounts'], del: ['احذف الحساب', 'Delete the account'],
    sure: ['حذف الحساب نهائياً؟ تبقى طلباته في قسم الطلبات بلا حساب.', 'Delete this account for good? Their orders stay in the orders list, without an account.'], yes: ['نعم، احذف', 'Yes, delete'], no: ['إلغاء', 'Cancel'], gone: ['حُذف الحساب.', 'The account was deleted.']
  };
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ask(method, url, body) {
    var o = { method: method, credentials: 'same-origin', cache: 'no-store' }; if (body) { o.headers = { 'Content-Type': 'application/json' }; o.body = JSON.stringify(body); }
    return fetch('/api/admin/' + url, o).then(function (r) { return r.json().then(function (d) { return Object.assign({}, d, { ok: r.ok && d.ok === true, status: r.status }); }); }).catch(function () { return { ok: false, status: 0 }; });
  }
  var live = { demo: false, list: function (q, before) { return ask('GET', 'customers?q=' + encodeURIComponent(q || '') + '&before=' + encodeURIComponent(before || '')); }, remove: function (id) { return ask('DELETE', 'customer', { id: id }); } };
  function mount(host, o) {
    var cls = Object.assign({ button: 'sa-btn', ghost: 'sa-btn sa-ghost', title: '' }, o.cls), q = '', people = [], next = null, state = 'wait', sure = '', note = '', turn = 0, timer;
    function t(k) { return W[k][o.lang() === 'en' ? 1 : 0]; }
    function wa(m) { return /^07\d{8}$/.test(m) ? 'https://wa.me/962' + m.slice(1) : /^\+?\d{9,15}$/.test(m) ? 'https://wa.me/' + m.replace('+', '') : ''; }
    function row(c) {
      var link = c.mobile && wa(c.mobile);
      return '<li><b dir="auto">' + esc(c.name) + '</b><span dir="ltr">' + esc(c.email) + '</span>' + (link ? '<a dir="ltr" target="_blank" rel="noopener" href="' + link + '">' + esc(c.mobile) + '</a>' : '<span dir="ltr">' + esc(c.mobile) + '</span>') + '<span>' + esc(o.date(c.at)) + '</span><i>' + t('orders') + ' <bdi>' + Number(c.orders || 0) + '</bdi></i>'
        + (sure === c.id ? '<div class="sa-sure" role="alert"><p>' + t('sure') + '</p><button class="' + cls.button + '" type="button" data-sp="yes" data-id="' + esc(c.id) + '">' + t('yes') + '</button> <button class="' + cls.ghost + '" type="button" data-sp="no">' + t('no') + '</button></div>' : '<button class="sa-link" type="button" data-sp="ask" data-id="' + esc(c.id) + '" aria-label="' + esc(t('del') + ': ' + c.name) + '">' + t('del') + '</button>') + '</li>';
    }
    function results() { return (note ? '<p class="sa-good" role="status">' + t(note) + '</p>' : '') + (state === 'fail' ? '<p class="sa-bad" role="alert">' + t('fail') + '</p>' : '') + (people.length ? '<ul class="sa-people">' + people.map(row).join('') + '</ul>' : state === 'fail' ? '' : '<p class="sa-none">' + t(state === 'wait' ? 'wait' : q.trim() ? 'miss' : 'none') + '</p>') + (next ? '<p><button class="' + cls.ghost + '" type="button" data-sp="more">' + t('older') + '</button></p>' : ''); }
    function draw() { var box = host.querySelector('.sa-found'); if (box) box.innerHTML = results(); }
    function load(more) {
      var mine = turn += 1; if (!more) state = people.length ? state : 'wait';
      return o.api.list(q, more ? next : '').then(function (a) {
        if (mine !== turn) return; if (a.status === 401 && o.signedOut) { o.signedOut(); return; }
        if (a.ok) { people = more ? people.concat(a.customers) : a.customers; next = a.next || null; state = 'ok'; } else state = 'fail'; draw();
      });
    }
    host.innerHTML = '<div class="sa sa-admin"><h1 tabindex="-1" class="' + cls.title + '">' + t('title') + '</h1><p>' + t('about') + '</p>' + (o.api.demo ? '<p class="sa-good">' + t('demo') + '</p>' : '') + '<div class="sa-f"><input type="search" name="people" maxlength="60" autocomplete="off" placeholder="' + esc(t('find')) + '" aria-label="' + esc(t('label')) + '"></div><div class="sa-found">' + results() + '</div></div>';
    host.querySelector('[name=people]').addEventListener('input', function (e) { q = e.target.value; note = ''; sure = ''; clearTimeout(timer); timer = setTimeout(function () { load(); }, o.api.demo ? 0 : 300); });
    host.querySelector('.sa-found').addEventListener('click', function (e) {
      var b = e.target.closest('[data-sp]'); if (!b) return; var act = b.getAttribute('data-sp'), id = b.getAttribute('data-id'); note = '';
      if (act === 'ask') { sure = id; draw(); var y = host.querySelector('[data-sp=no]'); if (y) y.focus(); }
      if (act === 'no') { sure = ''; draw(); }
      if (act === 'more') { b.disabled = true; load(true); }
      if (act === 'yes') { b.disabled = true; o.api.remove(id).then(function (a) { if (a.status === 401 && o.signedOut) { o.signedOut(); return; } sure = ''; if (a.ok || a.status === 404) { people = people.filter(function (c) { return c.id !== id; }); note = 'gone'; } else state = 'fail'; draw(); }); }
    });
    load();
  }
  // A panel that draws itself again keeps the list and what was typed in the search. forget() on leaving the section.
  var kept = null, words = '';
  function place(host, o) {
    if (!host) return; if (!kept || words !== o.lang()) { words = o.lang(); kept = document.createElement('div'); mount(kept, o); }
    host.textContent = ''; host.appendChild(kept);
  }
  function forget() { kept = null; }
  window.ShopperAdmin = { mount: mount, place: place, forget: forget, live: live, title: function (lang) { return W.title[lang === 'en' ? 1 : 0]; } };
})();
