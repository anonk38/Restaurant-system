/* Daily work: live floor, new order, order + billing modal, kitchen, tables & QR, notices, order book, bookings, cash closing */
(function () {
  'use strict';
  var A = window.A, html = A.html, raw = A.raw, I = A.I, t = A.t, $ = A.$, $$ = A.$$, money = A.money, tk = A.tk, n2 = A.n2, setHtml = A.setHtml;
  var role = function () { return A.boot.user.role; };
  var isBoss = function () { return role() === 'owner' || role() === 'manager'; };
  var ref = function (o) { return o.id ? String(o.id) : 'u:' + o.client_uuid; };
  A.ref = ref;
  function nowStr() { var d = new Date(A.srvNow()), p = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); }
  A.nowStr = nowStr;

  A.calc = function (sub, disc, coupon, points, delivery, svc, vat) {
    sub = n2(sub); var d = Math.min(Math.max(n2(disc), 0), sub), c = Math.min(Math.max(n2(coupon), 0), Math.max(sub - d, 0)),
      p = Math.min(Math.max(n2(points), 0), Math.max(sub - d - c, 0)), after = n2(Math.max(sub - d - c - p, 0)),
      s = n2(after * (+svc || 0) / 100), v = n2((after + s) * (+vat || 0) / 100);
    return { sub: sub, disc: d, coupon: c, points: p, after: after, service: s, vat: v, delivery: n2(delivery), total: n2(after + s + v + n2(delivery)) };
  };
  function est(sub, delivery) { var s = A.boot.settings; return A.calc(sub, 0, 0, 0, delivery || 0, s.service_pct, s.vat_pct).total; }
  function apply(live) { A.Q.get().forEach(function (q) { if (q.desc) A.applyDesc(live, q.desc); }); return live; }

  function statusChip(o) {
    if (o.pay_status === 'paid') return html`<span class="chip paid">Paid</span>`;
    if (o.pay_status === 'due') return html`<span class="chip due">Due</span>`;
    if (o.status === 'cancelled') return html`<span class="chip cancelled">Cancelled</span>`;
    return html`<span class="chip ${o.status}">${t({ new: 'New', cooking: 'Cooking', ready: 'Ready', served: 'Served' }[o.status] || o.status)}</span>`;
  }
  A.statusChip = statusChip;

  /* ================================================================ dish picker (shared) */
  function pickerHost(st, opt) {
    opt = opt || {};
    var host = document.createElement('div'); host.className = 'picker-host';
    host._pk = { st: st, opt: opt };
    function dishes() { return A.boot.dishes; }
    function draw() {
      var q = (st.q || '').toLowerCase(), secs = A.boot.sections, ds = dishes().filter(function (d) { return !q || (d.name + ' ' + (d.name_bn || '')).toLowerCase().indexOf(q) >= 0; });
      var groups = secs.map(function (s) { return { s: s.name, d: ds.filter(function (d) { return d.section_id === s.id; }) }; });
      var rest = ds.filter(function (d) { return !secs.some(function (s) { return s.id === d.section_id; }); }); if (rest.length) groups.push({ s: 'Other', d: rest });
      var list = $('.pl', host);
      setHtml(list, ds.length ? html`${groups.filter(function (g) { return g.d.length; }).map(function (g) {
        return html`<div class="ph">${g.s}</div>${g.d.map(function (d) {
          var qn = st.cart[d.id] || 0;
          return html`<div class="pick ${d.available ? '' : 'out'}"><div class="grow"><b>${d.name}</b>${d.name_bn ? html` <span class="muted small">${d.name_bn}</span>` : ''}<div class="small">${d.old_price ? html`<span class="old">${money(d.old_price)}</span>` : ''}<span class="bold">${money(d.eff_price)}</span>${d.available ? '' : html` <span class="chip cancelled">Sold out</span>`}</div></div>
            ${d.available ? (qn ? html`<span class="qty"><button data-act="pSub" data-d="${d.id}">−</button><span>${qn}</span><button data-act="pAdd" data-d="${d.id}">+</button></span>` : html`<button class="btn sm" data-act="pAdd" data-d="${d.id}">${I('plus')} ${t('Add')}</button>`) : ''}</div>`;
        })}`;
      })}` : html`<div class="empty" style="padding:18px"><p>${dishes().length ? 'No dish matches' : 'No dishes on the menu yet'}</p></div>`);
      var lines = Object.keys(st.cart).map(function (id) { var d = dishes().filter(function (x) { return x.id == id; })[0]; return d ? { d: d, q: st.cart[id] } : null; }).filter(Boolean);
      var sum = lines.reduce(function (a, l) { return a + l.d.eff_price * l.q; }, 0);
      setHtml($('.pc', host), html`<b>${opt.cartTitle || t('Orders')}</b>${lines.length ? lines.map(function (l) {
        return html`<div class="row sp" style="padding:6px 0"><span class="grow">${l.d.name}</span><span class="qty"><button data-act="pSub" data-d="${l.d.id}">−</button><span>${l.q}</span><button data-act="pAdd" data-d="${l.d.id}">+</button></span><span class="bold right" style="min-width:60px">${money(l.d.eff_price * l.q)}</span></div>`;
      }) : html`<p class="muted small center" style="margin:10px 0">Choose dishes on the left</p>`}<div class="bill-line bold"><span>${t('Dishes')}</span><span>${money(sum)}</span></div>`);
      host._pk.sum = sum; host._pk.count = lines.reduce(function (a, l) { return a + l.q; }, 0);
      if (opt.onChange) opt.onChange(host._pk);
    }
    setHtml(host, html`<input class="inp" data-in="pq" placeholder="${t('Search dishes...')}" value="${st.q || ''}" autocomplete="off"><div class="pick-list mt8 pl"></div><div class="cartbox mt12 pc"></div>`);
    host._pk.draw = draw; draw();
    return host;
  }
  A.pickerHost = pickerHost;
  A.inp.pq = function (el) { var h = el.closest('.picker-host'); h._pk.st.q = el.value; var st = h._pk; var pl = $('.pl', h); var keep = pl.scrollTop; st.draw(); };
  function pkChange(el, d) {
    var h = el.closest('.picker-host'), c = h._pk.st.cart, id = el.dataset.d;
    c[id] = Math.max(0, (c[id] || 0) + d); if (!c[id]) delete c[id];
    var pl = $('.pl', h), sc = pl.scrollTop; h._pk.draw(); $('.pl', h).scrollTop = sc;
  }
  A.act.pAdd = function (el) { pkChange(el, 1); };
  A.act.pSub = function (el) { pkChange(el, -1); };

  /* ================================================================ NEW ORDER */
  A.newOrder = function (opts) {
    opts = opts || {};
    var st = { type: opts.type || 'dine', table_id: opts.table_id || (A.boot.tables[0] || {}).id || '', source: 'counter', mobile: '', name: '', delivery: '', address: '', note: '', cart: {}, q: '' };
    var m, host;
    function body() {
      return html`<div class="seg">${['dine', 'parcel', 'delivery'].map(function (k) { return html`<button data-act="noTab" data-k="${k}" class="${st.type === k ? 'on' : ''}">${t({ dine: 'Dine-in', parcel: 'Parcel', delivery: 'Delivery' }[k])}</button>`; })}</div>
        <div class="mt12">${st.type === 'dine' ? (A.boot.tables.length ? html`<select class="inp" data-in="nof" name="table_id">${A.boot.tables.map(function (x) { return html`<option value="${x.id}" ${x.id == st.table_id ? 'selected' : ''}>Table ${x.name}</option>`; })}</select>` : html`<div class="info warm">No tables yet — add tables first in Tables &amp; QR.</div>`) :
          html`<select class="inp" data-in="nof" name="source">${['counter', 'phone', 'foodpanda', 'pathao', 'app'].map(function (k) { return html`<option value="${k}" ${st.source === k ? 'selected' : ''}>${A.SRC[k]}</option>`; })}</select>
          <input class="inp mt8" data-in="nof" name="mobile" inputmode="tel" placeholder="Guest's mobile (01...)" value="${st.mobile}">
          <input class="inp mt8" data-in="nof" name="name" placeholder="Name" value="${st.name}">
          ${st.type === 'delivery' ? html`<div class="row mt8"><span class="small muted nowrap">Delivery Tk</span><input class="inp" style="max-width:110px" data-in="nof" name="delivery" inputmode="decimal" value="${st.delivery}" placeholder="0"></div><input class="inp mt8" data-in="nof" name="address" placeholder="Delivery address" value="${st.address}">` : ''}`}</div>
        <div class="mt12 picker-slot"></div>
        <textarea class="inp mt12" data-in="nof" name="note" placeholder="Note for the kitchen (optional)">${st.note}</textarea>`;
    }
    function foot() { return html`<button class="btn primary lg block" data-act="noSend" id="noSend">${t('Send to the kitchen')}</button>`; }
    function paint() {
      m.set({ title: t('New order'), body: body(), footer: foot() });
      host = pickerHost(st, { onChange: function (pk) { var b = $('#noSend'); if (b) b.classList.toggle('soft-off', !pk.count); } });
      $('.picker-slot', m.body()).appendChild(host);
    }
    m = A.modal({ title: t('New order'), body: '', footer: foot(), wide: true });
    paint();
    A._no = { st: st, paint: paint, m: m, host: function () { return host; } };
  };
  A.act.noTab = function (el) { A._no.st.type = el.dataset.k; A._no.paint(); };
  A.inp.nof = function (el) { A._no.st[el.name] = el.value; };
  A.act.noSend = function (el) {
    var n = A._no, st = n.st;
    var items = Object.keys(st.cart).map(function (id) { return { dish_id: +id, qty: st.cart[id] }; });
    if (st.type === 'dine' && !st.table_id) return A.toast('Choose a table', true);
    if (!items.length) return A.toast('Choose at least one dish', true);
    var payload = { client_uuid: A.uuid(), type: st.type, table_id: st.type === 'dine' ? +st.table_id : null, source: st.type === 'dine' ? 'counter' : st.source,
      guest_name: st.name, guest_mobile: st.mobile, address: st.address, delivery_charge: +st.delivery || 0, note: st.note, items: items };
    var lines = items.map(function (it, i) { var d = A.boot.dishes.filter(function (x) { return x.id === it.dish_id; })[0]; return { id: -(i + 1), dish_id: d.id, name: d.name, name_bn: d.name_bn, qty: it.qty, price: d.eff_price, orig_price: d.price, done: 0 }; });
    var sub = lines.reduce(function (a, l) { return a + l.price * l.qty; }, 0), tb = A.boot.tables.filter(function (x) { return x.id === payload.table_id; })[0];
    var local = { id: null, client_uuid: payload.client_uuid, ticket_no: 0, type: st.type, source: payload.source, channel: 'staff', table_id: payload.table_id, table_name: tb ? tb.name : '',
      guest_name: st.name, guest_mobile: st.mobile, address: st.address, delivery_charge: payload.delivery_charge, note: st.note, status: 'new', pay_status: 'open', subtotal: sub,
      total: est(sub, payload.delivery_charge), created_at: nowStr(), items: lines, merged: [], _pending: true };
    A.busy(el, A.mutate('POST', '/api/orders', payload, { type: 'order', order: local })).then(function (r) {
      var o = r.order || local;
      A.closeModal(); A.toast(t('Sent to the kitchen'));
      if (A.ls('autokot', '0') === '1') A.printKot(o);
      A.refreshView();
    }).catch(A.err);
  };

  /* ================================================================ ORDER MODAL (view / add / transfer / pay) */
  var OM = null;
  A.openOrder = function (r) {
    var live = (A.cache.live && A.cache.live.orders) || [];
    var local = live.filter(function (o) { return ref(o) === String(r) || ('u:' + o.client_uuid) === String(r); })[0];
    var p = (String(r).indexOf('u:') === 0 && local) ? Promise.resolve({ order: local }) : A.get('/api/orders/' + r).catch(function (e) { if (local) return { order: local }; throw e; });
    p.then(function (d) { OM = { o: d.order, step: 'view' }; OM.m = A.modal({ title: '', body: '', wide: true }); omDraw(); }).catch(A.err);
  };
  function omReload() {
    if (OM.o.id === null || OM.o.id === undefined) return Promise.resolve();
    return A.get('/api/orders/' + OM.o.id).then(function (d) { OM.o = d.order; });
  }
  function totalsOf(o) { var s = A.boot.settings; return A.calc(o.items.reduce(function (a, i) { return a + i.price * i.qty; }, 0), 0, 0, 0, o.delivery_charge, s.service_pct, s.vat_pct); }
  function omDraw() {
    if (!OM || !OM.m) return;
    ({ view: omView, add: omAdd, transfer: omTransfer, pay: omPay })[OM.step]();
  }
  function omView() {
    var o = OM.o, open = o.pay_status === 'open' && o.status !== 'cancelled', r = role(), tt = totalsOf(o);
    var live = (A.cache.live && A.cache.live.tables) || A.boot.tables, tb = o.table_id ? live.filter(function (x) { return x.id === o.table_id; })[0] : null;
    var canStatus = r !== 'waiter' || o.status === 'ready';
    var nextBtn = !open ? '' : o.status === 'new' ? (r !== 'waiter' ? html`<button class="btn dark" data-act="omStatus" data-s="cooking">Accept</button>` : '') : o.status === 'cooking' ? (r !== 'waiter' ? html`<button class="btn dark" data-act="omStatus" data-s="ready">${t('Ready')}</button>` : '') : o.status === 'ready' ? html`<button class="btn dark" data-act="omStatus" data-s="served">${t('Served')}</button>` : '';
    var isPaid = o.pay_status === 'paid' || o.pay_status === 'due';
    OM.m.set({
      title: 'Order #' + o.ticket_no + ' · ' + A.whereTxt(o), onBack: null,
      body: html`<div class="row wrap sp">${statusChip(o)}<span class="small muted">${t(A.SRC[o.source] || o.source)} · ${A.time12(o.created_at)} · ${o.status === 'cancelled' || isPaid ? '' : A.elapsedTxt(A.elapsedMin(o.created_at))}</span></div>
        ${o.guest_name || o.guest_mobile || o.address ? html`<div class="card flat mt12 small">${o.guest_name} ${o.guest_mobile ? html`· <a href="tel:${o.guest_mobile}">${o.guest_mobile}</a>` : ''}${o.address ? html`<div class="muted">${o.address}</div>` : ''}${o.coupon_code && open ? html`<div class="orange bold">Coupon: ${o.coupon_code}</div>` : ''}</div>` : ''}
        ${o.note ? html`<div class="info warm mt12">${I('info')}<span>${o.note}</span></div>` : ''}
        ${tb && tb.call_kind ? html`<div class="info warm mt12 sp row"><span>${tb.call_kind === 'bill' ? 'Guest asked for the bill' : 'Guest is calling the waiter'}</span><button class="btn sm" data-act="omDismiss">Done</button></div>` : ''}
        <div class="card flat mt12">${o.items.map(function (i) {
          return html`<div class="row sp" style="padding:7px 0;border-top:1px solid var(--line)"><div class="grow"><b>${i.name}</b>${i.done ? html` <span class="chip ready">done</span>` : ''}<div class="small muted">${money(i.price)} each</div></div>
            ${open && r !== 'kitchen' && i.id > 0 ? html`<span class="qty"><button data-act="omQty" data-i="${i.id}" data-d="-1">−</button><span>${i.qty}</span><button data-act="omQty" data-i="${i.id}" data-d="1">+</button></span>` : html`<span class="bold">×${i.qty}</span>`}
            <span class="bold right" style="min-width:64px">${money(i.price * i.qty)}</span></div>`;
        })}
          ${isPaid ? html`<div class="bill-line"><span>Subtotal</span><span>${money(o.subtotal)}</span></div>${o.discount > 0 ? html`<div class="bill-line"><span>Discount</span><span>-${money(o.discount)}</span></div>` : ''}${o.coupon_amt > 0 ? html`<div class="bill-line"><span>Coupon ${o.coupon_code}</span><span>-${money(o.coupon_amt)}</span></div>` : ''}${o.points_amt > 0 ? html`<div class="bill-line"><span>Points</span><span>-${money(o.points_amt)}</span></div>` : ''}${o.service > 0 ? html`<div class="bill-line"><span>Service charge</span><span>${money(o.service)}</span></div>` : ''}${o.vat > 0 ? html`<div class="bill-line"><span>VAT</span><span>${money(o.vat)}</span></div>` : ''}${o.delivery_charge > 0 ? html`<div class="bill-line"><span>Delivery</span><span>${money(o.delivery_charge)}</span></div>` : ''}<div class="bill-line tot"><span>Total</span><span>${money(o.total)}</span></div><p class="small muted">Paid by ${A.METH[o.pay_method] || ''} · ${A.time12(o.paid_at)}</p>`
            : html`<div class="bill-line"><span>Subtotal</span><span>${money(tt.sub)}</span></div>${tt.service > 0 ? html`<div class="bill-line"><span>Service charge</span><span>${money(tt.service)}</span></div>` : ''}${tt.vat > 0 ? html`<div class="bill-line"><span>VAT</span><span>${money(tt.vat)}</span></div>` : ''}${tt.delivery > 0 ? html`<div class="bill-line"><span>Delivery</span><span>${money(tt.delivery)}</span></div>` : ''}<div class="bill-line tot"><span>Total (before discount)</span><span>${money(tt.total)}</span></div>`}</div>
        <div class="row wrap mt12">${nextBtn}${open && r !== 'kitchen' ? html`<button class="btn" data-act="omStep" data-s="add">${I('plus')} Add dishes</button>` : ''}${open && o.type === 'dine' && r !== 'kitchen' ? html`<button class="btn" data-act="omStep" data-s="transfer">${I('swap')} Change table</button>` : ''}
          <button class="btn" data-act="omKot">${I('print')} Print KOT</button>${isPaid || open ? html`<button class="btn" data-act="omBill">${I('receipt')} ${isPaid ? 'Reprint bill' : 'Print bill'}</button>` : ''}
          ${open && r !== 'kitchen' ? html`<button class="btn danger" data-act="omCancel">${I('ban')} Cancel order</button>` : ''}${isBoss() && !open ? html`<button class="btn danger" data-act="omDelete">${I('trash')} Delete</button>` : ''}</div>`,
      footer: (open && r !== 'kitchen') ? html`<button class="btn primary lg block" data-act="omStep" data-s="pay">${t('Take payment / Bill')} · ${money(tt.total)}</button>` : (o.pay_status === 'due' ? html`<button class="btn green lg block" data-act="omStep" data-s="pay">Collect the due · ${money(o.total)}</button>` : null)
    });
  }
  A.act.omStep = function (el) {
    OM.step = el.dataset.s;
    if (OM.step === 'add') OM.st = { cart: {}, q: '' };
    if (OM.step === 'pay') omPayInit();
    omDraw();
  };
  function omBack() { OM.step = 'view'; omDraw(); }
  A.act.omStatus = function (el) {
    var o = OM.o, s = el.dataset.s;
    A.busy(el, A.mutate('POST', '/api/orders/' + ref(o) + '/status', { status: s }, { type: 'status', ref: ref(o), status: s })).then(function (r) {
      if (r.order) OM.o = r.order; else OM.o.status = s;
      omDraw(); A.refreshView();
    }).catch(A.err);
  };
  A.act.omQty = function (el) {
    var o = OM.o, it = o.items.filter(function (i) { return i.id == el.dataset.i; })[0], q = it.qty + (+el.dataset.d);
    var go = q <= 0 && o.items.length === 1 ? A.confirm('This is the last dish — the order will be cancelled. Continue?', 'Yes', true) : Promise.resolve(true);
    go.then(function (ok) { if (!ok) return; return A.post('/api/orders/' + ref(o) + '/item', { item_id: it.id, qty: q }).then(function () { return omReload(); }).then(function () { if (OM.o.status === 'cancelled') { A.closeModal(); } else omDraw(); A.refreshView(); }); }).catch(A.err);
  };
  A.act.omDismiss = function () { var o = OM.o; A.mutate('POST', '/api/tables/' + o.table_id + '/dismiss', {}, { type: 'dismiss', table: o.table_id }).then(function () { A.refreshView(); return A.get('/api/tables').then(function (d) { A.cache.live && (A.cache.live.tables = d.tables); omDraw(); }); }).catch(A.err); };
  A.act.omKot = function () { A.printKot(OM.o); };
  A.act.omBill = function () { A.printBill(OM.o); };
  A.act.omCancel = function () {
    A.confirm('Cancel order #' + OM.o.ticket_no + '?', 'Cancel order', true).then(function (ok) { if (ok) A.post('/api/orders/' + ref(OM.o) + '/cancel').then(function () { A.closeModal(); A.toast('Order cancelled'); A.refreshView(); }).catch(A.err); });
  };
  A.act.omDelete = function () {
    A.confirm('Delete this order for good? It will disappear from the reports.', 'Delete', true).then(function (ok) { if (ok) A.del('/api/orders/' + ref(OM.o)).then(function () { A.closeModal(); A.refreshView(); }).catch(A.err); });
  };
  function omAdd() {
    OM.m.set({ title: 'Add dishes · #' + OM.o.ticket_no, onBack: omBack, body: '', footer: html`<button class="btn primary lg block" data-act="omAddGo">Add to the order</button>`, wide: true });
    OM.m.body().appendChild(pickerHost(OM.st, { cartTitle: 'Adding' }));
  }
  A.act.omAddGo = function (el) {
    var items = Object.keys(OM.st.cart).map(function (id) { return { dish_id: +id, qty: OM.st.cart[id] }; });
    if (!items.length) return A.toast('Choose at least one dish', true);
    A.busy(el, A.post('/api/orders/' + ref(OM.o) + '/items', { items: items })).then(function (r) { OM.o = r.order; OM.step = 'view'; omDraw(); A.toast('Dishes added'); A.refreshView(); }).catch(A.err);
  };
  function omTransfer() {
    var tl = (A.cache.live && A.cache.live.tables) || A.boot.tables;
    OM.m.set({ title: 'Change table', onBack: omBack, footer: null, body: html`<p class="muted small">Move order #${OM.o.ticket_no} from Table ${OM.o.table_name} to:</p><div class="tgrid">${tl.filter(function (x) { return x.id !== OM.o.table_id; }).map(function (x) {
      return html`<button class="tcard ${x.state}" data-act="omMove" data-t="${x.id}"><span class="n">${x.name}</span><span class="st">${x.state === 'free' ? t('Free') : 'Has guests'}</span></button>`; })}</div>` });
  }
  A.act.omMove = function (el) { A.post('/api/orders/' + ref(OM.o) + '/transfer', { table_id: +el.dataset.t }).then(function (r) { OM.o = r.order; OM.step = 'view'; omDraw(); A.toast('Moved to Table ' + OM.o.table_name); A.refreshView(); }).catch(A.err); };

  /* ---- payment */
  function omPayInit() {
    var o = OM.o, others = [];
    if (o.table_id && A.cache.live) others = A.cache.live.orders.filter(function (x) { return x.table_id === o.table_id && x.id && x.id !== o.id && x.pay_status === 'open'; });
    OM.P = { dtype: 'none', dval: '', coupon: o.coupon_code || '', cAmt: 0, cInfo: null, mobile: o.guest_mobile || '', guest: null, redeem: false, method: o.pay_status === 'due' ? 'cash' : 'cash', recv: '', include: others.length > 0, others: others, due: o.pay_status === 'due' };
    if (OM.P.coupon) { OM.P.cInfo = { code: OM.P.coupon }; }
  }
  function payNums() {
    var P = OM.P, o = OM.o, s = A.boot.settings, sub = o.items.reduce(function (a, i) { return a + i.price * i.qty; }, 0);
    if (P.include) P.others.forEach(function (x) { sub += x.items.reduce(function (a, i) { return a + i.price * i.qty; }, 0); });
    var dv = Math.max(0, +P.dval || 0), disc = P.dtype === 'pct' ? sub * dv / 100 : P.dtype === 'flat' ? dv : 0; disc = Math.min(n2(disc), sub);
    var cAmt = 0;
    if (P.cInfo && P.cInfo.type) { var base = sub - disc; cAmt = P.cInfo.type === 'pct' ? base * P.cInfo.value / 100 : P.cInfo.value; cAmt = Math.min(n2(cAmt), base); }
    var pv = +s.point_value || 1, pts = 0, pamt = 0;
    if (P.redeem && P.guest && P.guest.points > 0 && pv > 0) { pts = Math.min(P.guest.points, Math.floor(Math.max(sub - disc - cAmt, 0) / pv)); pamt = pts * pv; }
    var c = A.calc(sub, disc, cAmt, pamt, o.delivery_charge, s.service_pct, s.vat_pct); c.pts = pts; return c;
  }
  function billBox() {
    var c = payNums(), s = A.boot.settings, P = OM.P;
    return html`<div class="bill-line"><span>Subtotal</span><span>${money(c.sub)}</span></div>${c.disc > 0 ? html`<div class="bill-line"><span>Discount</span><span>-${money(c.disc)}</span></div>` : ''}${c.coupon > 0 ? html`<div class="bill-line"><span>Coupon ${P.cInfo.code}</span><span>-${money(c.coupon)}</span></div>` : ''}${c.points > 0 ? html`<div class="bill-line"><span>Points (${c.pts})</span><span>-${money(c.points)}</span></div>` : ''}${c.service > 0 ? html`<div class="bill-line"><span>Service charge (${s.service_pct}%)</span><span>${money(c.service)}</span></div>` : ''}${c.vat > 0 ? html`<div class="bill-line"><span>VAT (${s.vat_pct}%)</span><span>${money(c.vat)}</span></div>` : ''}${c.delivery > 0 ? html`<div class="bill-line"><span>Delivery</span><span>${money(c.delivery)}</span></div>` : ''}<div class="bill-line tot"><span>Total</span><span>${money(c.total)}</span></div>`;
  }
  function recvBox() {
    var P = OM.P, c = payNums();
    if (P.method !== 'cash') return html``;
    var r = +P.recv || 0;
    return html`<label class="fld mt12"><span>Cash received (Tk)</span><input class="inp" inputmode="decimal" data-in="pf" name="recv" value="${P.recv}" placeholder="${c.total}"></label>${r > 0 ? html`<div class="bill-line bold ${r >= c.total ? 'green' : 'red'}"><span>${r >= c.total ? 'Change to give back' : 'Still short'}</span><span>${money(Math.abs(r - c.total))}</span></div>` : ''}`;
  }
  function omPay() {
    var o = OM.o, P = OM.P, s = A.boot.settings;
    if (P.due) {
      OM.m.set({ title: 'Collect due · #' + o.ticket_no, onBack: omBack, footer: html`<button class="btn green lg block" data-act="omCollect">Collect ${money(o.total)}</button>`,
        body: html`<div class="bill-line tot"><span>Due</span><span>${money(o.total)}</span></div><p class="muted small">${o.guest_name} ${o.guest_mobile}</p><div class="methods mt12">${['cash', 'bkash', 'nagad', 'card'].map(function (k) { return html`<button data-act="omMethod" data-k="${k}" class="${P.method === k ? 'on' : ''}">${A.METH[k]}</button>`; })}</div>` });
      return;
    }
    OM.m.set({
      title: 'Bill · #' + o.ticket_no + ' · ' + A.whereTxt(o), onBack: omBack, wide: true,
      footer: html`<button class="btn green lg block" data-act="omPayGo" id="payGo">${P.method === 'due' ? 'Save as due' : t('Mark Paid & Print Bill')}</button>`,
      body: html`<div class="card flat"><div class="small muted mb8">${o.items.length} dish(es)${P.include ? ' + ' + P.others.length + ' other order(s) of this table' : ''}</div><div id="pbill">${billBox()}</div></div>
        ${P.others.length ? html`<label class="swrow mt12"><div><b>Include the table's other open orders</b><small>${P.others.length} more order(s) on Table ${o.table_name} are put on this one bill</small></div><button class="sw ${P.include ? 'on' : ''}" data-act="omInclude"></button></label>` : ''}
        <div class="card flat mt12"><b>Discount</b><div class="seg mt8"><button data-act="omDtype" data-k="none" class="${P.dtype === 'none' ? 'on' : ''}">None</button><button data-act="omDtype" data-k="pct" class="${P.dtype === 'pct' ? 'on' : ''}">%</button><button data-act="omDtype" data-k="flat" class="${P.dtype === 'flat' ? 'on' : ''}">Tk</button></div>
          ${P.dtype !== 'none' ? html`<input class="inp mt8" inputmode="decimal" data-in="pf" name="dval" value="${P.dval}" placeholder="${P.dtype === 'pct' ? 'Discount %' : 'Discount Tk'}">` : ''}
          <div class="row mt12"><input class="inp" data-in="pf" data-ev="input" name="coupon" value="${P.coupon}" placeholder="Coupon code" style="text-transform:uppercase"><button class="btn" data-act="omCoupon">Apply</button></div>${P.cInfo && P.cInfo.type ? html`<div class="small green mt8">Coupon ${P.cInfo.code} applied</div>` : ''}
          ${+s.points_per_100 > 0 ? html`<div class="row mt12"><input class="inp" data-in="pf" data-ev="input" name="mobile" inputmode="tel" value="${P.mobile}" placeholder="Guest mobile (loyalty points)"><button class="btn" data-act="omGuest">Check</button></div>
            ${P.guest ? html`<div class="swrow mt8"><div><b>${P.guest.name || P.mobile}</b><small>${P.guest.points} point(s) = ${money(P.guest.points * (+s.point_value || 1))}</small></div><button class="sw ${P.redeem ? 'on' : ''}" data-act="omRedeem" ${P.guest.points > 0 ? '' : 'disabled'}></button></div>` : ''}` : html`<input class="inp mt12" data-in="pf" data-ev="input" name="mobile" inputmode="tel" value="${P.mobile}" placeholder="Guest mobile (optional, for the guest list)">`}</div>
        <div class="card flat mt12"><b>How did the guest pay?</b><div class="methods mt8">${['cash', 'bkash', 'nagad', 'card', 'due'].map(function (k) { return html`<button data-act="omMethod" data-k="${k}" class="${P.method === k ? 'on' : ''}">${A.METH[k]}</button>`; })}</div><div id="precv">${recvBox()}</div></div>`
    });
  }
  A.inp.pf = function (el) {
    var P = OM.P; P[el.name] = el.name === 'coupon' ? el.value.toUpperCase() : el.value;
    if (el.name === 'coupon') P.cInfo = null;
    $('#pbill') && setHtml($('#pbill'), billBox()); if (el.name === 'recv') setHtml($('#precv'), recvBox(), el);
    if (el.name === 'recv') { var f = $('input[name=recv]'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }
  };
  A.act.omInclude = function () { OM.P.include = !OM.P.include; omPay(); };
  A.act.omDtype = function (el) { OM.P.dtype = el.dataset.k; if (el.dataset.k === 'none') OM.P.dval = ''; omPay(); };
  A.act.omMethod = function (el) { OM.P.method = el.dataset.k; if (OM.P.due) omPay(); else { $$('.methods button').forEach(function (b) { b.classList.toggle('on', b.dataset.k === OM.P.method); }); setHtml($('#precv'), recvBox()); $('#payGo').textContent = OM.P.method === 'due' ? 'Save as due' : t('Mark Paid & Print Bill'); } };
  A.act.omRedeem = function () { OM.P.redeem = !OM.P.redeem; omPay(); };
  A.act.omCoupon = function () {
    var P = OM.P, c = payNums(); if (!P.coupon) return A.toast('Enter the coupon code', true);
    A.post('/api/coupons/check', { code: P.coupon, base: c.sub - c.disc }).then(function (r) { P.cInfo = { code: r.code, type: r.type, value: r.value }; omPay(); A.toast('Coupon applied'); }).catch(function (e) { P.cInfo = null; A.err(e); });
  };
  A.act.omGuest = function () {
    var P = OM.P; if (!P.mobile) return A.toast('Enter the mobile number', true);
    A.get('/api/guests/lookup?mobile=' + encodeURIComponent(P.mobile)).then(function (r) { P.guest = r.guest || { name: '', points: 0 }; omPay(); }).catch(A.err);
  };
  A.act.omCollect = function (el) {
    A.busy(el, A.post('/api/orders/' + ref(OM.o) + '/pay', { method: OM.P.method })).then(function (r) { A.closeModal(); A.toast('Due collected'); A.refreshView(); }).catch(A.err);
  };
  A.act.omPayGo = function (el) {
    var P = OM.P, o = OM.o, c = payNums();
    if (P.method === 'cash' && P.recv && +P.recv < c.total) return A.toast('Cash received is less than the total', true);
    var body = { method: P.method, discount_type: P.dtype === 'none' ? '' : P.dtype, discount_value: +P.dval || 0, coupon: P.cInfo && P.cInfo.type ? P.cInfo.code : '', guest_mobile: P.mobile, redeem: P.redeem,
      cash_received: +P.recv || (P.method === 'cash' ? c.total : 0), include_ids: P.include ? P.others.map(function (x) { return x.id; }) : [] };
    A.busy(el, A.mutate('POST', '/api/orders/' + ref(o) + '/pay', body, { type: 'pay', ref: ref(o) })).then(function (r) {
      var done = r.order;
      if (!done) { done = Object.assign({}, o, { discount: c.disc, coupon_amt: c.coupon, coupon_code: body.coupon, points_amt: c.points, points_used: c.pts, service: c.service, vat: c.vat, total: c.total, pay_status: P.method === 'due' ? 'due' : 'paid', pay_method: P.method, cash_received: body.cash_received, paid_at: nowStr() }); }
      A.closeModal(); A.toast(P.method === 'due' ? 'Saved as due' : 'Payment saved');
      A.printBill(done); A.refreshView();
    }).catch(A.err);
  };

  /* ================================================================ LIVE FLOOR */
  function liveFetch() { return A.load('live', '/api/live').then(function (d) { if (A.Q.get().length) apply(d); A.setServerTime(d.server_time); return d; }); }
  A.liveFetch = liveFetch;
  var L = { views: {} };
  function orderCard(o) {
    var mins = A.elapsedMin(o.created_at), quick = null;
    if (o.status === 'ready') quick = html`<button class="btn sm dark" data-act="lvQuick" data-r="${ref(o)}" data-s="served">${t('Served')}</button>`;
    else if (o.status === 'new' && role() !== 'waiter') quick = html`<button class="btn sm dark" data-act="lvQuick" data-r="${ref(o)}" data-s="cooking">Accept</button>`;
    else if (o.status === 'cooking' && role() !== 'waiter') quick = html`<button class="btn sm dark" data-act="lvQuick" data-r="${ref(o)}" data-s="ready">${t('Ready')}</button>`;
    return html`<div class="ocard ${o._pending ? 'pend' : ''}" data-act="lvOpen" data-r="${ref(o)}"><div class="top"><span class="tag">${A.whereTxt(o)}</span>${statusChip(o)}</div>
      <div class="small muted">#${o.ticket_no} · ${t(A.SRC[o.source] || o.source)}${o.guest_name ? ' · ' + o.guest_name : ''}${o._pending ? ' · waiting to send' : ''}</div>
      <div class="items">${o.items.slice(0, 4).map(function (i) { return i.qty + '× ' + i.name; }).join(', ')}${o.items.length > 4 ? '…' : ''}</div>
      <div class="foot"><span class="small muted">${A.elapsedTxt(mins)}</span><span class="row gap6">${quick}<b>${money(o.total)}</b></span></div></div>`;
  }
  A.act.lvOpen = function (el) { A.openOrder(el.dataset.r); };
  A.act.lvQuick = function (el, e) {
    e.stopPropagation(); var r = el.dataset.r, s = el.dataset.s;
    A.mutate('POST', '/api/orders/' + r + '/status', { status: s }, { type: 'status', ref: r, status: s }).then(function () { A.refreshView(); }).catch(A.err);
  };
  function liveDraw(d) {
    var k = d.kpi, root = $('#view');
    var K = function (ic, g, l, v, s, wide) { return html`<div class="kpi ${wide ? 'wide' : ''}"><span class="ico ${g ? 'g' : ''}">${I(ic)}</span><div><div class="l">${l}</div><div class="v ${g ? 'green' : ''}">${v}</div><div class="s">${s}</div></div></div>`; };
    setHtml($('#lvKpi'), html`${K('cash', true, t("Today's sales"), money(k.sales), k.bills + ' bills', true)}${K('flame', false, t('In the kitchen'), k.kitchen, 'orders in progress')}${K('bowl', false, t('Tables'), k.tables_busy + '/' + k.tables_total, 'Tables with guests')}${K('receipt', false, t('Unpaid bills'), money(k.unpaid), 'Total of open tables')}${K('clock', false, t('Average cooking time'), k.avg_cook ? Math.round(k.avg_cook) + ' min' : '—', k.orders_today + ' orders today')}`);
    setHtml($('#lvSoon'), (d.soon && d.soon.length) ? html`<div class="info warm soonb">${I('calendar')}<div><b>Bookings coming up</b>${d.soon.map(function (b) { return html`<div class="small">${A.hm12(b.time)} · ${b.name} · ${b.party} guests · ${b.table_name ? 'Table ' + b.table_name : 'no table assigned'}${b.status === 'pending' ? ' · waiting for your OK' : ''}</div>`; })}<a href="/bookings" data-nav class="small">Open bookings</a></div></div>` : '');
    setHtml($('#lvOrders'), d.orders.length ? html`<div class="ofeed">${d.orders.map(orderCard)}</div>` : A.empty('bowl', t('No open orders right now'), 'When a guest scans the table QR and orders, it appears here at once and the bell rings.'));
    var sw = $('#qrSw'); if (sw) sw.classList.toggle('on', d.qr_orders);
  }
  A.views.live = {
    interval: 4000,
    render: function (root) {
      setHtml(root, html`${A.page('Live floor', A.dlong(A.today()))}
        <div class="row wrap"><button class="sw on" id="qrSw" data-act="lvQr" aria-label="QR orders"></button><b class="small">${t('QR orders')}</b>
        <button class="btn" data-act="lvReport">${I('print')} ${t("Day's report")}</button>${role() !== 'kitchen' ? html`<button class="btn primary" data-act="lvNew">${I('plus')} ${t('New order')}</button>` : ''}</div>
        <div id="lvSoon" class="mt12"></div><div class="kpis" id="lvKpi"></div><div id="lvOrders"></div>`);
      A.reloadBoot().catch(function () { });
      return liveFetch().then(liveDraw);
    },
    refresh: function () { return liveFetch().then(liveDraw); }
  };
  A.act.lvNew = function () { A.newOrder(); };
  A.act.lvQr = function (el) {
    var on = !el.classList.contains('on');
    A.post('/api/live/qr-toggle', { on: on }).then(function () { el.classList.toggle('on', on); A.boot.settings.qr_orders = on ? '1' : '0'; A.toast(on ? 'QR ordering is on' : 'QR ordering is off'); }).catch(A.err);
  };
  A.act.lvReport = function () { A.dayReport(); };
  A.dayReport = function () {
    var d = A.today();
    A.get('/api/accounts?from=' + d + '&to=' + d).then(function (r) { printZ(r.report); }).catch(function () {
      A.get('/api/live').then(function (l) { A.printDoc(html`<div class="c"><h1>${A.setting('name')}</h1><h2>Day's report</h2><div>${A.dlong(d)}</div></div><hr><div class="r"><span>Bills</span><span>${l.kpi.bills}</span></div><div class="r b"><span>Sales</span><span>Tk ${tk(l.kpi.sales)}</span></div><div class="r"><span>Unpaid now</span><span>Tk ${tk(l.kpi.unpaid)}</span></div>`); }).catch(A.err);
    });
  };
  function printZ(r) {
    var L2 = function (a, b, c) { return html`<div class="r ${c || ''}"><span>${a}</span><span>${b}</span></div>`; };
    A.printDoc(html`<div class="c"><h1>${A.setting('name')}</h1><h2>Z-REPORT</h2><div>${A.dlong(r.from)}${r.to !== r.from ? ' – ' + A.dlong(r.to) : ''}</div><div>Printed ${A.time12(A.nowStr())}</div></div><hr>
      ${L2('Bills', r.bills)}${L2('Food sales', 'Tk ' + tk(r.food_sales))}${L2('Discounts', '-' + tk(r.discounts))}${L2('Net sales', 'Tk ' + tk(r.net_sales), 'b')}${L2('Service charge', tk(r.service))}${L2('VAT', tk(r.vat))}<hr>
      ${L2('Total collected', 'Tk ' + tk(r.collected), 'b')}${r.methods.map(function (m) { return L2(A.METH[m.m] || m.m, tk(m.t)); })}<hr>
      ${L2('Food cost', tk(r.food_cost))}${L2('Expenses', tk(r.expenses))}${L2('PROFIT', 'Tk ' + tk(r.profit), 'b')}<hr>${L2('Cancelled', r.cancelled_n + ' (' + tk(r.cancelled_val) + ')')}${L2('Unpaid now', tk(r.unpaid))}
      <hr><b>Top sellers</b>${r.top.slice(0, 8).map(function (x) { return L2(x.name, x.qty + ' · ' + tk(x.rev)); })}`);
  }
  A.printZ = printZ;

  /* ================================================================ KITCHEN */
  var KF = 'all';
  function kPatch(k) {
    A.Q.get().forEach(function (q) {
      var d = q.desc; if (!d) return;
      if (d.type === 'order' && !k.orders.some(function (o) { return o.client_uuid === d.order.client_uuid; })) k.orders.push(d.order);
      var f = function (r) { return k.orders.filter(function (o) { return ref(o) === r || 'u:' + o.client_uuid === r; })[0]; };
      if (d.type === 'status') { var o = f(d.ref); if (o) o.status = d.status; }
      if (d.type === 'done') { var o2 = f(d.ref); if (o2) o2.items.forEach(function (i) { if (i.id === d.item) i.done = d.done ? 1 : 0; }); }
      if (d.type === 'pay') { k.orders = k.orders.filter(function (o) { return !f(d.ref) || o !== f(d.ref); }); }
    });
    k.orders = k.orders.filter(function (o) { return ['new', 'cooking', 'ready'].indexOf(o.status) >= 0; });
    k.counts = { new: 0, cooking: 0, ready: 0 }; k.orders.forEach(function (o) { k.counts[o.status]++; });
    return k;
  }
  var lastNew = 0;
  function kDraw(k) {
    setHtml($('#kCounts'), html`<span class="kc n"><b>${k.counts.new}</b>${t('New')}</span><span class="kc c"><b>${k.counts.cooking}</b>${t('Cooking')}</span><span class="kc r"><b>${k.counts.ready}</b>${t('Ready')}</span>`);
    $$('#kFilter button').forEach(function (b) { b.classList.toggle('on', b.dataset.f === KF); });
    var os = k.orders.filter(function (o) { return KF === 'all' || o.status === KF; });
    setHtml($('#kGrid'), os.length ? html`<div class="kgrid">${os.map(function (o) {
      var m = A.elapsedMin(o.created_at), go = { new: 'Accept & Cook', cooking: 'Ready', ready: 'Served' }[o.status];
      return html`<div class="ticket ${o.status}"><div class="th"><span class="tn">#${o.ticket_no}</span><span class="tw">${A.whereTxt(o)}</span><span class="tm ${m >= 15 && o.status !== 'ready' ? 'late' : ''}" data-since="${o.created_at}">${A.elapsedTxt(m)}</span></div>
        <div class="tm">${t(A.SRC[o.source] || o.source)}${o.guest_name ? ' · ' + o.guest_name : ''}</div>${o.note ? html`<div class="note">${I('info')} ${o.note}</div>` : ''}
        ${o.items.map(function (i) { return html`<div class="kitem ${i.done ? 'done' : ''}"><span class="q">${i.qty}×</span><span>${i.name}</span>${o.status !== 'ready' && i.id > 0 ? html`<button data-act="kDone" data-r="${ref(o)}" data-i="${i.id}" data-d="${i.done ? 0 : 1}">${i.done ? 'Undo' : 'Mark dish done'}</button>` : ''}</div>`; })}
        <button class="go" data-act="kGo" data-r="${ref(o)}" data-s="${{ new: 'cooking', cooking: 'ready', ready: 'served' }[o.status]}">${t(go)}</button></div>`;
    })}</div>` : A.empty('chef', t('The kitchen is clear'), 'New orders appear here as tickets and the bell rings. Keep this screen open.'));
  }
  function kFetch() { return A.load('kitchen', '/api/kitchen').then(function (k) { A.setServerTime(k.server_time); A.cache.kitchenDishes = k.dishes; kPatch(k); if (k.counts.new > lastNew) A.bell(); lastNew = k.counts.new; return k; }); }
  A.views.kitchen = {
    interval: 4000,
    render: function (root) {
      setHtml(root, html`<div class="kds-head"><h1>${t('Kitchen')}</h1><span id="kCounts"></span></div>
        <div class="kseg" id="kFilter">${['all', 'new', 'cooking', 'ready'].map(function (f) { return html`<button data-act="kFilter" data-f="${f}">${t({ all: 'All', new: 'New', cooking: 'Cooking', ready: 'Ready' }[f])}</button>`; })}</div>
        <div class="row wrap"><button class="kbtn" data-act="kUsed">${I('ban')} ${t('Used up')}</button><button class="kbtn" data-act="kFull">${I('expand')} ${t('Full screen')}</button></div><div id="kGrid"></div>`);
      lastNew = 99; return kFetch().then(function (k) { lastNew = k.counts.new; kDraw(k); });
    },
    refresh: function () { return kFetch().then(kDraw); }
  };
  A.act.kFilter = function (el) { KF = el.dataset.f; kDraw(A.cache.kitchen); };
  A.act.kGo = function (el) {
    var r = el.dataset.r, s = el.dataset.s;
    A.mutate('POST', '/api/orders/' + r + '/status', { status: s }, { type: 'status', ref: r, status: s }).then(function () { A.refreshView(); }).catch(A.err);
  };
  A.act.kDone = function (el) {
    var r = el.dataset.r, i = +el.dataset.i, d = el.dataset.d === '1';
    A.mutate('POST', '/api/orders/' + r + '/done', { item_id: i, done: d }, { type: 'done', ref: r, item: i, done: d }).then(function () { A.refreshView(); }).catch(A.err);
  };
  A.act.kFull = function () {
    var el = document.documentElement;
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    (el.requestFullscreen ? el.requestFullscreen() : Promise.reject()).then(function () { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () { }); }).catch(function () { A.toast('Full screen is not supported here', true); });
  };
  A.act.kUsed = function () {
    var ds = (A.cache.kitchenDishes || []).slice(), q = '';
    var m = A.modal({ title: t('Used up'), body: '' });
    function draw() {
      var list = ds.filter(function (d) { return !q || d.name.toLowerCase().indexOf(q) >= 0; });
      setHtml($('.dl', m.body()), list.map(function (d) { return html`<div class="pick"><span class="grow"><b>${d.name}</b></span><span class="small ${d.available ? 'green' : 'red'}">${d.available ? 'Available' : 'Sold out'}</span><button class="sw ${d.available ? 'on' : ''}" data-act="kAvail" data-d="${d.id}"></button></div>`; }));
    }
    setHtml(m.body(), html`<p class="muted small">Switch a dish off when it is used up — guests see "Sold out" at once.</p><input class="inp" id="kq" placeholder="${t('Search dishes...')}"><div class="pick-list mt8 dl"></div>`);
    $('#kq', m.body()).addEventListener('input', function (e) { q = e.target.value.toLowerCase(); draw(); });
    A._kd = { ds: ds, draw: draw }; draw();
  };
  A.act.kAvail = function (el) {
    var d = A._kd.ds.filter(function (x) { return x.id == el.dataset.d; })[0], nv = d.available ? 0 : 1;
    A.post('/api/dishes/' + d.id + '/available', { available: nv }).then(function () { d.available = nv; A._kd.draw(); }).catch(A.err);
  };
  setInterval(function () { $$('[data-since]').forEach(function (e) { var m = A.elapsedMin(e.dataset.since); e.textContent = A.elapsedTxt(m); e.classList.toggle('late', m >= 15 && !e.closest('.ticket.ready')); }); }, 20000);

  /* ================================================================ TABLES & QR */
  function baseUrl() { return location.origin; }
  A.tableUrl = function (tb) { return baseUrl() + '/t/' + tb.token; };
  function tableCard(x) {
    var lbl = x.state === 'free' ? t('Free') : x.state === 'calling' ? (x.call_kind === 'bill' ? 'Wants the bill' : 'Calling waiter') : x.state === 'unpaid' ? 'Unpaid ' + money(x.unpaid) : 'Guests · ' + money(x.unpaid);
    var rv = x.resv ? html`<span class="resv">${I('calendar')} ${A.hm12(x.resv.time)} · ${x.resv.name}</span>` : '';
    return html`<button class="tcard ${x.state} ${x.resv ? 'booked' : ''}" data-act="tbOpen" data-t="${x.id}"><span class="n">${x.name}<small>${I('seat')}${x.seats}</small></span>${rv}<span class="st">${lbl}</span></button>`;
  }
  function tbDraw(d) { A.boot.tables = d.tables; setHtml($('#tbGrid'), d.tables.length ? html`<div class="tgrid">${d.tables.map(tableCard)}</div>` : A.empty('qr', 'No tables yet', 'Add your tables — each gets its own QR code.')); }
  function tbFetch() { return A.load('tables', '/api/tables').then(function (d) { return d; }); }
  A.views.tables = {
    interval: 5000,
    render: function (root) {
      setHtml(root, html`${A.page('Tables & QR', 'Each table has its own QR — a guest scans and that table\'s menu opens')}
        ${isBoss() ? html`<div class="row wrap"><button class="btn" data-act="tbPrintAll">${I('print')} ${t('Print all QR codes')}</button><button class="btn primary" data-act="tbAdd">${I('plus')} ${t('Add tables')}</button></div>` : ''}
        <div class="legend"><span><i></i>${t('Free')}</span><span><i class="s"></i>${t('Guests seated')}</span><span><i class="u"></i>${t('Unpaid bills')}</span><span><i class="c"></i>${t('Calling')}</span></div><div id="tbGrid"></div>`);
      return tbFetch().then(tbDraw);
    },
    refresh: function () { return tbFetch().then(tbDraw); }
  };
  A.act.tbOpen = function (el) {
    var id = +el.dataset.t, tb = A.boot.tables.filter(function (x) { return x.id === id; })[0]; if (!tb) return;
    var os = ((A.cache.live && A.cache.live.orders) || []).filter(function (o) { return o.table_id === id; });
    A.get('/api/live').then(function (l) { return l.orders.filter(function (o) { return o.table_id === id; }); }).catch(function () { return os; }).then(function (orders) {
      var url = A.tableUrl(tb);
      var m = A.modal({
        title: 'Table ' + tb.name, body: html`<div class="row wrap"><span class="chip ${tb.state === 'free' ? '' : 'new'}">${tb.state === 'free' ? t('Free') : tb.state === 'calling' ? t('Calling') : 'Guests seated'}</span><span class="small muted">${tb.seats} seats</span></div>
        ${tb.resv ? html`<div class="info warm mt12">${I('calendar')}<span>Booked at <b>${A.hm12(tb.resv.time)}</b> for <b>${tb.resv.name}</b> (${tb.resv.party} guests, <a href="tel:${tb.resv.phone}">${tb.resv.phone}</a>)${tb.state === 'free' ? '' : ' — this table is busy now, please plan ahead'}</span></div>` : ''}
        ${tb.state === 'calling' ? html`<div class="info warm mt12 row sp"><span>${tb.call_kind === 'bill' ? 'The guest asked for the bill' : 'The guest is calling the waiter'}</span><button class="btn sm" data-act="tbDismiss" data-t="${id}">Done</button></div>` : ''}
        ${orders.length ? html`<div class="stack mt12">${orders.map(function (o) { return html`<div class="ocard" data-act="lvOpen" data-r="${ref(o)}"><div class="top"><span class="tag">#${o.ticket_no}</span>${statusChip(o)}</div><div class="foot"><span class="small muted">${o.items.length} dish(es)</span><b>${money(o.total)}</b></div></div>`; })}</div>` : ''}
        <div class="row wrap mt12">${role() !== 'kitchen' ? html`<button class="btn primary" data-act="tbNew" data-t="${id}">${I('plus')} Start new order</button>` : ''}</div>
        <div class="qrbox">${raw(QR.svg(url, { size: 220 }))}</div><p class="center small muted" style="word-break:break-all">${url}</p>
        <div class="row wrap" style="justify-content:center"><button class="btn sm" data-act="tbQrPrint" data-t="${id}">${I('print')} Print QR</button><button class="btn sm" data-act="tbQrPng" data-t="${id}">${I('download')} PNG</button><button class="btn sm" data-act="copyTxt" data-v="${url}">${I('copy')} Copy link</button></div>
        ${isBoss() ? html`<hr class="sep"><div class="row wrap"><button class="btn sm" data-act="tbEdit" data-t="${id}">${I('edit')} Edit</button><button class="btn sm danger" data-act="tbDel" data-t="${id}">${I('trash')} Delete</button></div>` : ''}`
      });
    });
  };
  A.act.copyTxt = function (el) { var v = el.dataset.v; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { A.toast('Copied'); }, function () { var ta = document.createElement('textarea'); ta.value = v; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); A.toast('Copied'); } catch (e) { } ta.remove(); }); };
  A.act.tbDismiss = function (el) { var id = +el.dataset.t; A.mutate('POST', '/api/tables/' + id + '/dismiss', {}, { type: 'dismiss', table: id }).then(function () { A.closeModal(); A.refreshView(); }).catch(A.err); };
  A.act.tbNew = function (el) { A.newOrder({ type: 'dine', table_id: +el.dataset.t }); };
  function qrCard(tb) { return html`<div class="qc"><h2>${A.setting('name')}</h2><p>Table ${tb.name}</p>${raw(QR.svg(A.tableUrl(tb), { size: 220 }))}<p><b>Scan to see the menu &amp; order</b></p><p>মেনু দেখতে ও অর্ডার করতে স্ক্যান করুন</p></div>`; }
  function wifiString() { var s = A.boot.settings; return 'WIFI:T:' + s.wifi_sec + ';S:' + s.wifi_ssid.replace(/([\\;,:"])/g, '\\$1') + ';P:' + (s.wifi_pass || '').replace(/([\\;,:"])/g, '\\$1') + ';;'; }
  A.wifiCard = function () { var s = A.boot.settings; return html`<div class="qc"><h2>Guest Wi-Fi</h2><p>${s.wifi_ssid}</p>${raw(QR.svg(wifiString(), { size: 220 }))}<p><b>Scan to connect — no password typing</b></p></div>`; };
  A.act.tbQrPrint = function (el) { var tb = A.boot.tables.filter(function (x) { return x.id == el.dataset.t; })[0]; A.printDoc(html`<div class="qrs">${qrCard(tb)}</div>`, { a4: true }); };
  A.act.tbQrPng = function (el) { var tb = A.boot.tables.filter(function (x) { return x.id == el.dataset.t; })[0]; var a = document.createElement('a'); a.href = QR.png(A.tableUrl(tb), 600); a.download = 'table-' + tb.name + '-qr.png'; a.click(); };
  A.act.tbPrintAll = function () {
    A.printDoc(html`<div class="qrs">${A.boot.tables.map(qrCard)}${A.setting('wifi_ssid') ? A.wifiCard() : ''}</div>`, { a4: true });
  };
  A.act.tbAdd = function () {
    var bulk = false;
    var draw = function () { return html`<div class="seg"><button data-act="tbMode" data-b="0" class="${!bulk ? 'on' : ''}">One table</button><button data-act="tbMode" data-b="1" class="${bulk ? 'on' : ''}">Many at once</button></div>
      <form data-submit="tbAddGo" class="mt12" id="tbForm">${bulk ? html`<label class="fld"><span>How many tables?</span><input class="inp" name="count" inputmode="numeric" value="6"></label>` : html`<label class="fld"><span>Table number / name</span><input class="inp" name="name" placeholder="e.g. 7 or Garden 1" required></label>`}
      <label class="fld"><span>Seats</span><input class="inp" name="seats" inputmode="numeric" value="4"></label><button class="btn primary block lg" type="submit">${t('Add tables')}</button></form>`; };
    var m = A.modal({ title: t('Add tables'), body: draw() }); A._tbMode = function (b) { bulk = b; m.set({ body: draw() }); };
  };
  A.act.tbMode = function (el) { A._tbMode(el.dataset.b === '1'); };
  A.act.tbAddGo = function (f) {
    var d = A.fd(f); A.post('/api/tables', { bulk: !!d.count, count: d.count, name: d.name, seats: d.seats }).then(function (r) { A.boot.tables = r.tables; A.closeModal(); A.toast('Tables added'); A.refreshView(); }).catch(A.err);
  };
  A.act.tbEdit = function (el) {
    var tb = A.boot.tables.filter(function (x) { return x.id == el.dataset.t; })[0];
    A.modal({ title: 'Edit table', onBack: function () { A.act.tbOpen({ dataset: { t: tb.id } }); }, body: html`<form data-submit="tbEditGo" data-t="${tb.id}"><label class="fld"><span>Name</span><input class="inp" name="name" value="${tb.name}" required></label><label class="fld"><span>Seats</span><input class="inp" name="seats" value="${tb.seats}"></label><button class="btn primary block" type="submit">${t('Save')}</button></form>` });
  };
  A.act.tbEditGo = function (f) { var d = A.fd(f); A.put('/api/tables/' + f.dataset.t, d).then(function (r) { A.boot.tables = r.tables; A.closeModal(); A.toast('Saved'); A.refreshView(); }).catch(A.err); };
  A.act.tbDel = function (el) { A.confirm('Delete this table and its QR code?', 'Delete', true).then(function (ok) { if (ok) A.del('/api/tables/' + el.dataset.t).then(function (r) { A.boot.tables = r.tables; A.closeModal(); A.refreshView(); }).catch(A.err); }); };

  /* ================================================================ NOTICES */
  var NF = 'all', NSEL = {};
  var NK = [['all', 'All'], ['new_order', 'New order'], ['waiter_call', 'Waiter call'], ['bill_request', 'Bill request'], ['ready', 'Ready'], ['cancelled', 'Cancelled'], ['due', 'Due'], ['stock', 'Stock']];
  var NICO = { new_order: 'receipt', waiter_call: 'bell', bill_request: 'cash', ready: 'ok', cancelled: 'ban', due: 'clock', stock: 'box', booking: 'calendar', rating: 'star' };
  function nDraw(d) {
    A.S.unread = d.unread;
    setHtml($('#nList'), d.items.length ? html`<div class="card" style="padding:4px 14px">${d.items.map(function (n) {
      return html`<div class="li row" style="padding:12px 0;border-top:1px solid var(--line);${n.seen ? 'opacity:.65' : ''}"><input type="checkbox" data-in="nSel" data-n="${n.id}" ${NSEL[n.id] ? 'checked' : ''}><span class="kpi" style="border:0;padding:0"><span class="ico">${I(NICO[n.kind] || 'bell')}</span></span>
        <div class="grow" data-act="nOpen" data-n="${n.id}" style="cursor:pointer"><b>${n.title}</b>${n.seen ? '' : html` <span class="chip new">new</span>`}<div class="small muted">${n.body}</div></div><span class="xs muted nowrap">${A.time12(n.created_at)}</span></div>`;
    })}</div>` : A.empty('bell', t('No notifications'), 'New orders, table calls and bill requests are kept here.'));
    A._notes = d.items;
  }
  function nFetch() { return A.get('/api/notifications?kind=' + NF).then(function (d) { return d; }); }
  A.views.notices = {
    interval: 6000,
    render: function (root) {
      setHtml(root, html`${A.page('Notifications', 'Orders, table calls, bills and dues — all in one place')}
        <div class="pills" id="nPills">${NK.map(function (k) { return html`<button class="pill ${NF === k[0] ? 'on' : ''}" data-act="nFilter" data-k="${k[0]}">${t(k[1])}</button>`; })}</div>
        ${role() !== 'kitchen' ? html`<div class="row mt8"><button class="btn sm" data-act="nDelSel">${I('check')} ${t('Delete selected')}</button><button class="btn sm danger" data-act="nClear">${I('trash')} ${t('Clear all')}</button></div>` : ''}<div class="mt12" id="nList"></div>`);
      return nFetch().then(nDraw);
    },
    refresh: function () { return nFetch().then(nDraw); }
  };
  A.act.nFilter = function (el) { NF = el.dataset.k; $$('#nPills .pill').forEach(function (b) { b.classList.toggle('on', b.dataset.k === NF); }); nFetch().then(nDraw); };
  A.inp.nSel = function (el) { NSEL[el.dataset.n] = el.checked; };
  A.act.nDelSel = function () { var ids = Object.keys(NSEL).filter(function (k) { return NSEL[k]; }); if (!ids.length) return A.toast('Tick the notices first', true); A.post('/api/notifications/delete', { ids: ids }).then(function () { NSEL = {}; A.refreshView(); }).catch(A.err); };
  A.act.nClear = function () { A.confirm('Delete all notifications?', 'Clear all', true).then(function (ok) { if (ok) A.post('/api/notifications/delete', { all: true }).then(function () { NSEL = {}; A.refreshView(); }).catch(A.err); }); };
  A.act.nOpen = function (el) {
    var n = (A._notes || []).filter(function (x) { return x.id == el.dataset.n; })[0]; if (!n) return;
    A.post('/api/notifications/seen', { ids: [n.id] }).catch(function () { });
    var k = n.kind;
    if (n.ref_type === 'order' && role() !== 'kitchen') { if (n.ref_id) A.openOrder(n.ref_id); }
    else if (k === 'waiter_call' || k === 'bill_request') A.go('/tables');
    else if (k === 'stock') A.go('/stock'); else if (k === 'booking') A.go('/bookings'); else if (k === 'rating') A.go('/ratings');
    else if (role() === 'kitchen') A.go('/kitchen');
    A.refreshView();
  };

  /* ================================================================ ORDER BOOK */
  var OF = { from: '', to: '', type: '', source: '', method: '', state: '', q: '' };
  function obRange(k) { var t0 = A.today(); OF.to = t0; OF.from = k === 'today' ? t0 : k === 'yest' ? A.addDays(t0, -1) : k === '7' ? A.addDays(t0, -6) : k === '30' ? A.addDays(t0, -29) : ''; if (k === 'yest') OF.to = OF.from; if (k === 'all') OF.to = ''; }
  function obFetch() { var qs = Object.keys(OF).filter(function (k) { return OF[k]; }).map(function (k) { return k + '=' + encodeURIComponent(OF[k]); }).join('&'); return A.get('/api/orders?' + qs).then(function (d) { A._ob = d.orders; setHtml($('#obList'), d.orders.length ? html`<div class="card" style="padding:4px 14px">${d.orders.map(function (o) {
    return html`<div class="li" style="cursor:pointer" data-act="lvOpen" data-r="${o.id}"><div class="grow"><b>#${o.ticket_no} · ${o.type === 'dine' ? 'Table ' + (o.table_name || '') : o.type === 'delivery' ? 'Delivery' : 'Parcel'}</b> ${statusChip(o)}<div class="small muted">${A.dshort(o.created_at)} ${A.time12(o.created_at)} · ${t(A.SRC[o.source] || o.source)}${o.pay_method ? ' · ' + A.METH[o.pay_method] : ''}${o.guest_name ? ' · ' + o.guest_name : ''}</div><div class="small muted">${o.items_text}</div></div><b>${money(o.total)}</b></div>`; })}</div>` : A.empty('receipt', 'No orders found', 'Try a different date or filter.')); }); }
  A.views.orders = {
    render: function (root) {
      if (!OF.from && !OF.to && !A._obInit) { obRange('today'); A._obInit = true; }
      var sel = function (name, opts) { return html`<select class="inp sm" data-in="obf" name="${name}"><option value="">${opts[0]}</option>${opts[1].map(function (o) { return html`<option value="${o[0]}" ${OF[name] === o[0] ? 'selected' : ''}>${o[1]}</option>`; })}</select>`; };
      setHtml(root, html`${A.page('Order book', 'Every order — open, paid, due and cancelled')}
        <div class="pills">${[['today', 'Today'], ['yest', 'Yesterday'], ['7', '7 days'], ['30', '30 days'], ['all', 'All']].map(function (r) { return html`<button class="pill" data-act="obRange" data-k="${r[0]}">${t(r[1])}</button>`; })}</div>
        <div class="grid2 mt8"><input class="inp sm" type="date" data-in="obf" name="from" value="${OF.from}"><input class="inp sm" type="date" data-in="obf" name="to" value="${OF.to}"></div>
        <div class="grid2 mt8">${sel('type', ['All types', [['dine', 'Dine-in'], ['parcel', 'Parcel'], ['delivery', 'Delivery']]])}${sel('source', ['All sources', Object.keys(A.SRC).map(function (k) { return [k, A.SRC[k]]; })])}${sel('method', ['Any payment', Object.keys(A.METH).map(function (k) { return [k, A.METH[k]]; })])}${sel('state', ['Any status', [['open', 'Open'], ['paid', 'Paid'], ['due', 'Due'], ['cancelled', 'Cancelled']]])}</div>
        <input class="inp mt8" data-in="obf" name="q" value="${OF.q}" placeholder="Search bill number, name or mobile..."><div class="mt12" id="obList"></div>`);
      return obFetch();
    },
    refresh: null
  };
  A.inp.obf = function (el) { OF[el.name] = el.value; clearTimeout(A._obT); A._obT = setTimeout(obFetch, 250); };
  A.act.obRange = function (el) { obRange(el.dataset.k); A.render(); };

  /* ================================================================ BOOKINGS */
  var BD = null;
  A.views.bookings = {
    render: function (root) {
      return A.get('/api/bookings').then(function (d) {
        BD = BD && d.days.indexOf(BD) >= 0 ? BD : d.days[0]; A._bk = d;
        setHtml(root, html`${A.page('Table bookings', 'The next 7 days — take bookings by phone, confirm online requests')}
          ${!d.online_on && isBoss() ? html`<div class="info warm">${I('info')}<span>Online booking is off — <a href="/settings" data-nav>switch it on in Settings</a></span></div>` : ''}
          <div class="row wrap mt12"><button class="btn primary" data-act="bkAdd">${I('plus')} ${t('Take a booking')}</button></div>
          <div class="pills mt12">${d.days.map(function (x) { var c = d.bookings.filter(function (b) { return b.date === x && b.status !== 'cancelled'; }).length; return html`<button class="pill ${BD === x ? 'on' : ''}" data-act="bkDay" data-d="${x}">${A.dshort(x)}${c ? html` <b>${c}</b>` : ''}</button>`; })}</div><div class="mt12" id="bkList"></div>`);
        bkDraw();
      });
    }
  };
  function bkDraw() {
    var d = A._bk, list = d.bookings.filter(function (b) { return b.date === BD; });
    setHtml($('#bkList'), list.length ? html`<div class="stack">${list.map(function (b) {
      return html`<div class="card"><div class="row sp"><b>${A.hm12(b.time)} · ${b.name}</b><span class="chip ${b.status === 'confirmed' ? 'ready' : b.status === 'seated' ? 'served' : b.status === 'cancelled' ? 'cancelled' : 'pending'}">${b.status}</span></div>
        <div class="small muted">${b.party} guests · <a href="tel:${b.phone}">${b.phone}</a>${b.source === 'online' ? ' · online request' : ''}${b.table_name ? ' · Table ' + b.table_name : ''}</div>${b.notes ? html`<div class="small">${b.notes}</div>` : ''}
        <div class="row wrap mt8"><select class="inp sm" style="width:auto" data-in="bkTable" data-b="${b.id}"><option value="">Assign table</option>${A.boot.tables.map(function (x) { return html`<option value="${x.id}" ${b.table_id === x.id ? 'selected' : ''}>Table ${x.name}</option>`; })}</select>
        ${b.status === 'pending' ? html`<button class="btn sm green" data-act="bkSt" data-b="${b.id}" data-s="confirmed">Confirm</button>` : ''}${b.status === 'confirmed' ? html`<button class="btn sm dark" data-act="bkSt" data-b="${b.id}" data-s="seated">Seated</button>` : ''}
        ${b.status !== 'cancelled' && b.status !== 'seated' ? html`<button class="btn sm danger" data-act="bkSt" data-b="${b.id}" data-s="cancelled">Cancel</button>` : ''}${isBoss() ? html`<button class="btn sm ghost" data-act="bkDel" data-b="${b.id}">${I('trash')}</button>` : ''}</div></div>`;
    })}</div>` : A.empty('calendar', 'No bookings this day', 'When someone asks for a table by phone, tap "Take a booking" — every booking shows here day by day.'));
  }
  A.act.bkDay = function (el) { BD = el.dataset.d; $$('.pills .pill').forEach(function (b) { b.classList.toggle('on', b.dataset.d === BD); }); bkDraw(); };
  A.act.bkSt = function (el) { A.post('/api/bookings/' + el.dataset.b + '/status', { status: el.dataset.s }).then(A.render).catch(A.err); };
  A.inp.bkTable = function (el) { A.post('/api/bookings/' + el.dataset.b + '/status', { table_id: el.value }).then(function () { A.toast('Table assigned'); }).catch(A.err); };
  A.act.bkDel = function (el) { A.confirm('Delete this booking?', 'Delete', true).then(function (ok) { if (ok) A.del('/api/bookings/' + el.dataset.b).then(A.render).catch(A.err); }); };
  A.act.bkAdd = function () {
    A.modal({ title: t('Take a booking'), body: html`<form data-submit="bkAddGo"><label class="fld"><span>Guest name</span><input class="inp" name="name" required></label><label class="fld"><span>Phone</span><input class="inp" name="phone" inputmode="tel" required></label>
      <label class="fld"><span>Email (optional)</span><input class="inp" name="email" type="email"></label><div class="grid2"><label class="fld"><span>Date</span><input class="inp" type="date" name="date" value="${BD}" min="${A.today()}" required></label><label class="fld"><span>Time</span><input class="inp" type="time" name="time" value="19:00"></label></div>
      <div class="grid2"><label class="fld"><span>Guests</span><input class="inp" name="party" inputmode="numeric" value="2"></label><label class="fld"><span>Table (optional)</span><select class="inp" name="table_id"><option value="">—</option>${A.boot.tables.map(function (x) { return html`<option value="${x.id}">Table ${x.name}</option>`; })}</select></label></div>
      <label class="fld"><span>Notes</span><input class="inp" name="notes"></label><button class="btn primary block lg" type="submit">Save booking</button></form>` });
  };
  A.act.bkAddGo = function (f) { A.post('/api/bookings', A.fd(f)).then(function () { A.closeModal(); A.toast('Booking saved'); A.render(); }).catch(A.err); };

  /* ================================================================ CASH CLOSING */
  var CS = null;
  function cashCalc() {
    var f = $('#cashForm'); if (!f) return; var d = A.fd(f), should = n2(CS.expected - (+d.paid_out || 0)), box = $('#cashDiff');
    var has = d.counted !== '', diff = n2((+d.counted || 0) - should);
    setHtml(box, html`<div class="swrow"><span>Should be in drawer</span><b>${money(should)}</b></div>${has ? html`<div class="bill-line bold ${diff === 0 ? 'green' : diff < 0 ? 'red' : 'orange'}"><span>${diff === 0 ? 'Exact' : diff < 0 ? 'Short' : 'Over'}</span><span>${money(Math.abs(diff))}</span></div>` : ''}`);
  }
  A.inp.cashf = cashCalc;
  A.views.cash = {
    render: function (root) {
      return A.get('/api/cash').then(function (d) {
        CS = { expected: d.shift.expected };
        setHtml(root, html`${A.page('Cash closing', 'Count the drawer at the end of a shift or day — it shows if it\'s short or over')}
          <button class="btn" data-act="cashDrawer">${I('cash')} ${t('Open drawer')}</button>
          <div class="card mt12"><div class="small muted">Since this morning — so far</div><div class="grid3 mt8"><div class="kpi"><div><div class="v">${money(d.shift.start)}</div><div class="s">In drawer at start</div></div></div><div class="kpi"><div><div class="v">${money(d.shift.cash_sales)}</div><div class="s">Cash bills (${d.shift.cash_bills})</div></div></div><div class="kpi"><div><div class="v">${money(d.shift.expected)}</div><div class="s">Expected</div></div></div></div>
          <form id="cashForm" data-submit="cashGo" class="mt12"><label class="fld"><span>Cash counted in drawer (Tk)</span><input class="inp" name="counted" inputmode="decimal" placeholder="Count and enter" data-in="cashf"></label>
            <label class="fld"><span>Paid out of the drawer (Tk)</span><input class="inp" name="paid_out" inputmode="decimal" placeholder="0" data-in="cashf"><small>Market, gas — also add it to the expense book</small></label>
            <label class="row small mb8"><input type="checkbox" name="to_expense" checked> Also add the paid-out amount to the Expense book</label>
            <label class="fld"><span>Left for the next shift (Tk)</span><input class="inp" name="left_next" inputmode="decimal" placeholder="0"><small>Change float</small></label>
            <label class="fld"><span>Note</span><input class="inp" name="note" placeholder="e.g. gas Tk 500"></label><div id="cashDiff"></div><div class="right mt12"><button class="btn primary" type="submit">${t('Close the cash')}</button></div></form></div>
          <h3 class="mt16">Earlier closings</h3>${d.history.length ? html`<div class="card mt8" style="padding:4px 14px">${d.history.map(function (h) { return html`<div class="li"><div class="grow"><b>${A.dlong(h.created_at)} ${A.time12(h.created_at)}</b><div class="small muted">Counted ${money(h.counted)} · should be ${money(h.expected)} · left ${money(h.left_next)}${h.note ? ' · ' + h.note : ''}</div></div><span class="chip ${h.diff === 0 ? 'paid' : h.diff < 0 ? 'due' : 'pending'}">${h.diff === 0 ? 'Exact' : (h.diff < 0 ? 'Short ' : 'Over ') + money(Math.abs(h.diff))}</span></div>`; })}</div>` : html`<p class="muted small">No cash closings yet</p>`}`);
        cashCalc();
      });
    }
  };
  A.act.cashDrawer = function () { A.post('/api/cash/drawer').then(function () { A.toast('Drawer opened'); }).catch(A.err); };
  A.act.cashGo = function (f) {
    var d = A.fd(f); A.post('/api/cash/close', d).then(function (r) { A.toast(r.diff === 0 ? 'Cash closed — exact' : 'Cash closed'); A.render(); }).catch(A.err);
  };
})();
