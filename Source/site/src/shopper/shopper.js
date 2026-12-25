// The customer's account: create, sign in, my orders, my details, password, forgotten password.
// One plain script, the same in the live copy and in the demo; only the calls behind it change
// (shopper-live.js or shopper-demo.js). It draws inside the element the page gives it.
//   var shopper = Shopper({ api, flag, lang, mobile, links, status, date, cls, changed });
//   shopper.start()            who is signed in, asked once when the page opens
//   shopper.mount(el, token)   the account page, or the new-password page when a token came by email
//   shopper.who()              { name, email, mobile } or null
//   shopper.label()            the words of the link in the header
//   shopper.guestLine()        the line above the order form
(function () {
  'use strict';
  var R = globalThis.ShopperRules;
  // [Arabic, English]
  var W = {
    title: ['حسابي', 'My account'], signIn: ['تسجيل الدخول', 'Sign in'], create: ['حساب جديد', 'Create account'],
    off: ['الحسابات غير متاحة في هذا المتصفح', 'Accounts are not available in this browser'],
    offS: ['يحتاج الحساب إلى متصفح حديث يسمح بالتخزين. باقي الموقع يعمل كالمعتاد.', 'An account needs a recent browser that allows storage. The rest of the site works as usual.'],
    demo: ['نسخة عرض: الحساب يبقى على هذا المتصفح ولا يصل إلى أي خادم.', 'Demo: the account stays in this browser and reaches no server.'],
    sample: ['جرّب بحساب جاهز', 'Try a ready-made account'],
    demoLink: ['في الموقع الحي يصل هذا الرابط إلى البريد. افتحه من هنا:', 'On the live site this link arrives by email. Open it here:'], demoOpen: ['رابط كلمة السر الجديدة', 'New password link'],
    name: ['الاسم الكامل', 'Full name'], email: ['البريد الإلكتروني', 'Email'], mobile: ['رقم الموبايل (اختياري)', 'Mobile number (optional)'],
    password: ['كلمة السر', 'Password'], hint: ['8 أحرف على الأقل، منها حرف واحد على الأقل', 'At least 8 characters, including a letter'], repeat: ['أعد كلمة السر', 'Repeat the password'],
    agree: ['أوافق على', 'I agree to the'], terms: ['الشروط والأحكام', 'Terms'], and: ['و', 'and the'], privacy: ['سياسة الخصوصية', 'Privacy Policy'],
    forgot: ['نسيت كلمة السر؟', 'Forgot your password?'], forgotT: ['استعادة كلمة السر', 'Reset your password'], forgotS: ['اكتب بريدك، ونرسل إليه رابطاً يعمل 30 دقيقة.', 'Enter your email and we send a link that works for 30 minutes.'],
    send: ['أرسل الرابط', 'Send the link'], sent: ['إذا كان لهذا البريد حساب، فسيصله رابط خلال دقائق.', 'If this email has an account, a link arrives within minutes.'],
    resetT: ['كلمة سر جديدة', 'New password'], resetSave: ['احفظ كلمة السر', 'Save the password'], resetDone: ['تغيّرت كلمة السر.', 'Your password was changed.'],
    details: ['بياناتي', 'My details'], save: ['احفظ', 'Save'], saved: ['حُفظت بياناتك.', 'Your details were saved.'], change: ['تغيير كلمة السر', 'Change password'], current: ['كلمة السر الحالية', 'Current password'], fresh: ['كلمة السر الجديدة', 'New password'],
    orders: ['طلباتي', 'My orders'], none: ['لا طلبات في حسابك بعد.', 'No orders in your account yet.'], older: ['طلبات أقدم', 'Older orders'], out: ['تسجيل الخروج', 'Sign out'], wait: ['لحظة…', 'One moment…'],
    guest: ['سجّل الدخول لحفظ الطلب في حسابك، أو أكمل كضيف.', 'Sign in to keep this order in your account, or continue as a guest.'], as: ['يُحفظ هذا الطلب في حسابك:', 'This order is kept in your account:'],
    eName: ['اكتب الاسم الكامل.', 'Enter your full name.'], eMobile: ['اكتب رقم موبايل صحيحاً، مثل 0790000000.', 'Enter a valid mobile number, such as 0790000000.'], eEmail: ['اكتب بريداً إلكترونياً صحيحاً.', 'Enter a valid email address.'],
    eAgree: ['وافق على الشروط وسياسة الخصوصية للمتابعة.', 'Agree to the terms and the privacy policy to continue.'], eShort: ['كلمة السر قصيرة: 8 أحرف على الأقل.', 'The password is too short: at least 8 characters.'], eLong: ['كلمة السر طويلة جداً.', 'The password is too long.'],
    eLetter: ['أضف حرفاً واحداً على الأقل إلى كلمة السر.', 'Add at least one letter to the password.'], eCommon: ['كلمة السر هذه شائعة ويسهل تخمينها. اختر غيرها.', 'This password is common and easy to guess. Choose another.'], eRepeat: ['كلمتا السر غير متطابقتين.', 'The passwords do not match.'],
    eBad: ['البريد أو كلمة السر غير صحيحة.', 'Wrong email or password.'], eCurrent: ['كلمة السر الحالية غير صحيحة.', 'The current password is wrong.'], eUsed: ['لهذا البريد حساب. سجّل الدخول.', 'This email already has an account. Sign in.'],
    eReset: ['انتهت صلاحية الرابط أو استُخدم من قبل. اطلب رابطاً جديداً.', 'This link has expired or was already used. Ask for a new one.'], eRate: ['محاولات كثيرة. حاول بعد قليل.', 'Too many tries. Try again in a while.'], eOut: ['انتهت الجلسة. سجّل الدخول من جديد.', 'Your session has ended. Sign in again.'],
    eNet: ['تعذّر الاتصال. تأكّد من الإنترنت وحاول مرة أخرى.', 'Could not connect. Check the internet and try again.'], eRoom: ['مساحة التخزين في هذا المتصفح ممتلئة.', 'This browser’s storage is full.']
  };
  var WRONG = { 'bad-credentials': 'eBad', 'wrong-password': 'eCurrent', 'email-in-use': 'eUsed', 'reset-expired': 'eReset', locked: 'eRate', rate: 'eRate', 'bad-email': 'eEmail', name: 'eName', mobile: 'eMobile', consent: 'eAgree', 'password-short': 'eShort', 'password-long': 'eLong', 'password-letter': 'eLetter', 'password-common': 'eCommon', 'signed-out': 'eOut', 'no-room': 'eRoom' };
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  window.Shopper = function (o) {
    var api = o.api && (!o.api.works || o.api.works()) ? o.api : null, cls = Object.assign({ title: '', button: 'sa-btn', ghost: 'sa-btn sa-ghost', card: 'sa-card' }, o.cls);
    var who = null, resetOn = false, asked = false, asking = null, loading = false, host = null, token = '', mode = 'in', bad = '', good = '', busy = false, keep = {}, orders = null, older = null, demoLink = '', done = false;
    function L() { return o.lang() === 'en' ? 1 : 0; }
    function t(k) { return W[k][L()]; }
    function flag(on) { try { if (on === undefined) return localStorage.getItem(o.flag) === '1'; if (on) localStorage.setItem(o.flag, '1'); else localStorage.removeItem(o.flag); } catch (e) { /* the header then says "Sign in" until the account page opens */ } return false; }
    function set(customer) { var before = JSON.stringify(who); who = customer || null; flag(!!who); if (JSON.stringify(who) !== before && o.changed) o.changed(who); }

    function input(name, words, type, extra, hint) { return '<div class="sa-f"><label for="sa-' + name + '">' + t(words) + '</label><input id="sa-' + name + '" name="' + name + '" type="' + type + '" value="' + esc(type === 'password' ? '' : keep[name]) + '" ' + extra + (hint ? ' aria-describedby="sa-' + name + '-h"' : '') + '>' + (hint ? '<small id="sa-' + name + '-h">' + t(hint) + '</small>' : '') + '</div>'; }
    function secret(name, words, fill, hint) { return input(name, words, 'password', 'dir="ltr" autocomplete="' + fill + '" maxlength="200"', hint); }
    function email() { return input('email', 'email', 'email', 'dir="ltr" autocomplete="email" autocapitalize="none" maxlength="254"'); }
    function mobile() { return input('mobile', 'mobile', 'tel', 'dir="ltr" inputmode="tel" autocomplete="tel" maxlength="20"'); }
    function submit(words) { return '<button class="' + cls.button + '" type="submit"' + (busy ? ' disabled' : '') + '>' + t(busy ? 'wait' : words) + '</button>'; }
    function link(act, words) { return '<button class="sa-link" type="button" data-sa="' + act + '">' + t(words) + '</button>'; }
    function says() { return (bad ? '<p class="sa-bad" role="alert">' + t(bad) + '</p>' : '') + (good ? '<p class="sa-good" role="status">' + t(good) + '</p>' : ''); }
    function page(title, body, wide) { return '<div class="sa' + (wide ? '' : ' sa-slim') + '"><h1 tabindex="-1" class="' + cls.title + '">' + t(title) + '</h1>' + body + '</div>'; }

    function outside() {
      if (mode === 'forgot') return page('forgotT', says() + '<form class="sa-form" data-sa-form="forgot" novalidate><p>' + t('forgotS') + '</p>' + email() + submit('send') + '</form><p>' + link('in', 'signIn') + '</p>');
      if (mode === 'sent') return page('forgotT', '<p>' + t('sent') + '</p>' + (demoLink ? '<p class="sa-good">' + t('demoLink') + ' <a href="' + esc(o.links.reset(demoLink)) + '">' + t('demoOpen') + '</a></p>' : '') + '<p>' + link('in', 'signIn') + '</p>');
      function tab(id, words) { return '<button type="button" role="tab" aria-selected="' + (mode === id) + '" data-sa="' + id + '">' + t(words) + '</button>'; }
      return page('title', (api.demo ? '<p class="sa-good">' + t('demo') + '</p>' : '') + '<div class="sa-tabs" role="tablist">' + tab('in', 'signIn') + tab('up', 'create') + '</div>' + says()
        + (mode === 'in' ? '<form class="sa-form" data-sa-form="login" novalidate>' + email() + secret('password', 'password', 'current-password') + submit('signIn') + (resetOn ? '<p>' + link('forgot', 'forgot') + '</p>' : '') + '</form>'
          : '<form class="sa-form" data-sa-form="register" novalidate>' + input('name', 'name', 'text', 'autocomplete="name" maxlength="80"') + email() + mobile() + secret('password', 'password', 'new-password', 'hint') + secret('repeat', 'repeat', 'new-password')
            + '<label class="sa-tick"><input type="checkbox" name="consent"' + (keep.consent ? ' checked' : '') + '><span>' + t('agree') + ' <a href="' + esc(o.links.terms()) + '" target="_blank" rel="noopener">' + t('terms') + '</a> ' + t('and') + (L() ? ' ' : '') + '<a href="' + esc(o.links.privacy()) + '" target="_blank" rel="noopener">' + t('privacy') + '</a></span></label>' + submit('create') + '</form>')
        + (api.demo ? '<p><button class="' + cls.ghost + '" type="button" data-sa="sample">' + t('sample') + '</button></p>' : ''));
    }
    function inside() {
      var i = L(), list = orders === null ? '<p>' + t('wait') + '</p>' : !orders.length ? '<p>' + t('none') + '</p>' : orders.map(function (x) {
        var state = o.status[x.status] || [x.status, x.status], lines = (x.lines && x.lines[i]) || [];
        return '<details class="sa-order"><summary><b dir="ltr">' + esc(x.no) + '</b><span>' + esc(o.date(x.at)) + '</span><i>' + esc(state[i]) + '</i><strong>' + esc(x.sum[i]) + '</strong></summary><ul>' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul></details>';
      }).join('') + (older ? '<p><button class="' + cls.ghost + '" type="button" data-sa="older">' + t('older') + '</button></p>' : '');
      if (keep.name === undefined) keep = { name: who.name, mobile: who.mobile };
      var next = o.links.next && o.links.next(); // [address, Arabic, English]: back to the order that was waiting
      return page('title', says() + (next ? '<p><a class="' + cls.button + '" href="' + esc(next[0]) + '">' + esc(next[1 + i]) + '</a></p>' : '') + '<div class="sa-split"><section><h2>' + t('orders') + '</h2>' + list + '</section><aside class="' + cls.card + '"><h2>' + t('details') + '</h2><p class="sa-mail" dir="ltr">' + esc(who.email) + '</p><form class="sa-form" data-sa-form="profile" novalidate>' + input('name', 'name', 'text', 'autocomplete="name" maxlength="80"') + mobile() + submit('save') + '</form>'
        + '<details class="sa-more"' + (bad === 'eCurrent' ? ' open' : '') + '><summary>' + t('change') + '</summary><form class="sa-form" data-sa-form="password" novalidate>' + secret('current', 'current', 'current-password') + secret('fresh', 'fresh', 'new-password', 'hint') + submit('change') + '</form></details><p><button class="' + cls.ghost + '" type="button" data-sa="out">' + t('out') + '</button></p></aside></div>', true);
    }
    function view() {
      if (!api) return page('title', '<h2>' + t('off') + '</h2><p>' + t('offS') + '</p>');
      if (token) return done ? page('resetT', '<p class="sa-good" role="status">' + t('resetDone') + '</p><p><a class="' + cls.button + '" href="' + esc(o.links.account()) + '" data-sa="done">' + t('title') + '</a></p>') : page('resetT', says() + '<form class="sa-form" data-sa-form="reset" novalidate>' + secret('password', 'fresh', 'new-password', 'hint') + secret('repeat', 'repeat', 'new-password') + submit('resetSave') + '</form>' + (bad === 'eReset' ? '<p>' + link('again', 'forgot') + '</p>' : ''));
      if (!asked) return page('title', '<p>' + t('wait') + '</p>');
      return who ? inside() : outside();
    }
    function draw() { if (host && host.isConnected) host.innerHTML = view(); }
    function fail(k) { bad = k; good = ''; busy = false; draw(); var b = host && host.querySelector('.sa-bad'); if (b) b.scrollIntoView({ block: 'center' }); }
    function enter(customer) { keep = {}; bad = ''; busy = false; orders = null; older = null; asked = true; set(customer); if (orders === null) load(); }
    function leave() { keep = {}; orders = null; older = null; mode = 'in'; set(null); }
    function load(more) {
      var me = who; if (!me || loading) return; loading = true;
      api.orders(more ? older : '').then(function (a) {
        loading = false; if (!who || who.email !== me.email) { if (who) load(); return; }
        if (a.status === 401) { leave(); bad = 'eOut'; } else if (a.ok) { orders = more ? (orders || []).concat(a.orders) : a.orders; older = a.next || null; } else { orders = orders || []; bad = 'eNet'; }
        draw();
      });
    }
    // On the live site a visitor who never signed in here costs no request: the flag says whether to ask.
    function ask() {
      asking = asking || api.session().then(function (a) { asking = null; asked = true; if (a.ok) { resetOn = a.resetAvailable === true; set(a.customer); } else if (a.status !== 0) set(null); return who; });
      return asking;
    }

    function send(form) {
      var kind = form.getAttribute('data-sa-form'), d = {}, p, call;
      Array.prototype.forEach.call(form.elements, function (el) { if (el.name) d[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
      if (kind !== 'password' && kind !== 'reset') ['name', 'email', 'mobile', 'consent'].forEach(function (k) { if (d[k] !== undefined) keep[k] = d[k]; });
      if ((kind === 'login' || kind === 'register' || kind === 'forgot') && !R.emailOf(d.email)) return fail('eEmail');
      if (kind === 'register' || kind === 'profile') {
        d.name = d.name.trim().replace(/\s+/g, ' '); if (d.name.length < 2) return fail('eName');
        if (d.mobile.trim() && !o.mobile(d.mobile)) return fail('eMobile'); d.mobile = d.mobile.trim() ? o.mobile(d.mobile) : '';
      }
      if (kind === 'register' || kind === 'reset' || kind === 'password') {
        p = R.passwordProblem(kind === 'password' ? d.fresh : d.password); if (p) return fail({ short: 'eShort', long: 'eLong', letter: 'eLetter', common: 'eCommon' }[p]);
        if (kind !== 'password' && d.password !== d.repeat) return fail('eRepeat');
      }
      if (kind === 'register' && !d.consent) return fail('eAgree');
      busy = true; bad = ''; good = ''; Array.prototype.forEach.call(form.querySelectorAll('button[type=submit]'), function (b) { b.disabled = true; b.textContent = t('wait'); });
      call = kind === 'login' ? api.login({ email: d.email, password: d.password }) : kind === 'register' ? api.register({ name: d.name, email: d.email, mobile: d.mobile, password: d.password, consent: true }) : kind === 'forgot' ? api.forgot({ email: d.email, lang: L() ? 'en' : 'ar' })
        : kind === 'reset' ? api.reset({ token: token, password: d.password }) : kind === 'profile' ? api.profile({ name: d.name, mobile: d.mobile }) : api.password({ current: d.current, password: d.fresh });
      call.catch(function () { return { ok: false, status: 0 }; }).then(function (a) {
        if (!a.ok) { if (a.status === 401) leave(); return fail(WRONG[a.error] || 'eNet'); }
        busy = false;
        if (kind === 'login' || kind === 'register') enter(a.customer);
        if (kind === 'forgot') { mode = 'sent'; demoLink = a.token || ''; }
        if (kind === 'reset') { done = true; enter(a.customer); }
        if (kind === 'profile') { keep = {}; set(a.customer); good = 'saved'; }
        if (kind === 'password') { keep = {}; set(a.customer); good = 'resetDone'; }
        draw(); var h = host && host.querySelector('h1'); if (h && kind !== 'profile') { h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'nearest' }); }
      });
    }
    function press(e) {
      var el = e.target.closest('[data-sa]'), act;
      if (!el || !api) return; act = el.getAttribute('data-sa'); bad = ''; good = '';
      if (act === 'in' || act === 'up' || act === 'forgot') { mode = act; draw(); }
      if (act === 'again') { token = ''; mode = 'forgot'; asked = true; resetOn = true; draw(); }
      if (act === 'done' && o.go) { token = ''; done = false; e.preventDefault(); o.go(); }
      if (act === 'sample') { el.disabled = true; api.sample().then(function (r) { if (r.ok) { enter(r.customer); draw(); } else fail('eRoom'); }); }
      if (act === 'older') { el.disabled = true; load(true); }
      if (act === 'out') { el.disabled = true; api.logout().then(function (r) { if (r.ok || r.status === 401) { leave(); draw(); } else fail('eNet'); }); }
    }
    function mount(el, given) {
      var again = host === el; host = el;
      if (!again) { el.addEventListener('submit', function (e) { var f = e.target.closest('[data-sa-form]'); if (f) { e.preventDefault(); if (!busy) send(f); } }); el.addEventListener('click', press); el.addEventListener('input', function (e) { var n = e.target.name; if (['name', 'email', 'mobile'].indexOf(n) > -1) keep[n] = e.target.value; if (n === 'consent') keep.consent = e.target.checked; }); }
      token = /^[a-f0-9]{64}$/.test(given || '') ? given : ''; done = done && !!token;
      if (api && !token) { if (!asked) ask().then(function () { if (who && orders === null) load(); draw(); }); else if (who && orders === null) load(); }
      draw();
    }
    return {
      start: function () { if (api && (api.demo || flag())) ask(); return this; },
      mount: mount, draw: draw, who: function () { return who; }, api: api,
      leavePage: function () { bad = ''; good = ''; mode = 'in'; keep = {}; demoLink = ''; token = ''; done = false; orders = null; older = null; host = null; },
      label: function () { return who ? t('title') : t('signIn'); }, title: function () { return t('title'); },
      guestLine: function () { return !api ? '' : who ? '<p class="sa-line">' + t('as') + ' <b dir="auto">' + esc(who.name) + '</b></p>' : '<p class="sa-line"><a href="' + esc(o.links.account()) + '">' + t('guest') + '</a></p>'; }
    };
  };
})();
