/* Tiny QR code generator (byte mode, error correction M, versions 1-10).
   Pure JavaScript, no dependencies. Usage: QR.svg(text, {size:200}) / QR.png(text, px) / QR.matrix(text) */
(function (root) {
  'use strict';
  // [total codewords, ecc per block, blocks group1, data cw group1, blocks group2, data cw group2]
  var EC_M = [null,
    [26, 10, 1, 16, 0, 0], [44, 16, 1, 28, 0, 0], [70, 26, 1, 44, 0, 0], [100, 18, 2, 32, 0, 0],
    [134, 24, 2, 43, 0, 0], [172, 16, 4, 27, 0, 0], [196, 18, 4, 31, 0, 0], [242, 22, 2, 38, 2, 39],
    [292, 22, 3, 36, 2, 37], [346, 26, 4, 43, 1, 44]];
  var ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  // ---- GF(256) Reed-Solomon
  var EXP = new Array(512), LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  function gmul(a, b) { return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]]; }
  function rsDivisor(deg) {
    var r = [1];
    for (var i = 0; i < deg; i++) {
      var n = new Array(r.length + 1).fill(0);
      for (var j = 0; j < r.length; j++) { n[j] ^= r[j]; n[j + 1] ^= gmul(r[j], EXP[i]); }
      r = n;
    }
    return r.slice(1);
  }
  function rsRemainder(data, div) {
    var res = new Array(div.length).fill(0);
    data.forEach(function (b) {
      var f = b ^ res.shift(); res.push(0);
      for (var i = 0; i < div.length; i++) res[i] ^= gmul(div[i], f);
    });
    return res;
  }

  function utf8(str) {
    var out = [], s = unescape(encodeURIComponent(str));
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function buildCodewords(bytes, ver) {
    var info = EC_M[ver], dataCw = info[2] * info[3] + info[4] * info[5];
    var bits = [];
    function put(v, n) { for (var i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); }
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16);
    bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, dataCw * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    var data = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0; for (var j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; data.push(v);
    }
    for (var pad = 0xEC; data.length < dataCw; pad ^= 0xEC ^ 0x11) data.push(pad);
    // split to blocks
    var blocks = [], pos = 0, div = rsDivisor(info[1]);
    for (var g = 0; g < 2; g++) {
      var nb = info[2 + g * 2], len = info[3 + g * 2];
      for (var b = 0; b < nb; b++) { var d = data.slice(pos, pos + len); pos += len; blocks.push({ d: d, e: rsRemainder(d, div) }); }
    }
    var out = [], maxLen = Math.max(info[3], info[5]);
    for (i = 0; i < maxLen; i++) blocks.forEach(function (bl) { if (i < bl.d.length) out.push(bl.d[i]); });
    for (i = 0; i < info[1]; i++) blocks.forEach(function (bl) { out.push(bl.e[i]); });
    return out;
  }

  function bch(val, gen, bitsLen) {
    var rem = val;
    var genLen = 0; while ((gen >> genLen) > 0) genLen++;
    for (var i = 0; i < bitsLen; i++) rem = (rem << 1) ^ (((rem >>> (genLen - 2)) & 1) ? gen : 0);
    return rem;
  }

  function make(text) {
    var bytes = utf8(text), ver = 0;
    for (var v = 1; v <= 10; v++) {
      var cap = EC_M[v][2] * EC_M[v][3] + EC_M[v][4] * EC_M[v][5];
      if (bytes.length + (v < 10 ? 2 : 3) <= cap) { ver = v; break; }
    }
    if (!ver) throw new Error('QR text too long');
    var size = ver * 4 + 17, mod = [], fn = [];
    for (var y = 0; y < size; y++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    function setF(x, y, dark) { mod[y][x] = dark; fn[y][x] = true; }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var xx = cx + dx, yy = cy + dy;
        if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
        var d = Math.max(Math.abs(dx), Math.abs(dy));
        setF(xx, yy, d !== 2 && d !== 4);
      }
    }
    for (var i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var al = ALIGN[ver];
    for (var i = 0; i < al.length; i++) for (var j = 0; j < al.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++)
        setF(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    // reserve format + version areas
    function drawFormat(mask) {
      var data = (0 << 3) | mask; // ECC level M = 00
      var bitsF = ((data << 10) | bch(data, 0x537, 10)) ^ 0x5412;
      function bit(k) { return ((bitsF >>> k) & 1) !== 0; }
      for (var k = 0; k <= 5; k++) setF(8, k, bit(k));
      setF(8, 7, bit(6)); setF(8, 8, bit(7)); setF(7, 8, bit(8));
      for (k = 9; k < 15; k++) setF(14 - k, 8, bit(k));
      for (k = 0; k < 8; k++) setF(size - 1 - k, 8, bit(k));
      for (k = 8; k < 15; k++) setF(8, size - 15 + k, bit(k));
      setF(8, size - 8, true);
    }
    drawFormat(0);
    if (ver >= 7) {
      var vb = (ver << 12) | bch(ver, 0x1F25, 12);
      for (i = 0; i < 18; i++) {
        var b = ((vb >>> i) & 1) !== 0, a = size - 11 + (i % 3), c = Math.floor(i / 3);
        setF(a, c, b); setF(c, a, b);
      }
    }
    // place codewords
    var cw = buildCodewords(bytes, ver), bitIdx = 0, total = cw.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) {
        var x = right - j, upward = ((right + 1) & 2) === 0, yy = upward ? size - 1 - vert : vert;
        if (!fn[yy][x] && bitIdx < total) { mod[yy][x] = ((cw[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0; bitIdx++; }
      }
    }
    function maskFn(m, x, y) {
      switch (m) {
        case 0: return (x + y) % 2 === 0; case 1: return y % 2 === 0; case 2: return x % 3 === 0;
        case 3: return (x + y) % 3 === 0; case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
        case 5: return x * y % 2 + x * y % 3 === 0; case 6: return (x * y % 2 + x * y % 3) % 2 === 0;
        default: return ((x + y) % 2 + x * y % 3) % 2 === 0;
      }
    }
    function applyMask(m) { for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) if (!fn[y][x] && maskFn(m, x, y)) mod[y][x] = !mod[y][x]; }
    function penalty() {
      var p = 0, x, y, run, col;
      for (var pass = 0; pass < 2; pass++) {
        for (y = 0; y < size; y++) {
          run = 1; col = pass ? mod[0][y] : mod[y][0];
          for (x = 1; x < size; x++) {
            var cur = pass ? mod[x][y] : mod[y][x];
            if (cur === col) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { col = cur; run = 1; }
          }
        }
      }
      for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) {
        var c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
      }
      var dark = 0; for (y = 0; y < size; y++) for (x = 0; x < size; x++) if (mod[y][x]) dark++;
      var k = Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1; p += Math.max(0, k) * 10;
      return p;
    }
    var best = 0, bestP = Infinity;
    for (var m = 0; m < 8; m++) {
      applyMask(m); drawFormat(m);
      var pp = penalty(); if (pp < bestP) { bestP = pp; best = m; }
      applyMask(m);
    }
    applyMask(best); drawFormat(best);
    return mod;
  }

  function svg(text, opt) {
    opt = opt || {};
    var m = make(text), n = m.length, q = opt.quiet == null ? 2 : opt.quiet, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) d += 'M' + (x + q) + ' ' + (y + q) + 'h1v1h-1z';
    var s = n + q * 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + ' ' + s + '" width="' + (opt.size || 200) + '" height="' +
      (opt.size || 200) + '" shape-rendering="crispEdges" role="img"><rect width="' + s + '" height="' + s + '" fill="#fff"/><path d="' + d +
      '" fill="' + (opt.fg || '#000') + '"/></svg>';
  }
  function png(text, px, cb) {
    var m = make(text), n = m.length, q = 3, cell = Math.max(2, Math.floor((px || 512) / (n + q * 2)));
    var c = document.createElement('canvas'); c.width = c.height = cell * (n + q * 2);
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) g.fillRect((x + q) * cell, (y + q) * cell, cell, cell);
    return c.toDataURL('image/png');
  }
  root.QR = { matrix: make, svg: svg, png: png };
  if (typeof module !== 'undefined') module.exports = root.QR;
})(typeof window !== 'undefined' ? window : globalThis);
