// What the live site says differently. There the checkout sends the order to the shop's own server, so the
// shop has it at once, and WhatsApp is only for questions. The Worker imports this file, and the live build of
// the pages calls goLive(). The hosted and demo copies keep the WhatsApp wording.
import { TEXT } from './site-text.js';
import { PRIVACY, WITH_MEASUREMENT } from './legal.js';

export const LIVE_TEXT = {
  'checkout.intro': ['املأ بياناتك وأرسل الطلب. يصل إلى المتجر مباشرة ويتواصل معك لتأكيده. لا يوجد دفع إلكتروني على الموقع.', 'Fill in your details and send the order. The store receives it at once and contacts you to confirm it. There is no online payment on this site.'],
  'order.title': ['وصل طلبك', 'Your order was received'],
  'order.next': ['وصل طلبك إلى رينج هوم، وسيتواصل معك المتجر لتأكيد التوفر والسعر والتوصيل. لا داعي لإرساله مرة أخرى.', 'Range Home has your order and will contact you to confirm availability, price and delivery. There is no need to send it again.'],
  'order.send': ['اسأل عن الطلب عبر واتساب', 'Ask about the order on WhatsApp'],
};
const HOW = ['كيف يصل الطلب إلى المتجر', 'How the order reaches the store',
  ['عندما تضغط «تأكيد الطلب» يُحفظ الطلب في قاعدة بيانات الموقع على خدمات Cloudflare، ويراه المتجر في لوحة التحكم المحمية بكلمة سر.', 'لينتبه المتجر للطلب الجديد قد يصله تنبيه على أجهزته عبر خدمة الإشعارات في المتصفح (Google أو Apple أو Mozilla أو Microsoft)، أو رسالة عبر تلغرام. تنبيه الهاتف ورسالة تلغرام فيهما رقم الطلب وما طُلب فيه فقط، دون اسمك أو رقمك أو عنوانك. وإذا فعّل المتجر البريد، تصل نسخة كاملة من الطلب إلى بريده هو عبر خدمة Resend.', 'إن اخترت مراسلتنا عبر واتساب فالرسالة تمرّ عبر خدمة واتساب (شركة Meta) وتخضع لسياسة الخصوصية الخاصة بها.'],
  ['When you press “Confirm order”, the order is kept in the site’s database on Cloudflare, and the store sees it in its password-protected panel.', 'To notice a new order, the store may receive an alert on its devices through the browser’s notification service (Google, Apple, Mozilla or Microsoft), or a message through Telegram. The phone alert and the Telegram message hold only the order number and what was ordered, never your name, number or address. If the store turns email on, a full copy of the order goes to its own inbox through Resend.', 'If you choose to message us on WhatsApp, the message goes through WhatsApp (Meta) and is covered by its own privacy policy.']];
const KEPT = ['مدة الاحتفاظ', 'How long data is kept',
  ['تبقى الطلبات في لوحة التحكم إلى أن يحذفها المتجر، ويحتفظ بها للمدة اللازمة لخدمة الطلب والالتزامات القانونية. نسخة الطلب والسلة على جهازك تبقى إلى أن تمسحها.', 'لمنع الإساءة يَعُدّ الموقع المحاولات من كل عنوان إنترنت بشكل مشفّر، ويُحذف العدّ خلال يوم.'],
  ['Orders stay in the panel until the store deletes them, for as long as needed to serve the order and meet legal duties. The copy of your order and your bag on your device stay until you clear them.', 'To prevent abuse the site counts tries per internet address in scrambled form; the count is deleted within a day.']];
const ACCOUNT = ['إذا أنشأت حساباً', 'If you create an account',
      ['الحساب اختياري، والطلب كضيف يعمل دائماً. نحفظ الاسم والبريد الإلكتروني ورقم الموبايل إن أدخلته، والطلبات التي ترسلها وأنت مسجّل الدخول، في قاعدة بيانات الموقع على خدمات Cloudflare. يرى المتجر هذه البيانات في لوحة التحكم.', 'كلمة السر لا تُحفظ كما كتبتها، بل بصيغة مشفّرة لا يمكن قراءتها. وإذا طلبت كلمة سر جديدة، يصلك الرابط على بريدك عبر خدمة Resend إن كان المتجر قد فعّلها.', 'عند تسجيل الدخول فقط يُنشأ ملف تعريف ارتباط (cookie) واحد مدته 7 أيام، ويُحذف عند تسجيل الخروج. يبقى حسابك إلى أن تطلب حذفه.'],
      ['An account is optional, and ordering as a guest always works. We keep your name, email, mobile number if you enter one, and the orders you send while signed in, in the site’s database on Cloudflare. The store sees these details in its admin panel.', 'Your password is never kept as you typed it, only in a one-way scrambled form that cannot be read back. If you ask for a new password, the link reaches your email through Resend, when the store has turned that on.', 'One cookie is created, only when you sign in. It lasts 7 days and is deleted when you sign out. Your account stays until you ask for it to be deleted.']];
const NO_COOKIES = [['لا يضع الموقع ملفات تعريف ارتباط (cookies). ', 'لا يضع الموقع ملفات تعريف ارتباط (cookies) إلا عند تسجيل الدخول إلى حساب. '], ['The site sets no cookies. ', 'The site sets no cookies unless you sign in to an account. ']];
const made = [...NO_COOKIES, ['وطلباتك التي جهّزتها من هذا الجهاز', 'ونسخة من طلباتك من هذا الجهاز'], ['طلباتك التي جهّزتها من هذا الجهاز', 'نسخة من طلباتك من هذا الجهاز'], ['the orders you prepared on this device', 'a copy of the orders you sent from this device']];
const reword = (list) => list.map((text) => made.reduce((s, [from, to]) => s.replace(from, to), text));
export function goLive() {
  Object.assign(TEXT, LIVE_TEXT);
  PRIVACY.sections = PRIVACY.sections.map((sec) => (sec[1] === HOW[1] ? HOW : sec[1] === KEPT[1] ? KEPT : sec[1] === ACCOUNT[1] ? ACCOUNT : sec[1] === 'What is kept on your device' ? [sec[0], sec[1], reword(sec[2]), reword(sec[3])] : sec));
  const device = WITH_MEASUREMENT['What is kept on your device'];
  WITH_MEASUREMENT['What is kept on your device'] = device.map(reword);
}
