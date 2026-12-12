/* Core: templating, API + offline queue, modal, toast, sound, print, router, chrome. No frameworks. */
(function () {
  'use strict';
  var A = window.A = { views: {}, act: {}, inp: {}, cache: {}, S: {}, lang: 'en', online: true, view: null };

  /* ---------------------------------------------------------------- safe html templating */
  function Safe(s) { this.s = s; }
  function raw(s) { return new Safe(String(s == null ? '' : s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toH(v) {
    if (v == null || v === false || v === true) return '';
    if (v instanceof Safe) return v.s;
    if (Array.isArray(v)) return v.map(toH).join('');
    return esc(v);
  }
  function html(st) {
    var out = st[0];
    for (var i = 1; i < st.length; i++) out += toH(arguments[i]) + st[i];
    return new Safe(out);
  }
  A.html = html; A.raw = raw; A.esc = esc; A.Safe = Safe;
  function setHtml(el, v) { el.innerHTML = v instanceof Safe ? v.s : esc(v); return el; }
  A.setHtml = setHtml;
  var $ = A.$ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = A.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------------------------------------------------------------- icons */
  var P = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    chef: '<path d="M6 14.5V20h12v-5.5"/><path d="M7 14.5a4.2 4.2 0 0 1-1.2-8 4.5 4.5 0 0 1 8.3-1.6 4.2 4.2 0 0 1 4.2 5.6 4.2 4.2 0 0 1-2.3 4"/><path d="M6 17.5h12"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
    menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
    book: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M7 8h2M15 8h2"/>',
    speaker: '<path d="M11 5 6 9H3v6h3l5 4zM15.5 9a4.2 4.2 0 0 1 0 6M18.5 6a8.5 8.5 0 0 1 0 12"/>',
    receipt: '<path d="M6 2.5h12v19l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 12h.01M18 12h.01"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8"/>',
    chart: '<path d="M5 20V11M11 20V4M17 20v-6M3 20h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.5c2 .7 3.5 2.4 3.5 5.5"/>',
    store: '<path d="M3 9l2-5h14l2 5M3 9h18M3 9v1a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 13v8h14v-8M10 21v-5h4v5"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
    wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 5.1A9.8 9.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.3 6.4A17 17 0 0 0 2 12s3.5 7 10 7a9.700 9.700 0 0 0 4-.9M9.9 9.9a3 3 0 0 0 4.200 4.200"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', flame: '<path d="M12 3c1 4 5 5.500 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 2 2-1-3 0-5 1-8z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.400 3.600-7 8-7s8 2.600 8 7"/>', seat: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500"/>',
    bowl: '<path d="M3 12h18a9 9 0 0 1-18 0zM8 8c0-1.500 1-1.500 1-3M12 8c0-1.500 1-1.500 1-3M16 8c0-1.500 1-1.500 1-3"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4M4 13a8 8 0 0 0 14 4M4 4v4h4M20 20v-4h-4"/>',
    logout: '<path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/>', share: '<circle cx="6" cy="12" r="2.500"/><circle cx="18" cy="6" r="2.500"/><circle cx="18" cy="18" r="2.500"/><path d="m8.200 11 7.600-4M8.200 13l7.600 4"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8zM7.500 7.500h.01"/>', percent: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.500"/><circle cx="17" cy="17" r="2.500"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', ban: '<circle cx="12" cy="12" r="9"/><path d="M5.600 5.600l12.800 12.800"/>',
    swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>', bag: '<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>', bike: '<circle cx="6" cy="16" r="3.500"/><circle cx="18" cy="16" r="3.500"/><path d="M6 16l4-8h5l3 8M9 8H7"/>',
    heart: '<path d="M12 20s-8-5-8-11a4.500 4.500 0 0 1 8-2.800A4.500 4.500 0 0 1 20 9c0 6-8 11-8 11z"/>', link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>',
    fb: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12.500 3 3 5-6"/>'
  };
  function I(n, cls) { return raw('<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>'); }
  A.I = I;
  var WA_PATH = 'M12 2a10 10 0 0 0-8.600 15.100L2 22l5-1.300A10 10 0 1 0 12 2zm5.200 14.200c-.2.600-1.300 1.200-1.800 1.200-.5.100-1 .2-3.300-.7-2.800-1.200-4.600-4-4.700-4.200-.1-.2-1.100-1.500-1.100-2.800s.7-2 1-2.300c.2-.3.5-.3.700-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.200.1.300 0 .5l-.3.500-.4.400c-.1.200-.3.300-.1.600.2.300.8 1.300 1.700 2.100 1.100 1 2.100 1.300 2.400 1.500.3.100.5.100.6-.1l.9-1c.2-.3.4-.2.6-.1l1.900.9c.3.100.5.200.5.300.1.200.1.800-.1 1.400z';
  A.WA = raw('<svg viewBox="0 0 24 24"><path d="' + WA_PATH + '"/></svg>');

  /* ---------------------------------------------------------------- i18n (EN / বাং) */
  var BN = {
    'Live': 'লাইভ', 'Kitchen': 'রান্নাঘর', 'Tables': 'টেবিল', 'Notices': 'নোটিস', 'More': 'আরও',
    'Live floor': 'লাইভ ফ্লোর', 'Kitchen display': 'কিচেন ডিসপ্লে', 'Tables & QR': 'টেবিল ও QR', 'Notifications': 'নোটিফিকেশন',
    'Order book': 'অর্ডার বুক', 'Table bookings': 'টেবিল বুকিং', 'Cash closing': 'ক্যাশ ক্লোজিং', 'Menu': 'মেনু',
    'Stock & ingredients': 'স্টক ও উপকরণ', 'Accounts': 'হিসাব', 'Staff & attendance': 'স্টাফ ও হাজিরা', 'Team': 'টিম',
    'Branches': 'শাখা', 'Guests & offers': 'অতিথি ও অফার', 'Rating': 'রেটিং', 'Website & domain': 'ওয়েবসাইট ও ডোমেইন',
    'Settings': 'সেটিংস', 'Offline mode': 'অফলাইন মোড', 'Video guide': 'ভিডিও গাইড', 'Log out': 'লগ আউট',
    'Daily work': 'দৈনন্দিন কাজ', 'Orders & bills': 'অর্ডার ও বিল', 'Menu & stock': 'মেনু ও স্টক', 'Business & team': 'ব্যবসা ও টিম',
    'Guests & marketing': 'অতিথি ও মার্কেটিং', 'Setup & help': 'সেটআপ ও সাহায্য',
    'QR orders': 'QR অর্ডার', "Day's report": 'আজকের রিপোর্ট', 'New order': 'নতুন অর্ডার', "Today's sales": 'আজকের বিক্রি',
    'In the kitchen': 'রান্নাঘরে', 'Unpaid bills': 'বাকি বিল', 'Average cooking time': 'গড় রান্নার সময়', 'Guests seated': 'অতিথি বসে আছেন',
    'No open orders right now': 'এখন কোনো খোলা অর্ডার নেই', 'Dine-in': 'ডাইন-ইন', 'Parcel': 'পার্সেল', 'Delivery': 'ডেলিভারি',
    'Send to the kitchen': 'রান্নাঘরে পাঠান', 'Search dishes...': 'খাবার খুঁজুন...', 'Orders': 'অর্ডার', 'Dishes': 'খাবার',
    'Take payment / Bill': 'বিল / পেমেন্ট নিন', 'Mark Paid & Print Bill': 'পরিশোধ ও বিল প্রিন্ট', 'Cash': 'নগদ', 'Due': 'বাকি',
    'Accept & Cook': 'গ্রহণ ও রান্না', 'Ready': 'তৈরি', 'Served': 'পরিবেশিত', 'New': 'নতুন', 'Cooking': 'রান্না হচ্ছে', 'All': 'সব',
    'Used up': 'শেষ', 'Full screen': 'ফুল স্ক্রিন', 'The kitchen is clear': 'রান্নাঘর খালি', 'Free': 'খালি',
    'Print all QR codes': 'সব QR প্রিন্ট', 'Add tables': 'টেবিল যোগ', 'Calling': 'ডাকছে', 'Save': 'সংরক্ষণ', 'Cancel': 'বাতিল',
    'Close': 'বন্ধ', 'Back': 'পিছনে', 'Delete': 'মুছুন', 'Edit': 'সম্পাদনা', 'Add': 'যোগ করুন', 'Search': 'খুঁজুন',
    'Delete selected': 'নির্বাচিত মুছুন', 'Clear all': 'সব মুছুন', 'No notifications': 'কোনো নোটিফিকেশন নেই',
    'Today': 'আজ', 'Yesterday': 'গতকাল', '7 days': '৭ দিন', '30 days': '৩০ দিন', 'This month': 'এই মাস',
    'Total collected': 'মোট আদায়', 'Profit': 'লাভ', 'Food sales': 'খাবার বিক্রি', 'Net sales': 'নিট বিক্রি', 'Food cost': 'খাবারের খরচ',
    'Other expenses': 'অন্যান্য খরচ', 'Daily sales': 'দৈনিক বিক্রি', 'Busy hours': 'ব্যস্ত সময়', 'Top sellers': 'সেরা বিক্রি',
    'Expense book': 'খরচের খাতা', 'Add expense': 'খরচ যোগ', 'Staff': 'স্টাফ', 'Add staff': 'স্টাফ যোগ', "Today's attendance": 'আজকের হাজিরা',
    'Month': 'মাস', 'Salaries': 'বেতন', 'Pay salary': 'বেতন দিন', 'Team member': 'টিম সদস্য', 'Add team member': 'টিম সদস্য যোগ',
    'New branch': 'নতুন শাখা', 'Guest list': 'অতিথির তালিকা', 'Coupons': 'কুপন', 'Guest ratings': 'অতিথির রেটিং',
    'Copy link': 'লিংক কপি', 'View': 'দেখুন', 'Restaurant & menu': 'রেস্টুরেন্ট ও মেনু', 'Bill & payments': 'বিল ও পেমেন্ট',
    'Printer': 'প্রিন্টার', 'Online orders & bookings': 'অনলাইন অর্ডার ও বুকিং', 'Points & happy hour': 'পয়েন্ট ও হ্যাপি আওয়ার',
    'Guest Wi-Fi': 'গেস্ট ওয়াই-ফাই', 'Sync now': 'এখনই সিংক', 'Take a booking': 'বুকিং নিন', 'Open drawer': 'ড্রয়ার খুলুন',
    'Close the cash': 'ক্যাশ বন্ধ করুন', 'Alerts — on this device': 'অ্যালার্ট — এই ডিভাইসে', 'Test sound': 'শব্দ পরীক্ষা',
    'Order sound': 'অর্ডারের শব্দ', 'Test print': 'টেস্ট প্রিন্ট', 'Menu & dishes': 'মেনু ও খাবার', 'Section': 'বিভাগ', 'Dishes ': 'খাবার',
    'Ingredients': 'উপকরণ', 'Recipes': 'রেসিপি', 'Stock book': 'স্টক বুক', 'People': 'মানুষ', 'Owner': 'মালিক'
  };
  function t(s) { return (A.lang === 'bn' && BN[s]) || s; }
  A.t = t;
  A.setLang = function (l) { A.lang = l === 'bn' ? 'bn' : 'en'; try { localStorage.setItem('lang', A.lang); } catch (e) { } document.documentElement.lang = A.lang; };

  /* ---------------------------------------------------------------- formatting */
  function n2(v) { v = Number(v) || 0; return Math.round(v * 100) / 100; }
  function money(v) { return '৳' + n2(v).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function tk(v) { return n2(v).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONF = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function dlong(d) { if (!d) return ''; var p = d.slice(0, 10).split('-'); return +p[2] + ' ' + MON[+p[1] - 1] + ', ' + p[0]; }
  function dshort(d) { var p = d.slice(0, 10).split('-'); return +p[2] + ' ' + MON[+p[1] - 1]; }
  function mlong(m) { var p = m.split('-'); return MONF[+p[1] - 1] + ' ' + p[0]; }
  function time12(s) {
    if (!s) return ''; var h = +s.slice(11, 13), m = s.slice(14, 16), ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m + ' ' + ap;
  }
  function hm12(hhmm) { var h = +hhmm.slice(0, 2), ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + hhmm.slice(3, 5) + ' ' + ap; }
  function parseTs(s) { return new Date(s.replace(' ', 'T')).getTime(); }
  var skew = { base: Date.now(), at: Date.now() };
  function setServerTime(s) { if (s) skew = { base: parseTs(s), at: Date.now() }; }
  function srvNow() { return skew.base + (Date.now() - skew.at); }
  function elapsedMin(s) { return s ? Math.max(0, Math.floor((srvNow() - parseTs(s)) / 60000)) : 0; }
  function elapsedTxt(m) { return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; }
  function isoDate(d) { var x = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return x.toISOString().slice(0, 10); }
  function srvToday() { return isoDate(new Date(srvNow())); }
  function addDays(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); }
  A.money = money; A.tk = tk; A.n2 = n2; A.dlong = dlong; A.dshort = dshort; A.mlong = mlong; A.time12 = time12; A.hm12 = hm12;
  A.elapsedMin = elapsedMin; A.elapsedTxt = elapsedTxt; A.setServerTime = setServerTime; A.today = srvToday; A.addDays = addDays; A.srvNow = srvNow;
  A.parseTs = parseTs;

  /* ---------------------------------------------------------------- storage helpers */
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lss(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function lsj(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function lssj(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  A.ls = ls; A.lss = lss; A.lsj = lsj; A.lssj = lssj;
  function uuid() { var a = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  A.uuid = uuid;

  /* ---------------------------------------------------------------- API + offline queue */
  var csrf = (document.querySelector('meta[name=csrf-token]') || {}).content || '';
  A.csrf = csrf;
  function NetErr(m) { var e = new Error(m || 'No internet'); e.net = true; return e; }
  function api(method, url, body, opt) {
    opt = opt || {};
    var h = { 'X-CSRF-Token': csrf, 'X-Client-Ts': String(Date.now()) };
    if (opt.op) h['X-Op-Id'] = opt.op;
    var init = { method: method, headers: h, credentials: 'same-origin' };
    if (body instanceof FormData) init.body = body;
    else if (body !== undefined && body !== null) { h['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    return fetch(url, init).then(function (r) {
      A.online = true; setSync();
      if (r.status === 401) { location.href = '/login'; throw new Error('Signed out'); }
      return r.json().catch(function () { return { ok: false, error: 'Bad answer from server' }; }).then(function (d) {
        if (!r.ok || d.ok === false) { var e = new Error(d.error || 'Something went wrong'); e.status = r.status; throw e; }
        return d;
      });
    }, function () { A.online = false; setSync(); throw NetErr(); });
  }
  A.api = api;
  A.get = function (u) { return api('GET', u); };
  A.post = function (u, b) { return api('POST', u, b === undefined ? {} : b); };
  A.put = function (u, b) { return api('PUT', u, b); };
  A.del = function (u) { return api('DELETE', u); };

  var Q = A.Q = { get: function () { return lsj('q', []); }, set: function (v) { lssj('q', v); setSync(); }, failed: function () { return lsj('qf', []); } };
  function setSync() {
    var d = document.getElementById('syncDot'); if (!d) return;
    var pending = Q.get().length;
    d.className = 'sync' + (!A.online ? ' off' : (pending || A.syncing ? ' syncing' : ''));
    d.title = !A.online ? 'Offline' : (pending || A.syncing ? 'Syncing' : 'Online');
  }
  A.setSync = setSync;

  /* A.mutate: like api() but if the internet is down the action is queued and replayed later (each carries a unique id so it is never done twice). */
  A.mutate = function (method, url, body, desc) {
    var op = uuid();
    if (A.online === false && !navigator.onLine) return Promise.resolve(queueIt(method, url, body, desc, op));
    return api(method, url, body, { op: op }).then(function (r) { return r; }, function (e) {
      if (e.net) return queueIt(method, url, body, desc, op);
      throw e;
    });
  };
  function queueIt(method, url, body, desc, op) {
    if (body && body.client_uuid && !body.ticket_no) {
      var dev = +ls('dev', '1') || 1, c = (+ls('tk' + dev, '0') || 0) + 1; lss('tk' + dev, String(c));
      body.device_no = dev; body.ticket_no = 9000 + dev * 100 + c;
      if (desc && desc.order) desc.order.ticket_no = body.ticket_no;
    }
    var q = Q.get(); q.push({ op: op, method: method, url: url, body: body, ts: Date.now(), desc: desc || null });
    Q.set(q);
    if (desc && A.cache.live) { applyDesc(A.cache.live, desc); lssj('c:live', A.cache.live); }
    A.toast(t('Saved on this device — will send when online'));
    return { ok: true, queued: true };
  }
  function applyDesc(live, d) {
    if (!live || !d) return live;
    var find = function (ref) { return (live.orders || []).filter(function (o) { return ref === (o.id ? String(o.id) : 'u:' + o.client_uuid) || ref === 'u:' + o.client_uuid; })[0]; };
    if (d.type === 'order') {
      if (!find('u:' + d.order.client_uuid)) { live.orders.unshift(d.order); live.kpi.kitchen++; live.new_count = (live.new_count || 0) + 1; }
    } else if (d.type === 'status') {
      var o = find(d.ref); if (o) { o.status = d.status; if (d.status === 'cooking') live.kpi.kitchen = Math.max(0, live.kpi.kitchen); }
    } else if (d.type === 'done') {
      var o2 = find(d.ref); if (o2) o2.items.forEach(function (i) { if (i.id === d.item) i.done = d.done ? 1 : 0; });
    } else if (d.type === 'pay') {
      var o3 = find(d.ref); if (o3) { live.orders = live.orders.filter(function (x) { return x !== o3; }); live.kpi.sales = n2(live.kpi.sales + o3.total); live.kpi.bills++; }
    } else if (d.type === 'dismiss') {
      (live.tables || []).forEach(function (tb) { if (tb.id === d.table) { tb.call_waiter = tb.call_bill = 0; tb.state = 'free'; } });
    }
    return live;
  }
  A.applyDesc = applyDesc;
  A.syncing = false;
  A.sync = function (manual) {
    if (A.syncing) return Promise.resolve();
    var q = Q.get();
    if (!q.length) { if (manual) A.toast(t('Everything is up to date')); return Promise.resolve(); }
    A.syncing = true; setSync();
    var step = function () {
      var q2 = Q.get();
      if (!q2.length) return Promise.resolve();
      var it = q2[0];
      return api(it.method, it.url, it.body, { op: it.op }).then(function () { var x = Q.get(); x.shift(); Q.set(x); return step(); }, function (e) {
        if (e.net) throw e;
        var x = Q.get(); x.shift(); Q.set(x);
        var f = lsj('qf', []); f.push({ method: it.method, url: it.url, err: e.message, ts: it.ts, desc: it.desc }); lssj('qf', f.slice(-30));
        return step();
      });
    };
    return step().then(function () { A.syncing = false; setSync(); A.lss('lastSync', String(Date.now())); if (manual || true) A.toast(t('Synced')); A.refreshView && A.refreshView(); }, function () { A.syncing = false; setSync(); });
  };
  window.addEventListener('online', function () { A.online = true; setSync(); A.sync(); });
  window.addEventListener('offline', function () { A.online = false; setSync(); });

  /* cached GET: remember last good copy for offline use */
  A.load = function (key, url) {
    return api('GET', url).then(function (d) { A.cache[key] = d; lssj('c:' + key, d); lss('cacheAt', String(Date.now())); return d; }, function (e) {
      if (!e.net) throw e;
      var c = A.cache[key] || lsj('c:' + key, null);
      if (!c) throw e;
      A.cache[key] = c; return c;
    });
  };

  /* ---------------------------------------------------------------- toast & confirm */
  A.toast = function (msg, err) {
    var box = $('#toasts'); if (!box) return;
    var el = document.createElement('div'); el.className = 'toast' + (err ? ' err' : '');
    el.innerHTML = (err ? '' : '<span>✓</span>') ; var s = document.createElement('span'); s.textContent = String(msg); el.appendChild(s);
    box.appendChild(el); setTimeout(function () { el.remove(); }, err ? 4200 : 2400);
  };
  A.err = function (e) { A.toast(e && e.message ? e.message : String(e), true); };
  A.confirm = function (msg, okLabel, danger) {
    return new Promise(function (res) {
      var root = $('#confirm-root');
      var back = document.createElement('div'); back.className = 'mback'; back.style.zIndex = 150; back.style.alignItems = 'center';
      setHtml(back, html`<div class="modal" style="max-width:380px;border-radius:20px"><div class="mb"><p style="margin:4px 0 16px;font-size:15.5px">${msg}</p>
        <div class="row" style="justify-content:flex-end"><button class="btn" data-r="0">${t('Cancel')}</button><button class="btn ${danger === false ? 'primary' : 'primary'}" data-r="1" ${danger ? raw('style="background:#C62828;border-color:#C62828"') : ''}>${okLabel || 'OK'}</button></div></div></div>`);
      root.appendChild(back);
      var done = function (v) { back.remove(); res(v); };
      back.addEventListener('click', function (e) { var b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1'); else if (e.target === back) done(false); });
    });
  };

  /* ---------------------------------------------------------------- modal (single instance - never stacks) */
  var curModal = null;
  function closeModal(silent) {
    var m = curModal; if (!m) return; curModal = null;
    m.back.remove(); document.body.style.overflow = '';
    if (!silent && m.opt.onClose) m.opt.onClose();
  }
  A.closeModal = closeModal;
  A.modalOpen = function () { return !!curModal; };
  A.modal = function (opt) {
    closeModal(true);
    var back = document.createElement('div'); back.className = 'mback';
    var box = document.createElement('div'); box.className = 'modal' + (opt.wide ? ' wide' : ''); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    back.appendChild(box); $('#modal-root').appendChild(back); document.body.style.overflow = 'hidden';
    var ctl = { back: back, box: box, opt: opt };
    function draw() {
      var o = ctl.opt;
      setHtml(box, html`<div class="mh">${o.onBack ? html`<button class="icon-btn" data-m="back" aria-label="${t('Back')}">${I('back')}</button>` : ''}
        <h2>${o.title || ''}</h2><button class="icon-btn" data-m="close" aria-label="${t('Close')}">${I('x')}</button></div>
        <div class="mb"></div>${o.footer ? html`<div class="mf"></div>` : ''}`);
      var mb = $('.mb', box); setHtml(mb, o.body || '');
      if (o.footer) setHtml($('.mf', box), o.footer);
      if (o.onOpen) o.onOpen(box);
    }
    ctl.set = function (o2) { var sc = $('.mb', box) ? $('.mb', box).scrollTop : 0; ctl.opt = Object.assign({}, ctl.opt, o2); draw(); if (o2.keepScroll) $('.mb', box).scrollTop = sc; };
    ctl.close = function () { if (curModal === ctl) closeModal(); };
    ctl.body = function () { return $('.mb', box); };
    ctl.foot = function () { return $('.mf', box); };
    back.addEventListener('mousedown', function (e) { back._down = e.target === back; });
    back.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]');
      if (b) { if (b.dataset.m === 'close') ctl.close(); else if (ctl.opt.onBack) ctl.opt.onBack(); return; }
      if (e.target === back && back._down) ctl.close();
    });
    curModal = ctl; draw();
    return ctl;
  };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && curModal) { e.preventDefault(); closeModal(); } });

  /* ---------------------------------------------------------------- delegated events */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (el && A.act[el.dataset.act]) { if (el.tagName === 'A' && !el.dataset.native) e.preventDefault(); A.unlockSound(); A.act[el.dataset.act](el, e); return; }
    var a = e.target.closest('a[data-nav],a[href^="/"]:not([target]):not([data-native])');
    if (a && !e.ctrlKey && !e.metaKey && a.getAttribute('href') && /^\/[a-z]*$/.test(a.getAttribute('href')) && A.known(a.getAttribute('href'))) { e.preventDefault(); A.go(a.getAttribute('href')); }
  });
  ['input', 'change'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      var el = e.target.closest('[data-in]'); if (!el) return;
      var evs = (el.dataset.ev || 'input,change').split(','); if (evs.indexOf(ev) < 0) return;
      if (A.inp[el.dataset.in]) A.inp[el.dataset.in](el, e);
    });
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-submit]'); if (!f) return; e.preventDefault();
    if (A.act[f.dataset.submit]) A.act[f.dataset.submit](f, e);
  });
  A.fd = function (root) {
    var o = {};
    $$('[name]', root).forEach(function (el) {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else if (el.type !== 'file') o[el.name] = el.value;
    });
    return o;
  };
  A.busy = function (btn, p) {
    if (!btn) return p; btn.disabled = true; var done = function () { btn.disabled = false; };
    return p.then(function (v) { done(); return v; }, function (e) { done(); throw e; });
  };

  /* ---------------------------------------------------------------- sound (bell) */
  var ctx = null;
  A.unlockSound = function () { try { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (e) { } };
  A.soundOn = function () { return ls('snd', '1') === '1'; };
  A.bell = function (force) {
    if (!force && !A.soundOn()) return;
    A.unlockSound(); if (!ctx) return;
    var t0 = ctx.currentTime;
    [[880, 0], [1318, 0.18], [1046, 0.36]].forEach(function (n) {
      var o = ctx.createOscillator(), g = ctx.createGain(), o2 = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = n[0]; o2.type = 'triangle'; o2.frequency.value = n[0] * 2.01;
      g.gain.setValueAtTime(0.0001, t0 + n[1]); g.gain.exponentialRampToValueAtTime(0.35, t0 + n[1] + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + 0.9);
      o.connect(g); o2.connect(g); g.connect(ctx.destination); o.start(t0 + n[1]); o2.start(t0 + n[1]); o.stop(t0 + n[1] + 1); o2.stop(t0 + n[1] + 1);
    });
  };

  /* ---------------------------------------------------------------- printing (hidden frame - no pop-ups) */
  A.paper = function () { return ls('paper', '80'); };
  A.printDoc = function (body, opt) {
    opt = opt || {};
    var a4 = opt.a4, w = A.paper() === '58' ? 58 : 80, fs = w === 58 ? 11 : 12.5;
    var css = a4 ? '@page{size:A4;margin:12mm}body{font-family:Arial,sans-serif;color:#000;margin:0}'
      : '@page{size:' + w + 'mm auto;margin:0}body{font-family:"Courier New",monospace;width:' + (w - 8) + 'mm;margin:0 auto;padding:3mm 0;font-size:' + fs + 'px;color:#000}';
    css += '.c{text-align:center}.r{display:flex;justify-content:space-between;gap:6px}.b{font-weight:bold}hr{border:0;border-top:1px dashed #000;margin:6px 0}' +
      'h1{font-size:' + (fs + 4) + 'px;margin:2px 0}h2{font-size:' + (fs + 2) + 'px;margin:2px 0}table{width:100%;border-collapse:collapse}td,th{padding:1px 0;vertical-align:top;font-size:inherit;text-align:left}' +
      'td.n,th.n{text-align:right}.big{font-size:' + (fs + 10) + 'px;font-weight:bold}.qrs{display:grid;grid-template-columns:repeat(2,1fr);gap:10mm}.qc{border:1px solid #000;border-radius:6mm;padding:8mm;text-align:center;page-break-inside:avoid}' +
      '.qc svg{width:60mm;height:60mm}.qc h2{font-size:24px}.qc p{margin:2mm 0}' + (opt.css || '');
    var fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:' + (a4 ? '210mm' : w + 'mm') + ';height:1px;border:0;opacity:0;pointer-events:none';
    fr.setAttribute('aria-hidden', 'true');
    document.body.appendChild(fr);
    fr.onload = function () {
      try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { A.toast('Could not open the print dialog', true); }
      setTimeout(function () { fr.remove(); }, 90000);
    };
    fr.srcdoc = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Print</title><style>' + css + '</style></head><body>' + (body instanceof Safe ? body.s : body) + '</body></html>';
  };

  function setting(k) { return (A.boot && A.boot.settings && A.boot.settings[k]) || ''; }
  A.setting = setting;
  A.whereTxt = function (o) { return o.type === 'dine' ? 'Table ' + (o.table_name || '') : (o.type === 'delivery' ? 'Delivery' : 'Parcel'); };
  A.SRC = { counter: 'Waiter / counter', phone: 'By phone', foodpanda: 'Foodpanda', pathao: 'Pathao Food', app: 'Another app', qr: 'QR menu', online: 'Online menu' };
  A.METH = { cash: 'Cash', bkash: 'bKash', nagad: 'Nagad', card: 'Card', due: 'Due' };

  A.billHtml = function (o) {
    var s = A.boot.settings, line = function (a, b, cls) { return html`<div class="r ${cls || ''}"><span>${a}</span><span>${b}</span></div>`; };
    var items = o.items.map(function (i) {
      return html`<tr><td>${i.name}</td><td class="n">${i.qty}</td><td class="n">${tk(i.price)}</td><td class="n">${tk(i.price * i.qty)}</td></tr>`;
    });
    var sub = o.items.reduce(function (a, i) { return a + i.price * i.qty; }, 0);
    var paid = o.pay_status === 'paid' || o.pay_status === 'due';
    return html`<div class="c"><h1>${s.name}</h1>${s.address ? html`<div>${s.address}</div>` : ''}${s.phone ? html`<div>Tel: ${s.phone}</div>` : ''}</div><hr>
      <div class="r"><span>Bill #${o.ticket_no}</span><span>${A.whereTxt(o)}</span></div>
      <div>${dlong((o.paid_at || o.created_at))} ${time12(o.paid_at || o.created_at)}</div>
      ${o.guest_name || o.guest_mobile ? html`<div>${o.guest_name} ${o.guest_mobile}</div>` : ''}${o.address ? html`<div>${o.address}</div>` : ''}<hr>
      <table><tr><th>Item</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amt</th></tr>${items}</table><hr>
      ${line('Subtotal', tk(sub))}${o.discount > 0 ? line('Discount', '-' + tk(o.discount)) : ''}${o.coupon_amt > 0 ? line('Coupon ' + o.coupon_code, '-' + tk(o.coupon_amt)) : ''}
      ${o.points_amt > 0 ? line('Points used (' + o.points_used + ')', '-' + tk(o.points_amt)) : ''}${o.service > 0 ? line('Service charge', tk(o.service)) : ''}
      ${o.vat > 0 ? line('VAT', tk(o.vat)) : ''}${o.delivery_charge > 0 ? line('Delivery', tk(o.delivery_charge)) : ''}<hr>
      <div class="r b" style="font-size:1.3em"><span>TOTAL</span><span>Tk ${tk(o.total)}</span></div>
      ${paid ? html`<div class="r"><span>Paid by</span><span>${A.METH[o.pay_method] || o.pay_method}</span></div>${o.pay_method === 'cash' && o.cash_received > 0 ? html`${line('Cash received', tk(o.cash_received))}${line('Change', tk(Math.max(0, o.cash_received - o.total)))}` : ''}` : html`<div class="c">(not paid yet)</div>`}
      <hr><div class="c">Thank you! আবার আসবেন</div>`;
  };
  A.kotHtml = function (o) {
    return html`<div class="c"><h2>KITCHEN ORDER</h2><div class="big">#${o.ticket_no}</div><h2>${A.whereTxt(o)}</h2><div>${time12(o.created_at)} · ${t(A.SRC[o.source] || o.source)}</div></div><hr>
      ${o.items.map(function (i) { return html`<div class="b" style="font-size:1.25em">${i.qty} × ${i.name}</div>`; })}
      ${o.note ? html`<hr><div class="b">NOTE: ${o.note}</div>` : ''}<hr><div class="c">${A.boot.settings.name}</div>`;
  };
  A.printBill = function (o) { A.printDoc(A.billHtml(o)); };
  A.printKot = function (o) { A.printDoc(A.kotHtml(o)); };

  /* ---------------------------------------------------------------- router + chrome */
  var GROUPS = [['Daily work', ['live', 'kitchen', 'tables', 'notices']], ['Orders & bills', ['orders', 'bookings', 'cash']],
    ['Menu & stock', ['menu', 'stock']], ['Business & team', ['accounts', 'staff', 'team', 'branches']],
    ['Guests & marketing', ['guests', 'ratings', 'website']], ['Setup & help', ['settings', 'offline', 'video']]];
  var META = { live: ['Live floor', 'grid'], kitchen: ['Kitchen display', 'chef'], tables: ['Tables & QR', 'qr'], notices: ['Notifications', 'bell'],
    orders: ['Order book', 'receipt'], bookings: ['Table bookings', 'calendar'], cash: ['Cash closing', 'cash'], menu: ['Menu', 'book'],
    stock: ['Stock & ingredients', 'box'], accounts: ['Accounts', 'chart'], staff: ['Staff & attendance', 'clock'], team: ['Team', 'users'],
    branches: ['Branches', 'store'], guests: ['Guests & offers', 'heart'], ratings: ['Rating', 'star'], website: ['Website & domain', 'globe'],
    settings: ['Settings', 'gear'], offline: ['Offline mode', 'wifi'], video: ['Video guide', 'video'] };
  A.META = META;
  var NAV5 = [['live', 'Live'], ['kitchen', 'Kitchen'], ['tables', 'Tables'], ['notices', 'Notices']];
  A.known = function (p) { return !!META[p.replace(/^\//, '')]; };
  A.can = function (v) { return !!(A.boot && A.boot.perms && A.boot.perms[v]); };

  function renderChrome() {
    var b = A.boot, s = b.settings;
    var badge = $('#brandBadge');
    if (s.logo) { badge.outerHTML = '<img id="brandBadge" class="brand-badge brand-img" alt="" src="' + esc(s.logo) + '">'; } else { badge.textContent = (s.name || 'G').trim().slice(0, 1).toUpperCase(); }
    $('#brandName').textContent = s.name;
    var sub = $('#brandSub');
    if (b.branches && b.branches.length > 1) { sub.textContent = b.branch.name === s.name ? 'Branch' : b.branch.name; sub.classList.remove('hide'); }
    setHtml($('#bellBtn'), html`${I('bell')}<span class="badge hide" id="bellBadge">0</span>`);
    setHtml($('#bookBtn'), I('book')); $('#bookBtn').href = '/s/' + b.branch.slug + '?view=1';
    setHtml($('#alertBtn'), I('speaker')); setHtml($('#moreBtn'), I('menu'));
    var wa = $('#waFab'), num = (s.whatsapp_number || s.phone || '').replace(/\D/g, '');
    if (num.length === 11 && num[0] === '0') num = '88' + num;
    if (s.whatsapp_on === '1') { wa.classList.remove('hide'); wa.href = 'https://wa.me/' + num; setHtml(wa, A.WA); } else wa.classList.add('hide');
    drawNav();
  }
  A.renderChrome = renderChrome;
  function drawNav() {
    var cur = A.view;
    var items = NAV5.filter(function (n) { return A.can(n[0]); });
    setHtml($('#bnav'), html`${items.map(function (n) {
      return html`<a href="/${n[0]}" data-nav class="${cur === n[0] ? 'on' : ''}">${I(META[n[0]][1])}<span>${t(n[1])}</span>${n[0] === 'notices' && A.S.unread ? html`<i class="dotb">${A.S.unread > 99 ? '99+' : A.S.unread}</i>` : ''}</a>`;
    })}<button data-act="moreSheet" class="${items.every(function (n) { return n[0] !== cur; }) ? 'on' : ''}">${I('menu')}<span>${t('More')}</span></button>`);
    setHtml($('#side'), html`${GROUPS.map(function (g) {
      var vs = g[1].filter(function (v) { return A.can(v); }); if (!vs.length) return '';
      return html`<h4>${t(g[0])}</h4>${vs.map(function (v) { return html`<a href="/${v}" data-nav class="${cur === v ? 'on' : ''}">${I(META[v][1])}<span>${t(META[v][0])}</span></a>`; })}`;
    })}<h4>${A.boot.user.name}</h4><a href="#" data-act="langToggle">${I('globe')}<span>${A.lang === 'bn' ? 'English' : 'বাংলা'}</span></a><a href="/logout" data-native="1">${I('logout')}<span>${t('Log out')}</span></a>`);
  }
  A.drawNav = drawNav;

  A.act.moreSheet = function () {
    var cur = A.view;
    A.modal({
      title: '', wide: true, body: html`${GROUPS.map(function (g) {
        var vs = g[1].filter(function (v) { return A.can(v); }); if (!vs.length) return '';
        return html`<div class="sheet-h">${t(g[0])}</div><div class="sheet-tiles">${vs.map(function (v) {
          return html`<a class="tile ${cur === v ? 'on' : ''}" href="/${v}" data-nav data-act="goTile" data-v="${v}"><span class="ti">${I(META[v][1])}</span>${t(META[v][0])}</a>`;
        })}</div>`;
      })}<div class="row sp mt16"><div class="langsw"><button data-act="setLang" data-l="bn" class="${A.lang === 'bn' ? 'on' : ''}">বাং</button><button data-act="setLang" data-l="en" class="${A.lang === 'en' ? 'on' : ''}">EN</button></div>
        <a class="btn" href="/logout" data-native="1">${I('logout')} ${t('Log out')}</a></div>`
    });
  };
  A.act.goTile = function (el) { closeModal(); A.go('/' + el.dataset.v); };
  A.act.setLang = function (el) { A.setLang(el.dataset.l); closeModal(); renderChrome(); A.render(); };
  A.act.langToggle = function () { A.setLang(A.lang === 'bn' ? 'en' : 'bn'); renderChrome(); A.render(); };
  A.act.goNotices = function () { A.go(A.can('notices') ? '/notices' : '/' + (A.view || 'live')); };

  /* ---- Alerts modal (speaker icon) */
  A.act.alertsModal = function () {
    var perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    var drawn = function () {
      return html`<div class="swrow"><div><b>${t('Order sound')}</b><small>On — the bell rings every few seconds until the order is accepted</small></div><button class="sw ${A.soundOn() ? 'on' : ''}" data-act="sndToggle" aria-label="${t('Order sound')}"></button></div>
      <div class="swrow mt8"><div><b>Notifications (always sound)</b><small>On iPhone: Share → "Add to Home Screen" → open the app from the home screen and turn it on</small></div>
        ${perm === 'granted' ? html`<span class="chip paid">On</span>` : perm === 'denied' || perm === 'unsupported' ? html`<span class="chip">Blocked</span>` : html`<button class="btn primary sm" data-act="askNotif">Turn on</button>`}</div>
      <button class="btn mt12" data-act="testSound">${I('speaker')} ${t('Test sound')}</button>
      <ul class="small muted" style="padding-left:18px;line-height:1.7"><li>Keep the phone/computer volume up, and Silent / Do Not Disturb off.</li><li>On a computer: System Settings → Notifications → your browser → keep "Play sound" on.</li><li>With the kitchen screen open on the kitchen tablet, the screen won't turn itself off.</li></ul>
      <div class="card flat mt12"><h3>Printer — on this device</h3><p class="sub">Which paper and how bills, KOTs and the day's report print — set on each computer / phone.</p>
        <span class="small bold">Paper</span><div class="seg mt8"><button data-act="paper" data-p="80" class="${A.paper() === '80' ? 'on' : ''}">80 mm</button><button data-act="paper" data-p="58" class="${A.paper() === '58' ? 'on' : ''}">58 mm</button></div>
        <label class="swrow mt12"><div><b>Auto-print KOT</b><small>A kitchen slip prints when you send an order to the kitchen</small></div><button class="sw ${ls('autokot', '0') === '1' ? 'on' : ''}" data-act="autoKot"></button></label>
        <button class="btn mt12" data-act="testPrint">${I('print')} ${t('Test print')}</button><p class="small muted">Printing opens the computer / phone print window — choose any printer (USB, Bluetooth or network).</p></div>`;
    };
    A.modal({ title: t('Alerts — on this device'), body: drawn() });
    A._alertsDraw = drawn;
  };
  function redrawAlerts() { var m = $('.modal .mb'); if (m && A._alertsDraw) setHtml(m, A._alertsDraw()); }
  A.act.sndToggle = function () { lss('snd', A.soundOn() ? '0' : '1'); redrawAlerts(); };
  A.act.testSound = function () { A.bell(true); };
  A.act.paper = function (el) { lss('paper', el.dataset.p); redrawAlerts(); };
  A.act.autoKot = function () { lss('autokot', ls('autokot', '0') === '1' ? '0' : '1'); redrawAlerts(); };
  A.act.testPrint = function () { A.printDoc(html`<div class="c"><h1>${A.setting('name')}</h1><div>TEST PRINT</div></div><hr><div class="r"><span>Paper</span><span>${A.paper()} mm</span></div><div class="r"><span>Time</span><span>${new Date().toLocaleTimeString()}</span></div><hr><div class="c">If you can read this, printing works.</div>`); };
  A.act.askNotif = function () { if ('Notification' in window) Notification.requestPermission().then(redrawAlerts); };

  /* ---- navigation */
  A.go = function (path, replace) {
    var v = path.replace(/^\//, '').split('?')[0];
    if (!META[v] || !A.can(v)) return;
    closeModal(true);
    if (location.pathname !== path) history[replace ? 'replaceState' : 'pushState']({}, '', path);
    A.render();
  };
  window.addEventListener('popstate', function () { closeModal(true); A.render(); });
  var timer = null;
  A.render = function () {
    var v = location.pathname.replace(/^\//, '') || 'live';
    if (!META[v] || !A.can(v)) { var first = ['live', 'kitchen', 'tables', 'notices', 'staff'].filter(A.can)[0]; v = first || 'notices'; history.replaceState({}, '', '/' + v); }
    A.view = v; clearInterval(timer);
    document.body.classList.toggle('kds', v === 'kitchen');
    document.body.dataset.view = v;
    document.title = (META[v][0]) + ' · ' + (A.setting('name') || 'Dashboard');
    var root = $('#view'); root.innerHTML = ''; window.scrollTo(0, 0);
    drawNav();
    var mod = A.views[v];
    if (!mod) { setHtml(root, html`<div class="empty"><b>Coming soon</b></div>`); return; }
    Promise.resolve(mod.render(root)).catch(function (e) { setHtml(root, html`<div class="empty"><div class="ei">${I('info')}</div><b>${e.net ? 'No internet' : 'Could not load'}</b><p>${e.message}</p><button class="btn mt12" data-act="reload">Try again</button></div>`); });
    if (mod.refresh) timer = setInterval(function () { if (!document.hidden && A.view === v) Promise.resolve(mod.refresh(root)).catch(function () { }); }, mod.interval || 5000);
  };
  A.refreshView = function () { var m = A.views[A.view]; if (m && m.refresh) Promise.resolve(m.refresh($('#view'))).catch(function () { }); };
  A.act.reload = function () { A.render(); };
  A.page = function (title, sub, actions) {
    return html`<div class="page-head"><div><h1>${t(title)}</h1>${sub ? html`<p>${sub}</p>` : ''}</div>${actions ? html`<div class="row wrap">${actions}</div>` : ''}</div>`;
  };
  A.empty = function (icon, title, text, extra) {
    return html`<div class="empty"><div class="ei">${I(icon)}</div><b>${title}</b>${text ? html`<p>${text}</p>` : ''}${extra || ''}</div>`;
  };
  window.addEventListener('scroll', function () { var tb = $('#topbar'); if (tb) tb.classList.toggle('scrolled', window.scrollY > 4); }, { passive: true });

  /* ---- pulse: unread badge, bell for unaccepted orders, browser notifications */
  var lastRing = 0, lastNotice = null;
  A.pulse = function () {
    if (document.hidden && !A.S.bgOk) { /* still poll slowly when hidden */ }
    return api('GET', '/api/pulse').then(function (p) {
      A.S.unread = p.unread; A.S.pulse = p;
      var bb = $('#bellBadge'); if (bb) { bb.textContent = p.unread > 99 ? '99+' : p.unread; bb.classList.toggle('hide', !p.unread); }
      drawNavBadge();
      var role = document.body.dataset.role;
      if ((p.new_count > 0 && role !== 'waiter') || p.calls > 0) {
        if (Date.now() - lastRing > 6000) { lastRing = Date.now(); A.bell(); }
      }
      if (lastNotice !== null && p.last_notice > lastNotice && 'Notification' in window && Notification.permission === 'granted' && document.hidden) {
        try { new Notification(A.setting('name') || 'Orders', { body: 'New activity — open the dashboard', icon: '/static/icon.svg' }); } catch (e) { }
      }
      lastNotice = p.last_notice;
    }, function () { });
  };
  function drawNavBadge() {
    var a = $('#bnav a[href="/notices"]'); if (!a) return;
    var d = $('.dotb', a);
    if (A.S.unread) { if (!d) { d = document.createElement('i'); d.className = 'dotb'; a.appendChild(d); } d.textContent = A.S.unread > 99 ? '99+' : A.S.unread; } else if (d) d.remove();
  }

  A.start = function () {
    A.setLang(ls('lang', 'en'));
    return A.load('boot', '/api/bootstrap').then(function (b) {
      A.boot = b; setServerTime(b.server_time);
      renderChrome(); A.render(); A.pulse(); setInterval(A.pulse, 5000);
      setInterval(function () { if (Q.get().length && navigator.onLine) A.sync(); }, 15000);
      if (Q.get().length && navigator.onLine) A.sync();
      if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () { });
    }).catch(function (e) {
      setHtml($('#view'), html`<div class="empty"><div class="ei">${I('wifi')}</div><b>No internet and nothing saved on this device yet</b><p>Open the dashboard once while online so this device can keep a copy.</p><button class="btn mt12" data-act="reload">Try again</button></div>`);
    });
  };
  A.reloadBoot = function () { return api('GET', '/api/bootstrap').then(function (b) { A.boot = b; A.cache.boot = b; lssj('c:boot', b); setServerTime(b.server_time); renderChrome(); return b; }); };
})();
