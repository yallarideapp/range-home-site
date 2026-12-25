// Accounts in the copies that have no server: kept in this browser only, with the same answers as the live site.
// ShopperDemo(key, readOrders, mine) -> the calls, plus id(), list(q) and remove(id) for the demo panel.
//   readOrders() gives this browser's orders; an order placed while signed in carries `customer: id()`
//   (or `shopper: id()` where an order already has a `customer` of its own).
//   mine(order) gives { sum: [ar, en], lines: [[…ar], […en]] } for the shopper's own list.
(function () {
  'use strict';
  var R = globalThis.ShopperRules;
  window.ShopperDemo = function (key, readOrders, mine) {
    function read() { try { var v = JSON.parse(localStorage.getItem(key) || '{}'); return v && typeof v === 'object' ? { people: (Array.isArray(v.people) ? v.people : []).filter(function (c) { return c && c.id && c.email; }), session: String(v.session || ''), reset: v.reset || null } : { people: [], session: '', reset: null }; } catch (e) { return { people: [], session: '', reset: null }; } }
    function save(v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }
    function hex(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
    function code(n) { return hex(crypto.getRandomValues(new Uint8Array(n))); }
    // Even here a password is kept only as a salted hash.
    function hashed(password, salt) {
      var s = salt || code(16), text = new TextEncoder();
      return crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits'])
        .then(function (k) { return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(s), iterations: R.ROUNDS }, k, 256); })
        .then(function (b) { return { salt: s, hash: hex(b) }; });
    }
    function right(c, password) { return hashed(String(password || ''), c.salt).then(function (h) { return h.hash === c.hash; }); }
    function open(c) { return { email: c.email, name: c.name, mobile: c.mobile }; }
    function no(error, status) { return { ok: false, status: status || 400, error: error }; }
    function me(v) { return v.people.find(function (c) { return c.id === v.session; }) || null; }
    function keep(c, enter) {
      var v = read(); v.people = v.people.filter(function (x) { return x.id !== c.id; }).concat([c]).slice(-100); if (enter) v.session = c.id;
      return save(v) ? { ok: true, status: 200, customer: open(c) } : no('no-room', 507);
    }
    function owner(o) { return typeof o.shopper === 'string' ? o.shopper : o.customer; }
    function orders() { var all; try { all = readOrders(); } catch (e) { all = []; } return (Array.isArray(all) ? all : []).filter(Boolean); }
    var api = {
      demo: true,
      works: function () { try { localStorage.setItem(key + ':try', '1'); localStorage.removeItem(key + ':try'); return !!(crypto && crypto.subtle); } catch (e) { return false; } },
      id: function () { var c = me(read()); return c ? c.id : ''; },
      session: function () { var c = me(read()); return Promise.resolve({ ok: true, status: 200, customer: c ? open(c) : null, resetAvailable: true }); },
      register: function (d) {
        var mail = R.emailOf(d.email); if (read().people.some(function (c) { return c.email === mail; })) return Promise.resolve(no('email-in-use', 409));
        return hashed(d.password).then(function (h) { return keep({ id: code(16), email: mail, name: d.name, mobile: d.mobile, at: new Date().toISOString(), salt: h.salt, hash: h.hash }, true); });
      },
      login: function (d) {
        var c = read().people.find(function (x) { return x.email === R.emailOf(d.email); }); if (!c) return Promise.resolve(no('bad-credentials', 403));
        return right(c, d.password).then(function (ok) { return ok ? keep(c, true) : no('bad-credentials', 403); });
      },
      logout: function () { var v = read(); v.session = ''; save(v); return Promise.resolve({ ok: true, status: 200 }); },
      profile: function (d) { var c = me(read()); return Promise.resolve(c ? keep(Object.assign({}, c, { name: d.name, mobile: d.mobile })) : no('signed-out', 401)); },
      password: function (d) {
        var c = me(read()); if (!c) return Promise.resolve(no('signed-out', 401));
        return right(c, d.current).then(function (ok) { return ok ? hashed(d.password).then(function (h) { return keep(Object.assign({}, c, h)); }) : no('wrong-password', 403); });
      },
      orders: function () {
        var c = me(read()); if (!c) return Promise.resolve(no('signed-out', 401));
        return Promise.resolve({ ok: true, status: 200, next: null, orders: orders().filter(function (o) { return owner(o) === c.id; }).map(function (o) { return Object.assign({ no: o.no, at: o.at, status: o.status || 'new' }, mine(o)); }) });
      },
      // No email leaves this copy: the page shows the link that the live site would send.
      forgot: function (d) {
        var v = read(), c = v.people.find(function (x) { return x.email === R.emailOf(d.email); }), t = code(32);
        if (c) { v.reset = { id: c.id, token: t, until: Date.now() + 1800000 }; save(v); }
        return Promise.resolve({ ok: true, status: 200, token: c ? t : '' });
      },
      reset: function (d) {
        var v = read(), r = v.reset, c = r && r.token === d.token && r.until > Date.now() ? v.people.find(function (x) { return x.id === r.id; }) : null;
        if (!c) return Promise.resolve(no('reset-expired'));
        return hashed(d.password).then(function (h) { v.reset = null; save(v); return keep(Object.assign({}, c, h), true); });
      },
      sample: function () { return api.register({ name: 'زبون تجريبي', email: 'sample-' + code(3) + '@example.com', mobile: '0790000000', password: 'a' + code(16) }); },
      list: function (q) {
        var made = orders(), w = String(q || '').replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).trim().toLowerCase();
        return Promise.resolve({ ok: true, status: 200, next: null, customers: read().people.filter(function (c) { return !w || (c.name + ' ' + c.email + ' ' + c.mobile).toLowerCase().indexOf(w) > -1; }).reverse().map(function (c) { return { id: c.id, name: c.name, email: c.email, mobile: c.mobile, at: c.at, orders: made.filter(function (o) { return owner(o) === c.id; }).length }; }) });
      },
      remove: function (id) { var v = read(); v.people = v.people.filter(function (c) { return c.id !== id; }); if (v.session === id) v.session = ''; return Promise.resolve(save(v) ? { ok: true, status: 200 } : no('no-room', 507)); }
    };
    return api;
  };
})();
