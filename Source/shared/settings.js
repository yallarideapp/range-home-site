// Shipped store details. Every value below was read from instagram.com/rangehome1 on
// 18 Dec 2026 (bio, link sheet, post captions). See Documents/SOURCES.md.
// Delivery fees and payment terms were NOT published by the store, so they ship empty.
import { THEME } from './theme.js';

export const SETTINGS = {
  phone: '0771200200',
  whatsapp: '962771200200',
  instagram: 'https://www.instagram.com/rangehome1/',
  facebook: 'https://www.facebook.com/343741839011378',
  followers: '266K',
  hours: { ar: 'يومياً من 10 صباحاً حتى 11:30 ليلاً · الجمعة من 2 ظهراً حتى 11:30 ليلاً', en: 'Daily 10:00 am – 11:30 pm · Friday 2:00 pm – 11:30 pm' },
  branches: [
    { id: 'madina', ar: 'فرع شارع المدينة المنورة', en: 'Al-Madina Al-Munawara Street branch', addrAr: 'شارع المدينة المنورة، مقابل مستشفى ابن الهيثم', addrEn: 'Al-Madina Al-Munawara St., opposite Ibn Al-Haytham Hospital', map: 'https://maps.app.goo.gl/JWbRLhtRmR1ko69P7', phone: '', hoursAr: '', hoursEn: '' },
    { id: 'marj', ar: 'فرع مرج الحمام', en: 'Marj Al-Hamam branch', addrAr: 'مرج الحمام، بجانب دوار الشوابكة', addrEn: 'Marj Al-Hamam, next to Al-Shawabkeh Circle', map: 'https://maps.app.goo.gl/sR6KFYsNnYgueCoX8', phone: '', hoursAr: '', hoursEn: '' },
  ],
  // Fils. null = the store confirms the fee with the customer.
  delivery: { amman: null, other: null },
  adminLink: true,    // the "admin panel" button at the top of every page; the owner hides it before customers come
  concept: true,      // shows the "concept preview" bar and keeps search engines out
  ordersOn: true,     // the checkout form; off = WhatsApp buttons only
  announce: { on: false, ar: '', en: '' },
  feature: { on: true, cat: 'ramadan' },
  // A campaign with a countdown on the home page. Off until the store runs one. minimum is in fils.
  campaign: { on: false, ar: '', en: '', start: '', end: '', minimum: null, branch: '', approval: '', rulesAr: '', rulesEn: '' },
  motion: { doors: true, banner: true },   // the opening doors, and the banner moving on its own
  theme: { ...THEME },
  tracking: { gaId: '', adsId: '', adsOrderLabel: '', adsContactLabel: '' },
};
