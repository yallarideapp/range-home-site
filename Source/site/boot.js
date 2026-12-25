// Runs before the page is drawn. The two doors open every time the site is opened or refreshed;
// coming back to it with the browser's back button goes straight to the shop.
try { if (performance.getEntriesByType('navigation')[0].type === 'back_forward') document.documentElement.classList.add('splash-seen'); } catch (e) { /* an old browser: the doors show */ }
// The look the shop chose in the admin, remembered from the last visit, so the page does not
// start in the shipped colours. app.js checks it against the published content each time.
try {
  var look = JSON.parse(localStorage.getItem('rangehome:look'));
  if (look) {
    for (var name in look.vars) if (/^--[a-z-]+$/.test(name)) document.documentElement.style.setProperty(name, String(look.vars[name]));
    if (look.doors === false) document.documentElement.classList.add('splash-seen');
  }
} catch (e) { /* the shipped look shows until app.js has read the content */ }
