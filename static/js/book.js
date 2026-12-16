/* Customer flip-book menu: browse, order from the table QR / online, call waiter, track order, rate. */
(function () {
  'use strict';
  var B = document.body, SLUG = B.dataset.slug, TOKEN = B.dataset.token, VIEW = B.dataset.view === '1';
  var CSRF = (document.querySelector('meta[name=csrf-token]') || {}).content || '';
  var Q = TOKEN ? 'token=' + encodeURIComponent(TOKEN) : 'slug=' + encodeURIComponent(SLUG);
  var D = null, pages = [], cur = 0, cart = {}, lang = ls('blang', 'en'), busy = false, track = ls('trk:' + (TOKEN || SLUG), '');
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lss(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  var T = {
    en: { welcome: 'WELCOME', menu: 'Menu', open: 'Open the menu', swipe: 'Swipe to turn the page', viewonly: 'View-only menu — scan the QR on your table to order', contents: 'Contents', search: 'Search dishes...', welcomeP: 'Welcome', toc: 'Contents',
      add: 'Add', soldout: 'Sold out', cart: 'Cart', order: 'Place order', name: 'Your name', mobile: 'Mobile (01...)', addr: 'Delivery address', note: 'Note (optional)', pickup: 'Pick-up', delivery: 'Delivery', total: 'Total', sub: 'Subtotal', delv: 'Delivery',
      call: 'Call waiter', bill: 'Request bill', book: 'Book a table', hours: 'Opening hours', address: 'Address', phone: 'Phone', sent: 'Sent', cooking: 'Cooking', ready: 'Ready', paid: 'Paid', empty: 'Your cart is empty', coupon: 'Coupon code', apply: 'Apply',
      how: 'How was it?', dishes: 'Dishes', service: 'Service', comment: 'Tell us more (optional)', submit: 'Submit', thanks: 'Thank you!', bdate: 'Date', btime: 'Time', bparty: 'Guests', send: 'Send request', closed: 'Ordering is closed right now', table: 'Table', yourorder: 'Your order', none: 'No dish found', pay: 'Pay by', bookok: 'Request sent — we will call you to confirm', minimum: 'Minimum order', lang: 'বাংলা', cancelled: 'Cancelled', ordered: 'Order placed!', waitercalled: 'The waiter is on the way', billcalled: 'The bill is coming' },
    bn: { welcome: 'স্বাগতম', menu: 'মেনু', open: 'মেনু খুলুন', swipe: 'পাতা উল্টাতে সোয়াইপ করুন', viewonly: 'শুধু দেখার মেনু — অর্ডার দিতে টেবিলের QR স্ক্যান করুন', contents: 'সূচিপত্র', search: 'খাবার খুঁজুন...', welcomeP: 'স্বাগতম', toc: 'সূচিপত্র',
      add: 'যোগ', soldout: 'শেষ', cart: 'কার্ট', order: 'অর্ডার দিন', name: 'আপনার নাম', mobile: 'মোবাইল (01...)', addr: 'ডেলিভারির ঠিকানা', note: 'নোট (ঐচ্ছিক)', pickup: 'পিক-আপ', delivery: 'ডেলিভারি', total: 'মোট', sub: 'সাবটোটাল', delv: 'ডেলিভারি',
      call: 'ওয়েটার ডাকুন', bill: 'বিল চাই', book: 'টেবিল বুক করুন', hours: 'খোলার সময়', address: 'ঠিকানা', phone: 'ফোন', sent: 'পাঠানো', cooking: 'রান্না হচ্ছে', ready: 'তৈরি', paid: 'পরিশোধ', empty: 'কার্ট খালি', coupon: 'কুপন কোড', apply: 'প্রয়োগ',
      how: 'কেমন লাগলো?', dishes: 'খাবার', service: 'সার্ভিস', comment: 'আরও বলুন (ঐচ্ছিক)', submit: 'জমা দিন', thanks: 'ধন্যবাদ!', bdate: 'তারিখ', btime: 'সময়', bparty: 'অতিথি', send: 'অনুরোধ পাঠান', closed: 'এখন অর্ডার বন্ধ আছে', table: 'টেবিল', yourorder: 'আপনার অর্ডার', none: 'কোনো খাবার পাওয়া যায়নি', pay: 'পেমেন্ট', bookok: 'অনুরোধ পাঠানো হয়েছে — নিশ্চিত করতে ফোন করবো', minimum: 'ন্যূনতম অর্ডার', lang: 'English', cancelled: 'বাতিল', ordered: 'অর্ডার হয়েছে!', waitercalled: 'ওয়েটার আসছেন', billcalled: 'বিল আসছে' }
  };
  function t(k) { return (T[lang] && T[lang][k]) || T.en[k] || k; }
  function nm(o, f) { return lang === 'bn' && o[f + '_bn'] ? o[f + '_bn'] : o[f]; }
  function tk(v) { return Number(Math.round(v * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function money(v) { return '৳' + tk(v); }
  var IC = { list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', l: '<path d="m15 6-6 6 6 6"/>', r: '<path d="m9 6 6 6-6 6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', snd: '<path d="M11 5 6 9H3v6h3l5 4zM15.5 9a4.2 4.2 0 0 1 0 6"/>', mute: '<path d="M11 5 6 9H3v6h3l5 4zM16 9l5 6M21 9l-5 6"/>', bag: '<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>', bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>', cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>' };
  function ic(n) { return '<svg class="ic" viewBox="0 0 24 24">' + IC[n] + '</svg>'; }
  function toast(m) { var b = $('#bkToast'), d = document.createElement('div'); d.textContent = m; b.appendChild(d); setTimeout(function () { d.remove(); }, 2600); }
  function api(method, url, body) {
    return fetch(url, { method: method, credentials: 'same-origin', headers: Object.assign({ 'X-CSRF-Token': CSRF }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok || d.ok === false) throw new Error(d.error || 'Error'); return d; }); }, function () { throw new Error('No internet'); });
  }

  /* ---- sound (soft page turn) */
  var ctx = null;
  function sndOn() { return ls('bsnd', '1') === '1'; }
  function flipSound() {
    if (!sndOn()) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume();
      var len = ctx.sampleRate * 0.22, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.frequency.value = 2200; g.gain.value = 0.18;
      s.buffer = buf; s.connect(f); f.connect(g); g.connect(ctx.destination); s.start();
    } catch (e) { }
  }

  /* ---- build pages */
  function build() {
    var r = D.restaurant; pages = [];
    pages.push({ k: 'cover' }); pages.push({ k: 'welcome' }); pages.push({ k: 'toc' });
    D.sections.forEach(function (s) {
      var ds = D.dishes.filter(function (d) { return d.section_id === s.id; }); if (!ds.length) return;
      var per = 4, n = Math.ceil(ds.length / per);
      for (var i = 0; i < n; i++) pages.push({ k: 'sec', s: s, d: ds.slice(i * per, i * per + per), first: i === 0, part: i + 1, parts: n });
    });
    var loose = D.dishes.filter(function (d) { return !D.sections.some(function (s) { return s.id === d.section_id; }); });
    for (var j = 0; j < loose.length; j += 4) pages.push({ k: 'sec', s: { id: 0, name: 'Menu', name_bn: 'মেনু' }, d: loose.slice(j, j + 4), first: j === 0 });
  }
  function qtyOf(id) { return cart[id] || 0; }
  function dishHtml(d) {
    var q = qtyOf(d.id), canOrder = !VIEW && D.flags.orders && d.available;
    return '<div class="dish ' + (d.available ? '' : 'out') + '">' + (d.image ? '<img src="' + esc(d.image) + '" alt="" loading="lazy">' : '') +
      '<div style="flex:1;min-width:0"><div class="dn">' + esc(nm(d, 'name')) + (d.available ? '' : '<span class="so">' + t('soldout') + '</span>') + '</div>' +
      (d.description || d.description_bn ? '<div class="dd">' + esc(lang === 'bn' && d.description_bn ? d.description_bn : d.description) + '</div>' : '') +
      '<div class="pr acc">' + (d.old_price ? '<span class="old">' + money(d.old_price) + '</span>' : '') + money(d.eff_price) + '</div></div>' +
      (canOrder ? (q ? '<span class="qtyb" data-d="' + d.id + '"><button data-a="sub">−</button><span>' + q + '</span><button data-a="add">+</button></span>' : '<button class="addb" data-a="add" data-d="' + d.id + '">+ ' + t('add') + '</button>') : '') + '</div>';
  }
  function pageHtml(p, i) {
    var r = D.restaurant, hd = '<div class="hd"><span>' + esc(r.name) + '</span><span>' + (p.k === 'welcome' ? t('welcomeP') : p.k === 'toc' ? t('toc') : p.s ? esc(nm(p.s, 'name')) : '') + '</span></div>', ft = '<div class="ft">— ' + i + ' —</div>';
    if (p.k === 'cover') {
      var st = r.cover_image ? ' style="background-image:url(\'' + esc(r.cover_image) + '\')"' : '';
      return '<div class="pgi">' + (r.cover_image ? '<div class="shade"></div>' : '') + '<div class="corner a"></div><div class="corner b"></div><div class="corner c"></div><div class="corner d"></div>' +
        '<div style="position:relative;display:flex;flex-direction:column;align-items:center;gap:6px"><div class="circ">' + (r.logo ? '<img src="' + esc(r.logo) + '" alt="">' : esc((r.name || 'G').slice(0, 1).toUpperCase())) + '</div><small>' + t('welcome') + '</small>' +
        '<h1>' + esc(r.name) + '</h1>' + (r.intro ? '<div class="cu">' + esc(r.intro) + '</div>' : '') + '<div class="cu">' + esc(r.cuisine) + '</div><div class="orn" style="color:#c9a24b"><i></i></div><div class="mn">' + t('menu') + '</div>' +
        '<button class="gold-btn" data-a="next">' + t('open') + ' ' + ic('r') + '</button><div class="sw">' + t('swipe') + '</div></div></div>';
    }
    if (p.k === 'welcome') {
      return '<div class="pgi">' + hd + '<h2>' + t('welcomeP') + '</h2><div class="orn acc"><i></i></div>' + (r.about ? '<div class="story">' + esc(r.about) + '</div>' : '') +
        (r.hours ? '<div class="kv"><div class="acc">' + ic('cal') + '</div><div><small>' + t('hours') + '</small>' + esc(r.hours) + '</div></div>' : '') +
        (r.address ? '<div class="kv"><div class="acc">' + ic('list') + '</div><div><small>' + t('address') + '</small>' + esc(r.address) + '</div></div>' : '') +
        (r.phone ? '<div class="kv"><div class="acc">' + ic('bell') + '</div><div><small>' + t('phone') + '</small><a href="tel:' + esc(r.phone) + '" style="color:inherit">' + esc(r.phone) + '</a></div></div>' : '') +
        (D.flags.bookings ? '<button class="pbtn" data-a="book">' + t('book') + '</button>' : '') + ft + '</div>';
    }
    if (p.k === 'toc') {
      var items = '';
      pages.forEach(function (q, k) { if (q.k === 'sec' && q.first) items += '<a data-go="' + k + '"><span>' + esc(nm(q.s, 'name')) + '</span><span>' + k + '</span></a>'; });
      return '<div class="pgi">' + hd + '<h2>' + t('toc') + '</h2><div class="orn acc"><i></i></div><div class="toc">' + (items || '<div class="empty-b">—</div>') + '</div>' + ft + '</div>';
    }
    return '<div class="pgi">' + hd + (p.first ? '<h2>' + esc(nm(p.s, 'name')) + '</h2><div class="orn acc"><i></i></div>' : '') + p.d.map(dishHtml).join('') + ft + '</div>';
  }
  function setPage(i, dir, quiet) {
    var els = document.querySelectorAll('.pg'), old = cur; cur = Math.max(0, Math.min(pages.length - 1, i));
    els.forEach(function (el, k) {
      var z = k === cur ? 6 : 1;
      if (dir && k === old && old !== cur) z = dir > 0 ? 7 : 6; if (dir && k === cur && old !== cur) z = dir > 0 ? 6 : 7;
      el.style.zIndex = z; el.classList.toggle('cur', k === cur); el.classList.toggle('bef', k < cur); el.classList.toggle('nxt', k === cur + 1);
      el.classList.toggle('flip', old !== cur && (k === old));
    });
    var lb = $('#lbl'); if (lb) lb.textContent = cur === 0 ? t('menu') : cur + '/' + (pages.length - 1);
    var pv = $('#pv'), nx = $('#nx'); if (pv) pv.disabled = cur === 0; if (nx) nx.disabled = cur === pages.length - 1;
    if (!quiet && old !== cur) flipSound();
    var pi = els[cur] && els[cur].querySelector('.pgi'); if (pi) pi.scrollTop = 0;
  }
  function draw() {
    var r = D.restaurant, cart_n = Object.keys(cart).reduce(function (a, k) { return a + cart[k]; }, 0);
    B.className = 'bk th-' + r.book_style; B.style.setProperty('--cv', r.cover_color);
    $('#bkApp').innerHTML = '<div class="topb"><div class="lg">' + (r.logo ? '<img src="' + esc(r.logo) + '" alt="">' : esc((r.name || 'G').slice(0, 1).toUpperCase())) + '</div><div class="nm">' + esc(r.name) + '</div>' +
      '<button class="pillb sq" data-a="snd" aria-label="Sound">' + ic(sndOn() ? 'snd' : 'mute') + '</button><button class="pillb" data-a="lang">' + t('lang') + '</button></div>' +
      (VIEW ? '<div class="banner">' + t('viewonly') + '</div>' : '') + '<div id="trk"></div>' +
      '<div class="book" id="book">' + pages.map(function (p, i) { return '<div class="pg' + (p.k === 'cover' ? ' cover' : '') + '">' + pageHtml(p, i) + '</div>'; }).join('') + '</div>' +
      '<div class="nav"><div style="display:flex;flex-direction:column;align-items:center;gap:8px">' + quick() + '<div class="navp"><button data-a="idx" aria-label="' + t('contents') + '">' + ic('list') + '</button><button id="pv" data-a="prev">' + ic('l') + '</button><span class="lb" id="lbl"></span><button id="nx" data-a="next">' + ic('r') + '</button>' +
      (cart_n && !VIEW ? '<button class="cart" data-a="cart">' + ic('bag') + ' ' + cart_n + '</button>' : '') + '</div></div></div>';
    setPage(cur, 0, true); drawTrack();
  }
  function quick() {
    if (!TOKEN || VIEW || !D.flags.orders) return (TOKEN || !D.flags.orders ? '' : '');
    return '<div class="qa"><button class="pillb" data-a="callw">' + ic('bell') + ' ' + t('call') + '</button><button class="pillb" data-a="callb">' + ic('cash') + ' ' + t('bill') + '</button></div>';
  }
  function refreshPages() { // re-render dish buttons without losing the current page
    document.querySelectorAll('.pg').forEach(function (el, i) { if (pages[i].k === 'sec') el.querySelector('.pgi').innerHTML = pageHtml(pages[i], i).replace(/^<div class="pgi">|<\/div>$/g, ''); });
    var cart_n = Object.keys(cart).reduce(function (a, k) { return a + cart[k]; }, 0), np = $('.navp'), old = $('.navp .cart');
    if (old) old.remove(); if (cart_n && !VIEW) { var b = document.createElement('button'); b.className = 'cart'; b.dataset.a = 'cart'; b.innerHTML = ic('bag') + ' ' + cart_n; np.appendChild(b); }
    lss('cart:' + (TOKEN || SLUG), JSON.stringify(cart));
  }

  /* ---- sheets */
  function sheet(title, body) {
    closeSheet();
    var s = $('#bkSheet'); s.innerHTML = '<div class="sheet-b"><div class="sheet"><div class="sh"><span>' + title + '</span><button class="x" data-a="closeSheet" aria-label="Close">' + ic('x') + '</button></div><div class="sb">' + body + '</div></div></div>';
  }
  function closeSheet() { $('#bkSheet').innerHTML = ''; }
  function indexSheet() {
    var draw = function (q) {
      var h = '';
      if (q) {
        var l = D.dishes.filter(function (d) { return (d.name + ' ' + (d.name_bn || '')).toLowerCase().indexOf(q) >= 0; });
        h = l.length ? l.map(function (d) { var pi = 0; pages.forEach(function (p, k) { if (p.k === 'sec' && p.d.some(function (x) { return x.id === d.id; })) pi = k; }); return '<div class="sl" data-go="' + pi + '"><span>' + esc(nm(d, 'name')) + '</span><span>' + money(d.eff_price) + '</span></div>'; }).join('') : '<div class="empty-b">' + t('none') + '</div>';
      } else {
        h = '<div class="sl" data-go="1"><span>' + t('welcomeP') + '</span><span>1</span></div>' + pages.map(function (p, k) { return p.k === 'sec' && p.first ? '<div class="sl" data-go="' + k + '"><span>' + esc(nm(p.s, 'name')) + '</span><span>' + k + '</span></div>' : ''; }).join('');
      }
      $('#idxL').innerHTML = h;
    };
    sheet(t('contents'), '<input class="inp" id="idxQ" placeholder="' + t('search') + '"><div id="idxL"></div>'); draw('');
    $('#idxQ').addEventListener('input', function (e) { draw(e.target.value.trim().toLowerCase()); });
  }
  var CS = { type: 'parcel', coupon: '', cAmt: 0, cOk: '' };
  function cartSheet() {
    var lines = Object.keys(cart).map(function (id) { var d = D.dishes.filter(function (x) { return x.id == id; })[0]; return d ? { d: d, q: cart[id] } : null; }).filter(Boolean);
    if (!lines.length) { sheet(t('cart'), '<div class="empty-b">' + t('empty') + '</div>'); return; }
    var sub = lines.reduce(function (a, l) { return a + l.d.eff_price * l.q; }, 0), online = !TOKEN, del = online && CS.type === 'delivery' ? D.flags.delivery_charge : 0;
    var f = D.flags, pay = [f.pay_bkash && 'bKash: ' + f.pay_bkash, f.pay_nagad && 'Nagad: ' + f.pay_nagad, f.pay_bank].filter(Boolean);
    sheet(TOKEN ? t('table') + ' ' + esc(D.table.name) : t('cart'),
      lines.map(function (l) { return '<div class="line"><span style="flex:1">' + esc(nm(l.d, 'name')) + '</span><span class="qtyb" data-d="' + l.d.id + '"><button data-a="csub">−</button><span>' + l.q + '</span><button data-a="cadd">+</button></span><b style="min-width:70px;text-align:right">' + money(l.d.eff_price * l.q) + '</b></div>'; }).join('') +
      '<div class="line"><span>' + t('sub') + '</span><b>' + money(sub) + '</b></div>' + (del ? '<div class="line"><span>' + t('delv') + '</span><b>' + money(del) + '</b></div>' : '') +
      '<div class="line" style="font-size:18px"><b>' + t('total') + '</b><b>' + money(sub + del) + '</b></div>' + (TOKEN ? '' : '<div class="note">VAT / service charge (if any) are added on the final bill.</div>') +
      (online ? '<div class="seg"><button data-a="ctype" data-t="parcel" class="' + (CS.type === 'parcel' ? 'on' : '') + '">' + t('pickup') + '</button>' + (f.delivers ? '<button data-a="ctype" data-t="delivery" class="' + (CS.type === 'delivery' ? 'on' : '') + '">' + t('delivery') + '</button>' : '') + '</div>' : '') +
      (online || true ? '<input class="inp" id="cName" placeholder="' + t('name') + (online ? '' : ' (' + t('note').split(' ')[1] + ')') + '" value="' + esc(ls('gname', '')) + '"><input class="inp" id="cMob" inputmode="tel" placeholder="' + t('mobile') + '" value="' + esc(ls('gmob', '')) + '">' : '') +
      (online && CS.type === 'delivery' ? '<input class="inp" id="cAddr" placeholder="' + t('addr') + '" value="' + esc(ls('gaddr', '')) + '">' : '') +
      '<input class="inp" id="cNote" placeholder="' + t('note') + '">' +
      (online ? '<div style="display:flex;gap:8px"><input class="inp" id="cCpn" placeholder="' + t('coupon') + '" value="' + esc(CS.coupon) + '" style="text-transform:uppercase"><button class="pbtn alt" style="width:auto;padding:0 16px;margin:5px 0" data-a="ccoupon">' + t('apply') + '</button></div>' + (CS.cOk ? '<div class="note">✓ ' + esc(CS.cOk) + ' −' + money(CS.cAmt) + '</div>' : '') : '') +
      (online && pay.length ? '<div class="note"><b>' + t('pay') + ':</b> ' + pay.map(esc).join(' · ') + '</div>' : '') + '<div id="cErr"></div>' +
      '<button class="pbtn" id="cGo" data-a="place">' + t('order') + ' · ' + money(sub + del - CS.cAmt) + '</button>');
  }
  function place() {
    if (busy) return; var items = Object.keys(cart).map(function (id) { return { dish_id: +id, qty: cart[id] }; }), e = $('#cErr');
    var body = { items: items, guest_name: $('#cName') ? $('#cName').value : '', guest_mobile: $('#cMob') ? $('#cMob').value : '', note: $('#cNote').value, type: TOKEN ? 'dine' : CS.type, address: $('#cAddr') ? $('#cAddr').value : '', coupon: CS.cOk ? CS.coupon : '', client_uuid: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
    if (TOKEN) body.token = TOKEN; else body.slug = SLUG;
    lss('gname', body.guest_name); lss('gmob', body.guest_mobile); lss('gaddr', body.address);
    busy = true; $('#cGo').disabled = true;
    api('POST', '/api/public/order', body).then(function (r) {
      busy = false; cart = {}; lss('cart:' + (TOKEN || SLUG), '{}'); track = r.public_id; lss('trk:' + (TOKEN || SLUG), track);
      closeSheet(); refreshPages(); toast(t('ordered') + ' #' + r.ticket_no); drawTrack(); pollTrack();
    }).catch(function (er) { busy = false; if ($('#cGo')) $('#cGo').disabled = false; if (e) e.innerHTML = '<div class="err">' + esc(er.message) + '</div>'; });
  }
  function drawTrack() {
    var el = $('#trk'); if (!el) return; if (!track || !A_T) { el.innerHTML = ''; return; }
    var steps = ['sent', 'cooking', 'ready', 'paid'], k = steps.indexOf(A_T.stage);
    if (A_T.stage === 'cancelled') { el.innerHTML = '<div class="track">#' + A_T.ticket_no + ' · ' + t('cancelled') + '</div>'; return; }
    el.innerHTML = '<div class="track"><b>' + t('yourorder') + ' #' + A_T.ticket_no + '</b> · ' + money(A_T.total) + '<div class="st">' + steps.map(function (s, i) { return '<i class="' + (i <= k ? 'on' : '') + '"></i>'; }).join('') + '</div><div style="display:flex;justify-content:space-between;font-size:11px;margin-top:4px;opacity:.8">' + steps.map(function (s) { return '<span>' + t(s) + '</span>'; }).join('') + '</div></div>';
  }
  var A_T = null, tmr = null;
  function pollTrack() {
    clearTimeout(tmr); if (!track) return;
    api('GET', '/api/public/order/' + encodeURIComponent(track)).then(function (o) {
      A_T = o; drawTrack();
      if (o.stage === 'paid') { if (!o.rated && ls('rated:' + track, '') !== '1') rateSheet(); else { track = ''; lss('trk:' + (TOKEN || SLUG), ''); A_T = null; drawTrack(); } return; }
      if (o.stage === 'cancelled') { track = ''; lss('trk:' + (TOKEN || SLUG), ''); return; }
      tmr = setTimeout(pollTrack, 6000);
    }).catch(function () { tmr = setTimeout(pollTrack, 10000); });
  }
  function rateSheet() {
    if ($('#bkSheet').innerHTML) return; var R = { dishes: 0, service: 0 };
    var st = function (k) { return '<div class="stars" data-k="' + k + '">' + [1, 2, 3, 4, 5].map(function (n) { return '<button data-a="star" data-k="' + k + '" data-n="' + n + '">★</button>'; }).join('') + '</div>'; };
    sheet(t('how'), '<b>' + t('dishes') + '</b>' + st('dishes') + '<b>' + t('service') + '</b>' + st('service') + '<textarea class="inp" id="rC" rows="2" placeholder="' + t('comment') + '"></textarea><div id="rE"></div><button class="pbtn" data-a="rate">' + t('submit') + '</button>');
    A_R = R;
  }
  var A_R = null;
  function bookSheet() {
    var d0 = new Date(), iso = new Date(d0.getTime() - d0.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    sheet(t('book'), '<input class="inp" id="bN" placeholder="' + t('name') + '" value="' + esc(ls('gname', '')) + '"><input class="inp" id="bP" inputmode="tel" placeholder="' + t('mobile') + '" value="' + esc(ls('gmob', '')) + '"><div style="display:flex;gap:8px"><input class="inp" type="date" id="bD" min="' + iso + '" value="' + iso + '"><input class="inp" type="time" id="bT" value="19:00"></div><input class="inp" id="bG" inputmode="numeric" value="2" placeholder="' + t('bparty') + '"><input class="inp" id="bNote" placeholder="' + t('note') + '"><div id="bE"></div><button class="pbtn" data-a="bookgo">' + t('send') + '</button>');
  }

  /* ---- events */
  document.addEventListener('click', function (e) {
    var go = e.target.closest('[data-go]'); if (go) { closeSheet(); var i = +go.dataset.go; setPage(i, i > cur ? 1 : -1); return; }
    var el = e.target.closest('[data-a]'); if (!el) return; var a = el.dataset.a, wrap = el.closest('[data-d]'), id = wrap ? +wrap.dataset.d : +el.dataset.d;
    if (a === 'next') setPage(cur + 1, 1); else if (a === 'prev') setPage(cur - 1, -1);
    else if (a === 'idx') indexSheet(); else if (a === 'closeSheet') closeSheet();
    else if (a === 'snd') { lss('bsnd', sndOn() ? '0' : '1'); el.innerHTML = ic(sndOn() ? 'snd' : 'mute'); }
    else if (a === 'lang') { lang = lang === 'en' ? 'bn' : 'en'; lss('blang', lang); document.documentElement.lang = lang; draw(); }
    else if (a === 'add') { cart[id] = (cart[id] || 0) + 1; refreshPages(); }
    else if (a === 'sub') { cart[id] = (cart[id] || 1) - 1; if (cart[id] <= 0) delete cart[id]; refreshPages(); }
    else if (a === 'cadd') { cart[id]++; cartSheet(); refreshPages(); } else if (a === 'csub') { cart[id]--; if (cart[id] <= 0) delete cart[id]; cartSheet(); refreshPages(); }
    else if (a === 'cart') cartSheet();
    else if (a === 'ctype') { keepFields(); CS.type = el.dataset.t; cartSheet(); }
    else if (a === 'ccoupon') {
      var sub = Object.keys(cart).reduce(function (s, k) { var d = D.dishes.filter(function (x) { return x.id == k; })[0]; return s + (d ? d.eff_price * cart[k] : 0); }, 0);
      CS.coupon = $('#cCpn').value.toUpperCase(); keepFields();
      api('POST', '/api/public/coupon', { code: CS.coupon, base: sub }).then(function (r) { CS.cOk = r.code; CS.cAmt = r.amount; cartSheet(); }).catch(function (er) { CS.cOk = ''; CS.cAmt = 0; cartSheet(); $('#cErr').innerHTML = '<div class="err">' + esc(er.message) + '</div>'; });
    }
    else if (a === 'place') place();
    else if (a === 'callw' || a === 'callb') api('POST', '/api/public/call', { token: TOKEN, kind: a === 'callb' ? 'bill' : 'waiter' }).then(function () { toast(a === 'callb' ? t('billcalled') : t('waitercalled')); }).catch(function (er) { toast(er.message); });
    else if (a === 'star') { var n = +el.dataset.n; A_R[el.dataset.k] = n; el.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', +b.dataset.n <= n); }); }
    else if (a === 'rate') {
      if (!A_R.dishes || !A_R.service) { $('#rE').innerHTML = '<div class="err">★</div>'; return; }
      api('POST', '/api/public/rate', { public_id: track, dishes: A_R.dishes, service: A_R.service, comment: $('#rC').value }).then(function () { lss('rated:' + track, '1'); closeSheet(); toast(t('thanks')); track = ''; lss('trk:' + (TOKEN || SLUG), ''); A_T = null; drawTrack(); }).catch(function (er) { $('#rE').innerHTML = '<div class="err">' + esc(er.message) + '</div>'; });
    }
    else if (a === 'book') bookSheet();
    else if (a === 'bookgo') (lss('gname', $('#bN').value), lss('gmob', $('#bP').value), api('POST', '/api/public/booking', { slug: SLUG, name: $('#bN').value, phone: $('#bP').value, date: $('#bD').value, time: $('#bT').value, party: $('#bG').value, notes: $('#bNote').value })).then(function () { closeSheet(); toast(t('bookok')); }).catch(function (er) { $('#bE').innerHTML = '<div class="err">' + esc(er.message) + '</div>'; });
  });
  function keepFields() { ['cName', 'cMob', 'cAddr'].forEach(function (k) { var f = $('#' + k); if (f) lss({ cName: 'gname', cMob: 'gmob', cAddr: 'gaddr' }[k], f.value); }); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); else if (e.key === 'ArrowRight' && !$('#bkSheet').innerHTML) setPage(cur + 1, 1); else if (e.key === 'ArrowLeft' && !$('#bkSheet').innerHTML) setPage(cur - 1, -1); });
  document.addEventListener('click', function (e) { if (e.target.classList && e.target.classList.contains('sheet-b')) closeSheet(); });
  var tx = 0, ty = 0;
  document.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if ($('#bkSheet').innerHTML || !e.changedTouches[0]) return; var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) setPage(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  }, { passive: true });

  /* ---- start */
  function load() {
    api('GET', '/api/public/menu?' + Q).then(function (d) {
      D = d; document.title = d.restaurant.name + ' · Menu'; try { cart = JSON.parse(ls('cart:' + (TOKEN || SLUG), '{}')) || {}; } catch (e) { cart = {}; }
      // drop cart lines for dishes that no longer exist / are sold out
      Object.keys(cart).forEach(function (k) { var x = d.dishes.filter(function (z) { return z.id == k; })[0]; if (!x || !x.available) delete cart[k]; });
      build(); draw(); if (track) pollTrack();
      setInterval(function () { if (!document.hidden && !$('#bkSheet').innerHTML) api('GET', '/api/public/menu?' + Q).then(function (n) { if (JSON.stringify(n.dishes) !== JSON.stringify(D.dishes) || n.flags.orders !== D.flags.orders) { D = n; build(); var keep = cur; draw(); setPage(Math.min(keep, pages.length - 1), 0, true); } }).catch(function () { }); }, 45000);
    }).catch(function (e) { $('#bkApp').innerHTML = '<div class="empty-b" style="margin:auto">' + esc(e.message) + '</div>'; });
  }
  document.documentElement.lang = lang; load();
})();
