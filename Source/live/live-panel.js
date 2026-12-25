// The live side of the admin panel: signing in, the calls to /api/admin, and the "Alerts & email" section
// (the panel as an app with order alerts, Telegram, and email through Resend).
// One plain script with no build step: window.LivePanel. The panel itself stays as it is and asks it for data.
//   LivePanel.start(el, { lang, name, logo, open, fresh })  shows the sign-in card in el; resolves once signed in
//   LivePanel.alerts(el, { lang, logo, about, sample })     draws the section inside el and looks after it
//   LivePanel.open(options)  the same card over the whole page, then the published content; save(content), keepPhoto(data)
//   LivePanel.book({ changed })  the order list kept in step with the server
//   LivePanel.content(), publish(content, version), photo(blob), orders({ status, before, q }), changeOrder(no, change),
//   deleteOrder(no), passwordCard(el), leave(), count(n), lost(answer), failure(answer)
(() => {
  const LIVE = window.LIVE_SITE === true;
  const AR = {
    "A password was already made. Sign in with it.": "أُنشئت كلمة سر من قبل. سجّل الدخول بها.",
    "Added": "أُضيف في",
    "Alerts & email": "التنبيهات والبريد",
    "Alerts are on. Send a test to be sure.": "فُعّلت التنبيهات. أرسل تجربة للتأكد.",
    "Alerts from this site are blocked on this device. Allow them in its settings.": "تنبيهات هذا الموقع محظورة على هذا الجهاز. اسمح بها من إعداداته.",
    "Alerts from this site are blocked on this device. Allow them in the browser’s or the phone’s settings, then open this page again.": "تنبيهات هذا الموقع محظورة على هذا الجهاز. اسمح بها من إعدادات المتصفح أو الهاتف، ثم افتح هذه الصفحة من جديد.",
    "An iPhone or iPad allows alerts only from the app on its Home Screen. Do the first step, then turn them on from inside the app.": "لا يسمح iPhone وiPad بالتنبيهات إلا من التطبيق الموجود على الشاشة الرئيسية. نفّذ الخطوة الأولى، ثم فعّلها من داخل التطبيق.",
    "Another program reads this bot. Type the chat number yourself.": "برنامج آخر يقرأ هذا البوت. اكتب رقم المحادثة بنفسك.",
    "Bot token": "رمز البوت",
    "Cancel": "إلغاء",
    "Change the password": "غيّر كلمة السر",
    "Changing it signs every other device out.": "تغييرها يخرج كل الأجهزة الأخرى.",
    "Chat number": "رقم المحادثة",
    "Choose \"Add to Home Screen\", then Add.": "اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة».",
    "Close": "إغلاق",
    "Connected to the bot": "متصل بالبوت",
    "Current password": "كلمة السر الحالية",
    "Devices that receive alerts": "الأجهزة التي تستقبل التنبيهات",
    "Disconnect": "افصل الربط",
    "Disconnect the alerts?": "فصل التنبيهات؟",
    "Disconnect the email?": "فصل البريد؟",
    "Each new order alerts the phones and computers listed here, also while the panel is closed. The alert shows its number and what was ordered. The customer’s details stay in the panel.": "كل طلب جديد ينبّه الهواتف والحواسيب المضافة هنا، حتى واللوحة مغلقة. يظهر في التنبيه رقم الطلب وما طُلب فيه، وتبقى بيانات الزبون داخل اللوحة.",
    "Each new order sends a message with its number and what was ordered. The customer’s name, number and address stay here in the panel.": "كل طلب جديد يرسل رسالة فيها رقمه وما طُلب فيه. اسم الزبون ورقمه وعنوانه تبقى هنا في اللوحة.",
    "Email me each new order, with the customer’s details": "أرسل لي كل طلب جديد مع بيانات الزبون",
    "Let customers reset a forgotten password by email": "دع الزبائن يستعيدون كلمة السر المنسية بالبريد",
    "Needs a sender on the store’s own domain.": "يحتاج إلى مرسل على دومين المتجر نفسه.",
    "Email through Resend": "البريد الإلكتروني عبر Resend",
    "Email works now from the Cloudflare settings. Saving here takes its place.": "يعمل البريد الآن من إعدادات Cloudflare. الحفظ من هنا يحلّ محلها.",
    "Find my chat": "ابحث عن محادثتي",
    "Five devices already receive alerts. Remove one first.": "خمسة أجهزة تستقبل التنبيهات. احذف واحداً أولاً.",
    "Hear about each new order on your phone or by email. The Orders page always has the full list.": "اعرف بكل طلب جديد على هاتفك أو بالبريد. القائمة الكاملة دائماً في صفحة الطلبات.",
    "How an alert looks": "شكل التنبيه",
    "In Chrome or Edge, open the browser’s menu and choose to install the app or add it to the Home screen. In Safari on a Mac: File, then Add to Dock.": "في Chrome أو Edge افتح قائمة المتصفح واختر تثبيت التطبيق أو إضافته إلى الشاشة الرئيسية. وفي Safari على Mac: ملف، ثم إضافة إلى Dock.",
    "In Telegram open @BotFather, send /newbot, choose a name, and copy the token it gives you.": "في تلغرام افتح ‎@BotFather‎ وأرسل ‎/newbot‎ واختر اسمًا، ثم انسخ الرمز الذي يعطيك إياه.",
    "Install the app": "ثبّت التطبيق",
    "It gets its own icon and opens without the browser’s bars.": "تصبح لها أيقونة خاصة وتفتح دون أشرطة المتصفح.",
    "It is connected on the live site, from this same place.": "يُربط على الموقع الحي من هذا المكان نفسه.",
    "Keep me signed in on this device for 30 days": "أبقني مسجّلًا على هذا الجهاز 30 يومًا",
    "Last alert accepted": "وصل آخر تنبيه إلى خدمة الإشعارات",
    "Last message sent:": "آخر رسالة أُرسلت:",
    "Make the admin password": "أنشئ كلمة سر اللوحة",
    "Make the password": "أنشئ كلمة السر",
    "Never send the token to anyone.": "لا ترسل الرمز لأي أحد.",
    "New orders go to it.": "تصل إليه الطلبات الجديدة.",
    "New password": "كلمة السر الجديدة",
    "No connection to the site. Check the internet and try again.": "لا يوجد اتصال بالموقع. تأكد من الإنترنت وحاول مرة أخرى.",
    "No messages yet. Open the bot, press Start, send it any word, then search again.": "لا رسائل بعد. افتح البوت واضغط Start وأرسل له أي كلمة، ثم ابحث من جديد.",
    "Not ready yet": "غير جاهزة بعد",
    "Off": "متوقف",
    "On": "يعمل",
    "One moment…": "لحظة…",
    "Open a free account at resend.com with the store’s email.": "افتح حسابًا مجانيًا في resend.com ببريد المتجر.",
    "Open the new icon, sign in there, come back to this section and turn the alerts on.": "افتح الأيقونة الجديدة وسجّل الدخول منها، ثم عد إلى هذا القسم وفعّل التنبيهات.",
    "Open the panel from the site’s https address, then save.": "افتح اللوحة من عنوان الموقع الذي يبدأ بـ https ثم احفظ.",
    "Open this page in Safari and press the Share button.": "افتح هذه الصفحة في Safari واضغط زر المشاركة.",
    "Open your new bot and press Start.": "افتح البوت الجديد واضغط Start.",
    "Orders keep arriving in the panel. The token is erased from the site.": "تبقى الطلبات تصل إلى اللوحة. يُمحى الرمز من الموقع.",
    "Password": "كلمة السر",
    "Paste the token here, press \"Find my chat\", choose it, then Save.": "الصق الرمز هنا، واضغط «ابحث عن محادثتي»، واخترها، ثم احفظ.",
    "Put the panel on this device": "ضع اللوحة على هذا الجهاز",
    "Remove": "إزالة",
    "Resend did not answer in time.": "لم تستجب خدمة Resend في الوقت المناسب.",
    "Resend did not answer. Try again in a minute.": "لم يردّ Resend. حاول بعد دقيقة.",
    "Resend key": "مفتاح Resend",
    "Resend refused the key.": "رفضت خدمة Resend المفتاح.",
    "Resend refused the sender’s address.": "عنوان المرسل غير مقبول.",
    "Save": "حفظ",
    "Save the email": "احفظ البريد",
    "Saved. Leave empty to keep it.": "محفوظ. اتركه فارغًا ليبقى.",
    "Send a test": "أرسل تجربة",
    "Send a test message": "إرسال رسالة تجربة",
    "Send an alert for every new order": "إرسال تنبيه لكل طلب جديد",
    "Sender": "المرسل",
    "Sends you an email for each new order with everything in it: what was ordered, the customer’s name, number, address and notes. It also sends customers the link for a forgotten password.": "يرسل لك رسالة عند كل طلب جديد فيها كل شيء: ما طُلب، واسم الزبون ورقمه وعنوانه وملاحظاته. ويرسل للزبائن رابط كلمة السر المنسية.",
    "Setup code": "رمز الإعداد",
    "Sign in": "تسجيل الدخول",
    "Signing out on a device stops its alerts. If a phone is lost, remove it here and change the password.": "تسجيل الخروج من جهاز يوقف تنبيهاته. وإذا ضاع هاتف، فأزله من هنا وغيّر كلمة السر.",
    "Someone published from another window. Download a backup of your changes, reload the page, then make them again.": "نشر شخص آخر من نافذة ثانية. نزّل نسخة من تعديلاتك، ثم أعد تحميل الصفحة وكرّرها.",
    "Telegram": "تلغرام",
    "Telegram asks to wait a little. Try again in a minute.": "تلغرام يطلب الانتظار قليلاً. حاول بعد دقيقة.",
    "Telegram did not answer. Try again in a minute.": "لم يستجب تلغرام. حاول بعد دقيقة.",
    "Telegram was disconnected.": "فُصل تلغرام.",
    "The Resend key is not right. Copy it again.": "مفتاح Resend غير صحيح. انسخه من جديد.",
    "The Telegram alerts were saved.": "حُفظت تنبيهات تلغرام.",
    "The alert service did not answer": "لم تستجب خدمة الإشعارات",
    "The alert service did not answer. Try again in a minute.": "لم تردّ خدمة التنبيهات. حاول بعد دقيقة.",
    "The alert service refused the alert. Turn the alerts off here, then on again.": "رفضت خدمة التنبيهات التنبيه. أوقف التنبيهات هنا ثم فعّلها من جديد.",
    "The alert service refused the last alert": "رفضت خدمة الإشعارات آخر تنبيه",
    "The alerts work on the live site only.": "التنبيهات تعمل على الموقع الحي فقط.",
    "The bot cannot write to this chat. Open the bot, press Start, then try again.": "لا يستطيع البوت الكتابة إلى هذه المحادثة. افتح البوت واضغط Start ثم حاول من جديد.",
    "The bot token is not right. Copy it again from BotFather.": "رمز البوت غير صحيح. انسخه من جديد من BotFather.",
    "The device asks for permission. Choose Allow.": "سيطلب الجهاز الإذن، فاختر «السماح».",
    "The device did not allow alerts. Press the button again and choose Allow.": "لم يسمح الجهاز بالتنبيهات. اضغط الزر مرة أخرى واختر السماح.",
    "The device no longer receives alerts.": "لم يعد الجهاز يستقبل التنبيهات.",
    "The email was disconnected.": "فُصل البريد.",
    "The email was saved. Send a test to be sure.": "حُفظ البريد. أرسل تجربة للتأكد.",
    "The emails of this Resend plan are used up for now.": "انتهى عدد الرسائل المتاح في خطة Resend حالياً.",
    "The key is erased from the site. Orders keep arriving in the panel.": "يُحذف المفتاح من الموقع. تبقى الطلبات تصل إلى لوحة التحكم.",
    "The last alert was not delivered": "آخر تنبيه لم يصل",
    "The last email was accepted by Resend.": "قبلت خدمة Resend آخر رسالة.",
    "The message was sent. Check Telegram.": "أُرسلت الرسالة. افتح تلغرام وتأكد.",
    "The owner’s email": "بريد صاحب المتجر",
    "The panel as an app, with order alerts": "لوحة التحكم كتطبيق، مع تنبيهات الطلبات",
    "The panel could not open": "تعذّر فتح اللوحة",
    "The panel is open as an app on this device.": "اللوحة مفتوحة كتطبيق على هذا الجهاز.",
    "The panel’s password, to be sure it is you.": "كلمة سر اللوحة، للتأكد من أنك أنت.",
    "The password is not right.": "كلمة السر غير صحيحة.",
    "The password was changed. Other devices were signed out.": "تغيّرت كلمة السر، وخرجت الأجهزة الأخرى.",
    "The photo is too large.": "الصورة كبيرة جداً.",
    "The sender is not verified at Resend yet. With onboarding@resend.dev, the orders’ email must be the one that opened the Resend account.": "المرسل غير موثّق في Resend بعد. ومع onboarding@resend.dev يجب أن يكون بريد صاحب المتجر هو نفسه الذي فُتح به حساب Resend.",
    "The setup code has not been added on the server yet. See the guide.": "لم يُضَف رمز الإعداد على السيرفر بعد. راجع الدليل.",
    "The setup code is not right.": "رمز الإعداد غير صحيح.",
    "The site could not finish this. Try again in a minute.": "لم يكمل الموقع هذه الخطوة. حاول بعد دقيقة.",
    "The test was sent. Check that it arrived, and look in Spam too.": "أُرسلت التجربة. تأكد من وصولها، وافحص مجلد الرسائل غير المرغوبة أيضًا.",
    "The test was sent. It should appear on this device in a moment.": "أُرسلت التجربة، وستظهر على هذا الجهاز خلال لحظات.",
    "The two passwords are not the same.": "كلمتا السر غير متطابقتين.",
    "This browser cannot receive alerts. Use an up-to-date Chrome, Edge, Firefox or Safari.": "هذا المتصفح لا يستقبل التنبيهات. استخدم إصدارًا حديثًا من Chrome أو Edge أو Firefox أو Safari.",
    "This browser gave an address its alert service does not accept. Try Chrome, Edge, Firefox or Safari.": "لم تقبل خدمة التنبيهات هذا المتصفح. جرّب Chrome أو Edge أو Firefox أو Safari.",
    "This device": "هذا الجهاز",
    "This device is no longer on the list. Turn the alerts on again.": "لم يعد هذا الجهاز في القائمة. فعّل التنبيهات من جديد.",
    "This device receives alerts for new orders.": "هذا الجهاز يستقبل تنبيهات الطلبات الجديدة.",
    "This draft carries photos inside it. Upload them again, then publish.": "في هذه المسودة صور محفوظة داخلها. ارفعها من جديد ثم انشر.",
    "This is a picture of an alert. The demo copy cannot send one: it needs the live site.": "هذه صورة لشكل التنبيه. نسخة العرض لا تستطيع إرساله، لأنه يحتاج إلى الموقع الحي.",
    "This sender’s domain is not verified in Resend yet.": "نطاق هذا المرسل لم يُوثَّق في Resend بعد.",
    "This was changed in another window. Reload the page.": "تغيّر هذا في نافذة أخرى. أعد تحميل الصفحة.",
    "Too many tries. Wait 15 minutes, then try again.": "محاولات كثيرة. انتظر 15 دقيقة ثم حاول مرة أخرى.",
    "Trial sender: only the owner’s emails.": "مرسل تجريبي: لرسائل صاحب المتجر فقط.",
    "Try again": "حاول مرة أخرى",
    "Turn off here": "أوقفها على هذا الجهاز",
    "Turn on alerts on this device": "فعّل التنبيهات على هذا الجهاز",
    "Turn on order alerts": "فعّل تنبيهات الطلبات",
    "Turn on the alerts": "فعّل التنبيهات",
    "Type it again": "اكتبها مرة أخرى",
    "This password is easy to guess: it is common, or it is only the store’s name. Choose another.": "كلمة السر هذه سهلة التخمين: شائعة، أو اسم المتجر فقط. اختر غيرها.",
    "Add at least one letter to the password.": "أضف حرفاً واحداً على الأقل إلى كلمة السر.",
    "Type the setup code that was added on the server, then choose the password. 10 characters or more, including a letter.": "اكتب رمز الإعداد الذي أُضيف على السيرفر، ثم اختر كلمة السر. 10 خانات أو أكثر، فيها حرف واحد على الأقل.",
    "Under API Keys create a key with \"Sending access\", copy it, and paste it here.": "من API Keys أنشئ مفتاحًا بصلاحية «Sending access» وانسخه، ثم الصقه هنا.",
    "Use a password of 10 characters or more.": "استخدم كلمة سر من 10 أحرف أو أكثر.",
    "With a domain, add it under Domains in Resend. When it reads Verified, use an address on it as the sender.": "ومع نطاق، أضفه من Domains في Resend. عندما تصبح حالته Verified، استخدم عنوانًا عليه كمرسل.",
    "Without a domain, write onboarding@resend.dev as the sender: it reaches only the email that opened the Resend account.": "من دون نطاق، اكتب onboarding@resend.dev كمرسل: لا يصل إلا إلى البريد الذي فُتح به حساب Resend.",
    "Write the owner’s email address.": "اكتب بريد صاحب المتجر.",
    "Write the sender as an email address.": "اكتب المرسل كعنوان بريد إلكتروني.",
    "Yes": "نعم",
    "Your sign-in ended. Sign in again.": "انتهى تسجيل دخولك. سجّل الدخول من جديد.",
  };
  const FAILED = {
    network: 'No connection to the site. Check the internet and try again.', server: 'The site could not finish this. Try again in a minute.', locked: 'Too many tries. Wait 15 minutes, then try again.',
    'bad-password': 'The password is not right.', 'bad-code': 'The setup code is not right.', 'password-short': 'Use a password of 10 characters or more.', 'password-letter': 'Add at least one letter to the password.', 'password-common': 'This password is easy to guess: it is common, or it is only the store’s name. Choose another.', 'already-setup': 'A password was already made. Sign in with it.', 'not-configured': 'The setup code has not been added on the server yet. See the guide.',
    'bad-token': 'The bot token is not right. Copy it again from BotFather.', 'bad-chat': 'The bot cannot write to this chat. Open the bot, press Start, then try again.', busy: 'Telegram asks to wait a little. Try again in a minute.', 'other-reader': 'Another program reads this bot. Type the chat number yourself.', unreachable: 'Telegram did not answer. Try again in a minute.',
    conflict: 'This was changed in another window. Reload the page.', 'changed-elsewhere': 'This was changed in another window. Reload the page.',
    'push-service': 'This browser gave an address its alert service does not accept. Try Chrome, Edge, Firefox or Safari.', 'push-full': 'Five devices already receive alerts. Remove one first.', 'push-gone': 'This device is no longer on the list. Turn the alerts on again.', 'push-asked': 'The device did not allow alerts. Press the button again and choose Allow.', 'push-blocked': 'Alerts from this site are blocked on this device. Allow them in its settings.', 'push-down': 'The alert service did not answer. Try again in a minute.', 'push-refused': 'The alert service refused the alert. Turn the alerts off here, then on again.',
    'mail-key': 'The Resend key is not right. Copy it again.', 'mail-sender': 'Write the sender as an email address.', 'mail-owner': 'Write the owner’s email address.', 'mail-domain': 'This sender’s domain is not verified in Resend yet.', 'mail-site': 'Open the panel from the site’s https address, then save.', 'mail-quota': 'The emails of this Resend plan are used up for now.', 'mail-down': 'Resend did not answer. Try again in a minute.',
  };
  const ICONS = { check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', bell: '<path d="M6.5 16.5h11l-1.2-2v-4a4.3 4.3 0 0 0-8.6 0v4zM10.2 19.5a2 2 0 0 0 3.6 0"/>', download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>' };
  let langOf = () => document.documentElement.lang;
  const lang = () => (langOf() === 'en' ? 'en' : 'ar');
  const t = (en) => (lang() === 'ar' ? AR[en] || en : en);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name) => `<svg class="lk-ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  const dateTime = (iso) => { try { return new Intl.DateTimeFormat(lang() === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)); } catch { return iso; } };
  const failure = (r) => t(FAILED[r && r.error] || (r && r.status === 0 ? FAILED.network : FAILED.server));
  const DEVICE = 'admin-device';
  const kept = () => { try { return localStorage.getItem(DEVICE) || ''; } catch { return ''; } };
  const keep = (id) => { try { if (id) localStorage.setItem(DEVICE, id); else localStorage.removeItem(DEVICE); } catch { /* storage is off */ } };

  // ---------- the server ----------
  async function call(method, path, body, type = 'application/json') {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 25000);
    try {
      const answer = await fetch(`/api/admin${path}`, { method, credentials: 'same-origin', cache: 'no-store', signal: stop.signal, ...(body === undefined ? {} : { headers: { 'Content-Type': type }, body: type === 'application/json' ? JSON.stringify(body) : body }) });
      const data = await answer.json().catch(() => null);
      // `status` is the answer's own number; an order's new status comes back as `now`.
      return data && typeof data === 'object' ? { ...data, now: data.status, ok: answer.ok && data.ok === true, status: answer.status } : { ok: false, status: answer.status, error: 'server' };
    } catch { return { ok: false, status: 0, error: 'network' }; } finally { clearTimeout(timer); }
  }

  // ---------- this phone or computer as a place for order alerts ----------
  const device = (() => {
    const ua = navigator.userAgent;
    const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const bytes = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    const hex = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

    // One name the owner recognises in the list: "iPhone · Safari".
    function label() {
      const on = /iPhone/.test(ua) ? 'iPhone' : apple ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : 'Linux';
      const by = /Edg/.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : 'Safari';
      return `${on} · ${by}`;
    }
    let worker = null;
    function begin(heard) {
      if (!('serviceWorker' in navigator)) return;
      worker ||= navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' }).then(() => navigator.serviceWorker.ready).catch(() => null);
      navigator.serviceWorker.onmessage = (event) => heard(event.data || {});
    }
    const current = async () => { const w = able() && await worker; return w ? w.pushManager.getSubscription() : null; };
    const save = async (store, sub, lang) => {
      const { endpoint, keys } = sub.toJSON();
      const answer = await store.push.save({ endpoint, p256dh: keys.p256dh, auth: keys.auth, label: label(), lang, id: kept() || undefined });
      if (answer.ok) keep(answer.id);
      return answer;
    };
    // off | on | blocked | home (an iPhone needs the app on its Home Screen first) | unable
    async function state(devices) {
      if (apple && !installed()) return 'home';
      if (!able() || !(await worker)) return 'unable';
      if (Notification.permission === 'denied') return 'blocked';
      const sub = await current().catch(() => null);
      return sub && devices.some((d) => d.id === kept()) ? 'on' : 'off';
    }
    // Asked for only from the owner's own press: phones refuse the question otherwise.
    async function turnOn(store, key, lang) {
      if ((await Notification.requestPermission()) !== 'granted') return { ok: false, error: Notification.permission === 'denied' ? 'push-blocked' : 'push-asked' };
      try {
        const w = await worker;
        let sub = await w.pushManager.getSubscription();
        const have = sub?.options?.applicationServerKey;
        if (sub && have && String(new Uint8Array(have)) !== String(bytes(key))) { await sub.unsubscribe(); sub = null; }
        sub ||= await w.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
        return await save(store, sub, lang);
      } catch { return { ok: false, error: 'push-service' }; }
    }
    async function turnOff(store, id) {
      const mine = kept();
      if (id === mine) { const sub = await current().catch(() => null); await sub?.unsubscribe().catch(() => {}); keep(''); }
      return store.push.remove(id);
    }
    const mine = () => kept();
    // Each opening of the panel: a device whose address changed is saved again, so its alerts go on.
    async function keepUp(store, push, lang) {
      if (!mine() || !able() || Notification.permission !== 'granted') return null;
      try {
        let sub = await current();
        if (!sub) sub = await (await worker).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(push.key) });
        const id = (await hex(sub.endpoint)).slice(0, 32);
        if (id === mine() && push.devices.some((d) => d.id === id)) return null;
        // Removed from the list on another device: that was the owner's choice, so it stays off here.
        if (id === mine()) { await sub.unsubscribe().catch(() => {}); keep(''); return null; }
        return await save(store, sub, lang);
      } catch { return null; }
    }
    // The number on the app's icon: orders nobody has opened yet.
    const count = (n) => { try { (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => {}); } catch { /* not on this device */ } };

    let offer = null;
    window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); offer = event; window.dispatchEvent(new Event('can-install')); });
    const canInstall = () => !!offer;
    async function install() { const o = offer; offer = null; await o?.prompt(); return (await o?.userChoice)?.outcome === 'accepted'; }
    return { apple, installed, begin, state, turnOn, turnOff, mine, keepUp, count, canInstall, install };
  })();

  // ---------- the section "the panel as an app" and "email through Resend" ----------
  function makeReach({ live, about, logo, t, esc, icon, dateTime, lang, say, draw, send, ask, lost, failure, sample, visible }) {
    let push = null;    // the devices that receive alerts, and the site's public key
    let mail = null;    // the email settings, without the key
    let here = '';      // this device: off | on | blocked | home | unable
    let typed = {};     // what is typed in the email form outlives a redraw; the password never does
    let busy = false;
    const store = { push: { save: (d) => send('POST', '/push', d), remove: (id) => send('DELETE', '/push', { id }) } };
    const off = () => (busy ? ' disabled' : '');
    const chip = (on) => `<i class="chip${on ? ' st-delivered' : ''}">${t(on ? 'On' : 'Off')}</i>`;
    const step = (n, title, body) => `<div class="big-step"><b class="num">${n}</b><div><h3>${title}</h3>${body}</div></div>`;
    const box = (label, control, hint = '') => `<label class="f"><span>${label}</span>${control}${hint ? `<small>${hint}</small>` : ''}</label>`;
    const WHAT = 'Each new order alerts the phones and computers listed here, also while the panel is closed. The alert shows its number and what was ordered. The customer’s details stay in the panel.';
    const MAIL = about || 'Sends you an email for each new order with everything in it: what was ordered, the customer’s name, number, address and notes. It also sends customers the link for a forgotten password.';
    const PUSHED = { ok: 'Last alert accepted', down: 'The alert service did not answer', refused: 'The alert service refused the last alert' };
    const MAILED = { ok: 'The last email was accepted by Resend.', key: 'Resend refused the key.', domain: 'The sender is not verified at Resend yet. With onboarding@resend.dev, the orders’ email must be the one that opened the Resend account.', sender: 'Resend refused the sender’s address.', quota: 'The emails of this Resend plan are used up for now.', down: 'Resend did not answer in time.' };

    function installHelp() {
      if (device.installed()) return `<p class="good">${icon('check')}<span>${t('The panel is open as an app on this device.')}</span></p>`;
      if (device.canInstall()) return `<p class="muted">${t('It gets its own icon and opens without the browser’s bars.')}</p><button class="btn" type="button" data-act="install">${icon('download')}<span>${t('Install the app')}</span></button>`;
      if (device.apple) return `<ol class="how"><li>${t('Open this page in Safari and press the Share button.')}</li><li>${t('Choose "Add to Home Screen", then Add.')}</li><li>${t('Open the new icon, sign in there, come back to this section and turn the alerts on.')}</li></ol>`;
      return `<p class="muted">${t('In Chrome or Edge, open the browser’s menu and choose to install the app or add it to the Home screen. In Safari on a Mac: File, then Add to Dock.')}</p>`;
    }
    function thisDevice() {
      if (here === 'home') return `<p class="muted">${t('An iPhone or iPad allows alerts only from the app on its Home Screen. Do the first step, then turn them on from inside the app.')}</p>`;
      if (here === 'unable') return `<p class="muted">${t('This browser cannot receive alerts. Use an up-to-date Chrome, Edge, Firefox or Safari.')}</p>`;
      if (here === 'blocked') return `<p class="muted">${t('Alerts from this site are blocked on this device. Allow them in the browser’s or the phone’s settings, then open this page again.')}</p>`;
      if (here === 'on') return `<p class="good">${icon('check')}<span>${t('This device receives alerts for new orders.')}</span></p><div class="btn-row"><button class="btn" type="button" data-act="push-test"${off()}>${t('Send a test')}</button><button class="btn" type="button" data-act="push-off" data-id="${esc(device.mine())}"${off()}>${t('Turn off here')}</button></div>`;
      return `<button class="btn btn-main" type="button" data-act="push-on"${off()}>${icon('bell')}<span>${t('Turn on alerts on this device')}</span></button><p class="muted">${t('The device asks for permission. Choose Allow.')}</p>`;
    }
    const head = (title, on) => `<div class="card-head"><h2>${title}</h2>${on === undefined ? '' : chip(on)}</div>`;
    function appCard() {
      if (!live) return `<section class="card form">${head(t('The panel as an app, with order alerts'))}<p class="muted">${t(WHAT)}</p><div class="alert-sample" aria-label="${t('How an alert looks')}"><img src="${logo}" width="40" height="40" alt=""><div>${sample()}</div></div><p class="muted">${t('This is a picture of an alert. The demo copy cannot send one: it needs the live site.')}</p></section>`;
      return `<section class="card form" id="app">${head(t('The panel as an app, with order alerts'), push ? push.devices.length > 0 : undefined)}<p class="muted">${t(WHAT)}</p>
        ${push === null ? `<p class="muted">${t('One moment…')}</p>` : `${step(1, t('Put the panel on this device'), installHelp())}${step(2, t('Turn on the alerts'), thisDevice())}
        ${push.devices.length ? `<h3>${t('Devices that receive alerts')}</h3><ul class="devices">${push.devices.map((d) => `<li><span><b dir="ltr">${esc(d.label || '—')}</b>${d.id === device.mine() ? ` <i class="chip">${t('This device')}</i>` : ''}<small>${d.lastResult ? `${t(PUSHED[d.lastResult] || PUSHED.refused)} · ${esc(dateTime(d.lastAt))}` : `${t('Added')} ${esc(dateTime(d.at))}`}</small></span><button class="btn btn-sm btn-danger" type="button" data-act="push-off" data-id="${esc(d.id)}"${off()}>${t('Remove')}</button></li>`).join('')}</ul>` : ''}
        <p class="muted">${t('Signing out on a device stops its alerts. If a phone is lost, remove it here and change the password.')}</p>`}</section>`;
    }
    function mailCard() {
      const m = mail;
      if (!live) return `<section class="card form">${head(t('Email through Resend'))}<p class="muted">${t(MAIL)}</p><p class="muted">${t('It is connected on the live site, from this same place.')}</p></section>`;
      const now = m && { sender: '', owner: '', orders: true, resets: false, ...m, ...typed };
      const trial = now && now.sender.trim().toLowerCase() === 'onboarding@resend.dev';
      return `<section class="card form" id="mail">${head(t('Email through Resend'), m ? !!m.source : undefined)}<p class="muted">${t(MAIL)}</p>
        ${m === null ? `<p class="muted">${t('One moment…')}</p>` : `${m.source === 'server' ? `<p class="notice"><span>${t('Email works now from the Cloudflare settings. Saving here takes its place.')}</span></p>` : ''}
        <ol class="how"><li>${t('Open a free account at resend.com with the store’s email.')}</li><li>${t('Under API Keys create a key with "Sending access", copy it, and paste it here.')}</li><li>${t('Without a domain, write onboarding@resend.dev as the sender: it reaches only the email that opened the Resend account.')}</li><li>${t('With a domain, add it under Domains in Resend. When it reads Verified, use an address on it as the sender.')}</li></ol>
        <form data-reach="mail" autocomplete="off"><div class="two">${box(t('Resend key'), '<input type="password" name="key" dir="ltr" autocomplete="off" maxlength="130" placeholder="re_…">', m.source === 'panel' ? t('Saved. Leave empty to keep it.') : '')}
          ${box(t('Sender'), `<input type="text" name="sender" dir="ltr" inputmode="email" autocomplete="off" autocapitalize="none" maxlength="254" value="${esc(now.sender)}">`, trial ? t('Trial sender: only the owner’s emails.') : '')}</div>
          <div class="two">${box(t('The owner’s email'), `<input type="text" name="owner" dir="ltr" inputmode="email" autocomplete="off" autocapitalize="none" maxlength="254" value="${esc(now.owner)}">`, t('New orders go to it.'))}
          ${box(t('Current password'), '<input type="password" name="password" dir="ltr" autocomplete="current-password" maxlength="200">', t('The panel’s password, to be sure it is you.'))}</div>
          <label class="tick"><input type="checkbox" name="orders"${now.orders ? ' checked' : ''}><span>${t('Email me each new order, with the customer’s details')}</span></label>
          <label class="tick"><input type="checkbox" name="resets"${now.resets && !trial ? ' checked' : ''}${trial ? ' disabled' : ''}><span>${t('Let customers reset a forgotten password by email')} <small>${t('Needs a sender on the store’s own domain.')}</small></span></label>
          <div class="btn-row"><button class="btn btn-main" type="submit"${off()}>${t('Save the email')}</button>${m.source ? `<button class="btn" type="button" data-act="mail-test"${off()}>${t('Send a test')}</button>` : ''}${m.source === 'panel' ? `<button class="btn btn-danger" type="button" data-act="mail-remove"${off()}>${t('Disconnect')}</button>` : ''}</div></form>
        ${m.lastResult ? `<p class="muted">${t(MAILED[m.lastResult] || MAILED.down)} ${esc(dateTime(m.lastAt))}</p>` : ''}`}</section>`;
    }

    // One action at a time; what is typed stays, and the answer is told at the top of the page.
    async function act(run, done) {
      if (busy) return null;
      busy = true; draw();
      let r; try { r = await run(); } catch { r = { ok: false, error: 'network' }; }
      busy = false;
      if (lost(r)) return null;
      if (r.push) push = r.push;
      if (r.mail) mail = r.mail;
      say(r.ok ? 'ok' : 'bad', r.ok ? t(done) : failure(r)); draw();
      return r.ok ? r : null;
    }
    const again = async () => { here = await device.state(push.devices); draw(); };
    const actions = {
      async install() { await device.install(); draw(); },
      // The permission question must come straight from the press, so nothing is awaited before it.
      async 'push-on'() { const asked = device.turnOn(store, push.key, lang()); if (await act(() => asked, 'Alerts are on. Send a test to be sure.')) await again(); },
      'push-test': () => act(() => send('POST', '/push/test', { id: device.mine() }), 'The test was sent. It should appear on this device in a moment.'),
      async 'push-off'(el) { const { id } = el.dataset; await act(() => device.turnOff(store, id), 'The device no longer receives alerts.'); await again(); },
      'mail-test': () => act(() => send('POST', '/mail/test', {}), 'The test was sent. Check that it arrived, and look in Spam too.'),
      'mail-remove'() { ask(t('Disconnect the email?'), t('The key is erased from the site. Orders keep arriving in the panel.'), t('Disconnect'), async () => { await act(() => send('DELETE', '/mail', { revision: mail.revision }), 'The email was disconnected.'); typed = {}; draw(); }); },
    };
    async function submit(form) {
      const f = form.elements;
      const body = { key: f.key.value.trim(), sender: f.sender.value.trim(), owner: f.owner.value.trim(), orders: f.orders.checked, resets: f.resets.checked && !f.resets.disabled, password: f.password.value, revision: mail.revision };
      typed = { sender: body.sender, owner: body.owner, orders: body.orders, resets: body.resets };
      const r = await act(() => send('POST', '/mail', body), 'The email was saved. Send a test to be sure.');
      if (r) { typed = {}; draw(); return; }
      const back = document.querySelector('[data-reach=mail] [name=key]'); if (back) back.value = body.key;
    }
    if (live) document.addEventListener('input', (event) => { const el = event.target; if (el.closest?.('[data-reach=mail]') && ['sender', 'owner'].includes(el.name)) { typed[el.name] = el.value; const box = el.name === 'sender' && el.form.elements.resets; if (box) { box.disabled = el.value.trim().toLowerCase() === 'onboarding@resend.dev'; if (box.disabled) box.checked = false; } } });
    if (live) document.addEventListener('change', (event) => { const el = event.target; if (el.closest?.('[data-reach=mail]') && ['orders', 'resets'].includes(el.name)) typed[el.name] = el.checked; });
    if (live) window.addEventListener('can-install', () => { if (visible()) draw(); });
    return {
      actions, submit, appCard, mailCard,
      ready: () => (push && mail ? push.devices.length > 0 || (!!mail.source && mail.orders) : null),
      count: (n) => { if (live) device.count(n); },
      // Once per opening: a device whose address changed is saved again.
      async enter() {
        if (!live) return;
        const [p, m] = await Promise.all([send('GET', '/push'), send('GET', '/mail')]);
        if ([p, m].some(lost)) return;
        if (m.ok) mail = m.mail;
        if (p.ok) { push = p.push; const kept = await device.keepUp(store, push, lang()); if (kept?.ok) push = kept.push; here = await device.state(push.devices); }
        if (visible()) draw();
      },
      async leave() { if (live && device.mine()) await device.turnOff(store, device.mine()).catch(() => {}); if (live) device.count(0); push = null; mail = null; here = ''; typed = {}; },
      installed: () => live && device.installed(),
    };
  }

  // ---------- signing in ----------
  let gate = null;       // { el, options, done }
  let heard = { fresh() {}, open() {} };
  function card(body, error) {
    const { el, options } = gate;
    el.innerHTML = `<div class="lk lk-gate"><form class="lk-card" novalidate>${options.logo ? `<img src="${esc(options.logo)}" width="64" height="64" alt="">` : ''}<p class="lk-name">${esc(options.name)}</p>${body}${error ? `<p class="lk-msg is-bad" role="alert">${esc(error)}</p>` : ''}<button class="lk-lang" type="button" data-lang>${lang() === 'ar' ? 'English' : 'العربية'}</button></form></div>`;
    const first = el.querySelector('input'); if (first) first.focus();
  }
  const box = (name, label, auto, hint = '') => `<label class="lk-f"><span>${t(label)}</span><input type="password" name="${name}" dir="ltr" autocomplete="${auto}" maxlength="200" required>${hint ? `<small>${t(hint)}</small>` : ''}</label>`;
  function signIn(error = '') {
    card(`<h1>${t('Sign in')}</h1><input type="text" name="username" value="admin" autocomplete="username" hidden>${box('password', 'Password', 'current-password')}
      <label class="lk-tick"><input type="checkbox" name="keep"${device.installed() ? ' checked' : ''}><span>${t('Keep me signed in on this device for 30 days')}</span></label><button class="btn btn-main" type="submit">${t('Sign in')}</button>`, error);
    gate.send = (f) => call('POST', '/login', { password: f.password.value, keep: f.keep.checked });
    gate.again = signIn;
  }
  function makePassword(error = '') {
    card(`<h1>${t('Make the admin password')}</h1><p class="muted">${t('Type the setup code that was added on the server, then choose the password. 10 characters or more, including a letter.')}</p>${box('code', 'Setup code', 'off')}${box('password', 'New password', 'new-password')}${box('again', 'Type it again', 'new-password')}<button class="btn btn-main" type="submit">${t('Make the password')}</button>`, error);
    gate.send = async (f) => {
      if (f.password.value !== f.again.value) return { ok: false, say: t('The two passwords are not the same.') };
      if ([...f.password.value].length < 10) return { ok: false, error: 'password-short' };
      return call('POST', '/setup', { code: f.code.value.trim(), password: f.password.value });
    };
    gate.again = makePassword;
  }
  function stuck(title, error) { card(`<h1>${t(title)}</h1><button class="btn btn-main" type="submit">${t('Try again')}</button>`, error); gate.send = null; gate.again = () => stuck(title, error); }
  async function ask() {
    const r = await call('GET', '/status');
    if (!r.ok) { stuck('The panel could not open', failure(r)); return; }
    if (r.signedIn) { enter(); return; }
    if (r.setup && !r.configured) stuck('Not ready yet', t(FAILED['not-configured'])); else if (r.setup) makePassword(); else signIn(gate.options.ended ? t('Your sign-in ended. Sign in again.') : '');
  }
  function enter() {
    const { done, el } = gate; gate = null; el.innerHTML = '';
    device.begin((x) => { if (x.kind === 'fresh') heard.fresh(); if (x.kind === 'open') heard.open(/^[A-Z]+-\d+$/.test(x.no || '') ? x.no : ''); });
    done();
  }
  function start(el, options) {
    if (options.lang) langOf = options.lang;
    heard = { fresh: options.fresh || heard.fresh, open: options.open || heard.open };
    return new Promise((done) => { gate = { el, options, done }; ask(); });
  }
  document.addEventListener('submit', async (event) => {
    if (!gate || !gate.el.contains(event.target)) return;
    event.preventDefault();
    const now = gate; const button = event.target.querySelector('[type=submit]');
    if (!now.send) { ask(); return; }
    button.disabled = true;
    const r = await now.send(event.target.elements);
    if (gate !== now) return;
    if (r.ok) { enter(); return; }
    if (r.error === 'needs-setup' || r.error === 'already-setup') { ask(); return; }
    now.again(r.say || failure(r));
  });
  document.addEventListener('click', (event) => {
    if (!gate || !gate.el.contains(event.target) || !event.target.closest('[data-lang]')) return;
    if (gate.options.setLang) gate.options.setLang(lang() === 'ar' ? 'en' : 'ar'); else langOf = ((now) => () => now)(lang() === 'ar' ? 'en' : 'ar');
    gate.again();
  });

  // ---------- Telegram ----------
  let telegram = null; let chats = null; let typedBot = {};
  let busy = false;
  function telegramCard() {
    const g = telegram; const off = busy ? ' disabled' : '';
    const head = `<div class="card-head"><h2>${t('Telegram')}</h2>${g ? `<i class="chip${g.configured && g.enabled ? ' st-delivered' : ''}">${t(g.configured && g.enabled ? 'On' : 'Off')}</i>` : ''}</div><p class="muted">${t('Each new order sends a message with its number and what was ordered. The customer’s name, number and address stay here in the panel.')}</p>`;
    if (!LIVE) return `<section class="card form">${head}<p class="muted">${t('It is connected on the live site, from this same place.')}</p></section>`;
    if (!g) return `<section class="card form">${head}<p class="muted">${t('One moment…')}</p></section>`;
    const state = !g.configured ? '' : g.failure ? `<p class="lk-msg is-bad">${t('The last alert was not delivered')} (${esc(dateTime(g.failedAt))}). ${t(FAILED[g.failure] || FAILED.unreachable)}</p>` : `<p class="muted">${t('Connected to the bot')} <bdi dir="ltr">@${esc(g.bot)}</bdi>${g.okAt ? `. ${t('Last message sent:')} ${esc(dateTime(g.okAt))}` : ''}</p>`;
    return `<section class="card form" id="telegram">${head}${state}
      <ol class="how"><li>${t('In Telegram open @BotFather, send /newbot, choose a name, and copy the token it gives you.')}</li><li>${t('Open your new bot and press Start.')}</li><li>${t('Paste the token here, press "Find my chat", choose it, then Save.')}</li></ol>
      <form data-lk="telegram" autocomplete="off"><div class="two"><label class="f"><span>${t('Bot token')}</span><input type="password" name="token" dir="ltr" maxlength="100" autocomplete="off" placeholder="${g.configured ? t('Saved. Leave empty to keep it.') : '123456789:AA…'}"><small>${t('Never send the token to anyone.')}</small></label>
        <label class="f"><span>${t('Chat number')}</span><input type="text" name="chat" dir="ltr" inputmode="numeric" maxlength="24" value="${esc(typedBot.chat ?? g.chat)}"></label></div>
        ${chats ? `<div class="btn-row">${chats.length ? chats.map((c) => `<button class="btn" type="button" data-act="use-chat" data-id="${esc(c.id)}"><bdi>${esc(c.name || c.id)}</bdi></button>`).join('') : `<p class="muted">${t('No messages yet. Open the bot, press Start, send it any word, then search again.')}</p>`}</div>` : ''}
        <label class="tick"><input type="checkbox" name="enabled"${typedBot.enabled ?? (g.enabled || !g.configured) ? ' checked' : ''}><span>${t('Send an alert for every new order')}</span></label>
        <div class="btn-row"><button class="btn btn-main" type="submit"${off}>${t('Save')}</button><button class="btn" type="button" data-act="find-chat"${off}>${t('Find my chat')}</button>${g.configured ? `<button class="btn" type="button" data-act="test-telegram"${off}>${t('Send a test message')}</button><button class="btn btn-danger" type="button" data-act="remove-telegram"${off}>${t('Disconnect')}</button>` : ''}</div></form></section>`;
  }
  // The token typed in the box outlives a redraw, but is kept nowhere else.
  async function bot(run, done) {
    const f = section.el.querySelector('[data-lk=telegram]'); if (!f || busy) return;
    const typed = { token: f.token.value.trim(), chat: f.chat.value.trim(), enabled: f.enabled.checked };
    typedBot = { chat: typed.chat, enabled: typed.enabled }; busy = true; draw();
    const r = await run(typed);
    busy = false; if (lost(r)) return;
    if (r.telegram) { telegram = r.telegram; if (r.ok) typedBot = {}; }
    if (r.ok) done(r); else say('bad', failure(r));
    draw();
    const again = section.el.querySelector('[data-lk=telegram]'); if (again && !(r.ok && r.telegram)) again.token.value = typed.token;
  }

  // ---------- the section, drawn inside the panel ----------
  let section = null;    // { el, options }
  let message = null; let question = null; let reach = null;
  const shown = () => !!section && section.el.isConnected;
  function say(kind, text) { message = { kind, text }; }
  function draw() {
    if (!shown()) return;
    section.el.innerHTML = `<div class="lk lk-section">${message ? `<p class="lk-msg${message.kind === 'ok' ? '' : ' is-bad'} is-top" role="status">${esc(message.text)}<button type="button" data-act="close" aria-label="${t('Close')}">×</button></p>` : ''}${question ? `<div class="lk-msg is-ask" role="alertdialog"><b>${esc(question.title)}</b> ${esc(question.text)}<div class="btn-row"><button class="btn btn-danger" type="button" data-act="yes">${esc(question.yes)}</button><button class="btn" type="button" data-act="no">${t('Cancel')}</button></div></div>` : ''}${reach.appCard()}${telegramCard()}${reach.mailCard()}</div>`;
    if (question) section.el.querySelector('[data-act=no]').focus();
  }
  const inquire = (title, text, yes, go) => { question = { title, text, yes, go }; draw(); };
  const lost = (r) => { if (!r || r.status !== 401) return false; if (LivePanel.onLost) LivePanel.onLost(); return true; };
  const ACTIONS = {
    close() { message = null; draw(); }, no() { question = null; draw(); }, yes() { const { go } = question; question = null; draw(); go(); },
    'use-chat'(el) { typedBot.chat = el.dataset.id; section.el.querySelector('[data-lk=telegram]').chat.value = el.dataset.id; },
    'find-chat': () => bot((x) => call('POST', '/telegram/chats', { token: x.token }), (r) => { chats = r.chats; }),
    'test-telegram': () => bot(() => call('POST', '/telegram/test', {}), () => say('ok', t('The message was sent. Check Telegram.'))),
    'remove-telegram'() { inquire(t('Disconnect the alerts?'), t('Orders keep arriving in the panel. The token is erased from the site.'), t('Disconnect'), () => bot(() => call('DELETE', '/telegram', { revision: telegram.revision }), () => { chats = null; say('ok', t('Telegram was disconnected.')); })); },
  };
  document.addEventListener('click', (event) => {
    if (!shown() || !section.el.contains(event.target)) return;
    const el = event.target.closest('[data-act]'); if (!el) return;
    event.stopPropagation();
    (ACTIONS[el.dataset.act] || reach.actions[el.dataset.act] || (() => {}))(el);
  }, true);
  document.addEventListener('submit', (event) => {
    if (!shown() || !section.el.contains(event.target)) return;
    event.preventDefault(); event.stopPropagation();
    if (event.target.dataset.reach === 'mail') reach.submit(event.target);
    if (event.target.dataset.lk === 'telegram') bot((x) => call('POST', '/telegram', { ...x, revision: telegram.revision }), () => { chats = null; say('ok', t('The Telegram alerts were saved.')); });
  }, true);
  function alerts(el, options = {}) {
    if (options.lang) langOf = options.lang;
    section = { el, options };
    reach ||= makeReach({
      live: LIVE, about: options.about, logo: options.logo || '', t, esc, icon, dateTime, lang, say, draw, send: call, ask: inquire, lost, failure, sample: () => (options.sample ? options.sample(lang()) : ''),
      visible: () => shown() && !section.el.contains(document.activeElement),
    });
    message = null; draw();
    if (LIVE && !telegram) call('GET', '/telegram').then((r) => { if (r.ok) { telegram = r.telegram; if (!section.el.contains(document.activeElement)) draw(); } });
    if (LIVE && reach.ready() === null) reach.enter();
  }

  // ---------- the password, for the panel's settings ----------
  function passwordCard(el, options = {}) {
    if (options.lang) langOf = options.lang;
    const show = (msg = '', bad = false) => { el.innerHTML = `<form class="lk lk-section" data-password><section class="card form"><div class="card-head"><h2>${t('Change the password')}</h2></div><input type="text" name="username" value="admin" autocomplete="username" hidden><div class="two">${box('current', 'Current password', 'current-password')}${box('next', 'New password', 'new-password', 'Use a password of 10 characters or more.')}</div>${msg ? `<p class="lk-msg${bad ? ' is-bad' : ''}" role="status">${esc(msg)}</p>` : ''}<div class="btn-row"><button class="btn" type="submit">${t('Change the password')}</button></div><p class="muted">${t('Changing it signs every other device out.')}</p></section></form>`; };
    show();
    el.onsubmit = async (event) => {
      event.preventDefault(); event.stopPropagation();
      const f = event.target.elements;
      const r = [...f.next.value].length < 10 ? { ok: false, error: 'password-short' } : await call('POST', '/password', { current: f.current.value, next: f.next.value });
      if (!lost(r)) show(r.ok ? t('The password was changed. Other devices were signed out.') : failure(r), !r.ok);
    };
  }

  // ---------- for a panel that keeps its own page: the sign-in card stands over it ----------
  // open(options) resolves with the published content once the owner is in. When the sign-in ends later, the card
  // comes back over the same page, so nothing that was typed is lost.
  let version = 0; let over = null;
  async function cover(options, ended) {
    if (over) return over;
    const el = document.createElement('div'); el.className = 'lk-over'; document.body.append(el); document.documentElement.classList.add('lk-locked');
    over = start(el, { ...options, ended });
    await over; el.remove(); document.documentElement.classList.remove('lk-locked'); over = null;
    return null;
  }
  async function open(options) {
    LivePanel.onLost = () => { if (!over) cover(options, true).then(() => heard.fresh()); };
    await cover(options, false);
    for (;;) {
      const r = await call('GET', '/content');
      if (r.ok) { version = r.version; LivePanel.refreshDevice(); return { version, content: r.content, savedAt: r.savedAt }; }
      if (r.status === 401) { await cover(options, true); continue; }
      await new Promise((again) => {
        const el = document.createElement('div'); el.className = 'lk-over'; document.body.append(el);
        el.innerHTML = `<div class="lk lk-gate"><div class="lk-card"><h1>${t('The panel could not open')}</h1><p>${esc(failure(r))}</p><button class="btn btn-main" type="button">${t('Try again')}</button></div></div>`;
        el.querySelector('button').onclick = () => { el.remove(); again(); };
      });
    }
  }
  // Publishes against the version that was opened, so two open panels never write over each other.
  async function save(content) {
    const r = await call('POST', '/content', { version, content });
    if (r.ok) version = r.version; else if (!lost(r)) r.say = t(r.error === 'conflict' ? 'Someone published from another window. Download a backup of your changes, reload the page, then make them again.' : r.error === 'photo-inline' ? 'This draft carries photos inside it. Upload them again, then publish.' : FAILED[r.error] || (r.status === 0 ? FAILED.network : FAILED.server));
    return r;
  }
  // A photo made smaller in the browser (a data: address) goes to the server; the content keeps only its address.
  async function keepPhoto(data) {
    const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    const r = await call('POST', '/photo', new Blob([bytes], { type: data.slice(5, data.indexOf(';')) }), data.slice(5, data.indexOf(';')));
    if (r.ok) return r.img;
    lost(r); throw new Error(t(r.error === 'too-big' ? 'The photo is too large.' : r.status === 0 ? FAILED.network : FAILED.server));
  }
  // The order list, as the server has it. changed(quiet) is called when it differs from what was shown.
  function book({ changed, first = 'new' }) {
    const b = { orders: [], counts: {}, more: false, wrong: '', status: '', q: '' };
    let turn = 0; let timer = 0; let typing = 0;
    const look = () => JSON.stringify([b.orders, b.counts, b.more, b.wrong]);
    b.total = () => Object.values(b.counts).reduce((n, x) => n + x, 0);
    b.fresh = () => b.counts[first] || 0;
    b.find = (no) => b.orders.find((o) => o.no === no) || null;
    b.load = async ({ older = false, quiet = false } = {}) => {
      const mine = (turn += 1); const was = look(); const last = b.orders[b.orders.length - 1];
      const r = await LivePanel.orders({ status: b.status, q: b.q, before: older && last ? last.seq : 0 });
      if (mine !== turn || lost(r)) return;
      if (!r.ok) { if (quiet) return; b.wrong = failure(r); changed(false); return; }
      const deep = quiet && r.more && b.orders.length > r.orders.length;   // older pages already on screen stay
      const next = older ? [...b.orders, ...r.orders] : deep ? [...r.orders, ...b.orders.filter((o) => o.seq < r.orders[r.orders.length - 1].seq)] : r.orders;
      if (JSON.stringify(next) !== JSON.stringify(b.orders)) b.orders = next;   // the same list stays the same object, which the panel holds
      if (!deep) b.more = r.more;
      b.counts = r.counts; b.wrong = ''; LivePanel.count(b.fresh());
      if (was !== look() || !quiet) changed(quiet);
    };
    b.show = (status, q, wait = 0) => { b.status = status; b.q = q; clearTimeout(typing); typing = setTimeout(() => b.load(), wait); };
    // An order reached from an alert may be older than the page that is loaded.
    b.open = async (no) => { if (b.find(no)) return b.find(no); b.status = ''; b.q = ''; await b.load(); if (!b.find(no)) { b.q = no; await b.load(); b.q = ''; } return b.find(no); };
    b.change = async (no, change) => {
      const r = await LivePanel.changeOrder(no, change);
      if (lost(r)) return r;
      const o = b.find(no);
      if (r.ok && o) { if (o.status !== r.now) { b.counts[o.status] = Math.max(0, (b.counts[o.status] || 1) - 1); b.counts[r.now] = (b.counts[r.now] || 0) + 1; LivePanel.count(b.fresh()); } o.status = r.now; o.note = r.note; }
      if (!r.ok) r.say = failure(r);
      return r;
    };
    b.remove = async (no) => { const r = await LivePanel.deleteOrder(no); if (lost(r)) return r; if (r.ok || r.error === 'not-found') { r.ok = true; b.orders = b.orders.filter((o) => o.no !== no); await b.load({ quiet: true }); } else r.say = failure(r); return r; };
    b.start = () => { clearInterval(timer); timer = setInterval(() => { if (!document.hidden && !over) b.load({ quiet: true }); }, 15000); return b.load(); };
    return b;
  }

  const LivePanel = window.LivePanel = {
    live: LIVE, start, open, save, keepPhoto, book, alerts, passwordCard, lost, failure, onLost: null,
    content: () => call('GET', '/content'),
    publish: (content, version) => call('POST', '/content', { content, version }),
    photo: (blob) => call('POST', '/photo', blob, blob.type),
    orders: ({ status = '', before = 0, q = '' } = {}) => call('GET', `/orders?status=${encodeURIComponent(status)}&before=${before}&q=${encodeURIComponent(q)}`),
    changeOrder: (no, change) => call('PATCH', `/orders/${no}`, change),
    deleteOrder: (no) => call('DELETE', `/orders/${no}`),
    count: (n) => { if (LIVE) device.count(n); },
    // Signing out on a device also stops its alerts.
    async leave() { if (reach) await reach.leave(); else if (device.mine()) await device.turnOff({ push: { remove: (id) => call('DELETE', '/push', { id }) } }, device.mine()).catch(() => {}); reach = null; telegram = null; chats = null; typedBot = {}; await call('POST', '/logout', {}); },
    // Each opening of the panel: a device whose address changed is saved again, so its alerts go on.
    async refreshDevice() { if (!LIVE || !device.mine()) return; const r = await call('GET', '/push'); if (r.ok) await device.keepUp({ push: { save: (x) => call('POST', '/push', x) } }, r.push, lang()); },
    alertsOn: async () => { const [p, m, g] = await Promise.all([call('GET', '/push'), call('GET', '/mail'), call('GET', '/telegram')]); return (p.ok && p.push.devices.length > 0) || (m.ok && !!m.mail.source && m.mail.orders) || (g.ok && g.telegram.enabled); },
  };
})();
