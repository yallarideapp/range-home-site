// The site's legal text, in one place. The Privacy and Terms pages, the footer notice and
// the checkout consent line all read from here. Written from what the code really does:
// keep it in step with the code when a form, a tracker or a server is added. What the live site
// (with its own server) says differently is in live.js.
// Left for the store owner (not invented here): legal entity name, returns and warranty
// periods, delivery fee, payment methods.
export const LAST_UPDATED = '2026-12-24';

export function trademarkNotice(lang, brands = []) {
  const list = brands.join(lang === 'ar' ? ' أو ' : ', ');
  return lang === 'ar'
    ? `متجر مستقل، غير تابع ${list ? `لشركات ${list} أو أي شركة مصنّعة أخرى` : 'لأي شركة مصنّعة'}. الأسماء والعلامات التجارية مملوكة لأصحابها.`
    : `Independent store, not affiliated with ${list ? `${list} or any other manufacturer` : 'any manufacturer'}. Names and trademarks belong to their owners.`;
}

// Each section: [Arabic heading, English heading, [Arabic paragraphs], [English paragraphs]].
// A paragraph that starts with "- " is shown as a list item.
export const PRIVACY = {
  title: ['سياسة الخصوصية', 'Privacy Policy'],
  intro: ['توضّح هذه السياسة ما يجمعه موقع رينج هوم من بيانات، ولماذا، وما هي حقوقك.', 'This policy explains what the Range Home website collects, why, and what your rights are.'],
  sections: [
    ['البيانات التي تدخلها عند الطلب', 'What you enter when you order',
      ['عند إتمام الطلب تكتب: الاسم، رقم الموبايل، طريقة الاستلام (توصيل أو استلام من فرع)، المحافظة والعنوان عند اختيار التوصيل، وملاحظاتك إن وُجدت.', 'نستخدم هذه البيانات لتجهيز طلبك والتواصل معك بشأنه وتوصيله فقط.'],
      ['At checkout you enter: your name, mobile number, how you want to receive the order (delivery or pickup from a branch), your governorate and address when you choose delivery, and any notes.', 'We use these details only to prepare your order, contact you about it and deliver it.']],
    ['كيف يصل الطلب إلى المتجر', 'How the order reaches the store',
      ['يُحفظ طلبك على متصفحك أولاً. لا يصل إلى المتجر إلا عندما تضغط «أرسل الطلب عبر واتساب» وترسل الرسالة بنفسك.', 'رسالة واتساب تمرّ عبر خدمة واتساب (شركة Meta) وتخضع لسياسة الخصوصية الخاصة بها.'],
      ['Your order is first kept in your browser. It reaches the store only when you tap “Send the order on WhatsApp” and send the message yourself.', 'The WhatsApp message goes through WhatsApp (Meta) and is covered by its own privacy policy.']],
    ['الدفع', 'Payment',
      ['لا يوجد دفع إلكتروني على الموقع، ولا نطلب أو نحفظ بيانات أي بطاقة. يؤكّد المتجر طريقة الدفع معك عند تأكيد الطلب.'],
      ['There is no online payment on this site, and we never ask for or store card details. The store confirms the payment method with you when it confirms the order.']],
    ['ما يُحفظ على جهازك', 'What is kept on your device',
      ['يحفظ الموقع على متصفحك (التخزين المحلي) ما يلزم لعمله: اللغة التي اخترتها، محتويات السلة، المنتجات المحفوظة، وطلباتك التي جهّزتها من هذا الجهاز.', 'لا يضع الموقع ملفات تعريف ارتباط (cookies). يمكنك حذف هذه البيانات في أي وقت بمسح بيانات الموقع من إعدادات المتصفح.'],
      ['The site keeps in your browser (local storage) what it needs to work: the language you chose, your bag, your saved products, and the orders you prepared on this device.', 'The site sets no cookies. You can delete this data at any time by clearing the site’s data in your browser settings.']],
    ['إذا أنشأت حساباً', 'If you create an account',
      ['الحساب اختياري. في هذه النسخة من الموقع يبقى الحساب على متصفحك وحده: الاسم والبريد الإلكتروني ورقم الموبايل، والطلبات التي ترسلها وأنت مسجّل الدخول. لا يصل إلى المتجر ولا إلى أي خادم.', 'كلمة السر تُحفظ بصيغة مشفّرة. يُحذف الحساب عندما تمسح بيانات الموقع من إعدادات المتصفح.'],
      ['An account is optional. In this copy of the site it stays in your own browser: your name, email and mobile number, and the orders you send while signed in. It reaches neither the store nor any server.', 'The password is kept in a one-way scrambled form. The account is deleted when you clear the site’s data in your browser settings.']],
    ['التتبع والإعلانات', 'Tracking and advertising',
      ['لا يستخدم الموقع أدوات تحليل أو تتبع أو إعلانات. الخطوط محفوظة ضمن الموقع نفسه ولا تُحمَّل من طرف آخر.'],
      ['The site uses no analytics, tracking or advertising tools. Its fonts are served from the site itself, not from a third party.']],
    ['أطراف أخرى', 'Other parties',
      ['شركة الاستضافة التي تشغّل الموقع قد تسجّل بيانات تقنية اعتيادية (مثل عنوان الإنترنت ووقت الزيارة) لأغراض الأمان والتشغيل.', 'روابط واتساب وإنستغرام وفيسبوك وخرائط Google تفتح خدمات خارجية لها سياساتها الخاصة.'],
      ['The hosting company that runs the site may record routine technical data (such as IP address and time of visit) for security and operation.', 'The WhatsApp, Instagram, Facebook and Google Maps links open outside services with their own policies.']],
    ['مدة الاحتفاظ', 'How long data is kept',
      ['تبقى بيانات السلة والطلبات على جهازك إلى أن تمسحها. يحتفظ المتجر بمحادثة الطلب على واتساب للمدة اللازمة لخدمة الطلب والالتزامات القانونية.'],
      ['Bag and order data stay on your device until you clear them. The store keeps the order conversation on WhatsApp for as long as needed to serve the order and meet legal duties.']],
    ['حقوقك', 'Your rights',
      ['يحق لك طلب الاطلاع على بياناتك لدى المتجر أو تصحيحها أو حذفها، وسحب موافقتك، وفق قانون حماية البيانات الشخصية الأردني رقم 24 لسنة 2023.', 'للشكاوى يمكنك مراجعة وحدة حماية البيانات الشخصية في وزارة الاقتصاد الرقمي والريادة.'],
      ['You may ask to see, correct or delete the data the store holds about you, and withdraw your consent, under Jordan’s Personal Data Protection Law No. 24 of 2023.', 'For complaints you may contact the Personal Data Protection Unit at the Ministry of Digital Economy and Entrepreneurship.']],
    ['التواصل', 'Contact', ['لأي طلب يخص بياناتك تواصل مع المتجر عبر واتساب أو الهاتف المذكورين في صفحة «زورونا».'], ['For any request about your data, contact the store on the WhatsApp or phone number shown on the “Visit us” page.']],
  ],
};

export const TERMS = {
  title: ['الشروط والأحكام', 'Terms & Conditions'],
  intro: ['باستخدامك الموقع أو إرسال طلب فأنت توافق على هذه الشروط.', 'By using the site or sending an order you agree to these terms.'],
  sections: [
    ['متجر مستقل وعلامات تجارية', 'Independent store and trademarks', ['{notice}', 'تُذكر أسماء المنتجات والعلامات لوصف المنتج فقط.'], ['{notice}', 'Product and brand names are used only to describe the product.']],
    ['المنتجات والأسعار', 'Products and prices',
      ['الأسعار بالدينار الأردني كما نشرها المتجر، وقد تتغير أو ينتهي العرض دون إشعار مسبق. السعر المعتمد هو ما يؤكّده المتجر عند تأكيد طلبك.', 'صور المنتجات توضيحية، وقد يختلف اللون أو التفاصيل عن المنتج الفعلي.'],
      ['Prices are in Jordanian dinars as posted by the store and may change, or an offer may end, without notice. The price that applies is the one the store confirms with your order.', 'Product photos are illustrative; colour and details may differ from the actual product.']],
    ['الطلبات', 'Orders',
      ['ما ترسله عبر الموقع هو طلب شراء وليس عقداً نهائياً. يصبح الطلب مؤكداً عندما يتواصل معك المتجر ويؤكّد التوفر والسعر والتوصيل.'],
      ['What you send through the site is a request to buy, not a final contract. The order is confirmed when the store contacts you and confirms availability, price and delivery.']],
    ['الدفع', 'Payment', ['لا يوجد دفع إلكتروني على الموقع. طريقة الدفع كما يؤكّدها المتجر.'], ['There is no online payment on the site. The payment method is as confirmed by the store.']],
    ['التوصيل والاستلام', 'Delivery and pickup',
      ['أعلن المتجر أن التوصيل يتم خلال 24–48 ساعة. رسوم التوصيل ومناطقه كما يؤكّدها المتجر عند تأكيد الطلب. يمكن الاستلام من أحد الفرعين.'],
      ['The store has announced delivery within 24–48 hours. The delivery fee and areas are as confirmed by the store with your order. You may also collect from either branch.']],
    ['الاستبدال والإرجاع والكفالة', 'Exchange, returns and warranty',
      ['بحسب ما يؤكّده المتجر وبحسب الفاتورة وقوانين حماية المستهلك النافذة في الأردن.'],
      ['As confirmed by the store, and according to the invoice and the consumer protection laws in force in Jordan.']],
    ['الاستخدام المقبول', 'Acceptable use', ['يُمنع استخدام الموقع لإرسال طلبات وهمية أو بيانات غير صحيحة أو لأي غرض مخالف للقانون.'], ['The site must not be used to send fake orders, false details, or for any unlawful purpose.']],
    ['حدود المسؤولية', 'Limitation of liability', ['نحرص على دقة المعلومات، لكن قد تقع أخطاء في الأسعار أو الأوصاف. في هذه الحالة يُبلغك المتجر قبل تأكيد الطلب ولك أن تلغيه.'], ['We take care to keep information accurate, but errors in prices or descriptions can happen. In that case the store tells you before confirming the order and you may cancel it.']],
    ['القانون المطبّق', 'Governing law', ['تخضع هذه الشروط لقوانين المملكة الأردنية الهاشمية.'], ['These terms are governed by the laws of the Hashemite Kingdom of Jordan.']],
    ['التواصل', 'Contact', ['عبر واتساب أو الهاتف المذكورين في صفحة «زورونا».'], ['On the WhatsApp or phone number shown on the “Visit us” page.']],
  ],
};

// With Google measurement switched on in the admin, two sections of the policy say so. They are
// picked by their English heading, so a renamed heading fails the check in tests/check.mjs.
export const WITH_MEASUREMENT = {
  'What is kept on your device': [
    ['يحفظ الموقع على متصفحك (التخزين المحلي) ما يلزم لعمله: اللغة التي اخترتها، محتويات السلة، المنتجات المحفوظة، طلباتك التي جهّزتها من هذا الجهاز، واختيارك بشأن القياس.', 'ملفات تعريف الارتباط (cookies) الخاصة بالقياس تضعها أدوات Google فقط، وبعد أن تضغط «موافق» وليس قبل ذلك. يمكنك حذف هذه البيانات في أي وقت بمسح بيانات الموقع من إعدادات المتصفح.'],
    ['The site keeps in your browser (local storage) what it needs to work: the language you chose, your bag, your saved products, the orders you prepared on this device, and your choice about measurement.', 'Measurement cookies are set only by Google’s tools, and only after you tap “Accept”, never before. You can delete this data at any time by clearing the site’s data in your browser settings.']],
  'Tracking and advertising': [
    ['إذا وافقت، نستخدم Google Analytics وقياس إعلانات Google لنعرف كيف يصل الزوار إلى الموقع وأي إعلان أوصل إلى طلب. يصل إلى Google رقم الطلب والمنتجات والمجموع وبيانات تقنية عن الزيارة، ولا نرسل اسمك أو رقم هاتفك أو عنوانك.', 'لا نستخدم الإعلانات المخصّصة. إن اخترت «لا، شكرًا» لا يُطلب شيء من Google. يمكنك تغيير اختيارك في أي وقت من «خيارات القياس» أسفل الموقع.'],
    ['If you agree, we use Google Analytics and Google Ads measurement to see how people find the site and which ad led to an order. Google receives the order number, the products, the total and technical details of the visit. We do not send your name, phone number or address.', 'We do not use personalised ads. If you choose “No thanks”, nothing is requested from Google. You can change your choice at any time under “Measurement choices” at the bottom of the site.']],
};
export const privacyFor = (measured) => (measured ? { ...PRIVACY, sections: PRIVACY.sections.map((sec) => (WITH_MEASUREMENT[sec[1]] ? [sec[0], sec[1], ...WITH_MEASUREMENT[sec[1]]] : sec)) } : PRIVACY);
