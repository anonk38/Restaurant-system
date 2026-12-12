/* Branches, guests & offers, ratings, website, settings, offline mode, video guide */
(function () {
  'use strict';
  var A = window.A, html = A.html, raw = A.raw, I = A.I, t = A.t, $ = A.$, $$ = A.$$, money = A.money, n2 = A.n2, setHtml = A.setHtml;

  /* ================================================================ BRANCHES */
  A.views.branches = {
    render: function (root) {
      return A.get('/api/branches').then(function (d) {
        setHtml(root, html`${A.page('Branches', "Every branch in one account — today's sales, open orders and all branches' accounts together")}<button class="btn primary" data-act="brNew">${I('plus')} ${t('New branch')}</button>
          <div class="card mt12"><div class="row sp"><b>All branches combined</b><span class="chip paid">${d.branches.length} branch(es)</span></div><div class="v bold green" style="font-size:26px">${money(d.total_sales)}</div><div class="small muted">sales today</div></div>
          <div class="stack mt12">${d.branches.map(function (b) {
            return html`<div class="card" style="${b.current ? 'border-color:var(--acc)' : ''}"><div class="row">${b.logo ? html`<img class="brand-badge brand-img" src="${b.logo}" alt="">` : html`<span class="brand-badge" style="background:var(--grn)">${b.name.slice(0, 1).toUpperCase()}</span>`}<div><b>${b.name}</b><div class="small muted">${b.id === 1 ? 'Main restaurant' : b.address || 'Branch'}</div></div></div>
              <div class="grid2 mt12"><div class="kpi"><div><div class="l">Sales today</div><div class="v">${money(b.sales)}</div><div class="s">${b.bills} bills</div></div></div><div class="kpi"><div><div class="l">Active orders</div><div class="v">${b.active}</div><div class="s">${b.unpaid ? money(b.unpaid) + ' unpaid' : 'No unpaid bills'}</div></div></div></div>
              <div class="mt12">${b.current ? html`<span class="chip new">You are here</span>` : html`<button class="btn" data-act="brSwitch" data-b="${b.id}">Switch</button>`}</div></div>`;
          })}</div>`);
      });
    }
  };
  A.act.brNew = function () {
    A.modal({ title: t('New branch'), body: html`<p class="muted small">The new branch starts as a copy of your main menu — sections, dishes, photos and recipes. Tables, orders, stock and cash closings stay separate.</p><form data-submit="brGo"><label class="fld"><span>Branch name</span><input class="inp" name="name" required></label>
      <label class="fld"><span>Address</span><input class="inp" name="address"></label><label class="fld"><span>Phone</span><input class="inp" name="phone" inputmode="tel"></label><button class="btn primary block lg" type="submit">Create branch</button></form>` });
  };
  A.act.brGo = function (f) { A.busy(f.querySelector('[type=submit]'), A.post('/api/branches', A.fd(f))).then(function () { A.closeModal(); A.toast('Branch created'); A.render(); }).catch(A.err); };
  A.act.brSwitch = function (el) { A.post('/api/branches/switch', { id: +el.dataset.b }).then(function () { location.href = '/live'; }).catch(A.err); };

  /* ================================================================ GUESTS & OFFERS */
  var GT = 'list', GF = 'all', GQ = '';
  var GFS = [['all', 'Everyone'], ['regular', 'Regulars (5+ visits)'], ['recent', 'Last 30 days'], ['away', 'Away 2+ months'], ['points', 'Has points']];
  A.views.guests = {
    render: function (root) {
      setHtml(root, html`${A.page('Guests & offers', 'Guests appear here when their mobile is entered at billing — visits, spend, points. Coupon codes are entered by the cashier at billing')}
        <div class="seg dark" style="max-width:340px"><button data-act="gTab" data-k="list" class="${GT === 'list' ? 'on' : ''}">${I('users')} ${t('Guest list')}</button><button data-act="gTab" data-k="coupons" class="${GT === 'coupons' ? 'on' : ''}">${I('percent')} ${t('Coupons')}</button></div><div class="mt12" id="gBody"></div>`);
      return gDraw();
    }
  };
  A.act.gTab = function (el) { GT = el.dataset.k; $$('.seg button').forEach(function (b) { b.classList.toggle('on', b.dataset.k === GT); }); gDraw(); };
  function gDraw() { return GT === 'list' ? gList() : gCoupons(); }
  function gList() {
    return A.get('/api/guests?filter=' + GF + '&q=' + encodeURIComponent(GQ)).then(function (d) {
      var K = function (l, v) { return html`<div class="kpi"><div><div class="v">${v}</div><div class="s">${l}</div></div></div>`; };
      var keep = $('#gq') && document.activeElement === $('#gq');
      setHtml($('#gBody'), html`<a class="btn" href="/api/guests/export.csv" data-native="1">${I('download')} Excel</a><div class="grid3 mt12">${K('Total guests', d.total)}${K('In this list', d.shown)}${K('Points held', d.points_held)}</div>
        <input class="inp mt12" id="gq" data-in="gq" placeholder="Search name or mobile..." value="${GQ}"><div class="seg mt8" style="flex-wrap:wrap">${GFS.map(function (f) { return html`<button data-act="gFilter" data-k="${f[0]}" class="${GF === f[0] ? 'on' : ''}">${f[1]}</button>`; })}</div>
        ${d.guests.length ? html`<div class="card mt12" style="padding:4px 14px">${d.guests.map(function (g) { return html`<div class="li"><div class="grow"><b>${g.name || 'Guest'}</b><div class="small muted"><a href="tel:${g.mobile}">${g.mobile}</a> · last ${g.last_visit ? A.dshort(g.last_visit) : '—'}</div></div><div class="right small"><b>${g.visits} visit(s)</b><div class="muted">${money(g.spent)} · ${g.points} pts</div></div></div>`; })}</div>` : A.empty('users', 'No guests yet', 'Enter a guest\'s mobile when billing or taking a parcel order, and they are saved here automatically.')}`);
      if (keep) { var q = $('#gq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    });
  }
  A.inp.gq = function (el) { GQ = el.value; clearTimeout(A._gT); A._gT = setTimeout(gList, 250); };
  A.act.gFilter = function (el) { GF = el.dataset.k; gList(); };
  function gCoupons() {
    return A.get('/api/coupons').then(function (d) {
      setHtml($('#gBody'), html`<div class="card"><h3>${t('Coupons')}</h3><p class="sub">Create a code and the cashier enters it when taking the bill.</p><form data-submit="cpGo"><div class="grid2"><label class="fld"><span>Code</span><input class="inp" name="code" placeholder="WELCOME10" style="text-transform:uppercase" required></label>
        <label class="fld"><span>Type</span><select class="inp" name="type"><option value="pct">% off</option><option value="flat">Tk off</option></select></label></div><div class="grid3"><label class="fld"><span>Value</span><input class="inp" name="value" inputmode="decimal" required></label><label class="fld"><span>Minimum bill</span><input class="inp" name="min_bill" inputmode="decimal" placeholder="0"></label><label class="fld"><span>Expires</span><input class="inp" type="date" name="expires"></label></div>
        <button class="btn primary" type="submit">${I('plus')} Add coupon</button></form></div>
        ${d.coupons.length ? html`<div class="card mt12" style="padding:4px 14px">${d.coupons.map(function (c) { return html`<div class="li"><div class="grow"><b>${c.code}</b> ${c.active ? html`<span class="chip paid">Active</span>` : html`<span class="chip cancelled">Off</span>`}<div class="small muted">${c.type === 'pct' ? c.value + '% off' : money(c.value) + ' off'}${c.min_bill ? ' · min ' + money(c.min_bill) : ''}${c.expires ? ' · until ' + A.dlong(c.expires) : ''} · used ${c.used}×</div></div>
          <button class="sw ${c.active ? 'on' : ''}" data-act="cpToggle" data-c="${c.id}" data-on="${c.active ? 1 : 0}"></button><button class="btn sm ghost" data-act="cpDel" data-c="${c.id}">${I('trash')}</button></div>`; })}</div>` : ''}`);
    });
  }
  A.act.cpGo = function (f) { A.post('/api/coupons', A.fd(f)).then(function () { A.toast('Coupon added'); gCoupons(); }).catch(A.err); };
  A.act.cpToggle = function (el) { A.put('/api/coupons/' + el.dataset.c, { active: el.dataset.on !== '1' }).then(gCoupons).catch(A.err); };
  A.act.cpDel = function (el) { A.confirm('Delete this coupon?', 'Delete', true).then(function (ok) { if (ok) A.del('/api/coupons/' + el.dataset.c).then(gCoupons).catch(A.err); }); };

  /* ================================================================ RATINGS */
  A.views.ratings = {
    render: function (root) {
      return A.get('/api/ratings').then(function (d) {
        var stars = function (n) { return n == null ? '—' : n.toFixed(1); };
        setHtml(root, html`${A.page('Guest ratings', 'Guests rate from the QR menu or their online order after paying — 2 stars or less sends a notification')}
          <div class="card center"><div style="font-size:40px;font-weight:800">${stars(d.overall)}</div><div class="small muted">${d.count ? 'Last 30 days: ' + d.count + ' ratings' : 'No ratings in the last 30 days'}</div></div>
          <div class="grid2 mt12"><div class="card center"><div class="small muted">Dishes</div><b style="font-size:24px">${stars(d.dishes)}</b></div><div class="card center"><div class="small muted">Service</div><b style="font-size:24px">${stars(d.service)}</b></div></div>
          <div class="card mt12">${[5, 4, 3, 2, 1].map(function (k) { return html`<div class="barrow"><span class="lbl" style="width:34px">${k}${I('star')}</span><div class="bar grow"><i style="width:${d.count ? d.dist[k] / d.count * 100 : 0}%"></i></div><span class="val" style="width:30px">${d.dist[k]}</span></div>`; })}</div>
          ${d.recent.length ? html`<div class="card mt12"><h3>Recent reviews</h3>${d.recent.map(function (r) { return html`<div class="li"><div class="grow"><b>Dishes ${r.dishes}★ · Service ${r.service}★</b>${r.comment ? html`<div class="small">${r.comment}</div>` : ''}<div class="xs muted">${A.dlong(r.created_at)}</div></div></div>`; })}</div>` : A.empty('star', 'No ratings yet', 'After paying, the guest sees "How was it?". A quick reminder from the waiter gets you more ratings.')}
        `);
      });
    }
  };

  /* ================================================================ WEBSITE */
  function menuUrl() { return location.origin + '/s/' + A.boot.branch.slug; }
  A.views.website = {
    render: function (root) {
      var u = menuUrl(), b = A.boot.branch;
      setHtml(root, html`${A.page('Website & domain', "Your restaurant's online menu — on Facebook, Google Maps or your own domain")}
        <div class="card"><h3>Online menu</h3><p class="sub">A menu like a book — guests can order pick-up or delivery here. Put this link on your Facebook page, Google Maps or Instagram.</p>
          <div class="row" style="background:var(--bg2);border-radius:12px;padding:10px 12px">${I('globe')}<b class="orange grow" style="word-break:break-all;font-size:14px" id="wsUrl">${u}</b></div>
          <div class="row wrap mt12"><button class="btn primary sm" data-act="copyTxt" data-v="${u}">${I('copy')} ${t('Copy link')}</button><a class="btn sm" href="${u}" target="_blank" rel="noopener">${I('eye')} ${t('View')}</a>
            <a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(A.setting('name') + ' — menu: ' + u)}">${I('share')} WhatsApp</a>
            <a class="btn sm" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}">${I('fb')} Facebook</a><button class="btn sm" data-act="wsPng">${I('download')} QR (for posters)</button></div>
          <div class="qrbox">${raw(QR.svg(u, { size: 240 }))}</div>
          <hr class="sep"><label class="fld"><span>Free link name</span></label><div class="row"><div class="inp row grow" style="gap:0;padding-right:6px"><span class="muted small">${location.host}/s/</span><input style="border:0;outline:0;flex:1;min-width:0;font-weight:700;background:none" id="slugIn" value="${b.slug}" autocapitalize="none"></div><button class="btn" data-act="wsSlug">Change</button></div></div>
        <div class="card mt12"><h3>Your own domain</h3><p class="sub">e.g. www.ghoroa.com — the menu on your own name.</p><form data-submit="wsDom"><input class="inp" name="domain" placeholder="www.yourrestaurant.com" value="${b.custom_domain || ''}" autocapitalize="none"><button class="btn primary mt8" type="submit">${t('Save')}</button></form>
          <div class="info mt12">${I('info')}<span>At your domain provider add a <b>CNAME</b> record for <b>www</b> pointing to <b>${location.host}</b>, then add the same domain in your hosting "Web" settings. Once the domain reaches this site, it opens your menu automatically.</span></div></div>`);
    }
  };
  A.act.wsPng = function () { var a = document.createElement('a'); a.href = QR.png(menuUrl(), 900); a.download = 'menu-qr.png'; a.click(); };
  A.act.wsSlug = function () { A.post('/api/website/slug', { slug: $('#slugIn').value }).then(function (r) { A.boot.branch.slug = r.slug; A.toast('Link name changed'); A.render(); $('#bookBtn').href = '/s/' + r.slug + '?view=1'; }).catch(A.err); };
  A.act.wsDom = function (f) { A.post('/api/website/domain', A.fd(f)).then(function (r) { A.boot.branch.custom_domain = r.domain; A.toast('Saved'); }).catch(A.err); };

  /* ================================================================ SETTINGS */
  var STT = 'rest', SW = {};
  var STABS = [['rest', 'Restaurant & menu'], ['bill', 'Bill & payments'], ['printer', 'Printer'], ['online', 'Online orders & bookings'], ['points', 'Points & happy hour'], ['wifi', 'Guest Wi-Fi']];
  var COLORS = ['#125438', '#7A1F1F', '#1F3A5F', '#3B2A1A', '#4A235A', '#0F4C4C', '#1B1B1B', '#8A5A12'];
  function S() { return A.boot.settings; }
  function sw(k, on) { return html`<button type="button" class="sw ${on ? 'on' : ''}" data-act="swFlip" data-k="${k}" id="sw_${k}"></button>`; }
  function inp(k, label, opt) { opt = opt || {}; return html`<label class="fld"><span>${label}</span>${opt.area ? html`<textarea class="inp" name="${k}">${S()[k]}</textarea>` : html`<input class="inp" name="${k}" value="${S()[k]}" ${opt.mode ? raw('inputmode="' + opt.mode + '"') : ''} placeholder="${opt.ph || ''}">`}${opt.hint ? html`<small>${opt.hint}</small>` : ''}</label>`; }
  A.act.swFlip = function (el) { el.classList.toggle('on'); };
  A.views.settings = {
    render: function (root) {
      setHtml(root, html`${A.page('Settings', 'Your restaurant, bills, printer, online orders and more')}<div class="pills">${STABS.map(function (x) { return html`<button class="pill ${STT === x[0] ? 'on' : ''}" data-act="stTab2" data-k="${x[0]}">${t(x[1])}</button>`; })}</div><div class="mt12" id="sBody"></div>`);
      return sDraw();
    }
  };
  A.act.stTab2 = function (el) { STT = el.dataset.k; $$('.pills .pill').forEach(function (b) { b.classList.toggle('on', b.dataset.k === STT); }); sDraw(); };
  function sDraw() { ({ rest: sRest, bill: sBill, printer: sPrinter, online: sOnline, points: sPoints, wifi: sWifi })[STT](); }
  function upl(field, label, cur, hint) {
    return html`<div class="fld"><span>${label}</span><div class="row">${cur ? html`<img class="dimg" src="${cur}" alt="">` : html`<span class="dimg">${I('upload')}</span>`}<label class="btn sm">${cur ? 'Change' : 'Add'}<input type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" data-in="upl" data-ev="change" data-f="${field}"></label>${cur ? html`<button type="button" class="btn sm danger" data-act="uplDel" data-f="${field}">Remove</button>` : ''}</div>${hint ? html`<small>${hint}</small>` : ''}</div>`;
  }
  A.inp.upl = function (el) {
    var fd = new FormData(); fd.append('field', el.dataset.f); fd.append('file', el.files[0]);
    A.api('POST', '/api/settings/upload', fd).then(function (r) { S()[el.dataset.f] = r.url; A.toast('Saved'); if (el.dataset.f === 'logo') A.renderChrome(); sDraw(); }).catch(A.err);
  };
  A.act.uplDel = function (el) { var fd = new FormData(); fd.append('field', el.dataset.f); fd.append('remove', '1'); A.api('POST', '/api/settings/upload', fd).then(function () { S()[el.dataset.f] = ''; if (el.dataset.f === 'logo') A.renderChrome(); sDraw(); }).catch(A.err); };
  function saveForm(extra) {
    var f = $('#sForm'), d = A.fd(f); $$('.sw[data-k]', f).forEach(function (b) { d[b.dataset.k] = b.classList.contains('on'); }); Object.assign(d, extra || {});
    return A.put('/api/settings', d).then(function (r) { A.boot.settings = r.settings; A.renderChrome(); A.toast('Saved'); return r; });
  }
  A.act.sSave = function () { saveForm(SW.extra && SW.extra()).then(sDraw).catch(A.err); };
  var saveBtn = html`<div class="right mt12"><button class="btn primary" type="submit">${raw('Save')}</button></div>`;
  function sRest() {
    var s = S(), col = SW.color || s.cover_color, style = SW.style || s.book_style; SW.color = col; SW.style = style; SW.extra = function () { return { cover_color: SW.color, book_style: SW.style }; };
    setHtml($('#sBody'), html`<form id="sForm" data-submit="sSave" class="card">${upl('logo', 'Add logo', s.logo)}${inp('name', 'Restaurant name')}${inp('intro', 'One-line introduction', { ph: 'e.g. Mayer Hater Ranna' })}
      <div class="fld"><span>Menu book cover colour</span><div class="swatches">${COLORS.map(function (c) { return html`<button type="button" class="swatch ${col.toUpperCase() === c ? 'on' : ''}" style="background:${c}" data-act="swatch" data-c="${c}" aria-label="${c}"></button>`; })}<input type="color" id="colPick" value="${col}" data-in="colPick" style="width:38px;height:38px;border:0;background:none;padding:0"></div></div>
      ${upl('cover_image', 'Menu cover photo', s.cover_image, 'Optional — replaces the leather cover')}${inp('about', 'About', { area: 1, hint: 'Your story, shown on the first page of the menu book' })}${inp('cuisine', 'Type of food')}${inp('hours', 'Opening hours', { ph: 'e.g. 10 AM – 11 PM' })}${inp('phone', 'Phone', { mode: 'tel' })}${inp('address', 'Address')}
      <div class="fld"><span>Menu book style</span><div class="style-cards">${[['classic', 'Classic', 'Cream paper, gold', 'background:#F6EEDC;border:2px solid #C9A24B'], ['noir', 'Noir', 'Black, evening light', 'background:#1a1714;border:2px solid #C9A24B'], ['garden', 'Garden', 'Greenish, light', 'background:#E4F0E2;border:2px solid #5C8A5A']].map(function (c) { return html`<button type="button" class="style-card ${style === c[0] ? 'on' : ''}" data-act="bookStyle" data-s="${c[0]}"><div class="pv" style="${c[3]}"></div><b>${c[1]}</b><div class="muted">${c[2]}</div></button>`; })}</div></div>
      <div class="row wrap"><a class="btn sm" target="_blank" rel="noopener" href="/s/${A.boot.branch.slug}">${t('View')}</a><a class="btn sm" target="_blank" rel="noopener" href="/s/${A.boot.branch.slug}?view=1">View-only link</a></div>${saveBtn}</form>`);
  }
  A.act.swatch = function (el) { SW.color = el.dataset.c; $('#colPick').value = SW.color; $$('.swatch').forEach(function (b) { b.classList.toggle('on', b === el); }); };
  A.inp.colPick = function (el) { SW.color = el.value; $$('.swatch').forEach(function (b) { b.classList.remove('on'); }); };
  A.act.bookStyle = function (el) { SW.style = el.dataset.s; $$('.style-card').forEach(function (b) { b.classList.toggle('on', b === el); }); };
  function sBill() {
    var s = S(); SW.extra = null;
    setHtml($('#sBody'), html`<form id="sForm" data-submit="sSave" class="card"><div class="grid2">${inp('vat_pct', 'VAT (%)', { mode: 'decimal' })}${inp('service_pct', 'Service charge (%)', { mode: 'decimal' })}</div><p class="small muted" style="margin-top:-4px">Service charge after discount, then VAT on (food + service).</p>
      <div class="swrow mt12"><div><b>Taking orders</b><small>Guests can order by themselves from the QR menu</small></div>${sw('qr_orders', s.qr_orders === '1')}</div>
      <div class="swrow mt8"><div><b>Daily summary by email</b><small>Sent after closing, by the scheduled task (see the README)</small></div>${sw('daily_email', s.daily_email === '1')}</div>${inp('daily_email_to', 'Send the summary to (email)')}
      <hr class="sep"><b>Online bill payment</b><p class="small muted">Shown to guests who order online so they can pay before pick-up or delivery.</p>${inp('pay_bkash', 'bKash number')}${inp('pay_nagad', 'Nagad number')}${inp('pay_bank', 'Bank details', { area: 1 })}${saveBtn}</form>`);
  }
  function sPrinter() {
    var paper = A.paper();
    setHtml($('#sBody'), html`<div class="card"><h3>Printer — on this device</h3><p class="sub">Which paper bills, KOTs and the day's report print on. Set on each computer / phone.</p><div class="seg" style="max-width:260px"><button data-act="prPaper" data-p="80" class="${paper === '80' ? 'on' : ''}">80 mm</button><button data-act="prPaper" data-p="58" class="${paper === '58' ? 'on' : ''}">58 mm</button></div>
      <div class="swrow mt12"><div><b>Auto-print KOT</b><small>A kitchen slip prints when an order is sent to the kitchen</small></div><button class="sw ${A.ls('autokot', '0') === '1' ? 'on' : ''}" data-act="prKot"></button></div>
      <button class="btn mt12" data-act="testPrint">${I('print')} ${t('Test print')}</button><p class="small muted">Printing opens the computer / phone print window — choose any printer (USB, Bluetooth or network). For direct printing without the dialog, set the printer as the default and use your browser's kiosk-printing option.</p></div>`);
  }
  A.act.prPaper = function (el) { A.lss('paper', el.dataset.p); sPrinter(); };
  A.act.prKot = function () { A.lss('autokot', A.ls('autokot', '0') === '1' ? '0' : '1'); sPrinter(); };
  function sOnline() {
    var s = S(); SW.extra = null;
    var on = s.online_orders === '1', del = s.delivers === '1', msg = !on ? 'off' : del ? 'pick-up and delivery — both on' : 'pick-up only';
    setHtml($('#sBody'), html`<form id="sForm" data-submit="sSave" class="card"><div class="info ${on ? '' : 'warm'}">${I('info')}<b>Now: ${msg}</b></div>
      <div class="swrow mt12"><div><b>Take orders from the menu link</b><small>Guests open your menu link and order for pick-up</small></div>${sw('online_orders', on)}</div>
      <div class="swrow mt8"><div><b>We also deliver</b><small>Guests can choose delivery and enter an address</small></div>${sw('delivers', del)}</div>
      <div class="grid2 mt12">${inp('delivery_charge', 'Delivery charge (Tk)', { mode: 'decimal' })}${inp('min_online', 'Minimum online order (Tk)', { mode: 'decimal', hint: '0 = no limit' })}</div>
      <div class="row wrap"><a class="btn sm" target="_blank" rel="noopener" href="/s/${A.boot.branch.slug}">View as a guest</a><button type="button" class="btn sm" data-act="copyTxt" data-v="${menuUrl()}">${I('copy')} Copy the order link</button></div>
      <div class="card flat mt12"><h3>Foodpanda / Pathao Food</h3><p class="small muted">When an order arrives on the delivery app, tap "New order" → Parcel or Delivery, pick Foodpanda or Pathao Food as the source, enter the dishes and send to the kitchen. It then shows in the kitchen, the order book and the reports with that source.</p></div>
      <div class="swrow mt12"><div><b>Table bookings</b><small>Guests can request a table online</small></div>${sw('bookings_on', s.bookings_on === '1')}</div>
      <hr class="sep"><b>WhatsApp button</b><div class="swrow mt8"><div><b>Show the WhatsApp button</b><small>Floating green button on the dashboard</small></div>${sw('whatsapp_on', s.whatsapp_on === '1')}</div>${inp('whatsapp_number', 'WhatsApp number', { mode: 'tel', hint: 'Leave empty to use the restaurant phone' })}${saveBtn}</form>`);
  }
  function sPoints() {
    var s = S(); SW.extra = null;
    var ppu = +s.points_per_100 || 0, pv = +s.point_value || 1;
    setHtml($('#sBody'), html`<form id="sForm" data-submit="sSave" class="card"><h3>Loyalty points</h3><p class="sub">Guests earn points on every bill and use them as a discount.</p><div class="grid2">${inp('points_per_100', 'Points per Tk 100 of bill', { mode: 'decimal' })}${inp('point_value', '1 point = Tk off', { mode: 'decimal' })}</div>
      <span class="chip ${ppu > 0 ? 'paid' : ''}">${ppu > 0 ? 'On — earn ' + ppu + ' point(s) per Tk 100; 1 point = Tk ' + pv + ' off' : 'Off — with 0 no points are earned'}</span>${saveBtn}</form><div id="hhBox"></div>`);
    hhDraw();
  }
  var HHD = [1, 0], HH = { days: {}, secs: {} };
  function hhDraw() {
    A.get('/api/happy').then(function (d) {
      setHtml($('#hhBox'), html`<div class="card mt12"><h3>Happy hour</h3><p class="sub">Prices drop by themselves at set hours — guests see the old price and new price on the menu. Good for filling quiet hours.</p>
        ${d.items.length ? d.items.map(function (h) { return html`<div class="li"><div class="grow"><b>${h.name}</b> <span class="chip pending">${h.discount}% off</span><div class="small muted">${A.hm12(h.start)} – ${A.hm12(h.end)} · ${h.days ? h.days.split(',').map(function (x) { return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x]; }).join(', ') : 'every day'}${h.sections ? ' · selected sections' : ' · all dishes'}</div></div><button class="btn sm ghost" data-act="hhDel" data-h="${h.id}">${I('trash')}</button></div>`; }) : html`<p class="muted small">No happy hours yet</p>`}
        <form data-submit="hhGo" class="mt12"><label class="fld"><span>Name</span><input class="inp" name="name" placeholder="e.g. Afternoon offer" required></label><label class="fld"><span>Discount (%)</span><input class="inp" name="discount" inputmode="decimal" placeholder="20" required></label>
          <div class="grid2"><label class="fld"><span>Starts</span><input class="inp" type="time" name="start" value="15:00"></label><label class="fld"><span>Ends</span><input class="inp" type="time" name="end" value="18:00"></label></div>
          <div class="fld"><span>Which days (none = every day)</span><div class="days">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (n, i) { return html`<button type="button" class="day" data-act="hhDay" data-d="${i}">${n}</button>`; })}</div></div>
          <div class="fld"><span>Which sections (none = all dishes)</span><div class="pills" style="flex-wrap:wrap">${d.sections.map(function (s) { return html`<button type="button" class="pill soft" data-act="hhSec" data-s="${s.id}">${s.name}</button>`; })}</div></div><button class="btn primary" type="submit">${I('plus')} ${t('Add')}</button></form></div>`);
      HH = { days: {}, secs: {} };
    });
  }
  A.act.hhDay = function (el) { HH.days[el.dataset.d] = !HH.days[el.dataset.d]; el.classList.toggle('on', !!HH.days[el.dataset.d]); };
  A.act.hhSec = function (el) { HH.secs[el.dataset.s] = !HH.secs[el.dataset.s]; el.classList.toggle('on', !!HH.secs[el.dataset.s]); };
  A.act.hhGo = function (f) {
    var d = A.fd(f); d.days = Object.keys(HH.days).filter(function (k) { return HH.days[k]; }); d.sections = Object.keys(HH.secs).filter(function (k) { return HH.secs[k]; });
    A.post('/api/happy', d).then(function () { A.toast('Happy hour added'); hhDraw(); A.reloadBoot(); }).catch(A.err);
  };
  A.act.hhDel = function (el) { A.del('/api/happy/' + el.dataset.h).then(function () { hhDraw(); A.reloadBoot(); }).catch(A.err); };
  function wifiStr(s) { var e = function (x) { return (x || '').replace(/([\\;,:"])/g, '\\$1'); }; return 'WIFI:T:' + (s.wifi_sec === 'nopass' ? 'nopass' : s.wifi_sec) + ';S:' + e(s.wifi_ssid) + ';' + (s.wifi_sec === 'nopass' ? '' : 'P:' + e(s.wifi_pass) + ';') + ';'; }
  function sWifi() {
    var s = S(); SW.extra = null;
    setHtml($('#sBody'), html`<form id="sForm" data-submit="sSave" class="card"><h3>Guest Wi-Fi</h3><p class="sub">The table QR cards also print a Wi-Fi QR — guests scan with the camera and the phone connects, no typing the password.</p>
      <label class="fld"><span>Network name (SSID)</span><input class="inp" name="wifi_ssid" data-in="wf" value="${s.wifi_ssid}" placeholder="e.g. Ghoroa_Guest"></label>
      <label class="fld"><span>Password</span><div class="row"><input class="inp" id="wfPass" type="password" name="wifi_pass" data-in="wf" value="${s.wifi_pass}" placeholder="Wi-Fi password"><button type="button" class="icon-btn" data-act="wfEye" aria-label="Show">${I('eye')}</button></div></label>
      <label class="fld"><span>Security</span><select class="inp" name="wifi_sec" data-in="wf"><option value="WPA" ${s.wifi_sec === 'WPA' ? 'selected' : ''}>WPA / WPA2 / WPA3 (usual)</option><option value="WEP" ${s.wifi_sec === 'WEP' ? 'selected' : ''}>WEP</option><option value="nopass" ${s.wifi_sec === 'nopass' ? 'selected' : ''}>Open</option></select></label>
      <div class="qrbox" id="wfQr" style="min-height:120px;align-items:center"></div><div class="row wrap" style="justify-content:flex-end"><button type="button" class="btn" data-act="wfPrint">${I('print')} Print a separate card</button><button type="button" class="btn" data-act="wfPng">${I('download')} PNG</button><button class="btn primary" type="submit">${t('Save')}</button></div></form>`);
    wfQr();
  }
  function wfCur() { var f = $('#sForm'); return A.fd(f); }
  function wfQr() { var d = wfCur(), box = $('#wfQr'); if (!box) return; setHtml(box, d.wifi_ssid ? raw(QR.svg(wifiStr(d), { size: 220 })) : html`<span class="muted small center">Enter the name and password to see the QR here</span>`); }
  A.inp.wf = wfQr;
  A.act.wfEye = function () { var p = $('#wfPass'); p.type = p.type === 'password' ? 'text' : 'password'; };
  A.act.wfPrint = function () { var d = wfCur(); if (!d.wifi_ssid) return A.toast('Enter the network name first', true); A.printDoc(html`<div class="qrs"><div class="qc"><h2>Guest Wi-Fi</h2><p><b>${d.wifi_ssid}</b></p>${raw(QR.svg(wifiStr(d), { size: 220 }))}<p>Scan with your camera to connect</p><p>ক্যামেরা দিয়ে স্ক্যান করে সংযুক্ত হন</p></div></div>`, { a4: true }); };
  A.act.wfPng = function () { var d = wfCur(); if (!d.wifi_ssid) return A.toast('Enter the network name first', true); var a = document.createElement('a'); a.href = QR.png(wifiStr(d), 600); a.download = 'wifi-qr.png'; a.click(); };

  /* ================================================================ OFFLINE MODE */
  A.views.offline = {
    interval: 4000,
    render: function (root) {
      var dev = +A.ls('dev', '1') || 1, q = A.Q.get(), f = A.Q.failed(), last = +A.ls('lastSync', '0') || +A.ls('cacheAt', '0');
      var G = function (title, sub, items, bad) { return html`<div class="card mt12"><h3>${title}</h3><p class="sub">${sub}</p><ul class="checks" style="list-style:none;padding:0">${items.map(function (x) { return html`<li><span class="${bad ? 'cross' : 'tick'}">${I(bad ? 'x' : 'check')}</span><div>${x[0]}${x[1] ? html`<div class="small muted">${x[1]}</div>` : ''}</div></li>`; })}</ul></div>`; };
      setHtml(root, html`${A.page('Offline mode', "The counter never stops when the internet drops — what works, what doesn't, and what happens when it comes back")}
        <div class="card"><div class="row"><span class="sync ${A.online ? '' : 'off'}" id="offDot"></span><div><b id="offTxt">This device is ${A.online ? 'online' : 'offline'}</b><div class="small muted">Your plan includes offline mode — without internet you will only see the last saved state, and new work is kept on this device.</div></div></div>
          <div class="grid2 mt12"><div class="kpi"><div><div class="l">Waiting to send</div><div class="v" id="offQ">${q.length} actions</div></div></div><div class="kpi"><div><div class="l">Not synced</div><div class="v ${f.length ? 'red' : ''}">${f.length}</div></div></div>
            <div class="kpi"><div><div class="l">Last saved copy</div><div class="v" style="font-size:15px">${last ? A.dlong(A.nowStr()) + ', ' + new Date(last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—'}</div></div></div>
            <div class="kpi"><div style="width:100%"><div class="l">This device's number</div><select class="inp sm" data-in="devNo">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return html`<option value="${n}" ${n === dev ? 'selected' : ''}>${n} — tickets ${9000 + n * 100 + 1}...</option>`; })}</select></div></div></div>
          <div class="right mt12"><button class="btn" data-act="offSync">${I('refresh')} ${t('Sync now')}</button></div>
          ${f.length ? html`<div class="mt12"><b>Didn't sync</b>${f.map(function (x) { return html`<div class="small red">${x.method} ${x.url} — ${x.err}</div>`; })}<button class="btn sm mt8" data-act="offClearFail">Clear this list</button></div>` : ''}</div>
        ${G('What works offline', 'Shows on this device at once, and is sent to the server when the internet is back', [['Taking new orders', 'From a waiter or the counter — each device has its own ticket numbers (e.g. device 3: 9301, 9302…), printed on the kitchen slip (KOT) too'], ['Moving kitchen steps', 'Accepted → cooking → ready → served'], ['Marking a dish done', 'On the kitchen display'], ['Taking payment', 'For one order or a whole table — cash, bKash or any other method'], ['Table call seen', 'Marking a waiter or bill call as seen'], ['Seeing the menu, tables and live orders', 'From the copy saved when the internet was last on']])}
        ${G("What doesn't work offline", 'These show "No internet" — do them when you\'re back online', [['Changing the menu, prices, tables and settings'], ['Stock, accounts, reports, staff, plan'], ['Staying in step with other devices', 'Orders taken offline here won\'t appear on another kitchen tablet — they match up once both are online'], ["Seeing guests' new QR orders", 'Guests can still order on their own phone\'s internet, but your device rings once its internet is back'], ['Online card/bKash gateway payments and phone notifications']], true)}
        <div class="card mt12"><h3>When the internet comes back</h3><ol class="small" style="padding-left:18px;line-height:1.8"><li><b>Syncing starts by itself</b> — waiting actions go to the server in the order they were done; the top bar dot turns amber while "Syncing".</li><li><b>No order is ever made twice</b> — every order carries its own ID; sent twice, it is still made once.</li><li><b>The real times are kept</b> — each order and payment keeps the time it actually happened, so the day's accounts and Z-report come out right.</li><li><b>Anything that can't be sent is shown</b> — for example if someone else changed a table meanwhile, it appears in the "Didn't sync" list for you to fix by hand.</li></ol></div>
        ${G('Be ready beforehand', 'A few habits make offline mode work best', [['Open the dashboard online once at the start of each day', 'So this device holds the latest copy of the menu, tables and orders'], ['Keep orders and the kitchen on one device, or on the counter one', 'Offline, devices can\'t see each other'], ['Give each device its own number', '"This device\'s number" above — then two devices offline at once never share a ticket number'], ['Install it as an app', 'From the browser menu choose "Install / Add to home screen" — it opens in one tap even without internet'], ["Don't clear the browser data while something is waiting to sync", 'Waiting actions are kept in this browser'], ["Keep a phone's mobile data (hotspot) as a backup", 'If the internet is out for long, turn it on for a few minutes to sync']])}`);
    },
    refresh: function () { var q = $('#offQ'); if (q) q.textContent = A.Q.get().length + ' actions'; var d = $('#offDot'); if (d) d.className = 'sync ' + (A.online ? '' : 'off'); var x = $('#offTxt'); if (x) x.textContent = 'This device is ' + (A.online ? 'online' : 'offline'); }
  };
  A.inp.devNo = function (el) { A.lss('dev', el.value); A.toast('Device number saved'); };
  A.act.offSync = function () { if (!navigator.onLine && !A.online) return A.toast('Still offline', true); A.sync(true).then(function () { A.render(); }); };
  A.act.offClearFail = function () { A.lssj('qf', []); A.render(); };

  /* ================================================================ VIDEO GUIDE */
  A.views.video = {
    render: function (root) {
      var steps = [['Set up the menu', 'book', ['Open Menu → pick preset sections (or upload your Excel/CSV).', 'Add dishes with price, photo and food cost.', 'Optional: link ingredients in Stock → Recipes so stock goes down by itself.']],
        ['Print the table QR codes', 'qr', ['Open Tables & QR → Add tables (many at once is fine).', 'Tap "Print all QR codes" — one card per table, plus the Wi-Fi card.', 'Stick each card on its table. Guests scan, browse the book menu and order.']],
        ['Run the kitchen display', 'chef', ['Put a tablet on the kitchen wall and open Kitchen → Full screen.', 'A bell rings for every new order until you tap "Accept & Cook".', 'Tap "Ready" when done, "Served" when delivered. Use "Used up" for finished dishes.']],
        ['Billing', 'receipt', ['Tap a running order or table → "Take payment / Bill".', 'Add discount, coupon or loyalty points, choose Cash / bKash / Nagad / Card / Due.', '"Mark Paid & Print Bill" prints the 80 mm or 58 mm receipt and frees the table.']],
        ['Daily closing', 'cash', ['Cash closing: count the drawer, enter paid-outs and what stays for the next shift.', 'Accounts → "Print today\'s report" for the Z-report.', 'Staff → mark attendance and pay salaries (they go to the expense book).']]];
      setHtml(root, html`${A.page('Video guide', 'Five short walkthroughs for running the restaurant day to day')}<div class="cols c2">${steps.map(function (s, i) { return html`<div class="card"><div class="vid">${I(s[1])}</div><h3>${i + 1}. ${s[0]}</h3><ol class="small" style="padding-left:18px;line-height:1.8">${s[2].map(function (x) { return html`<li>${x}</li>`; })}</ol></div>`; })}</div>`);
    }
  };
})();
