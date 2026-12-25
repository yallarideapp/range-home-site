// Accounts on the live site: the same calls as shopper-demo.js, answered by the site's own server.
(function () {
  'use strict';
  function ask(method, name, body) {
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 15000);
    var o = { method: method, credentials: 'same-origin', cache: 'no-store', signal: stop.signal };
    if (body) { o.headers = { 'Content-Type': 'application/json' }; o.body = JSON.stringify(body); }
    return fetch('/api/customer/' + name, o).then(function (r) { return r.json().then(function (d) { return Object.assign({}, d, { ok: r.ok && d.ok === true, status: r.status }); }); })
      .catch(function () { return { ok: false, status: 0, error: 'network' }; }).then(function (a) { clearTimeout(timer); return a; });
  }
  window.ShopperApi = {
    demo: false,
    session: function () { return ask('GET', 'session'); },
    register: function (d) { return ask('POST', 'register', d); },
    login: function (d) { return ask('POST', 'login', d); },
    logout: function () { return ask('POST', 'logout', {}); },
    profile: function (d) { return ask('PATCH', 'profile', d); },
    password: function (d) { return ask('POST', 'password', d); },
    orders: function (before) { return ask('GET', 'orders' + (before ? '?before=' + encodeURIComponent(before) : '')); },
    forgot: function (d) { return ask('POST', 'forgot', d); },
    reset: function (d) { return ask('POST', 'reset', d); }
  };
})();
