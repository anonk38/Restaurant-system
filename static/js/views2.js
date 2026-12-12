/* Menu, stock, accounts, staff & attendance, team */
(function () {
  'use strict';
  var A = window.A, html = A.html, raw = A.raw, I = A.I, t = A.t, $ = A.$, $$ = A.$$, money = A.money, tk = A.tk, n2 = A.n2, setHtml = A.setHtml;

  /* ================================================================ MENU */
  var MD = null, MQ = '', PRESETS = ['Starters', 'Soups & salads', 'Rice & biryani', 'Fish & meat', 'Bhorta & vegetables', 'Chinese', 'Fast food', 'Drinks', 'Sweets'], PSEL = {};
  function menuDraw() {
    var d = MD, q = MQ.toLowerCase(), root = $('#mList');
    if (!d.sections.length && !d.dishes.length) {
      setHtml(root, html`<div class="card center"><div class="empty"><div class="ei">${I('book')}</div><b>Start building your menu</b><p>First choose sections (e.g. Rice &amp; biryani, Drinks) — then add dishes, prices and photos to each. If your whole menu is in Excel, upload it at once.</p></div>
        <div class="pills" style="flex-wrap:wrap;justify-content:center">${PRESETS.map(function (p) { return html`<button class="pill soft ${PSEL[p] ? 'on' : ''}" data-act="mPreset" data-p="${p}">${p}</button>`; })}</div>
        <div class="stack mt12"><button class="btn primary" data-act="mPresetGo">Start with these sections</button><br><button class="btn" data-act="mImport">${I('upload')} Whole menu from Excel/CSV</button></div></div>`);
      return;
    }
    var secs = d.sections.map(function (s) { return { s: s, d: d.dishes.filter(function (x) { return x.section_id === s.id && (!q || (x.name + ' ' + x.name_bn).toLowerCase().indexOf(q) >= 0); }) }; });
    var loose = d.dishes.filter(function (x) { return !d.sections.some(function (s) { return s.id === x.section_id; }) && (!q || x.name.toLowerCase().indexOf(q) >= 0); });
    if (loose.length) secs.push({ s: { id: 0, name: 'No section', name_bn: '' }, d: loose });
    setHtml(root, html`${secs.filter(function (g) { return !q || g.d.length; }).map(function (g) {
      return html`<div class="card mt12"><div class="row sp"><div><b style="font-size:16px">${g.s.name}</b>${g.s.name_bn ? html` <span class="muted">${g.s.name_bn}</span>` : ''}<div class="small muted">${g.d.length} dish(es)</div></div>
        <div class="row gap6">${g.s.id ? html`<button class="btn sm" data-act="mDishNew" data-s="${g.s.id}">${I('plus')} Dish</button><button class="btn sm" data-act="mSecEdit" data-s="${g.s.id}">${I('edit')}</button>` : ''}</div></div>
        ${g.d.length ? g.d.map(function (x) {
          return html`<div class="dish-row"><div class="dimg">${x.image ? html`<img src="${x.image}" alt="">` : I('bowl')}</div><div class="grow"><b>${x.name}</b>${x.name_bn ? html` <span class="muted small">${x.name_bn}</span>` : ''}
            <div class="small muted">${money(x.price)}${x.cost ? ' · cost ' + money(x.cost) + ' · profit ' + money(x.price - x.cost) : ''}${x.old_price ? ' · happy hour now' : ''}</div></div>
            <button class="sw ${x.available ? 'on' : ''}" data-act="mAvail" data-d="${x.id}" title="${x.available ? 'Available' : 'Sold out'}"></button><button class="btn sm" data-act="mDishEdit" data-d="${x.id}">${I('edit')}</button></div>`;
        }) : html`<p class="muted small">No dishes here yet</p>`}</div>`;
    })}`);
  }
  A.views.menu = {
    render: function (root) {
      setHtml(root, html`${A.page('Menu', 'Guests scan the QR and turn the pages of this menu like a book', '')}
        <div class="row wrap"><a class="btn" href="/s/${A.boot.branch.slug}?view=1" target="_blank" rel="noopener">${I('book')} View the menu book</a><button class="btn" data-act="mImport">${I('upload')} Many at once (Excel/CSV)</button><button class="btn" data-act="mSecNew">${I('plus')} Section</button><button class="btn primary" data-act="mDishNew">${I('plus')} Dishes</button></div>
        <input class="inp mt12" data-in="mq" placeholder="${t('Search dishes...')}" value="${MQ}"><div id="mList"></div>`);
      return A.get('/api/menu').then(function (d) { MD = d; menuDraw(); });
    }
  };
  function mReload() { return A.get('/api/menu').then(function (d) { MD = d; if (A.view === 'menu') menuDraw(); return A.reloadBoot(); }); }
  A.inp.mq = function (el) { MQ = el.value; menuDraw(); };
  A.act.mPreset = function (el) { PSEL[el.dataset.p] = !PSEL[el.dataset.p]; el.classList.toggle('on', !!PSEL[el.dataset.p]); };
  A.act.mPresetGo = function () {
    var names = PRESETS.filter(function (p) { return PSEL[p]; }); if (!names.length) names = PRESETS.slice();
    A.post('/api/sections/preset', { names: names }).then(function () { PSEL = {}; A.toast('Sections added'); return mReload(); }).catch(A.err);
  };
  A.act.mAvail = function (el) { var id = +el.dataset.d, x = MD.dishes.filter(function (d) { return d.id === id; })[0], nv = x.available ? 0 : 1; A.post('/api/dishes/' + id + '/available', { available: nv }).then(function () { x.available = nv; menuDraw(); A.reloadBoot(); }).catch(A.err); };
  function secForm(s) {
    return html`<form data-submit="mSecGo" data-id="${s ? s.id : ''}"><label class="fld"><span>Section name (English)</span><input class="inp" name="name" value="${s ? s.name : ''}" required></label>
      <label class="fld"><span>Section name (বাংলা)</span><input class="inp" name="name_bn" value="${s ? s.name_bn : ''}"></label><label class="fld"><span>Order (1 = first)</span><input class="inp" name="sort" inputmode="numeric" value="${s ? s.sort : ''}"></label>
      <div class="row"><button class="btn primary grow lg" type="submit">${t('Save')}</button>${s ? html`<button class="btn danger lg" type="button" data-act="mSecDel" data-s="${s.id}">${I('trash')}</button>` : ''}</div></form>`;
  }
  A.act.mSecNew = function () { A.modal({ title: 'New section', body: secForm(null) }); };
  A.act.mSecEdit = function (el) { var s = MD.sections.filter(function (x) { return x.id == el.dataset.s; })[0]; A.modal({ title: 'Edit section', body: secForm(s) }); };
  A.act.mSecGo = function (f) { var d = A.fd(f), id = f.dataset.id; (id ? A.put('/api/sections/' + id, d) : A.post('/api/sections', d)).then(function () { A.closeModal(); A.toast('Saved'); return mReload(); }).catch(A.err); };
  A.act.mSecDel = function (el) { A.confirm('Delete this section?', 'Delete', true).then(function (ok) { if (ok) A.del('/api/sections/' + el.dataset.s).then(function () { A.closeModal(); return mReload(); }).catch(A.err); }); };
  function dishForm(x, sid) {
    return html`<form data-submit="mDishGo" data-id="${x ? x.id : ''}"><label class="fld"><span>Dish name (English)</span><input class="inp" name="name" value="${x ? x.name : ''}" required></label>
      <label class="fld"><span>Dish name (বাংলা)</span><input class="inp" name="name_bn" value="${x ? x.name_bn : ''}"></label>
      <label class="fld"><span>Section</span><select class="inp" name="section_id">${MD.sections.map(function (s) { return html`<option value="${s.id}" ${(x ? x.section_id : sid) == s.id ? 'selected' : ''}>${s.name}</option>`; })}</select></label>
      <div class="grid2"><label class="fld"><span>Selling price (৳)</span><input class="inp" name="price" inputmode="decimal" value="${x ? x.price : ''}" required></label><label class="fld"><span>Food cost (৳)</span><input class="inp" name="cost" inputmode="decimal" value="${x ? x.cost : ''}"><small>For real profit numbers (a recipe sets it automatically)</small></label></div>
      <label class="fld"><span>Description</span><textarea class="inp" name="description">${x ? x.description : ''}</textarea></label><label class="fld"><span>Description (বাংলা)</span><textarea class="inp" name="description_bn">${x ? x.description_bn : ''}</textarea></label>
      <label class="fld"><span>Photo</span><input class="inp" type="file" name="image" accept="image/png,image/jpeg,image/webp,image/gif"></label>${x && x.image ? html`<label class="row small mb8"><input type="checkbox" name="remove_image" value="1"> Remove the current photo</label>` : ''}
      <label class="row mb8"><input type="checkbox" name="available" value="1" ${!x || x.available ? 'checked' : ''}> Available (untick = Sold out)</label>
      <div class="row"><button class="btn primary grow lg" type="submit">${t('Save')}</button>${x ? html`<button class="btn danger lg" type="button" data-act="mDishDel" data-d="${x.id}">${I('trash')}</button>` : ''}</div></form>`;
  }
  A.act.mDishNew = function (el) {
    if (!MD.sections.length) return A.toast('Add a section first', true);
    A.modal({ title: 'New dish', body: dishForm(null, el && el.dataset ? el.dataset.s : null) });
  };
  A.act.mDishEdit = function (el) { var x = MD.dishes.filter(function (d) { return d.id == el.dataset.d; })[0]; A.modal({ title: 'Edit dish', body: dishForm(x) }); };
  A.act.mDishGo = function (f) {
    var fd = new FormData(f); if (!f.querySelector('[name=available]').checked) fd.set('available', '0'); var id = f.dataset.id;
    A.busy(f.querySelector('[type=submit]'), A.api(id ? 'PUT' : 'POST', id ? '/api/dishes/' + id : '/api/dishes', fd)).then(function () { A.closeModal(); A.toast('Saved'); return mReload(); }).catch(A.err);
  };
  A.act.mDishDel = function (el) { A.confirm('Delete this dish?', 'Delete', true).then(function (ok) { if (ok) A.del('/api/dishes/' + el.dataset.d).then(function () { A.closeModal(); return mReload(); }).catch(A.err); }); };
  A.act.mImport = function () {
    A.modal({ title: 'Many dishes at once', body: html`<p class="muted small">Use a CSV or Excel (.xlsx) file with the columns: Section, Section (Bangla), Dish, Dish (Bangla), Price, Food cost, Description. Dishes that already exist are skipped.</p>
      <a class="btn" href="/api/menu/template.csv" data-native="1" download>${I('download')} Download the CSV template</a>
      <form data-submit="mImportGo" class="mt12"><label class="fld"><span>Your file</span><input class="inp" type="file" name="file" accept=".csv,.xlsx,.txt" required></label><button class="btn primary block lg" type="submit">Upload &amp; add dishes</button></form>` });
  };
  A.act.mImportGo = function (f) {
    A.busy(f.querySelector('[type=submit]'), A.api('POST', '/api/menu/import', new FormData(f))).then(function (r) { A.closeModal(); A.toast(r.added + ' dishes added' + (r.skipped ? ', ' + r.skipped + ' skipped' : '')); return mReload(); }).catch(A.err);
  };

  /* ================================================================ STOCK */
  var STAB = 'ing', SLOGK = '', SLOGI = '', ING = [];
  function stockTabs() { return html`<div class="seg">${[['ing', 'Ingredients'], ['rec', 'Recipes'], ['log', 'Stock book']].map(function (x) { return html`<button data-act="stTab" data-k="${x[0]}" class="${STAB === x[0] ? 'on' : ''}">${t(x[1])}</button>`; })}</div>`; }
  A.views.stock = {
    render: function (root) {
      setHtml(root, html`${A.page('Stock & ingredients', 'How much rice, chicken and oil you have — it comes off the stock by the recipe as soon as cooking starts')}${stockTabs()}<div class="mt12" id="stBody"></div>`);
      return stDraw();
    }
  };
  A.act.stTab = function (el) { STAB = el.dataset.k; $$('.seg button').forEach(function (b) { b.classList.toggle('on', b.dataset.k === STAB); }); stDraw(); };
  function stDraw() {
    return A.get('/api/ingredients').then(function (d) { ING = d.ingredients; return ({ ing: stIng, rec: stRec, log: stLog })[STAB](); });
  }
  function stIng() {
    setHtml($('#stBody'), html`<button class="btn primary" data-act="ingNew">${I('plus')} Ingredient</button>${ING.length ? html`<div class="card mt12" style="padding:4px 14px">${ING.map(function (i) {
      var low = i.low > 0 && i.stock <= i.low;
      return html`<div class="li" style="flex-wrap:wrap"><div class="grow"><b>${i.name}</b> ${low ? html`<span class="chip due">Low</span>` : ''}<div class="small muted">${i.cost ? money(i.cost) + ' per ' + i.unit + ' · ' : ''}alert at ${i.low} ${i.unit}</div></div><b class="${low ? 'red' : ''}">${n2(i.stock)} ${i.unit}</b>
        <div class="row wrap gap6" style="width:100%"><button class="btn sm" data-act="stMove" data-i="${i.id}" data-k="bought">Bought (+)</button><button class="btn sm" data-act="stMove" data-i="${i.id}" data-k="wasted">Wasted (−)</button><button class="btn sm" data-act="stMove" data-i="${i.id}" data-k="count">Count</button><button class="btn sm ghost" data-act="ingEdit" data-i="${i.id}">${I('edit')}</button></div></div>`;
    })}</div>` : A.empty('box', 'Stock tracking', 'Add ingredients like rice, chicken and oil, then link them to dishes in Recipes.')}`);
  }
  function ingForm(i) {
    return html`<form data-submit="ingGo" data-id="${i ? i.id : ''}"><label class="fld"><span>Name</span><input class="inp" name="name" value="${i ? i.name : ''}" required></label>
      <div class="grid2"><label class="fld"><span>Unit</span><select class="inp" name="unit">${['kg', 'g', 'L', 'ml', 'pcs'].map(function (u) { return html`<option ${i && i.unit === u ? 'selected' : ''}>${u}</option>`; })}</select></label>
      ${i ? '' : html`<label class="fld"><span>Stock now</span><input class="inp" name="stock" inputmode="decimal" value="0"></label>`}</div>
      <div class="grid2"><label class="fld"><span>Warn me below</span><input class="inp" name="low" inputmode="decimal" value="${i ? i.low : 0}"></label><label class="fld"><span>Cost per unit (৳)</span><input class="inp" name="cost" inputmode="decimal" value="${i ? i.cost : 0}"></label></div>
      <div class="row"><button class="btn primary grow lg" type="submit">${t('Save')}</button>${i ? html`<button class="btn danger lg" type="button" data-act="ingDel" data-i="${i.id}">${I('trash')}</button>` : ''}</div></form>`;
  }
  A.act.ingNew = function () { A.modal({ title: 'New ingredient', body: ingForm(null) }); };
  A.act.ingEdit = function (el) { A.modal({ title: 'Edit ingredient', body: ingForm(ING.filter(function (x) { return x.id == el.dataset.i; })[0]) }); };
  A.act.ingGo = function (f) { var id = f.dataset.id, d = A.fd(f); (id ? A.put('/api/ingredients/' + id, d) : A.post('/api/ingredients', d)).then(function () { A.closeModal(); A.toast('Saved'); stDraw(); }).catch(A.err); };
  A.act.ingDel = function (el) { A.confirm('Delete this ingredient and its history?', 'Delete', true).then(function (ok) { if (ok) A.del('/api/ingredients/' + el.dataset.i).then(function () { A.closeModal(); stDraw(); }).catch(A.err); }); };
  A.act.stMove = function (el) {
    var i = ING.filter(function (x) { return x.id == el.dataset.i; })[0], k = el.dataset.k, lbl = { bought: 'Bought', wasted: 'Wasted', count: 'Count (what is really there)' }[k];
    A.modal({ title: i.name + ' — ' + lbl, body: html`<form data-submit="stMoveGo" data-i="${i.id}" data-k="${k}"><label class="fld"><span>${k === 'count' ? 'Quantity counted' : 'Quantity'} (${i.unit})</span><input class="inp" name="qty" inputmode="decimal" required autofocus></label>
      ${k === 'bought' ? html`<label class="fld"><span>Price per ${i.unit} (৳, optional)</span><input class="inp" name="unit_cost" inputmode="decimal" value="${i.cost || ''}"></label>` : ''}<label class="fld"><span>Note</span><input class="inp" name="note"></label><button class="btn primary block lg" type="submit">${t('Save')}</button></form>` });
  };
  A.act.stMoveGo = function (f) { var d = A.fd(f); d.ingredient_id = +f.dataset.i; d.kind = f.dataset.k; A.post('/api/stock/move', d).then(function () { A.closeModal(); A.toast('Stock updated'); stDraw(); }).catch(A.err); };
  var RECS = [];
  function stRec() {
    A.get('/api/recipes').then(function (d) {
      RECS = d.dishes;
      setHtml($('#stBody'), RECS.length ? html`<div class="card" style="padding:4px 14px">${RECS.map(function (x) { return html`<div class="li" style="cursor:pointer" data-act="recEdit" data-d="${x.id}"><div class="grow"><b>${x.name}</b><div class="small muted">${x.section || ''} · ${x.lines.length ? x.lines.length + ' ingredient(s)' : 'no recipe yet'}</div></div><div class="right"><b>${money(x.price)}</b><div class="small muted">cost ${money(x.cost)}</div></div></div>`; })}</div>` : A.empty('book', 'No dishes on the menu yet', 'Add dishes to the menu first, then their recipes.', html`<a class="btn primary mt12" href="/menu" data-nav>Go to the menu</a>`));
    });
  }
  A.act.recEdit = function (el) {
    var x = RECS.filter(function (d) { return d.id == el.dataset.d; })[0], lines = x.lines.map(function (l) { return { ingredient_id: l.ingredient_id, qty: l.qty }; });
    if (!ING.length) return A.toast('Add ingredients first', true);
    var m = A.modal({ title: x.name + ' — Recipe', body: '' });
    function draw() {
      var cost = lines.reduce(function (a, l) { var i = ING.filter(function (q) { return q.id == l.ingredient_id; })[0]; return a + (i ? i.cost * (+l.qty || 0) : 0); }, 0);
      setHtml(m.body(), html`<p class="muted small">How much of each ingredient goes into ONE serving.</p>${lines.map(function (l, k) {
        return html`<div class="row mb8"><select class="inp" data-in="recf" data-k="${k}" data-f="ingredient_id">${ING.map(function (i) { return html`<option value="${i.id}" ${i.id == l.ingredient_id ? 'selected' : ''}>${i.name} (${i.unit})</option>`; })}</select><input class="inp" style="max-width:100px" inputmode="decimal" data-in="recf" data-ev="input" data-k="${k}" data-f="qty" value="${l.qty}"><button class="btn sm danger" data-act="recDel" data-k="${k}">${I('x')}</button></div>`;
      })}<button class="btn sm" data-act="recAdd">${I('plus')} Add ingredient</button><div class="bill-line bold mt12"><span>Food cost per serving</span><span id="recCost">${money(cost)}</span></div><button class="btn primary block lg mt12" data-act="recSave">${t('Save')}</button>`);
    }
    A._rec = { lines: lines, draw: draw, id: x.id }; draw();
  };
  A.inp.recf = function (el) { A._rec.lines[+el.dataset.k][el.dataset.f] = el.value; var c = A._rec.lines.reduce(function (a, l) { var i = ING.filter(function (q) { return q.id == l.ingredient_id; })[0]; return a + (i ? i.cost * (+l.qty || 0) : 0); }, 0); $('#recCost').textContent = money(c); };
  A.act.recAdd = function () { A._rec.lines.push({ ingredient_id: ING[0].id, qty: '' }); A._rec.draw(); };
  A.act.recDel = function (el) { A._rec.lines.splice(+el.dataset.k, 1); A._rec.draw(); };
  A.act.recSave = function () { A.put('/api/recipes/' + A._rec.id, { lines: A._rec.lines }).then(function () { A.closeModal(); A.toast('Recipe saved'); stRec(); }).catch(A.err); };
  function stLog() {
    var qs = (SLOGI ? 'ingredient_id=' + SLOGI + '&' : '') + (SLOGK ? 'kind=' + SLOGK : '');
    A.get('/api/stock/log?' + qs).then(function (d) {
      setHtml($('#stBody'), html`<select class="inp" data-in="slogI"><option value="">All ingredients</option>${ING.map(function (i) { return html`<option value="${i.id}" ${SLOGI == i.id ? 'selected' : ''}>${i.name}</option>`; })}</select>
        <div class="seg mt8">${[['', 'All'], ['bought', 'Bought'], ['used', 'Used'], ['wasted', 'Wasted'], ['count', 'Count']].map(function (k) { return html`<button data-act="slogK" data-k="${k[0]}" class="${SLOGK === k[0] ? 'on' : ''}">${k[1]}</button>`; })}</div>
        ${d.log.length ? html`<div class="card mt12" style="padding:4px 14px">${d.log.map(function (l) { return html`<div class="li"><div class="grow"><b>${l.name}</b> <span class="chip">${l.kind}</span><div class="small muted">${A.dshort(l.created_at)} ${A.time12(l.created_at)}${l.note ? ' · ' + l.note : ''}</div></div><b class="${l.delta < 0 ? 'red' : 'green'}">${l.delta > 0 ? '+' : ''}${n2(l.delta)} ${l.unit}</b></div>`; })}</div>` : html`<div class="card mt12 muted small">Nothing recorded yet</div>`}`);
    });
  }
  A.inp.slogI = function (el) { SLOGI = el.value; stLog(); };
  A.act.slogK = function (el) { SLOGK = el.dataset.k; stLog(); };

  /* ================================================================ ACCOUNTS */
  var AP = { k: 'today', from: '', to: '' }, AR = null;
  function apRange() {
    var td = A.today(), p = AP;
    if (p.k === 'today') return [td, td]; if (p.k === 'yest') { var y = A.addDays(td, -1); return [y, y]; }
    if (p.k === '7') return [A.addDays(td, -6), td]; if (p.k === '30') return [A.addDays(td, -29), td];
    if (p.k === 'month') return [td.slice(0, 8) + '01', td];
    if (p.k === 'pick' && p.month) { var last = new Date(+p.month.slice(0, 4), +p.month.slice(5, 7), 0).getDate(); return [p.month + '-01', p.month + '-' + ('0' + last).slice(-2)]; }
    return [p.from || td, p.to || p.from || td];
  }
  function bars(items, fmt) {
    if (!items.length) return html`<p class="muted small">No data in this period</p>`;
    var w = 320, h = 140, max = Math.max.apply(null, items.map(function (i) { return i.v; })) || 1, bw = Math.min(40, (w - 20) / items.length - 6);
    return html`<svg class="chart" viewBox="0 0 ${w} ${h + 22}" preserveAspectRatio="none" role="img">${items.map(function (it, k) {
      var x = 10 + k * ((w - 20) / items.length) + 3, bh = Math.max(2, it.v / max * h);
      return html`<rect x="${x}" y="${h - bh + 4}" width="${bw}" height="${bh}" rx="4" fill="#E25329"><title>${it.l}: ${fmt(it.v)}</title></rect><text x="${x + bw / 2}" y="${h + 18}" font-size="10" text-anchor="middle" fill="#6B645B">${it.l}</text>`;
    })}</svg>`;
  }
  function accDraw() {
    var r = AR.report, rng = apRange();
    var K = function (l, v, s) { return html`<div class="kpi"><div><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div></div>`; };
    var mtot = r.methods.reduce(function (a, m) { return a + m.t; }, 0) || 1, mx = Math.max.apply(null, [1].concat(r.top.map(function (x) { return x.qty; })));
    setHtml($('#acBody'), html`<div class="card"><div class="small muted">Total collected</div><div style="font-size:34px;font-weight:800" class="green">${money(r.collected)}</div><div class="small muted">${r.bills} bills · average bill ${money(r.avg_bill)}</div>
      <hr class="sep"><div class="bill-line"><span>${t('Food sales')}</span><span>${money(r.food_sales)}</span></div>${r.discounts > 0 ? html`<div class="bill-line"><span>Discounts</span><span>-${money(r.discounts)}</span></div>` : ''}<div class="bill-line bold"><span>${t('Net sales')}</span><span>${money(r.net_sales)}</span></div>
      <div class="bill-line"><span>${t('Food cost')}</span><span>${money(r.food_cost)}</span></div><div class="bill-line"><span>${t('Other expenses')}</span><span>${money(r.expenses)}</span></div><div class="bill-line tot"><span>${t('Profit')}</span><span class="${r.profit < 0 ? 'red' : 'green'}">${money(r.profit)}</span></div>
      ${r.food_cost === 0 && r.net_sales > 0 ? html`<p class="small muted">${I('info')} Add each dish's cost in the menu to see food cost and real profit.</p>` : ''}</div>
      <div class="kpis">${K('Unpaid bills (now)', money(r.unpaid), r.unpaid_n + ' open')}${K('Cancelled', r.cancelled_n, money(r.cancelled_val))}${K('Average cooking time', r.avg_cook ? Math.round(r.avg_cook) + ' min' : '—', 'order to ready')}${K('Costs', money(r.expenses), r.expense_n + ' entries')}</div>
      <div class="cols c2"><div class="card"><h3>${t('Daily sales')}</h3>${bars(r.daily.map(function (d) { return { l: A.dshort(d.d), v: d.t }; }), money)}</div>
      <div class="card"><h3>How you were paid</h3>${r.methods.length ? r.methods.map(function (m) { return html`<div class="barrow"><span class="lbl">${A.METH[m.m] || m.m}</span><div class="bar grow g"><i style="width:${m.t / mtot * 100}%"></i></div><span class="val">${money(m.t)}</span></div>`; }) : html`<p class="muted small">No payments yet</p>`}</div>
      <div class="card"><h3>${t('Busy hours')}</h3>${bars(r.hours.map(function (h) { return { l: (h.h % 12 || 12) + (h.h >= 12 ? 'p' : 'a'), v: h.n }; }), function (v) { return v + ' orders'; })}</div>
      <div class="card"><h3>${t('Top sellers')}</h3>${r.top.length ? r.top.map(function (x) { return html`<div class="barrow"><span class="lbl" style="width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${x.name}</span><div class="bar grow"><i style="width:${x.qty / mx * 100}%"></i></div><span class="val">${x.qty} · ${money(x.rev)}</span></div>`; }) : html`<p class="muted small">No sales yet</p>`}</div>
      <div class="card"><h3>By table</h3>${r.bytable.length ? r.bytable.map(function (x) { return html`<div class="bill-line"><span>Table ${x.name} <span class="muted small">(${x.n})</span></span><b>${money(x.t)}</b></div>`; }) : html`<p class="muted small">No table sales</p>`}</div></div>
      <div class="card mt12"><h3>${t('Expense book')}</h3><form data-submit="expGo" class="stack"><div class="grid2"><label class="fld"><span>Date</span><input class="inp" type="date" name="date" value="${A.today()}"></label>
        <label class="fld"><span>Category</span><select class="inp" name="category">${AR.categories.map(function (c) { return html`<option>${c}</option>`; })}</select></label></div>
        <div class="grid2"><label class="fld"><span>Amount (৳)</span><input class="inp" name="amount" inputmode="decimal" required></label><label class="fld"><span>Note (optional)</span><input class="inp" name="note"></label></div>
        <button class="btn primary" type="submit">${I('plus')} ${t('Add expense')}</button></form>
        ${r.expense_list.length ? html`<div class="mt12">${r.expense_list.map(function (e) { return html`<div class="li"><div class="grow"><b>${e.category}</b><div class="small muted">${A.dshort(e.date)}${e.note ? ' · ' + e.note : ''}</div></div><b>${money(e.amount)}</b><button class="btn sm ghost" data-act="expDel" data-e="${e.id}">${I('trash')}</button></div>`; })}</div>` : html`<p class="muted small mt12">No expenses in this period</p>`}</div>`);
  }
  function accFetch() { var r = apRange(); return A.get('/api/accounts?from=' + r[0] + '&to=' + r[1]).then(function (d) { AR = d; accDraw(); }); }
  A.views.accounts = {
    render: function (root) {
      var rng = apRange();
      setHtml(root, html`${A.page('Accounts', 'Sales, VAT, costs and profit — for any period')}
        <div class="row wrap"><button class="btn" data-act="accPrint">${I('print')} Print today's report</button><a class="btn" id="accCsv" data-native="1" href="/api/accounts/export.csv?from=${rng[0]}&to=${rng[1]}">${I('download')} Excel / CSV</a></div>
        <div class="pills mt12">${[['today', 'Today'], ['yest', 'Yesterday'], ['7', '7 days'], ['30', '30 days'], ['month', 'This month']].map(function (p) { return html`<button class="pill ${AP.k === p[0] ? 'on' : ''}" data-act="accP" data-k="${p[0]}">${t(p[1])}</button>`; })}</div>
        <div class="grid2 mt8"><label class="fld"><span>Pick a month</span><input class="inp sm" type="month" data-in="accM" value="${AP.month || ''}"></label><div class="grid2"><label class="fld"><span>From</span><input class="inp sm" type="date" data-in="accD" name="from" value="${rng[0]}"></label><label class="fld"><span>To</span><input class="inp sm" type="date" data-in="accD" name="to" value="${rng[1]}"></label></div></div><div id="acBody"></div>`);
      return accFetch();
    }
  };
  A.act.accP = function (el) { AP = { k: el.dataset.k }; A.render(); };
  A.inp.accM = function (el) { if (el.value) { AP = { k: 'pick', month: el.value }; A.render(); } };
  A.inp.accD = function (el) { var f = $('[name=from]').value, to = $('[name=to]').value; if (f && to) { AP = { k: 'custom', from: f, to: to < f ? f : to }; A.render(); } };
  A.act.accPrint = function () { var d = A.today(); A.get('/api/accounts?from=' + d + '&to=' + d).then(function (r) { A.printZ(r.report); }).catch(A.err); };
  A.act.expGo = function (f) { A.post('/api/expenses', A.fd(f)).then(function () { A.toast('Expense added'); accFetch(); }).catch(A.err); };
  A.act.expDel = function (el) { A.confirm('Delete this expense?', 'Delete', true).then(function (ok) { if (ok) A.del('/api/expenses/' + el.dataset.e).then(accFetch).catch(A.err); }); };

  /* ================================================================ STAFF & ATTENDANCE */
  var TAB = 'today', SM = null, STF = [], USERS = [];
  function staffHead() {
    var boss = A.boot.user.role === 'owner' || A.boot.user.role === 'manager';
    return html`${A.page('Staff & attendance', 'Every day here: who came in, who left, who is on leave')}${boss ? html`<button class="btn primary" data-act="stfNew">${I('plus')} ${t('Add staff')}</button>` : ''}
      <div class="seg dark mt12" style="max-width:420px">${[['today', "Today's attendance", 'clock'], ['month', 'Month', 'calendar'], ['sal', 'Salaries', 'cash']].filter(function (x) { return x[0] !== 'sal' || boss; }).map(function (x) { return html`<button data-act="stfTab" data-k="${x[0]}" class="${TAB === x[0] ? 'on' : ''}">${I(x[2])} ${t(x[1])}</button>`; })}</div><div class="mt12" id="stfBody"></div>`;
  }
  A.views.staff = {
    interval: 20000, render: function (root) { setHtml(root, staffHead()); return stfDraw(); },
    refresh: function () { if (TAB === 'today' && !A.modalOpen()) return stfDraw(); }
  };
  A.act.stfTab = function (el) { TAB = el.dataset.k; $$('.seg button').forEach(function (b) { b.classList.toggle('on', b.dataset.k === TAB); }); stfDraw(); };
  function stfDraw() { return ({ today: stfToday, month: stfMonth, sal: stfSal })[TAB](); }
  function stfToday() {
    return A.get('/api/attendance/today').then(function (d) {
      A.setServerTime(d.now); STF = d.staff;
      var S = function (k, l) { return html`<div class="kpi"><div><div class="v ${k === 'in' ? 'green' : k === 'absent' ? 'red' : 'orange'}">${d.summary[k]}</div><div class="s">${l}</div></div></div>`; };
      setHtml($('#stfBody'), html`<div class="info">${I('info')}<span>Every day: tap "In" when someone arrives and "Out" when they go. If they don't come, tap "Leave" or "Didn't come". Staff with their own account can do it themselves from their phone.</span></div>
        <div class="grid3 mt12">${S('in', 'At work')}${S('done', 'Done')}${S('leave', 'Leave')}${S('absent', "Didn't come")}${S('none', 'Not marked')}</div>
        ${d.staff.length ? html`<div class="stack mt12">${d.staff.map(function (s) {
          var a = s.att, st = s.state, boss = A.boot.user.role === 'owner' || A.boot.user.role === 'manager';
          var line = st === 'none' ? html`<span class="dot"></span>not clocked in yet` : st === 'in' ? html`<span class="dot in"></span><b class="green">At work · since ${A.time12(a.in_at)}</b> <span class="muted small">${A.elapsedTxt(A.elapsedMin(a.in_at)).replace(' min', ' min').replace(/^(\d+) min$/, '0 h $1 min')}</span>` : st === 'done' ? html`<span class="dot out"></span>Done · ${A.time12(a.in_at)} – ${A.time12(a.out_at)}` : st === 'leave' ? html`<span class="dot leave"></span>Leave` : html`<span class="dot absent"></span>Didn't come`;
          return html`<div class="card"><div class="row"><span class="dimg" style="width:38px;height:38px;border-radius:50%;background:var(--acc-soft);color:var(--acc);font-weight:800">${s.name.slice(0, 1).toUpperCase()}</span><div class="grow"><b>${s.name}</b><div class="small muted">${s.task}</div></div>${boss ? html`<button class="btn sm ghost" data-act="stfEdit" data-s="${s.id}">${I('edit')}</button>` : ''}</div>
            <div class="mt8 small">${line}</div><div class="row wrap mt8">${st === 'none' ? html`<button class="btn sm primary" data-act="attSet" data-s="${s.id}" data-a="in">In</button>${boss ? html`<button class="btn sm" data-act="attSet" data-s="${s.id}" data-a="leave">Leave</button><button class="btn sm" data-act="attSet" data-s="${s.id}" data-a="absent">Didn't come</button>` : ''}` : st === 'in' ? html`<button class="btn sm primary" data-act="attSet" data-s="${s.id}" data-a="out">Out</button><button class="btn sm" data-act="attSet" data-s="${s.id}" data-a="undo">Undo</button>` : html`<button class="btn sm" data-act="attSet" data-s="${s.id}" data-a="undo">Undo</button>`}</div></div>`;
        })}</div>` : A.empty('clock', 'No staff yet', 'Tap "Add staff" to start marking attendance.')}`);
    });
  }
  A.act.attSet = function (el) { A.post('/api/attendance', { staff_id: +el.dataset.s, action: el.dataset.a }).then(stfDraw).catch(A.err); };
  function stfMonth() {
    var m = SM || A.today().slice(0, 7);
    return A.get('/api/attendance/month?month=' + m).then(function (d) {
      var dim = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
      setHtml($('#stfBody'), html`<input class="inp" type="month" data-in="stfM" value="${m}" style="max-width:200px"><div class="card mt12 mx"><table class="tb matrix"><tr><th>Staff</th><th>Present</th><th>Leave</th><th>Absent</th><th>Hours</th>${Array.apply(null, Array(dim)).map(function (_, k) { return html`<th class="c">${k + 1}</th>`; })}</tr>
        ${d.staff.map(function (s) { return html`<tr><td><b>${s.name}</b></td><td class="green bold">${s.present}</td><td>${s.leave}</td><td class="red">${s.absent}</td><td>${s.hours}</td>${Array.apply(null, Array(dim)).map(function (_, k) { var st = s.days[('0' + (k + 1)).slice(-2)]; return html`<td class="c">${st ? html`<span class="dot ${st === 'in' || st === 'out' ? 'in' : st}" style="margin:0"></span>` : ''}</td>`; })}</tr>`; })}</table>${d.staff.length ? '' : html`<p class="muted small">No staff yet</p>`}</div>`);
    });
  }
  A.inp.stfM = function (el) { SM = el.value; stfMonth(); };
  function stfSal() {
    var m = SM || A.today().slice(0, 7);
    return A.get('/api/salaries?month=' + m).then(function (d) {
      setHtml($('#stfBody'), html`<input class="inp" type="month" data-in="stfS" value="${m}" style="max-width:200px"><div class="grid3 mt12"><div class="kpi"><div><div class="l">Total salary this month</div><div class="v">${money(d.total)}</div></div></div><div class="kpi"><div><div class="l">Paid</div><div class="v green">${money(d.paid)}</div></div></div><div class="kpi"><div><div class="l">Left to pay</div><div class="v orange">${money(d.left)}</div></div></div></div>
        ${d.staff.length ? html`<div class="stack mt12">${d.staff.map(function (s) { return html`<div class="card"><div class="row sp"><div><b>${s.name}</b><div class="small muted">${s.task}</div></div>${s.left <= 0 && s.salary > 0 ? html`<span class="chip paid">Paid ✓</span>` : ''}</div>
          <div class="grid2 mt8 small"><div>Monthly salary<br><b>${money(s.salary)}</b></div><div>Present days<br><b>${s.present}</b></div><div>Paid<br><b class="green">${money(s.paid)}</b></div><div>Remaining<br><b>${money(s.left)}</b></div></div>
          <button class="btn green block mt12" data-act="salPay" data-s="${s.id}" data-m="${d.month}">${s.paid > 0 ? 'Pay more' : t('Pay salary')}</button></div>`; })}</div>` : A.empty('cash', 'No staff yet', 'Add staff with a monthly salary first.')}`);
      A._sal = d;
    });
  }
  A.inp.stfS = function (el) { SM = el.value; stfSal(); };
  A.act.salPay = function (el) {
    var s = A._sal.staff.filter(function (x) { return x.id == el.dataset.s; })[0];
    A.modal({ title: s.name + ' — Salaries', body: html`<form data-submit="salGo" data-s="${s.id}" data-m="${el.dataset.m}"><p class="muted small">Left to pay: ${money(s.left)}</p><label class="fld"><span>Amount paid Tk</span><input class="inp" name="amount" inputmode="decimal" value="${s.left || ''}" required></label>
      <label class="fld"><span>Note e.g. advance, bonus</span><input class="inp" name="note"></label><button class="btn green block lg" type="submit">Paid</button></form>` });
  };
  A.act.salGo = function (f) { var d = A.fd(f); d.staff_id = +f.dataset.s; d.month = f.dataset.m; A.post('/api/salaries/pay', d).then(function () { A.closeModal(); A.toast('Salary added to the expense book'); stfSal(); }).catch(A.err); };
  function stfForm(s) {
    return html`<form data-submit="stfGo" data-id="${s ? s.id : ''}"><label class="fld"><span>Name</span><input class="inp" name="name" value="${s ? s.name : ''}" required></label><label class="fld"><span>Mobile</span><input class="inp" name="mobile" inputmode="tel" value="${s ? s.mobile : ''}"></label>
      <label class="fld"><span>Task</span><input class="inp" name="task" placeholder="Waiter, cook, cleaner..." value="${s ? s.task : ''}"></label><label class="fld"><span>Monthly salary (Tk)</span><input class="inp" name="salary" inputmode="decimal" value="${s ? s.salary : ''}"></label>
      <label class="fld"><span>Dashboard account</span><select class="inp" name="user_id"><option value="">None (owner / manager marks attendance)</option>${USERS.map(function (u) { return html`<option value="${u.id}" ${s && s.user_id === u.id ? 'selected' : ''}>${u.name} · ${u.email}</option>`; })}</select><small>If linked, this person can clock in and out from their own phone.</small></label>
      <div class="row"><button class="btn primary grow lg" type="submit">${t('Save')}</button>${s ? html`<button class="btn danger lg" type="button" data-act="stfDel" data-s="${s.id}">${I('trash')}</button>` : ''}</div></form>`;
  }
  function stfOpen(s) { return A.get('/api/staff').then(function (d) { USERS = d.users; A.modal({ title: s ? 'Edit staff' : t('Add staff'), body: stfForm(s ? d.staff.filter(function (x) { return x.id === s; })[0] : null) }); }).catch(A.err); }
  A.act.stfNew = function () { stfOpen(null); };
  A.act.stfEdit = function (el) { stfOpen(+el.dataset.s); };
  A.act.stfGo = function (f) { var id = f.dataset.id, d = A.fd(f); (id ? A.put('/api/staff/' + id, d) : A.post('/api/staff', d)).then(function () { A.closeModal(); A.toast('Saved'); stfDraw(); }).catch(A.err); };
  A.act.stfDel = function (el) { A.confirm('Remove this staff member and their records?', 'Remove', true).then(function (ok) { if (ok) A.del('/api/staff/' + el.dataset.s).then(function () { A.closeModal(); stfDraw(); }).catch(A.err); }); };

  /* ================================================================ TEAM */
  var PERMS = [['Waiter / cashier', 'Runs the front of house', 'receipt', ['Live floor, tables and order book', 'Taking new orders, changing tables', 'Giving bills and taking payment'], ['Changing the menu or prices', 'Accounts and settings', 'Team accounts']],
    ['Kitchen (chef)', 'The kitchen screen only', 'chef', ['Kitchen display — preparing, cooking, ready', 'Marking a dish "sold out"', 'Bell for new orders'], ['Taking payment, bills', 'Cancelling orders', 'Accounts and settings']],
    ['Manager', 'Runs everything for the owner', 'users', ['Floor, kitchen, tables, menu, stock', 'Order book, bookings, staff attendance', 'Settings, website'], ['Accounts and profit reports', 'Adding or removing team members']]];
  A.views.team = {
    render: function (root) {
      return A.get('/api/team').then(function (d) {
        A._team = d.users;
        setHtml(root, html`${A.page('Team', 'Waiters, cashiers, chefs and managers — each on their own account')}<span class="chip">${d.users.length} people</span><div class="row wrap mt12"><button class="btn primary" data-act="tmNew">${I('plus')} ${t('Add team member')}</button></div>
          <div class="card mt12"><h3>Your team</h3>${d.users.map(function (u) { return html`<div class="li" style="flex-wrap:wrap"><div class="grow"><b>${u.name}</b> ${u.active ? '' : html`<span class="chip cancelled">Disabled</span>`}<div class="small muted">${u.email} · ${u.role === 'owner' ? 'Owner' : u.role === 'waiter' ? 'Waiter / cashier' : u.role === 'kitchen' ? 'Kitchen (chef)' : 'Manager'}</div></div>
            ${u.role !== 'owner' ? html`<div class="row wrap gap6"><button class="btn sm" data-act="tmPw" data-u="${u.id}">Reset password</button><button class="btn sm" data-act="tmRole" data-u="${u.id}">Change role</button><button class="btn sm" data-act="tmToggle" data-u="${u.id}">${u.active ? 'Disable' : 'Enable'}</button><button class="btn sm danger" data-act="tmDel" data-u="${u.id}">${I('trash')}</button></div>` : ''}</div>`; })}</div>
          <div class="card mt12"><h3>How staff sign in</h3><ol class="small" style="padding-left:18px;line-height:1.8"><li>Add them above with a login ID and password.</li><li>They open this link on their phone and sign in.</li><li>They see only their own role's pages — and hear the bell for new orders.</li></ol>
            <div class="row" style="background:var(--bg2);border-radius:12px;padding:8px 12px">${I('link')}<span class="grow small" style="word-break:break-all">${location.origin}/login</span><button class="btn sm" data-act="copyTxt" data-v="${location.origin}/login">${I('copy')} Copy</button></div></div>
          <div class="card mt12"><h3>Who can do what</h3><div class="stack mt8">${PERMS.map(function (p) { return html`<div class="card flat"><div class="row"><span class="kpi" style="border:0;padding:0"><span class="ico">${I(p[2])}</span></span><div><b>${p[0]}</b><div class="small muted">${p[1]}</div></div></div><ul class="checks" style="list-style:none;padding:0">${p[3].map(function (x) { return html`<li><span class="tick">${I('check')}</span>${x}</li>`; })}${p[4].map(function (x) { return html`<li><span class="cross">${I('x')}</span>${x}</li>`; })}</ul></div>`; })}</div></div>`);
      });
    }
  };
  A.act.tmNew = function () {
    A.modal({ title: t('Add team member'), body: html`<form data-submit="tmGo"><label class="fld"><span>Name</span><input class="inp" name="name" required></label><label class="fld"><span>Email / login ID</span><input class="inp" name="email" autocapitalize="none" required></label>
      <label class="fld"><span>Password</span><input class="inp" name="password" type="text" minlength="6" required></label><label class="fld"><span>Role</span><select class="inp" name="role"><option value="waiter">Waiter / cashier</option><option value="kitchen">Kitchen (chef)</option><option value="manager">Manager</option></select></label><button class="btn primary block lg" type="submit">${t('Add')}</button></form>` });
  };
  A.act.tmGo = function (f) { A.post('/api/team', A.fd(f)).then(function () { A.closeModal(); A.toast('Team member added'); A.render(); }).catch(A.err); };
  function tmU(el) { return A._team.filter(function (u) { return u.id == el.dataset.u; })[0]; }
  A.act.tmPw = function (el) { var u = tmU(el); A.modal({ title: 'Reset password — ' + u.name, body: html`<form data-submit="tmPwGo" data-u="${u.id}"><label class="fld"><span>New password</span><input class="inp" name="password" minlength="6" required></label><button class="btn primary block" type="submit">${t('Save')}</button></form>` }); };
  A.act.tmPwGo = function (f) { A.put('/api/team/' + f.dataset.u, { password: A.fd(f).password }).then(function () { A.closeModal(); A.toast('Password changed'); }).catch(A.err); };
  A.act.tmRole = function (el) { var u = tmU(el); A.modal({ title: 'Change role — ' + u.name, body: html`<form data-submit="tmRoleGo" data-u="${u.id}"><select class="inp" name="role">${[['waiter', 'Waiter / cashier'], ['kitchen', 'Kitchen (chef)'], ['manager', 'Manager']].map(function (r) { return html`<option value="${r[0]}" ${u.role === r[0] ? 'selected' : ''}>${r[1]}</option>`; })}</select><button class="btn primary block mt12" type="submit">${t('Save')}</button></form>` }); };
  A.act.tmRoleGo = function (f) { A.put('/api/team/' + f.dataset.u, { role: A.fd(f).role }).then(function () { A.closeModal(); A.render(); }).catch(A.err); };
  A.act.tmToggle = function (el) { var u = tmU(el); A.put('/api/team/' + u.id, { active: !u.active }).then(A.render).catch(A.err); };
  A.act.tmDel = function (el) { A.confirm('Delete this account?', 'Delete', true).then(function (ok) { if (ok) A.del('/api/team/' + el.dataset.u).then(A.render).catch(A.err); }); };
})();
