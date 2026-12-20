/* Ilustraciones interactivas de Yeah Solutions (0d83e23). Se cargan al abrir la galería. */
(function () {
  'use strict';
  var REDUCIDO = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DPR = Math.min(window.devicePixelRatio || 1, 2);
  /* en móvil se hornea más liviano: menos densidad y un tope de píxeles por pieza */
  var MOVIL = window.matchMedia('(max-width: 860px), (pointer: coarse)').matches;
  var Q_BASE = MOVIL ? Math.min(DPR, 1.5) : DPR, TOPE_PX = MOVIL ? 4e5 : 1e6;
  /* el visitante puede pausar todo; con movimiento reducido nada se anima */
  var PAUSADO = false;
  function quietud() { return REDUCIDO || PAUSADO; }
  var FUENTE = '"Schibsted Grotesk", system-ui, sans-serif';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function suave(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function crear(tag, clase, padre, html) {
    var e = document.createElement(tag);
    if (clase) e.className = clase;
    if (html != null) e.innerHTML = html;
    if (padre) padre.appendChild(e);
    return e;
  }
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      r = Array.isArray(r) ? r[0] : r; r = Math.min(r, w / 2, h / 2);
      this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
    };
  }

  /* =====================================================================
     El inflador. Cada pieza se pinta plana, se mide su distancia al borde
     (transformada de distancia exacta) y se le da un perfil de cúpula:
     h = r·√(1-(1-d/r)²). Con esa altura en coma flotante se calculan las
     normales y se ilumina como vinilo: luz principal envolvente, cielo frío
     arriba, rebote menta del suelo abajo, brillo especular doble y un borde
     de fresnel. Se hornea una vez por tamaño; después solo se mueve con
     transform.
     ===================================================================== */
  var INF = 1e20;
  var LUZ = (function () { var v = [-0.48, -0.72, 0.62], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();
  var MEDIO = (function () { var v = [LUZ[0], LUZ[1], LUZ[2] + 1], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();
  var CIELO = [0.9, 0.95, 1.0], SUELO = [0.6, 0.9, 0.82], CLAVE = [1.0, 0.985, 0.96];
  function hex(c) { return [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255]; }

  var lienzo = document.createElement('canvas');
  var lctx = lienzo.getContext('2d', { willReadFrequently: true });
  var fA, dA, vA, zA;
  function edt1(n) {
    var k = 0, q, s, r;
    vA[0] = 0; zA[0] = -INF; zA[1] = INF;
    for (q = 1; q < n; q++) {
      r = vA[k];
      s = ((fA[q] + q * q) - (fA[r] + r * r)) / (2 * q - 2 * r);
      while (s <= zA[k]) { k--; r = vA[k]; s = ((fA[q] + q * q) - (fA[r] + r * r)) / (2 * q - 2 * r); }
      k++; vA[k] = q; zA[k] = s; zA[k + 1] = INF;
    }
    k = 0;
    for (q = 0; q < n; q++) { while (zA[k + 1] < q) k++; r = vA[k]; dA[q] = (q - r) * (q - r) + fA[r]; }
  }
  function edtBuf(W, H) {
    var m = Math.max(W, H);
    if (!fA || fA.length < m) { fA = new Float64Array(m); dA = new Float64Array(m); vA = new Int32Array(m); zA = new Float64Array(m + 1); }
  }
  function edtCols(D, W, H) {
    edtBuf(W, H);
    for (var x = 0, y; x < W; x++) { for (y = 0; y < H; y++) fA[y] = D[y * W + x]; edt1(H); for (y = 0; y < H; y++) D[y * W + x] = dA[y]; }
  }
  function edtFilas(D, W, H) {
    edtBuf(W, H);
    for (var y = 0, x; y < H; y++) { var o = y * W; for (x = 0; x < W; x++) fA[x] = D[o + x]; edt1(W); for (x = 0; x < W; x++) D[o + x] = dA[x]; }
  }

  var tmpB;
  function desenfocar(a, W, H, r) {
    if (!tmpB || tmpB.length < a.length) tmpB = new Float32Array(a.length);
    var t = tmpB, x, y, s, n = 2 * r + 1, o;
    for (y = 0; y < H; y++) {
      o = y * W; s = 0;
      for (x = -r; x <= r; x++) s += a[o + clamp(x, 0, W - 1)];
      for (x = 0; x < W; x++) { t[o + x] = s / n; s += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
    }
    for (x = 0; x < W; x++) {
      s = 0;
      for (y = -r; y <= r; y++) s += t[clamp(y, 0, H - 1) * W + x];
      for (y = 0; y < H; y++) { a[y * W + x] = s / n; s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; }
    }
  }

  /* El horneado se reparte en pasos cortos: cada parte en dos pasos (pintar
     y pasada vertical; pasada horizontal y mezcla), el alisado en otro y la
     iluminación en franjas de filas. Así ninguna tarea bloquea el hilo. */
  function pasosHorneado(spec, cssW, factor, fin) {
    var esc = cssW / spec.w, q = Q_BASE * (factor || 1);
    var px = spec.w * spec.h * esc * esc * q * q;
    if (px > TOPE_PX) q *= Math.sqrt(TOPE_PX / px);
    var s = esc * q, W = Math.max(4, Math.ceil(spec.w * s)), H = Math.max(4, Math.ceil(spec.h * s)), N = W * H;
    var R, G, B, A, Ht, Gl, img, pasos = [];
    function lapiz() {
      if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H; }
      lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, W, H); lctx.setTransform(s, 0, 0, s, 0, 0);
      lctx.fillStyle = lctx.strokeStyle = '#fff'; lctx.lineCap = lctx.lineJoin = 'round'; lctx.lineWidth = 1; lctx.globalAlpha = 1;
    }
    pasos.push(function () {
      R = new Float32Array(N); G = new Float32Array(N); B = new Float32Array(N); A = new Float32Array(N); Ht = new Float32Array(N); Gl = new Float32Array(N);
    });
    spec.partes.forEach(function (p) {
      var a, D;
      pasos.push(function () {
        lapiz(); p.f(lctx);
        a = lctx.getImageData(0, 0, W, H).data; D = new Float64Array(N);
        for (var i = 0; i < N; i++) D[i] = a[i * 4 + 3] >= 128 ? INF : 0;
        edtCols(D, W, H);
      });
      pasos.push(function () {
        edtFilas(D, W, H);
        var rp = p.r * s, k = p.k == null ? 1 : p.k, c = hex(p.c), gl = p.g == null ? 1 : p.g, z0 = (p.z || 0) * s;
        for (var i = 0; i < N; i++) {
          var al = a[i * 4 + 3] / 255;
          if (!al) continue;
          var d = a[i * 4 + 3] >= 128 ? Math.sqrt(D[i]) - 0.5 : 0;
          var u = Math.min(Math.max(d, 0) / rp, 1);
          var h = rp * k * Math.sqrt(1 - (1 - u) * (1 - u)) + (p.sobre ? Ht[i] : z0);
          var na = 1 - al;
          R[i] = R[i] * na + c[0] * al; G[i] = G[i] * na + c[1] * al; B[i] = B[i] * na + c[2] * al;
          Ht[i] = Ht[i] * na + h * al; Gl[i] = Gl[i] * na + gl * al; A[i] = al + A[i] * na;
        }
        a = D = null;
      });
    });
    if (spec.deco) pasos.push(function () {
      lapiz();
      spec.deco(lctx);
      var dd = lctx.getImageData(0, 0, W, H).data;
      for (var i = 0; i < N; i++) {
        var da = dd[i * 4 + 3] / 255;
        if (!da) continue;
        var nb = 1 - da;
        R[i] = R[i] * nb + dd[i * 4] / 255 * da; G[i] = G[i] * nb + dd[i * 4 + 1] / 255 * da; B[i] = B[i] * nb + dd[i * 4 + 2] / 255 * da;
        A[i] = da + A[i] * nb;
      }
    });
    /* la distancia exacta sobre un borde de píxeles deja estrías radiales: se alisan */
    pasos.push(function () {
      var rb = Math.max(1, Math.round((spec.alisar || 1.6) * q));
      desenfocar(Ht, W, H, rb); desenfocar(Ht, W, H, rb);
      img = new ImageData(W, H);
    });
    function iluminar(y0, y1) {
      var o = img.data, i;
      for (var y = y0; y < y1; y++) {
        for (var x = 0; x < W; x++) {
          i = y * W + x;
          if (A[i] <= 0.002) continue;
          var gx = (Ht[x < W - 1 ? i + 1 : i] - Ht[x > 0 ? i - 1 : i]) * 0.5;
          var gy = (Ht[y < H - 1 ? i + W : i] - Ht[y > 0 ? i - W : i]) * 0.5;
          var inv = 1 / Math.sqrt(gx * gx + gy * gy + 1);
          var nx = -gx * inv, ny = -gy * inv, nz = inv;
          var ndl = nx * LUZ[0] + ny * LUZ[1] + nz * LUZ[2];
          var env = Math.max(0, (ndl + 0.34) / 1.34);
          var cielo = 0.5 - 0.5 * ny;
          var ndh = Math.max(0, nx * MEDIO[0] + ny * MEDIO[1] + nz * MEDIO[2]);
          var n2 = ndh * ndh, n4 = n2 * n2, n8 = n4 * n4, n16 = n8 * n8, n32 = n16 * n16;
          var esp = Gl[i] * (n32 * n32 * 0.8 + n8 * n4 * 0.12);
          var fres = Math.pow(1 - nz, 2.2) * 0.34;
          for (var ch = 0; ch < 3; ch++) {
            var base = ch === 0 ? R[i] : ch === 1 ? G[i] : B[i];
            var amb = SUELO[ch] + (CIELO[ch] - SUELO[ch]) * cielo;
            var v = base * (amb * 0.44 + CLAVE[ch] * env * 0.7) + esp + fres * amb;
            o[i * 4 + ch] = v >= 1 ? 255 : v * 255;
          }
          o[i * 4 + 3] = Math.min(1, A[i]) * 255;
        }
      }
    }
    var banda = Math.max(1, Math.floor((MOVIL ? 16000 : 40000) / W));
    for (var y0 = 0; y0 < H; y0 += banda) pasos.push(iluminar.bind(null, y0, Math.min(H, y0 + banda)));
    pasos.push(function () {
      var cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      cv.getContext('2d').putImageData(img, 0, 0);
      R = G = B = A = Ht = Gl = img = null;
      fin(cv);
    });
    return pasos;
  }

  /* ---------- dibujo de máscaras (unidades de diseño) ---------- */
  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
  function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); }
  function elip(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 6.2832); c.fill(); }
  function ruta(c, d, x, y, k) { c.save(); c.translate(x || 0, y || 0); if (k) c.scale(k, k); c.fill(new Path2D(d)); c.restore(); }
  function trazo(c, d, w) { c.lineWidth = w; c.stroke(new Path2D(d)); }
  function texto(c, t, x, y, peso, tam, color, al) {
    c.font = peso + ' ' + tam + 'px ' + FUENTE; c.textAlign = al || 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = color; c.fillText(t, x, y);
  }
  var DIENTE = 'M50 22C42 14 24 12 20 30C17 44 22 56 26 66C30 78 30 92 38 92C46 92 44 72 50 72C56 72 54 92 62 92C70 92 70 78 74 66C78 56 83 44 80 30C76 12 58 14 50 22Z';
  var PIN = 'M25 3C38 3 47 12 47 25C47 39 34 50 25 61C16 50 3 39 3 25C3 12 12 3 25 3Z';
  var BLOB = 'M100 18C150 16 184 52 182 98C180 148 146 176 100 176C52 176 18 148 18 100C18 52 50 20 100 18Z';
  function zigzag(c) {
    c.beginPath(); c.moveTo(34, 30); c.quadraticCurveTo(34, 20, 44, 20); c.lineTo(176, 20); c.quadraticCurveTo(186, 20, 186, 30); c.lineTo(186, 254);
    for (var x = 186, n = 0; x > 34; n++) { x -= 19; c.lineTo(x, n % 2 ? 254 : 266); }
    c.lineTo(34, 254); c.closePath(); c.fill();
  }

  /* ---------- catálogo de objetos ---------- */
  var SPR = {
    telefono: { w: 300, h: 560, partes: [
      { c: '#1D3B57', r: 48, k: 0.85, f: function (c) { rr(c, 20, 20, 260, 520, 66); } },
      { c: '#F2F6FA', r: 18, k: 0.3, sobre: 1, g: 0.8, f: function (c) { rr(c, 36, 58, 228, 446, 44); } },
      { c: '#0F2537', r: 5, k: 0.35, sobre: 1, f: function (c) { rr(c, 122, 33, 56, 12, 6); } },
      { c: '#0F2537', r: 26, k: 0.8, sobre: 1, f: function (c) { rr(c, 100, 140, 100, 100, 28); } },
      { c: '#FFD06A', r: 6, k: 0.7, sobre: 1, f: function (c) { trazo(c, 'M119 173L136 190L119 207', 12); } },
      { c: '#F5DFA6', r: 9, k: 0.55, sobre: 1, f: function (c) { rr(c, 70, 304, 160, 18, 9); rr(c, 92, 334, 116, 18, 9); } },
      { c: '#0F2537', r: 18, k: 0.75, sobre: 1, f: function (c) { rr(c, 78, 404, 144, 50, 25); } },
      { c: '#8FAEC4', r: 4, k: 0.3, sobre: 1, f: function (c) { rr(c, 118, 480, 64, 8, 4); } }
    ], deco: function (c) {
      texto(c, 'Yeah-solutions', 150, 282, 800, 23, '#0F2537');
      texto(c, 'Empezar', 150, 435, 700, 17, '#FFFFFF');
    } },
    y: { w: 110, h: 120, partes: [
      { c: '#FFFFFF', r: 13, k: 1, g: 1.1, f: function (c) { trazo(c, 'M55 64L28 24M55 64L82 24M55 60L55 100', 24); } }
    ] },
    app_dientico: { w: 120, h: 120, partes: [
      { c: '#7CC6F3', r: 30, k: 0.8, f: function (c) { rr(c, 10, 10, 100, 100, 32); } },
      { c: '#FFFFFF', r: 13, k: 0.9, sobre: 1, f: function (c) { ruta(c, DIENTE, 29, 28, 0.62); } }
    ], deco: function (c) { c.fillStyle = '#22113F'; elip(c, 53.5, 56.5, 2.6, 3.4); elip(c, 66.5, 56.5, 2.6, 3.4); c.fillStyle = 'rgba(140,95,235,.45)'; elip(c, 49, 63, 3.2, 2); elip(c, 71, 63, 3.2, 2); c.strokeStyle = '#22113F'; c.lineWidth = 1.8; c.lineCap = 'round'; c.beginPath(); c.arc(60, 61.5, 3.6, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke(); c.strokeStyle = '#3DF5B0'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(43, 45); c.quadraticCurveTo(44, 40, 50, 39); c.stroke(); } },
    app_kondo: { w: 120, h: 120, partes: [
      { c: '#AE9DFF', r: 30, k: 0.8, f: function (c) { rr(c, 10, 10, 100, 100, 32); } },
      { c: '#FFFFFF', r: 11, k: 0.7, sobre: 1, f: function (c) { rr(c, 37, 30, 46, 62, 9); } }
    ], deco: function (c) {
      c.fillStyle = '#6E5AD8';
      [41, 55, 69].forEach(function (y) { rr(c, 45, y, 11, 8, 2); rr(c, 64, y, 11, 8, 2); });
      rr(c, 54, 80, 12, 12, 3);
    } },
    app_licoradar: { w: 120, h: 120, partes: [
      { c: '#FF9376', r: 30, k: 0.8, f: function (c) { rr(c, 10, 10, 100, 100, 32); } },
      { c: '#FFFFFF', r: 5, k: 0.8, sobre: 1, f: function (c) { c.beginPath(); c.arc(60, 60, 27, 0, 6.2832); c.lineWidth = 9; c.stroke(); circ(c, 60, 60, 8); } }
    ], deco: function (c) { c.fillStyle = '#B93A22'; circ(c, 77, 44, 5); } },
    app_licoapp: { w: 120, h: 120, partes: [
      { c: '#FFCB57', r: 30, k: 0.8, f: function (c) { rr(c, 10, 10, 100, 100, 32); } },
      { c: '#1D3B57', r: 14, k: 0.9, sobre: 1, f: function (c) { rr(c, 53, 26, 14, 24, 5); rr(c, 42, 44, 36, 50, 14); } },
      { c: '#D2462A', r: 4, k: 0.8, sobre: 1, f: function (c) { rr(c, 51, 21, 18, 9, 3); } }
    ], deco: function (c) { c.fillStyle = '#F2F6FA'; rr(c, 47, 60, 26, 17, 4); } },

    k_recibo: { w: 220, h: 300, partes: [
      { c: '#FFFFFF', r: 18, k: 0.42, g: 0.7, f: zigzag }
    ], deco: function (c) {
      texto(c, 'Recibo de mayo', 50, 58, 800, 17, '#0F2537', 'left');
      texto(c, 'Apto. 4B', 50, 78, 600, 13, '#425769', 'left');
      c.fillStyle = '#DCE5EE'; rr(c, 50, 92, 120, 2, 1);
      texto(c, 'Alícuota', 50, 118, 600, 12, '#425769', 'left'); texto(c, '2,50 %', 170, 118, 700, 12, '#0F2537', 'right');
      texto(c, 'Mora', 50, 138, 600, 12, '#425769', 'left'); texto(c, 'Sin deuda', 170, 138, 700, 12, '#0F2537', 'right');
      texto(c, 'Total a pagar', 50, 160, 600, 12, '#425769', 'left');
      c.fillStyle = '#C9D6E2';
      for (var x = 50, n = 0; x < 168; n++) { var w = [2, 4, 1, 3, 2, 1, 4][n % 7]; rr(c, x, 222, w, 18, 0.5); x += w + 2; }
    } },
    k_sello: { w: 110, h: 110, partes: [
      { c: '#0F2537', r: 22, k: 0.75, f: function (c) { circ(c, 55, 55, 42); } },
      { c: '#FFFFFF', r: 6, k: 0.8, sobre: 1, f: function (c) { trazo(c, 'M36 56L50 70L76 42', 12); } }
    ] },
    k_usd: { w: 100, h: 100, partes: [{ c: '#FFD06A', r: 28, k: 0.6, f: function (c) { circ(c, 50, 50, 42); } }],
      deco: function (c) { c.strokeStyle = 'rgba(160,110,20,.35)'; c.lineWidth = 2.5; c.beginPath(); c.arc(50, 50, 33, 0, 6.2832); c.stroke(); texto(c, 'USD', 50, 58, 800, 22, '#5A3D00'); } },
    k_bs: { w: 100, h: 100, partes: [{ c: '#86C8F5', r: 28, k: 0.6, f: function (c) { circ(c, 50, 50, 42); } }],
      deco: function (c) { c.strokeStyle = 'rgba(20,80,130,.35)'; c.lineWidth = 2.5; c.beginPath(); c.arc(50, 50, 33, 0, 6.2832); c.stroke(); texto(c, 'Bs', 50, 59, 800, 25, '#0F2D4A'); } },

    d_tico: { w: 200, h: 200, partes: [
      { c: '#F6FAFF', r: 46, k: 0.9, g: 1.05, f: function (c) { ruta(c, DIENTE, 0, 0, 2); } }
    ], deco: function (c) {
      c.fillStyle = 'rgba(140,95,235,.42)'; elip(c, 66, 114, 12, 8); elip(c, 134, 114, 12, 8);
      c.strokeStyle = '#3DF5B0'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(57, 66); c.quadraticCurveTo(60, 48, 78, 45); c.stroke();
      c.strokeStyle = '#22113F'; c.lineWidth = 5; c.beginPath(); c.arc(100, 110, 13, 0.18 * Math.PI, 0.82 * Math.PI); c.stroke();
    } },

    p_frasco: { w: 160, h: 270, partes: [
      { c: '#2B2734', r: 12, k: 0.8, f: function (c) { rr(c, 58, 64, 44, 34, 11); } },
      { c: '#E9B48E', r: 36, k: 0.8, g: 1.15, f: function (c) { rr(c, 46, 82, 68, 40, 18); rr(c, 26, 100, 108, 158, 38); } }
    ], deco: function (c) {
      c.fillStyle = 'rgba(255,250,246,.95)'; rr(c, 44, 150, 72, 64, 12);
      texto(c, 'Base', 80, 178, 800, 15, '#0F2537'); texto(c, 'Arena', 80, 198, 600, 12, '#7A4B2E');
    } },
    p_bomba: { w: 120, h: 70, partes: [
      { c: '#3A3545', r: 5, k: 0.7, f: function (c) { rr(c, 52, 28, 16, 42, 5); } },
      { c: '#2B2734', r: 13, k: 0.85, f: function (c) { rr(c, 24, 10, 66, 26, 13); rr(c, 80, 14, 34, 15, 7); } }
    ] },
    p_gota: { w: 40, h: 50, partes: [
      { c: '#E9B48E', r: 13, k: 1, f: function (c) { ruta(c, 'M20 4C26 16 34 24 34 33A14 14 0 0 1 6 33C6 24 14 16 20 4Z'); } }
    ] },

    la_botella: { w: 140, h: 280, partes: [
      { c: '#24476A', r: 34, k: 0.85, g: 1.25, f: function (c) { rr(c, 53, 24, 34, 72, 13); elip(c, 70, 104, 46, 30); rr(c, 24, 92, 92, 176, 34); } },
      { c: '#E8A93A', r: 9, k: 0.8, f: function (c) { rr(c, 50, 10, 40, 24, 9); } }
    ], deco: function (c) {
      c.fillStyle = 'rgba(255,246,222,.96)'; rr(c, 36, 150, 68, 74, 12);
      c.fillStyle = '#1D3B57'; circ(c, 70, 176, 11);
      c.fillStyle = '#C9B79A'; rr(c, 50, 196, 40, 5, 2.5); rr(c, 56, 207, 28, 5, 2.5);
    } },

    lr_disco: { w: 240, h: 240, partes: [
      { c: '#1D3B57', r: 46, k: 0.55, g: 0.9, f: function (c) { circ(c, 120, 120, 106); } }
    ], deco: function (c) {
      c.strokeStyle = 'rgba(255,208,106,.32)'; c.lineWidth = 2;
      [34, 62, 88].forEach(function (r) { c.beginPath(); c.arc(120, 120, r, 0, 6.2832); c.stroke(); });
      c.strokeStyle = 'rgba(255,208,106,.18)'; c.beginPath(); c.moveTo(120, 28); c.lineTo(120, 212); c.moveTo(28, 120); c.lineTo(212, 120); c.stroke();
      c.fillStyle = '#FFD06A'; circ(c, 120, 120, 6);
    } },
    lr_pin: { w: 50, h: 64, partes: [{ c: '#FF8B7B', r: 18, k: 0.85, g: 1.1, f: function (c) { ruta(c, PIN); } }],
      deco: function (c) { c.fillStyle = '#FFFFFF'; circ(c, 25, 24, 8); } },

    w_reloj: { w: 220, h: 250, partes: [
      { c: '#E7B54C', r: 10, k: 0.8, f: function (c) { rr(c, 40, 212, 28, 28, 11); rr(c, 152, 212, 28, 28, 11); } },
      { c: '#FF8B7B', r: 22, k: 0.85, f: function (c) { circ(c, 46, 42, 27); circ(c, 174, 42, 27); } },
      { c: '#FFD06A', r: 42, k: 0.7, g: 1.1, f: function (c) { circ(c, 110, 135, 97); } },
      { c: '#FFFFFF', r: 30, k: 0.22, sobre: 1, g: 0.6, f: function (c) { circ(c, 110, 135, 74); } }
    ], deco: function (c) {
      for (var n = 0; n < 12; n++) { var a = n * Math.PI / 6, big = n % 3 === 0; c.fillStyle = big ? '#0F2537' : '#8DA2B5'; circ(c, 110 + Math.sin(a) * 61, 135 - Math.cos(a) * 61, big ? 5 : 3); }
    } },

    h_lila: { w: 200, h: 190, partes: [{ c: '#B7A6FF', r: 66, k: 0.95, g: 1.1, f: function (c) { ruta(c, BLOB); } }], deco: carita },
    h_menta: { w: 200, h: 190, partes: [{ c: '#FFA9CB', r: 66, k: 0.95, g: 1.1, f: function (c) { ruta(c, BLOB); } }], deco: carita },

    /* placa de pared con cuatro tornillos, brazo y rótula (unidades de la escena 330x200, desde y=10) */
    a_placa: { w: 110, h: 140, partes: [
      { c: '#D5E0EA', r: 16, k: 0.5, g: 0.8, f: function (c) { rr(c, 6, 4, 52, 130, 18); } },
      { c: '#A9BACB', r: 4, k: 0.9, sobre: 1, f: function (c) { circ(c, 20, 20, 5.5); circ(c, 44, 20, 5.5); circ(c, 20, 118, 5.5); circ(c, 44, 118, 5.5); } },
      { c: '#9FB2C4', r: 9, k: 0.9, f: function (c) { rr(c, 44, 59, 52, 18, 9); } },
      { c: '#7C8EA0', r: 16, k: 0.9, g: 1.2, f: function (c) { circ(c, 92, 68, 16); } }
    ], deco: function (c) {
      c.strokeStyle = '#6F8296'; c.lineWidth = 1.6; c.lineCap = 'round';
      [[20, 20, 0.5], [44, 20, 2.1], [20, 118, 1.2], [44, 118, 0.2]].forEach(function (s) {
        c.beginPath(); c.moveTo(s[0] - Math.cos(s[2]) * 3.6, s[1] - Math.sin(s[2]) * 3.6); c.lineTo(s[0] + Math.cos(s[2]) * 3.6, s[1] + Math.sin(s[2]) * 3.6); c.stroke();
      });
    } },
    /* carcasa con visera oscura y el aro del lente; cristal, iris y brillo van en HTML encima */
    a_cabeza: { w: 210, h: 130, partes: [
      { c: '#EEF3F8', r: 34, k: 0.8, g: 1.1, f: function (c) { rr(c, 14, 32, 160, 76, 38); } },
      { c: '#2A3B4D', r: 14, k: 0.9, f: function (c) { circ(c, 168, 70, 34); } },
      { c: '#26343F', r: 10, k: 0.7, g: 1.25, f: function (c) { ruta(c, 'M8 36C8 20 20 12 40 12H184C198 12 206 20 204 32L200 44H26C14 44 8 42 8 36Z'); } }
    ], deco: function (c) {
      /* anillo de LED infrarrojos alrededor del cristal */
      c.fillStyle = '#5A2E38';
      for (var n = 0; n < 10; n++) { var a = n / 10 * 6.2832 + 0.3; circ(c, 168 + Math.cos(a) * 28.5, 70 + Math.sin(a) * 28.5, 2.4); }
    } },
    g_sillon: { w: 240, h: 200, partes: [
      { c: '#8A5A3C', r: 6, k: 0.8, f: function (c) { rr(c, 56, 158, 16, 32, 6); rr(c, 168, 158, 16, 32, 6); } },
      { c: '#FF8B7B', r: 42, k: 0.8, g: 1.05, f: function (c) { rr(c, 46, 18, 148, 112, 48); } },
      { c: '#FF9E90', r: 26, k: 0.8, f: function (c) { rr(c, 40, 104, 160, 58, 29); } },
      { c: '#F2725F', r: 24, k: 0.85, f: function (c) { rr(c, 16, 84, 52, 86, 26); rr(c, 172, 84, 52, 86, 26); } }
    ] },
    g_play: { w: 80, h: 80, partes: [
      { c: '#FFFFFF', r: 30, k: 0.75, f: function (c) { circ(c, 40, 40, 34); } },
      { c: '#0F2537', r: 7, k: 0.8, sobre: 1, f: function (c) { c.lineWidth = 8; var p = new Path2D('M34 28L54 40L34 52Z'); c.fill(p); c.stroke(p); } }
    ] },

    /* Altiva: moto de lado mirando a la derecha, en unidades de 300x190.
       Ejes: trasero (64,146), delantero (238,146). El cuerpo (con basculante y
       barras de la horquilla) se mueve con la suspensión; las botellas de la
       horquilla y el guardabarros quedan con la rueda. */
    al_cuerpo: { w: 300, h: 190, partes: [
      { c: '#6B7D8F', r: 8, k: 0.9, f: function (c) { trazo(c, 'M64 146L142 130', 16); } },
      { c: '#C9D4DE', r: 7, k: 0.9, g: 1.3, f: function (c) { trazo(c, 'M136 150C114 162 86 160 58 152', 13); rr(c, 24, 140, 42, 19, 9.5); } },
      { c: '#2A3644', r: 5, k: 0.9, f: function (c) { trazo(c, 'M214 62L172 118M150 86L142 130', 10); } },
      { c: '#3A4756', r: 12, k: 0.85, f: function (c) { rr(c, 116, 110, 64, 46, 15); } },
      { c: '#2F86E0', r: 14, k: 0.8, g: 1.15, f: function (c) { ruta(c, 'M90 92C74 88 58 80 42 72C38 70 36 74 40 78L52 92C64 100 80 104 100 104Z'); } },
      { c: '#1F2A35', r: 8, k: 0.75, f: function (c) { ruta(c, 'M86 88C98 79 132 79 152 84L150 99H94C86 99 82 94 86 88Z'); } },
      { c: '#2F86E0', r: 20, k: 0.85, g: 1.25, f: function (c) { ruta(c, 'M146 78C152 58 178 51 204 57C216 61 218 75 212 87C198 97 166 99 150 95C143 91 143 84 146 78Z'); } },
      { c: '#C9D4DE', r: 6, k: 0.9, g: 1.3, f: function (c) { trazo(c, 'M219 64L232 114', 12); } },
      { c: '#2A3644', r: 4, k: 0.9, f: function (c) { trazo(c, 'M208 60L222 42L238 40', 7); } },
      { c: '#E4EAF0', r: 12, k: 0.85, g: 1.2, f: function (c) { circ(c, 244, 76, 14); } },
      { c: '#FFF3C4', r: 7, k: 0.7, sobre: 1, g: 1.4, f: function (c) { circ(c, 247, 76, 9); } }
    ], deco: function (c) {
      c.strokeStyle = 'rgba(15,37,55,.35)'; c.lineWidth = 2; c.lineCap = 'round';
      [124, 134, 144, 154, 164].forEach(function (x) { c.beginPath(); c.moveTo(x, 116); c.lineTo(x, 132); c.stroke(); });
      c.fillStyle = '#E2463A'; elip(c, 44, 78, 4, 5);
      c.fillStyle = 'rgba(255,255,255,.75)'; rr(c, 168, 68, 30, 5, 2.5);
    } },
    al_horq: { w: 104, h: 94, partes: [
      { c: '#2F86E0', r: 6, k: 0.85, g: 1.15, f: function (c) { c.beginPath(); c.arc(52, 54, 50, 3.6, 5.6); c.lineWidth = 10; c.stroke(); } },
      { c: '#3B4957', r: 8, k: 0.9, f: function (c) { trazo(c, 'M46 30L52 54', 16); } }
    ] },
    al_llanta: { w: 90, h: 90, partes: [
      { c: '#1F2933', r: 14, k: 0.85, f: function (c) { circ(c, 45, 45, 42); } },
      { c: '#C9D4DE', r: 3, k: 0.9, sobre: 1, g: 1.3, f: function (c) { c.beginPath(); c.arc(45, 45, 27, 0, 6.2832); c.lineWidth = 6; c.stroke(); } },
      { c: '#DCE5EE', r: 5, k: 0.8, sobre: 1, f: function (c) { circ(c, 45, 45, 8); } }
    ] },
    al_rayos: { w: 90, h: 90, partes: [
      { c: '#AEBBC8', r: 2.5, k: 0.9, g: 1.2, f: function (c) {
        c.lineWidth = 4.5; c.lineCap = 'round';
        for (var n = 0; n < 6; n++) { var a = n * 1.0472; c.beginPath(); c.moveTo(45 + Math.cos(a) * 8, 45 + Math.sin(a) * 8); c.lineTo(45 + Math.cos(a + 0.35) * 26, 45 + Math.sin(a + 0.35) * 26); c.stroke(); }
      } }
    ] },
    s_landing: { w: 110, h: 130, partes: [
      { c: '#FFFFFF', r: 18, k: 0.5, g: 0.8, f: function (c) { rr(c, 12, 8, 86, 114, 18); } },
      { c: '#0F2537', r: 7, k: 0.6, sobre: 1, f: function (c) { rr(c, 24, 22, 62, 14, 7); } },
      { c: '#F5DFA6', r: 8, k: 0.5, sobre: 1, f: function (c) { rr(c, 24, 76, 62, 30, 9); } }
    ], deco: function (c) { c.fillStyle = '#D3DEE7'; rr(c, 24, 46, 62, 6, 3); rr(c, 24, 58, 44, 6, 3); } },
    s_tienda: { w: 150, h: 170, partes: [
      { c: '#D65F4F', r: 5, k: 0.9, f: function (c) { trazo(c, 'M48 62C48 18 102 18 102 62', 10); } },
      { c: '#FF8B7B', r: 32, k: 0.8, g: 1.1, f: function (c) { rr(c, 16, 52, 118, 112, 28); } }
    ], deco: function (c) { c.fillStyle = 'rgba(255,255,255,.85)'; rr(c, 50, 96, 50, 22, 11); c.fillStyle = '#D65F4F'; circ(c, 60, 107, 4); } },
    s_sistema: { w: 200, h: 200, partes: [
      { c: '#B3A3FF', r: 28, k: 0.8, f: function (c) { rr(c, 10, 104, 86, 86, 24); } },
      { c: '#0F2537', r: 28, k: 0.8, f: function (c) { rr(c, 104, 104, 86, 86, 24); } },
      { c: '#FFD06A', r: 28, k: 0.8, f: function (c) { rr(c, 57, 18, 86, 86, 24); } }
    ], deco: function (c) {
      c.fillStyle = 'rgba(255,255,255,.85)'; rr(c, 126, 132, 42, 7, 3.5); rr(c, 126, 146, 42, 7, 3.5); rr(c, 126, 160, 30, 7, 3.5);
      c.fillStyle = 'rgba(255,255,255,.9)'; [0, 1, 2].forEach(function (i) { [0, 1, 2].forEach(function (j) { circ(c, 36 + i * 17, 130 + j * 17, 4); }); });
      c.fillStyle = 'rgba(90,61,0,.55)'; rr(c, 80, 66, 9, 18, 3); rr(c, 95, 54, 9, 30, 3); rr(c, 110, 44, 9, 40, 3);
    } },
    s_mant: { w: 130, h: 140, partes: [
      { c: '#86C8F5', r: 28, k: 0.75, f: function (c) { rr(c, 12, 26, 106, 104, 26); } },
      { c: '#4E9FD8', r: 10, k: 0.3, sobre: 1, f: function (c) { c.beginPath(); c.roundRect(12, 26, 106, 32, [26, 26, 4, 4]); c.fill(); } },
      { c: '#1D3B57', r: 5, k: 0.9, f: function (c) { trazo(c, 'M42 16V38M88 16V38', 10); } }
    ], deco: function (c) { c.strokeStyle = '#FFFFFF'; c.lineWidth = 10; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D('M44 92L58 106L86 76')); } },

    q: { w: 160, h: 220, partes: [{ c: '#FF8B7B', r: 22, k: 1, g: 1.1, f: function (c) { c.font = '900 224px ' + FUENTE; c.textAlign = 'center'; c.fillText('?', 80, 196); } }] },
    charla: { w: 220, h: 170, partes: [
      { c: '#0F2537', r: 46, k: 0.85, g: 1.1, f: function (c) { rr(c, 10, 10, 200, 120, 58); ruta(c, 'M50 110L34 160L96 122Z'); } },
      { c: '#FFFFFF', r: 12, k: 0.9, sobre: 1, f: function (c) { circ(c, 70, 70, 12); circ(c, 110, 70, 12); circ(c, 150, 70, 12); } }
    ] }
  };
  function carita(c) {
    c.strokeStyle = '#0F2537'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.arc(76, 90, 10, 0.12 * Math.PI, 0.88 * Math.PI); c.stroke();
    c.beginPath(); c.arc(124, 90, 10, 0.12 * Math.PI, 0.88 * Math.PI); c.stroke();
    c.fillStyle = 'rgba(255,120,170,.45)'; elip(c, 62, 116, 12, 7); elip(c, 138, 116, 12, 7);
    c.fillStyle = '#0F2537'; elip(c, 100, 122, 6, 5);
  }
  var COLORES_NUM = ['#FFD06A', '#FBC250', '#F2B13A', '#E59E2A', '#D48A1C'];
  [1, 2, 3, 4, 5].forEach(function (n) {
    SPR['n' + n] = { w: 120, h: 150, partes: [{ c: COLORES_NUM[n - 1], r: 17, k: 1, g: 1.1, f: function (c) { c.font = '900 156px ' + FUENTE; c.textAlign = 'center'; c.fillText(String(n), 60, 128); } }] };
  });

  /* ---------- montaje: cada objeto tiene un solo lienzo para siempre ----------
     El horneado (y el re-horneado al cambiar el tamaño) pinta dentro de ese
     mismo <canvas>, así ninguna escena queda animando una referencia vieja. */
  var cache = {};
  var montados = [];
  function volcar(dst, src) {
    var c = dst.getContext('2d');
    if (dst.width !== src.width || dst.height !== src.height) { dst.width = src.width; dst.height = src.height; }
    else c.clearRect(0, 0, dst.width, dst.height);
    c.drawImage(src, 0, 0);
  }
  function pedir(nombre, w, dst, factor) {
    var key = nombre + '@' + Math.round(w * DPR / 8) + '@' + (factor || 1);
    dst.__pedido = key;
    var e = cache[key];
    if (e && e.cv) { volcar(dst, e.cv); return; }
    if (e) { e.esperan.push(dst); return; }
    e = cache[key] = { cv: null, esperan: [dst] };
    pasosHorneado(SPR[nombre], w, factor, function (cv) {
      e.cv = cv;
      e.esperan.forEach(function (d) { if (d.__pedido === key) volcar(d, cv); });
      e.esperan = null;
    }).forEach(function (f) { encolar(f); });
  }
  function montar(el, nombre, capa, factor) {
    var spec = SPR[nombre];
    if (!capa) el.style.aspectRatio = spec.w + ' / ' + spec.h;
    var w = el.clientWidth || spec.w;
    var cv = document.createElement('canvas');
    cv.width = cv.height = 1; cv.className = 'spr'; cv.setAttribute('aria-hidden', 'true');
    if (capa) cv.classList.add('spr-capa');
    el.insertBefore(cv, capa ? el.children[1] || null : el.firstChild);
    montados.push({ el: el, nombre: nombre, w: w, cv: cv });
    pedir(nombre, w, cv, factor);
    return cv;
  }
  function refinar(lista) { lista.forEach(function (m) { pedir(m.nombre, m.w, m.cv, 1); }); }
  var tRehorneo = 0;
  window.addEventListener('resize', function () {
    clearTimeout(tRehorneo);
    tRehorneo = setTimeout(function () {
      montados.forEach(function (m) {
        var w = m.el.clientWidth;
        if (!w || Math.abs(w - m.w) / m.w < 0.22) return;
        m.w = w; pedir(m.nombre, w, m.cv, 1);
      });
    }, 260);
  });

  /* ---------- física ---------- */
  function Muelle(k, c, x) { this.k = k; this.c = c; this.x = x || 0; this.v = 0; }
  Muelle.prototype.paso = function (dt, meta) {
    var n = Math.ceil(dt / 0.008), h = n ? dt / n : 0;
    for (var i = 0; i < n; i++) { var a = this.k * (meta - this.x) - this.c * this.v; this.v += a * h; this.x += this.v * h; }
    return this.x;
  };
  function f2(n) { return n.toFixed(2); }

  /* Un cuerpo blando: respira, flota, se inclina hacia la mano, se aplasta y salta */
  function Cuerpo(el, o) {
    o = o || {};
    this.el = el; this.sombra = o.sombra || null; this.base = o.base || '';
    this.q = new Muelle(o.k || 260, o.c || 11);
    this.esc = new Muelle(o.ek || 170, o.ec || 12, o.oculto ? 0 : 1); this.escMeta = o.oculto ? 0 : 1;
    this.inc = o.inc == null ? 9 : o.inc; this.amp = o.amp == null ? 4 : o.amp; this.respira = o.respira == null ? 0.012 : o.respira;
    this.fase = Math.random() * 6.28; this.rx = 0; this.ry = 0; this.hy = o.hy || 0; this.hv = 0; this.g = o.g || 2400;
    this.ex = 0; this.ey = 0; this.rot = 0; this.fx = 1; this.extra = 1; this.vivo = 1;
  }
  Cuerpo.prototype.golpe = function (f) { this.q.v += f; };
  Cuerpo.prototype.saltar = function (v) { if (this.hy <= 0.5) this.hv = v; };
  Cuerpo.prototype.paso = function (t, dt, px, py) {
    var e = 1 - Math.exp(-dt * 5);
    this.rx += (-(py || 0) * this.inc - this.rx) * e;
    this.ry += ((px || 0) * this.inc - this.ry) * e;
    if (this.hy > 0 || this.hv > 0) {
      this.hv -= this.g * dt; this.hy += this.hv * dt;
      if (this.hy <= 0) { var imp = -this.hv; this.hy = 0; this.hv = 0; this.golpe(Math.min(7, imp / 170)); }
    }
    var q = this.q.paso(dt, 0), s = this.esc.paso(dt, this.escMeta);
    var fl = Math.sin(t * 1.05 + this.fase) * this.amp * this.vivo;
    var br = 1 + Math.sin(t * 1.6 + this.fase) * this.respira * this.vivo;
    var est = Math.min(0.16, Math.abs(this.hv) / 4200);
    var k = Math.max(0, s) * br * this.extra;
    var sx = k * (1 + q * 0.6 - est * 0.5) * this.fx, sy = k * (1 - q + est);
    this.el.style.transform = this.base + 'translate3d(' + f2(this.ex) + 'px,' + f2(fl - this.hy + this.ey) + 'px,0) rotateX(' + f2(this.rx) + 'deg) rotateY(' + f2(this.ry) + 'deg) rotate(' + f2(this.rot) + 'deg) scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')';
    if (this.sombra) {
      var alto = Math.max(0, this.hy - fl * 0.8), ks = 1 / (1 + alto / 110);
      this.sombra.style.transform = 'translateX(' + f2(this.ex) + 'px) scale(' + (ks * Math.max(0, s) * (1 + q * 0.35) * Math.abs(this.fx * 0.6 + 0.4 * Math.sign(this.fx || 1))).toFixed(3) + ',' + (ks * Math.max(0, s)).toFixed(3) + ')';
      this.sombra.style.opacity = (ks * clamp(s, 0, 1)).toFixed(3);
    }
  };
  Cuerpo.prototype.quieto = function () { this.hy = 0; this.hv = 0; this.q.x = this.q.v = 0; this.esc.x = this.escMeta; if (REDUCIDO) this.vivo = 0; this.paso(REDUCIDO ? 0 : reloj, 0, 0, 0); };

  /* Aparece con resorte (burbujas, pines, botones) */
  function Pop(el, base) { this.el = el; this.base = base || ''; this.m = new Muelle(210, 13); this.meta = 0; this.extra = ''; }
  Pop.prototype.ver = function (v) { this.meta = v ? 1 : 0; };
  Pop.prototype.paso = function (dt) {
    var s = Math.max(0, this.m.paso(dt, this.meta));
    this.el.style.transform = this.base + this.extra + 'scale(' + s.toFixed(3) + ')';
    this.el.style.opacity = Math.min(1, s * 1.7).toFixed(3);
  };
  Pop.prototype.fijar = function (v) { this.m.x = v ? 1 : 0; this.m.v = 0; this.meta = v ? 1 : 0; this.paso(0); };

  /* ---------- puntero compartido ---------- */
  var P = { x: -9999, y: -9999, activo: false };
  var tSuelta = 0;
  function mover(e) { P.x = e.clientX; P.y = e.clientY; P.activo = true; clearTimeout(tSuelta); }
  window.addEventListener('pointermove', mover, { passive: true });
  window.addEventListener('pointerdown', mover, { passive: true });
  window.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') tSuelta = setTimeout(function () { P.activo = false; }, 700); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', function () { P.activo = false; });
  function local(r, m) {
    m = m == null ? 60 : m;
    if (!P.activo || P.x < r.left - m || P.x > r.right + m || P.y < r.top - m || P.y > r.bottom + m) return [0, 0, false];
    return [clamp((P.x - r.left - r.width / 2) / (r.width / 2), -1, 1), clamp((P.y - r.top - r.height / 2) / (r.height / 2), -1, 1), true];
  }

  /* ---------- un solo bucle para todo lo visible ---------- */
  var activos = [], corriendo = false, previo = 0, reloj = 0, idRaf = 0, pintado = 0, mano = performance.now();
  function tocar() { mano = performance.now(); }
  ['pointermove', 'pointerdown', 'keydown', 'wheel', 'scroll'].forEach(function (ev) { window.addEventListener(ev, tocar, { passive: true }); });
  var ioVista = new IntersectionObserver(function (es) {
    es.forEach(function (e) { var t = e.target.__toy; if (t) t.visible = e.isIntersecting; });
    arrancar();
  }, { rootMargin: '60px 0px' });
  function registrar(t, el) { t.visible = false; el.__toy = t; activos.push(t); ioVista.observe(el); }
  /* un solo reloj: mientras GSAP no está, requestAnimationFrame; cuando llega, su ticker */
  var enTicker = false;
  function tickG() { bucle(performance.now()); }
  function pedirCuadro() {
    if (window.gsap) { if (!enTicker) { enTicker = true; window.gsap.ticker.add(tickG); } return -1; }
    return requestAnimationFrame(bucle);
  }
  function soltarCuadro() {
    if (enTicker) { enTicker = false; window.gsap.ticker.remove(tickG); }
    else if (idRaf > 0) cancelAnimationFrame(idRaf);
    idRaf = 0;
  }
  function bucle(ms) {
    if (!enTicker) idRaf = 0;
    if (!corriendo) { soltarCuadro(); return; }
    /* tras 10 s sin que nadie toque nada, basta con ~30 cuadros por segundo */
    if (ms - mano > 10000 && ms - pintado < 30) { idRaf = pedirCuadro(); return; }
    pintado = ms;
    var dt = Math.min(0.05, Math.max(0, (ms - previo) / 1000)); previo = ms; reloj += dt;
    var vis = [], i;
    for (i = 0; i < activos.length; i++) if (activos[i].visible) vis.push(activos[i]);
    if (!vis.length) { corriendo = false; soltarCuadro(); return; }
    for (i = 0; i < vis.length; i++) if (vis[i].leer) vis[i].leer();
    for (i = 0; i < vis.length; i++) vis[i].paso(reloj, dt);
    idRaf = pedirCuadro();
  }
  /* un solo pedido de cuadro pendiente: si ya hay uno, no se pide otro */
  function arrancar() {
    if (quietud() || document.hidden || !gallery.open) return;
    if (corriendo && idRaf) return;
    soltarCuadro();
    corriendo = true; previo = performance.now(); idRaf = pedirCuadro();
  }
  function detener() { corriendo = false; soltarCuadro(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) detener(); else arrancar(); });

  /* ---------- cola de horneado: pasos cortos con presupuesto de 14 ms por tarea ---------- */
  var cola = [], ocupado = false;
  function encolar(fn) { cola.push(fn); if (!ocupado) { ocupado = true; setTimeout(vaciar, 0); } }
  function vaciar() {
    var t0 = performance.now();
    do { cola.shift()(); } while (cola.length && performance.now() - t0 < 14);
    if (cola.length) setTimeout(vaciar, 0); else ocupado = false;
  }

  /* =====================================================================
     Trabajos: cada escenario con su objeto protagonista
     ===================================================================== */
  function piezaBase(raiz) {
    crear('span', 'piso', raiz).setAttribute('aria-hidden', 'true');
    var s = crear('span', 'sombra', raiz); s.setAttribute('aria-hidden', 'true');
    return s;
  }
  function toyEl(raiz, clases) { var e = crear('span', 'toy ' + clases, raiz); e.setAttribute('aria-hidden', 'true'); return e; }
  function burbuja(raiz, clases, html) { var e = crear('span', 'burbuja ' + clases, raiz, html); e.setAttribute('aria-hidden', 'true'); e.style.opacity = 0; return e; }
  function rotulo(raiz, clases, txt) { var e = crear('span', 'rotulo ' + clases, raiz); e.textContent = txt; e.setAttribute('aria-hidden', 'true'); return e; }

  var CONSTRUCTORES = {};

  /* DZ: un cobro de muestra imprime su ticket */
  CONSTRUCTORES.dz = function (raiz) {
    var sombra = piezaBase(raiz), caja = $('.dz-caja', raiz);
    var accion = $('.dz-accion', caja), papel = $('.dz-papel', caja);
    var cuerpo = new Cuerpo(caja, { sombra: sombra, inc: 6, amp: 2, respira: 0.004 });
    var puntero = [0, 0], ticket = null;
    var t = {
      leer: function () { puntero = local(raiz.getBoundingClientRect()); },
      paso: function (tt, dt) { cuerpo.paso(tt, dt, puntero[0], puntero[1]); },
      momento: function () { cuerpo.golpe(0.45); },
      toque: function () {
        caja.dataset.cobrado = 'true';
        accion.textContent = 'Venta cobrada';
        papel.hidden = false;
        if (ticket) ticket.cancel();
        if (!quietud()) {
          cuerpo.golpe(0.85);
          ticket = papel.animate(
            [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0)' }],
            { duration: 420, easing: 'ease-out' }
          );
        }
      },
      aviso: function () { return 'Venta de muestra cobrada. Pollo entero, 2 kilos, 8 dólares. Ticket emitido.'; },
      quieto: function () { if (ticket) ticket.cancel(); cuerpo.quieto(); }
    };
    cuerpo.paso(0, 0);
    return t;
  };

  /* Pulso Studio: una pieza de ejemplo pasa del borrador al calendario */
  CONSTRUCTORES.pulso = function (raiz) {
    var sombra = piezaBase(raiz), agenda = $('.pulso-agenda', raiz);
    var pieza = $('.pulso-pieza', agenda), estado = $('.pulso-estado', agenda);
    var accion = $('.pulso-accion', agenda);
    var cuerpo = new Cuerpo(agenda, { sombra: sombra, inc: 6, amp: 2, respira: 0.004 });
    var puntero = [0, 0], programada = false, movimiento = null;
    var t = {
      leer: function () { puntero = local(raiz.getBoundingClientRect()); },
      paso: function (tt, dt) { cuerpo.paso(tt, dt, puntero[0], puntero[1]); },
      momento: function () { cuerpo.golpe(0.4); },
      toque: function () {
        programada = !programada;
        agenda.dataset.programada = String(programada);
        estado.textContent = programada ? 'Programada · 12:00' : 'Borrador';
        accion.textContent = programada ? 'Volver al borrador' : 'Programar ejemplo';
        raiz.setAttribute('aria-label', 'Pulso Studio: ' + (programada ? 'volver al borrador' : 'programar publicación de ejemplo'));
        if (movimiento) movimiento.cancel();
        if (!quietud()) {
          cuerpo.golpe(0.7);
          movimiento = pieza.animate(
            [{ transform: 'translateY(5px)', opacity: 0.55 }, { transform: 'none', opacity: 1 }],
            { duration: 320, easing: 'ease-out' }
          );
        }
      },
      aviso: function () {
        return programada ? 'Publicación de ejemplo programada para el martes 15 a las 12:00.' : 'Publicación de ejemplo devuelta al borrador.';
      },
      quieto: function () { if (movimiento) movimiento.cancel(); cuerpo.quieto(); }
    };
    cuerpo.paso(0, 0);
    return t;
  };

  /* Kondo: el recibo sale de la ranura, el sello cae, la moneda elegida salta */
  CONSTRUCTORES.kondo = function (raiz) {
    crear('span', 'k-ranura', raiz).setAttribute('aria-hidden', 'true');
    var papel = crear('span', 'k-papel', raiz); papel.setAttribute('aria-hidden', 'true');
    var rec = toyEl(papel, 'k-recibo cq');
    montar(rec, 'k_recibo');
    var monto = rotulo(rec, 'k-monto', 'USD 75,00');
    var tasa = rotulo(rec, 'k-tasa', 'Tasa: 240 Bs por USD');
    var sello = toyEl(raiz, 'k-sello'); montar(sello, 'k_sello');
    var mUsd = toyEl(raiz, 'k-moneda usd'), mBs = toyEl(raiz, 'k-moneda bs');
    montar(mUsd, 'k_usd'); montar(mBs, 'k_bs');
    var cR = new Cuerpo(rec, { inc: 6, amp: 0, respira: 0.004 });
    var cS = new Cuerpo(sello, { inc: 0, amp: 0, respira: 0, k: 340, c: 12 }); cS.rot = -12;
    var cU = new Cuerpo(mUsd, { inc: 12, amp: 3, g: 2200 }), cB = new Cuerpo(mBs, { inc: 12, amp: 3, g: 2200 });
    var usd = true, impreso = REDUCIDO ? 1 : 0, imprimiendo = -1, selloT = -1, rect, alto = 300, pl = [0, 0];
    function poner() { monto.textContent = usd ? 'USD 75,00' : 'Bs 18.000,00'; }
    var t = {
      leer: function () { rect = raiz.getBoundingClientRect(); alto = rec.offsetHeight; pl = local(rect); },
      paso: function (tt, dt) {
        if (imprimiendo >= 0) {
          var f = (tt - imprimiendo) / 1.25;
          /* avanza a tirones, como una impresora térmica */
          impreso = f >= 1 ? 1 : suave(0, 1, f) * 0.9 + Math.floor(f * 9) / 9 * 0.1;
          if (f >= 1) { imprimiendo = -1; selloT = tt; cS.hy = alto * 0.55; cS.hv = 0; cS.escMeta = 1; }
        }
        cR.ey = -(1 - impreso) * alto * 1.02;
        if (selloT >= 0 && cS.hy <= 0 && cS.hv === 0 && tt - selloT > 0.05) { cR.golpe(1.4); selloT = -1; cU.saltar(usd ? 520 : 0); cB.saltar(usd ? 0 : 520); }
        cR.paso(tt, dt, pl[0], pl[1]); cS.paso(tt, dt, 0, 0);
        cU.paso(tt, dt, pl[0], pl[1]); cB.paso(tt, dt, pl[0], pl[1]);
        cU.ey = usd ? -10 : 0; cB.ey = usd ? 0 : -10;
        mUsd.style.opacity = usd ? 1 : 0.55; mBs.style.opacity = usd ? 0.55 : 1;
      },
      momento: function () { impreso = 0; imprimiendo = reloj; cS.escMeta = 0; cS.esc.x = 0; },
      toque: function () {
        if (quietud()) { t.quieto(true); return; }
        usd = !usd; cR.golpe(2.2);
        (usd ? cU : cB).saltar(620); (usd ? cU : cB).golpe(1.5);
        setTimeout(poner, 120);
        cS.hy = alto * 0.25; cS.hv = 0;
      },
      aviso: function () { return usd ? 'Recibo en dólares: USD 75,00' : 'Recibo en bolívares: Bs 18.000,00'; },
      quieto: function (av) { if (av) usd = !usd; poner(); impreso = 1; cR.ey = 0; cS.escMeta = 1; imprimiendo = selloT = -1; [cR, cS, cU, cB].forEach(function (c) { c.quieto(); }); cU.ey = usd ? -10 : 0; cB.ey = usd ? 0 : -10; mUsd.style.opacity = usd ? 1 : 0.55; mBs.style.opacity = usd ? 0.55 : 1; cU.paso(0, 0); cB.paso(0, 0); }
    };
    cR.ey = -(1 - impreso) * 320; cR.paso(0, 0); cS.escMeta = REDUCIDO ? 1 : 0; cS.esc.x = cS.escMeta; cS.paso(0, 0);
    return t;
  };

  /* Dientico: Tico salta, te mira y confirma la cita */
  CONSTRUCTORES.dientico = function (raiz) {
    var sombra = piezaBase(raiz);
    var tico = toyEl(raiz, 'd-tico ctr'); montar(tico, 'd_tico');
    var ojos = [crear('span', 'ojo i', tico, '<i></i>'), crear('span', 'ojo d', tico, '<i></i>')];
    var bur = burbuja(raiz, 'd-burbuja', 'Cita confirmada<small>Jueves, 10:30</small>');
    var pop = new Pop(bur);
    var c = new Cuerpo(tico, { sombra: sombra, inc: 12, amp: 4, g: 2600 });
    var rect, pl = [0, 0], saltos = 0, parpadeo = 3, cierre = 0;
    var t = {
      leer: function () { rect = raiz.getBoundingClientRect(); pl = local(rect, 120); },
      paso: function (tt, dt) {
        if (saltos > 0 && c.hy <= 0 && c.hv === 0 && Math.abs(c.q.x) < 0.05) { saltos--; c.saltar(560); if (!saltos) setTimeout(function () { pop.ver(1); }, 380); }
        c.paso(tt, dt, pl[0], pl[1]);
        parpadeo -= dt; if (parpadeo < 0) { cierre = 0.14; parpadeo = 2.5 + Math.random() * 3; }
        cierre = Math.max(0, cierre - dt);
        var sy = cierre > 0 ? 0.12 : 1;
        ojos.forEach(function (o) { o.style.transform = 'translate(' + f2(pl[0] * 3) + 'px,' + f2(pl[1] * 2.5) + 'px) scaleY(' + sy + ')'; });
        pop.paso(dt);
      },
      momento: function () { saltos = 2; pop.ver(0); },
      toque: function () { if (quietud()) { t.quieto(); return; } pop.ver(0); saltos = 1; c.golpe(2); cierre = 0.16; },
      aviso: function () { return 'Tico confirmó la cita: jueves, 10:30'; },
      quieto: function () { saltos = 0; c.quieto(); pop.fijar(1); ojos.forEach(function (o) { o.style.transform = 'none'; }); }
    };
    c.paso(0, 0); pop.fijar(0);
    return t;
  };

  /* Paula's Store: la bomba baja, sale una gota de base y cae al carrito */
  CONSTRUCTORES.paula = function (raiz) {
    var sombra = piezaBase(raiz);
    var mancha = crear('span', 'p-mancha', raiz); mancha.setAttribute('aria-hidden', 'true');
    var fr = toyEl(raiz, 'p-frasco'); montar(fr, 'p_frasco');
    var bomba = toyEl(fr, 'p-bomba'); montar(bomba, 'p_bomba');
    var gota = toyEl(fr, 'p-gota'); montar(gota, 'p_gota');
    var bur = burbuja(raiz, 'p-burbuja clara', 'Agregada al carrito');
    var pop = new Pop(bur);
    var c = new Cuerpo(fr, { sombra: sombra, inc: 10, amp: 3 });
    var cb = new Muelle(380, 16), rect, pl = [0, 0], t0 = -1, mm = new Muelle(150, 12), mMeta = 0, fw = 100;
    var t = {
      leer: function () { rect = raiz.getBoundingClientRect(); pl = local(rect); fw = fr.offsetWidth; },
      paso: function (tt, dt) {
        var meta = 0, gx = 0, gy = 0, go = 0, gs = 0;
        if (t0 >= 0) {
          var f = tt - t0;
          meta = f < 0.28 ? 1 : 0;
          if (f > 0.22 && f < 1.25) {
            var u = clamp((f - 0.3) / 0.8, 0, 1);
            gs = Math.min(1, (f - 0.22) / 0.12); go = 1;
            gx = u * fw * 0.95; gy = -Math.sin(u * Math.PI) * fw * 0.45 + u * u * fw * 1.55;
          }
          if (f > 1.1 && mMeta < 1) { mMeta = 1; mm.v += 6; c.golpe(0.8); pop.ver(1); }
          if (f > 1.3) t0 = -1;
        }
        var b = cb.paso(dt, meta);
        bomba.style.transform = 'translateY(' + f2(b * fw * 0.07) + 'px) scale(' + (1 + b * 0.05).toFixed(3) + ',' + (1 - b * 0.08).toFixed(3) + ')';
        gota.style.opacity = go; gota.style.transform = 'translate(' + f2(gx) + 'px,' + f2(gy) + 'px) scale(' + gs.toFixed(3) + ')';
        var m = Math.max(0, mm.paso(dt, mMeta));
        mancha.style.transform = 'scale(' + (m * 1.05).toFixed(3) + ',' + m.toFixed(3) + ')';
        c.paso(tt, dt, pl[0], pl[1]); pop.paso(dt);
      },
      momento: function () { t0 = reloj; mMeta = 0; mm.x = 0; pop.ver(0); },
      toque: function () { if (quietud()) { t.quieto(); return; } t0 = reloj; mMeta = 0; mm.x = 0; pop.ver(0); c.golpe(1.2); },
      aviso: function () { return 'Base Arena agregada al carrito'; },
      quieto: function () { t0 = -1; cb.x = cb.v = 0; bomba.style.transform = 'none'; gota.style.opacity = 0; c.quieto(); mMeta = 1; mm.x = 1; pop.fijar(1); mancha.style.transform = 'scale(1.05,1)'; }
    };
    c.paso(0, 0); pop.fijar(0);
    return t;
  };

  /* LicoApp: se vende una botella en la Caja 1 y la Caja 2 se entera al instante */
  CONSTRUCTORES.licoapp = function (raiz) {
    var sombra = piezaBase(raiz);
    var bot = toyEl(raiz, 'la-botella ctr'); montar(bot, 'la_botella');
    var c1 = crear('span', 'caja c1', raiz, '<small>Caja 1</small><b class="num">24</b><em>en stock</em>');
    var c2 = crear('span', 'caja c2', raiz, '<small>Caja 2</small><b class="num">24</b><em>en stock</em>');
    c1.setAttribute('aria-hidden', 'true'); c2.setAttribute('aria-hidden', 'true');
    var pulso = crear('span', 'la-pulso', raiz); pulso.setAttribute('aria-hidden', 'true');
    var bur = burbuja(raiz, 'la-burbuja', 'Vendida en Caja 1');
    var pop = new Pop(bur, 'translateX(-50%) ');
    var c = new Cuerpo(bot, { sombra: sombra, inc: 10, amp: 3, g: 2400 });
    var q1 = new Muelle(320, 11), q2 = new Muelle(320, 11);
    var stock = 24, t0 = -1, rect, pl = [0, 0], g1 = null, g2 = null;
    function fijarN(el, n) { $('b', el).textContent = n; }
    var t = {
      leer: function () {
        rect = raiz.getBoundingClientRect(); pl = local(rect);
        g1 = [c1.offsetLeft + c1.offsetWidth / 2, c1.offsetTop + c1.offsetHeight / 2];
        g2 = [c2.offsetLeft + c2.offsetWidth / 2, c2.offsetTop + c2.offsetHeight / 2];
      },
      paso: function (tt, dt) {
        if (t0 >= 0) {
          var f = tt - t0;
          if (f < 0.02) { c.saltar(640); c.rot = 0; }
          c.rot = f < 0.55 ? suave(0, 0.5, f) * 360 : 0;
          if (f > 0.55 && !t.uno) { t.uno = 1; stock = stock <= 18 ? 24 : stock - 1; fijarN(c1, stock); q1.v += 5; pop.ver(1); }
          if (f > 0.55 && f < 1.15 && g1) {
            var u = suave(0.55, 1.1, f), x = g1[0] + (g2[0] - g1[0]) * u, y = g1[1] + (g2[1] - g1[1]) * u - Math.sin(u * Math.PI) * 60;
            pulso.style.opacity = 1; pulso.style.transform = 'translate(' + f2(x) + 'px,' + f2(y) + 'px) scale(' + (1 + Math.sin(u * Math.PI) * 0.4).toFixed(3) + ')';
          } else pulso.style.opacity = 0;
          if (f > 1.1 && !t.dos) { t.dos = 1; fijarN(c2, stock); q2.v += 5; }
          if (f > 2.6) { t0 = -1; pop.ver(0); }
        }
        var a = q1.paso(dt, 0), b = q2.paso(dt, 0);
        c1.style.transform = 'scale(' + (1 + a * 0.4).toFixed(3) + ',' + (1 - a * 0.5).toFixed(3) + ')';
        c2.style.transform = 'scale(' + (1 + b * 0.4).toFixed(3) + ',' + (1 - b * 0.5).toFixed(3) + ')';
        c.paso(tt, dt, pl[0], pl[1]); pop.paso(dt);
      },
      momento: function () { t0 = reloj; t.uno = t.dos = 0; },
      toque: function () { if (quietud()) { t.quieto(true); return; } if (t0 >= 0) return; t0 = reloj; t.uno = t.dos = 0; pop.ver(0); },
      aviso: function () { return 'Vendida en Caja 1. Caja 1 y Caja 2 quedan con ' + stock + ' en stock'; },
      quieto: function (av) { t0 = -1; pulso.style.opacity = 0; c.rot = 0; if (av) stock = stock <= 18 ? 24 : stock - 1; else stock = 23; fijarN(c1, stock); fijarN(c2, stock); c.quieto(); pop.fijar(1); }
    };
    c.paso(0, 0); pop.fijar(0);
    return t;
  };

  /* LicoRadar: el haz barre y las licorerías abiertas brotan como pines */
  CONSTRUCTORES.licoradar = function (raiz) {
    var sombra = piezaBase(raiz);
    var disco = toyEl(raiz, 'lr-disco ctr'); montar(disco, 'lr_disco');
    var haz = crear('span', 'haz', disco);
    var POS = [[0.33, 40], [0.6, 150], [0.48, 262]];
    var pines = POS.map(function (p) {
      var a = p[1] * Math.PI / 180, x = 50 + Math.sin(a) * p[0] * 39, y = 50 - Math.cos(a) * p[0] * 39;
      var el = crear('span', 'pin', disco); el.style.left = (x - 8.5) + '%'; el.style.top = (y - 22.7) + '%';
      montar(el, 'lr_pin');
      var pop = new Pop(el); pop.fijar(REDUCIDO ? 1 : 0);
      return { el: el, pop: pop, ang: p[1], q: new Muelle(300, 10) };
    });
    var cuenta = burbuja(raiz, 'lr-cuenta clara', '<span class="num">3</span> abiertas ahora');
    var pc = new Pop(cuenta);
    var c = new Cuerpo(disco, { sombra: sombra, inc: 14, amp: 3, respira: 0.008 });
    var ang = 0, buscando = false, vistos = 0, rect, pl = [0, 0];
    var t = {
      leer: function () { rect = raiz.getBoundingClientRect(); pl = local(rect); },
      paso: function (tt, dt) {
        var antes = ang; ang += dt * (buscando ? 150 : 70);
        pines.forEach(function (p) {
          var cruzo = Math.floor((antes - p.ang) / 360) !== Math.floor((ang - p.ang) / 360);
          if (cruzo) {
            if (buscando && !p.visto) { p.visto = 1; p.pop.ver(1); p.pop.m.v += 2; vistos++; if (vistos === pines.length) { buscando = false; pc.ver(1); } }
            else if (p.visto) p.q.v += 3;
          }
          var q = p.q.paso(dt, 0);
          p.pop.extra = 'scale(' + (1 + q * 0.4).toFixed(3) + ',' + (1 - q * 0.5).toFixed(3) + ') ';
          p.pop.paso(dt);
        });
        haz.style.transform = 'rotate(' + f2(ang % 360) + 'deg)';
        c.paso(tt, dt, pl[0], pl[1]); pc.paso(dt);
      },
      momento: function () { buscando = true; vistos = 0; pines.forEach(function (p) { p.visto = 0; p.pop.ver(0); }); pc.ver(0); },
      toque: function () { if (quietud()) { t.quieto(); return; } t.momento(); c.golpe(1.5); },
      aviso: function () { return '3 licorerías abiertas ahora'; },
      quieto: function () { buscando = false; pines.forEach(function (p) { p.visto = 1; }); c.quieto(); pines.forEach(function (p) { p.pop.extra = ''; p.pop.fijar(1); }); pc.fijar(1); haz.style.transform = 'rotate(300deg)'; }
    };
    c.paso(0, 0); pc.fijar(0);
    return t;
  };

  /* ACSECURECCS: la cámara barre la escena con su cono; si el cursor entra, lo fija
     con una retícula y el LED pasa a menta. Al llegar, confirma el pedido. */
  CONSTRUCTORES.acse = function (raiz) {
    var ac = toyEl(raiz, 'ac ctr');
    ac.innerHTML = '<svg class="ac-cable" viewBox="0 0 330 200" aria-hidden="true"><path d="" fill="none" stroke="#3A4B5C" stroke-width="4.5" stroke-linecap="round"/></svg>';
    var cable = $('path', ac);
    var placa = crear('span', 'ac-placa', ac); montar(placa, 'a_placa');
    var cab = crear('span', 'ac-cab', ac); montar(cab, 'a_cabeza');
    crear('span', 'ac-sombra', cab);
    var cono = crear('span', 'ac-cono', cab);
    var cristal = crear('span', 'ac-cristal', cab, '<span class="ac-iris"></span><span class="ac-brillo"></span>');
    var iris = $('.ac-iris', cristal), brillo = $('.ac-brillo', cristal);
    var led = crear('span', 'led', cab);
    var mira = crear('span', 'ac-mira', ac, '<i></i><i></i><i></i><i></i>'), esq = $$('i', mira);
    var flash = crear('span', 'flash', raiz); flash.setAttribute('aria-hidden', 'true');
    var bur = burbuja(raiz, 'a-burbuja menta', 'Pedido completo recibido');
    var pop = new Pop(bur);
    /* PV: la rótula; DEF: el punto que vigila cuando nadie la guía */
    var PV = [92, 78], DEF = [314, 190];
    var aim = new Muelle(90, 12, 30), pan = new Muelle(40, 9, 0), cierre = new Muelle(170, 10, 0), pupila = new Muelle(150, 11, 1);
    var mx = new Muelle(220, 22, DEF[0]), my = new Muelle(220, 22, DEF[1]);
    var t0 = -1, fl = 0, rect, cr, u = 1, pl = [0, 0, false], fijoAntes = false, tipo = 'mouse';
    raiz.addEventListener('pointerdown', function (e) { tipo = e.pointerType; });
    raiz.addEventListener('pointermove', function (e) { tipo = e.pointerType; });
    function apuntar(tx, ty) { return clamp(Math.atan2(ty - PV[1], tx - PV[0]) * 57.3, -20, 58); }
    function pintar(a, p, cz, x, y, fijo, pu) {
      var s = 1 - 0.1 * Math.abs(p), g = (1 - cz) * 16;
      cab.style.transform = 'rotate(' + f2(a) + 'deg) scale(' + s.toFixed(3) + ',1)';
      cono.style.transform = 'translateY(-50%) scaleY(' + (1 + 0.18 * p).toFixed(3) + ')';
      cono.style.opacity = fijo ? 1 : 0.62;
      iris.style.transform = 'translate(' + f2(p * 8) + '%,0) scale(' + pu.toFixed(3) + ')';
      /* el brillo del cristal corre al revés del giro, como un reflejo fijo en la sala */
      brillo.style.transform = 'translate(' + f2(-p * 60) + '%,' + f2(-(a - 30) * 1.2) + '%)';
      led.classList.toggle('ok', fijo);
      mira.style.opacity = clamp(cz, 0, 1).toFixed(3);
      mira.style.transform = 'translate(' + f2(x * u) + 'px,' + f2(y * u) + 'px)';
      esq[0].style.transform = 'translate(' + f2(-g) + 'px,' + f2(-g) + 'px)';
      esq[1].style.transform = 'translate(' + f2(g) + 'px,' + f2(-g) + 'px)';
      esq[2].style.transform = 'translate(' + f2(-g) + 'px,' + f2(g) + 'px)';
      esq[3].style.transform = 'translate(' + f2(g) + 'px,' + f2(g) + 'px)';
      /* el cable sale de la panza de la cámara, cuelga con comba y entra por debajo de la placa */
      var r = a * Math.PI / 180, vx = (114 - PV[0]) * s, vy = 104 - PV[1];
      var sx = PV[0] + vx * Math.cos(r) - vy * Math.sin(r), sy = PV[1] + vx * Math.sin(r) + vy * Math.cos(r);
      cable.setAttribute('d', 'M' + f2(sx) + ' ' + f2(sy) + 'C' + f2(sx - 4) + ' ' + f2(sy + 46) + ' 38 182 32 142');
    }
    var t = {
      leer: function () { rect = raiz.getBoundingClientRect(); pl = local(rect, 0); cr = ac.getBoundingClientRect(); u = cr.width / 330 || 1; },
      paso: function (tt, dt) {
        var fijo = false, tx = DEF[0], ty = DEF[1], am = null, pm = 0;
        /* solo el mouse se fija; en táctil el toque dispara la búsqueda completa */
        if (pl[2] && tipo === 'mouse') { fijo = true; tx = clamp((P.x - cr.left) / u, 0, 400); ty = clamp((P.y - cr.top) / u, -60, 260); }
        if (t0 >= 0) {
          var f = tt - t0;
          /* busca de lado a lado y, al encontrar, se fija y confirma */
          if (!fijo) { if (f < 1.5) { am = 26 + Math.sin(f * 4.2) * 26; pm = Math.cos(f * 4.2) * 0.8; } else fijo = true; }
          if (f > 1.6 && !t.ok) { t.ok = 1; pop.ver(1); }
          if (f > 3.4) t0 = -1;
        }
        if (fijo) { am = apuntar(tx, ty); pm = clamp((tx - 250) / 160, -1, 1) * 0.5; }
        else if (am == null) { am = 28 + Math.sin(tt * 0.55) * 16; pm = Math.sin(tt * 0.55 + 1.3) * 0.7; }
        if (fijo && !fijoAntes) { cierre.x = 0; cierre.v = 0; mx.x = tx; my.x = ty; mx.v = my.v = 0; pupila.v -= 3; }
        fijoAntes = fijo;
        var cz = cierre.paso(dt, fijo ? 1 : 0);
        pintar(aim.paso(dt, am), pan.paso(dt, pm), cz, mx.paso(dt, fijo ? tx : mx.x), my.paso(dt, fijo ? ty : my.x), fijo, pupila.paso(dt, fijo ? 0.72 : 1));
        fl = Math.max(0, fl - dt * 3); flash.style.opacity = (fl * 0.7).toFixed(3);
        pop.paso(dt);
      },
      momento: function () { t0 = reloj; t.ok = 0; pop.ver(0); },
      toque: function () { if (quietud()) { t.quieto(); return; } fl = 1; aim.v += 60; t.momento(); },
      aviso: function () { return 'Pedido completo recibido'; },
      quieto: function () {
        t0 = -1; fl = 0; flash.style.opacity = 0; u = ac.offsetWidth / 330 || 1;
        aim.x = apuntar(DEF[0], DEF[1]); aim.v = 0; pan.x = 0.2; pan.v = 0; cierre.x = 1; cierre.v = 0; mx.x = DEF[0]; my.x = DEF[1]; pupila.x = 0.72; fijoAntes = true;
        pintar(aim.x, pan.x, 1, DEF[0], DEF[1], true, 0.72); pop.fijar(1);
      }
    };
    u = ac.offsetWidth / 330 || 1;
    pintar(30, 0, 0, DEF[0], DEF[1], false, 1); pop.fijar(0);
    return t;
  };

  /* Garajeo: el sillón tiene su video; se reproduce, gira y lleva a WhatsApp.
     El giro son 8 fotogramas horneados de un sillón modelado en 3D (misma
     cámara elevada que Giro 360), fundidos entre sí: gira con volumen. */
  var GA = { n: 8, w: 240, h: 200, cx: 120, cy: 184, k: 116, dc: 9 };
  function gaSpec(i) {
    var th = i * 360 / GA.n * Math.PI / 180, co = Math.cos(th), se = Math.sin(th);
    function P(p) { return giProy(p, co, se, GA); }
    function caja(x0, x1, y0, y1, z0, z1, rad) {
      var ps = [];
      [x0 + rad, x1 - rad].forEach(function (x) { [y0 + rad, y1 - rad].forEach(function (y) { [z0 + rad, z1 - rad].forEach(function (z) { ps.push([x, y, z]); }); }); });
      return { ps: ps, rad: rad, cen: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] };
    }
    var patas = [];
    [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) { patas.push(caja(sx * 0.6 - 0.05, sx * 0.6 + 0.05, 0, 0.4, sz * 0.3 - 0.05, sz * 0.3 + 0.05, 0.03)); }); });
    var piezas = [
      { c: '#FF8B7B', r: 38, k: 0.8, g: 1.05, cajas: [caja(-0.78, 0.78, 0.36, 1.25, -0.44, -0.14, 0.15)], sesgo: 0 },
      { c: '#FF9E90', r: 24, k: 0.8, cajas: [caja(-0.6, 0.6, 0.36, 0.62, -0.2, 0.44, 0.12)], sesgo: 0 },
      { c: '#F2725F', r: 22, k: 0.85, cajas: [caja(-0.88, -0.58, 0.36, 0.9, -0.44, 0.44, 0.13)], sesgo: 0.16 },
      { c: '#F2725F', r: 22, k: 0.85, cajas: [caja(0.58, 0.88, 0.36, 0.9, -0.44, 0.44, 0.13)], sesgo: 0.16 }
    ];
    /* de atrás hacia adelante según la profundidad de cada pieza en este ángulo */
    piezas.forEach(function (p) { p.d = P(p.cajas[0].cen)[2] + p.sesgo; });
    piezas.sort(function (a, b) { return a.d - b.d; });
    piezas.unshift({ c: '#8A5A3C', r: 6, k: 0.8, cajas: patas });
    return { w: GA.w, h: GA.h, alisar: 2.6, partes: piezas.map(function (p) {
      return { c: p.c, r: p.r, k: p.k, g: p.g, f: function (c) { p.cajas.forEach(function (b) { poli(c, casco(b.ps.map(P)), b.rad * GA.k); }); } };
    }) };
  }
  CONSTRUCTORES.garajeo = function (raiz) {
    var sombra = piezaBase(raiz);
    var si = toyEl(raiz, 'g-sillon ctr'); si.style.aspectRatio = GA.w + ' / ' + GA.h;
    var fotos = crear('span', 'g-fotos', si), cvs = [], hay = [], n;
    for (n = 0; n < GA.n; n++) { var cv = crear('canvas', 'spr g-foto', fotos); cv.width = cv.height = 1; cvs.push(cv); hay.push(false); }
    var play = toyEl(si, 'g-play'); montar(play, 'g_play');
    var barra = crear('span', 'g-barra', raiz, '<i></i>'); barra.setAttribute('aria-hidden', 'true');
    var relleno = $('i', barra);
    var precio = burbuja(raiz, 'g-precio clara', '$ 85.000');
    var wa = burbuja(raiz, 'g-wa menta', 'Consultar por WhatsApp');
    var pp = new Pop(play), pw = new Pop(wa), pz = new Pop(precio);
    var c = new Cuerpo(si, { sombra: sombra, inc: 9, amp: 3 });
    var t0 = -1, rect, pl = [0, 0], col = new Muelle(40, 3), vistos = [-1, -1];
    /* horneado: el fotograma de frente primero, los otros siete detrás, uno por vez */
    var tam = 0, gen = 0, horneando = false, FACTOR = MOVIL ? 0.85 : 1;
    function siguiente() {
      if (horneando || !tam) return;
      var i = -1; for (var k = 0; k < GA.n; k++) if (!hay[k] || hay[k] !== gen) { i = k; break; }
      if (i < 0) return;
      horneando = true; var g = gen;
      pasosHorneado(gaSpec(i), tam, FACTOR, function (cv) {
        horneando = false;
        if (g === gen) { volcar(cvs[i], cv); hay[i] = gen; mostrar(angulo); }
        siguiente();
      }).forEach(function (f) { encolar(f); });
    }
    function medir() {
      var w = si.clientWidth;
      if (!w || (tam && Math.abs(w - tam) / tam < 0.22)) return;
      tam = w; gen++; horneando = false; siguiente();
    }
    var tMedir = 0;
    window.addEventListener('resize', function () { clearTimeout(tMedir); tMedir = setTimeout(medir, 280); });
    function cerca(i) {
      for (var d = 0; d <= GA.n / 2; d++) {
        if (hay[(i + d) % GA.n]) return (i + d) % GA.n;
        if (hay[(i - d + GA.n) % GA.n]) return (i - d + GA.n) % GA.n;
      }
      return -1;
    }
    var angulo = 0;
    function mostrar(a) {
      angulo = a;
      var f = (a / (360 / GA.n)) % GA.n; if (f < 0) f += GA.n;
      /* con 8 fotogramas el fundido se concentra en el cambio: casi siempre se ve uno solo, nítido */
      var i0 = Math.floor(f), tf = suave(0.3, 0.7, f - i0), i1 = (i0 + 1) % GA.n, base, otro, op = 0;
      if (tf < 0.5) { base = cerca(i0); otro = cerca(i1); op = tf; } else { base = cerca(i1); otro = cerca(i0); op = 1 - tf; }
      if (otro === base) otro = -1;
      vistos.forEach(function (j) { if (j >= 0 && j !== base && j !== otro) cvs[j].style.opacity = 0; });
      if (base >= 0) { cvs[base].style.opacity = 1; cvs[base].style.zIndex = 1; }
      if (otro >= 0) { cvs[otro].style.opacity = op.toFixed(3); cvs[otro].style.zIndex = 2; }
      vistos = [base, otro];
    }
    var t = {
      leer: function () { rect = raiz.getBoundingClientRect(); pl = local(rect); },
      paso: function (tt, dt) {
        var prog = 0;
        if (t0 >= 0) {
          var f = tt - t0;
          pp.ver(f < 0.25 || f > 2.5);
          prog = clamp((f - 0.3) / 2.4, 0, 1);
          mostrar(suave(0.4, 2.4, f) * 360);
          if (f > 2.5 && !t.fin) { t.fin = 1; c.saltar(420); pw.ver(1); pp.ver(1); col.v += 60; }
          if (f > 2.9) { t0 = -1; mostrar(0); }
          relleno.style.transform = 'scaleX(' + prog.toFixed(3) + ')';
        }
        var sz = Math.max(0, pz.m.paso(dt, pz.meta));
        precio.style.transform = 'rotate(' + f2(col.paso(dt, Math.sin(tt * 1.3) * 3)) + 'deg) scale(' + sz.toFixed(3) + ')';
        precio.style.opacity = Math.min(1, sz * 1.7).toFixed(3);
        c.paso(tt, dt, pl[0], pl[1]); pp.paso(dt); pw.paso(dt);
      },
      momento: function () { t0 = reloj; t.fin = 0; pw.ver(0); pz.ver(1); pp.m.v += 4; },
      toque: function () { if (quietud()) { t.quieto(); return; } t.momento(); },
      aviso: function () { return 'Video del sillón: $ 85.000. Consultar por WhatsApp'; },
      quieto: function () { t0 = -1; mostrar(0); c.quieto(); pp.fijar(1); pw.fijar(1); pz.fijar(1); precio.style.transform = 'rotate(-3deg)'; relleno.style.transform = 'scaleX(1)'; }
    };
    pp.fijar(1); pw.fijar(0); pz.fijar(REDUCIDO ? 1 : 0); precio.style.opacity = REDUCIDO ? 1 : 0; c.paso(0, 0);
    medir(); mostrar(0);
    return t;
  };

  /* Giro 360: el producto es una secuencia de fotos, así que se cuenta así.
     El auto se modela con primitivas 3D (carrocería, cabina, cuatro ruedas,
     faros), se proyecta desde una cámara elevada 12° y cada ángulo se hornea
     con el inflador como una foto. Al girar se funden las fotos vecinas. */
  var GI = { n: 24, w: 300, h: 140, cx: 150, cy: 103, k: 52, dc: 11, rest: -34 };
  var GI_CP = Math.cos(12 * Math.PI / 180), GI_SP = Math.sin(12 * Math.PI / 180);
  function giRot(p, co, se) { return [p[0] * co + p[2] * se, p[1], -p[0] * se + p[2] * co]; }
  function giProy(p, co, se, cam) {
    cam = cam || GI;
    var r = giRot(p, co, se), sy = r[1] * GI_CP - r[2] * GI_SP, d = r[1] * GI_SP + r[2] * GI_CP, k = cam.k * cam.dc / (cam.dc - d);
    return [cam.cx + r[0] * k, cam.cy - sy * k, d];
  }
  /* cuánto mira hacia la cámara una cara con esta normal (1 de frente, 0 de canto) */
  function giMira(n, co, se) { var r = giRot(n, co, se); return r[1] * GI_SP + r[2] * GI_CP; }
  function casco(ps) {
    ps = ps.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cruz(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = [], i;
    for (i = 0; i < ps.length; i++) { while (lo.length >= 2 && cruz(lo[lo.length - 2], lo[lo.length - 1], ps[i]) <= 0) lo.pop(); lo.push(ps[i]); }
    for (i = ps.length - 1; i >= 0; i--) { while (up.length >= 2 && cruz(up[up.length - 2], up[up.length - 1], ps[i]) <= 0) up.pop(); up.push(ps[i]); }
    up.pop(); lo.pop(); return lo.concat(up);
  }
  /* polígono con esquinas redondeadas: relleno más un trazo redondo del radio */
  function poli(c, ps, rad) {
    c.beginPath(); ps.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath(); c.fill();
    if (rad) { c.strokeStyle = c.fillStyle; c.lineWidth = rad * 2; c.lineJoin = 'round'; c.stroke(); }
  }
  function giAro(cx, cy, cz, R, n, eje) {
    var ps = [];
    for (var a = 0; a < n; a++) { var an = a / n * 6.2832, u = Math.cos(an) * R, v = Math.sin(an) * R; ps.push(eje === 'x' ? [cx, cy + v, cz + u] : [cx + u, cy + v, cz]); }
    return ps;
  }
  function giSpec(i) {
    var th = (GI.rest + i * 360 / GI.n) * Math.PI / 180, co = Math.cos(th), se = Math.sin(th);
    function P(p) { return giProy(p, co, se); }
    var cuerpo = [], cabina = [], RC = 0.2;
    [-1, 1].forEach(function (sz) {
      /* cuña: el capó más bajo que la cola; las medidas ya descuentan el redondeo */
      cuerpo.push([1.86, 0.5, sz * 0.68], [-1.86, 0.5, sz * 0.68], [1.86, 0.62, sz * 0.68], [1.1, 0.75, sz * 0.68], [-1.86, 0.78, sz * 0.68], [-0.9, 0.82, sz * 0.68]);
      cabina.push([-1.2, 0.9, sz * 0.7], [0.7, 0.9, sz * 0.7], [0.16, 1.33, sz * 0.56], [-0.9, 1.33, sz * 0.56]);
    });
    var lado = giMira([0, 0, 1], co, se), punta = giMira([1, 0, 0], co, se);
    var atras = [], delante = [];
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        var cx = sx * 1.3, ps = [];
        giAro(cx, 0.36, sz * 0.54, 0.36, 18).concat(giAro(cx, 0.36, sz * 0.84, 0.36, 18)).forEach(function (p) { ps.push(P(p)); });
        var r = { sz: sz, cx: cx, borde: casco(ps) };
        /* la rueda va delante de la carrocería si su costado mira a la cámara; de casi frente, la del fondo queda tras el guardabarros */
        (sz * lado > 0.25 && (sx * punta > -0.05 || sz * lado > 0.45) ? delante : atras).push(r);
      });
    });
    /* ventanas: cada cara de la cabina que mira a la cámara lleva su vidrio */
    function cara(a, b, c2, d, u0, u1, v0, v1) {
      function en(u, v) { var x = [0, 1, 2].map(function (k) { var ab = a[k] + (b[k] - a[k]) * u, dc = d[k] + (c2[k] - d[k]) * u; return ab + (dc - ab) * v; }); return P(x); }
      return [en(u0, v0), en(u1, v0), en(u1, v1), en(u0, v1)];
    }
    var vid = [];
    [-1, 1].forEach(function (sz) {
      if (sz * lado <= 0.06) return;
      var a = [-1.2, 0.9, sz * 0.7], b = [0.7, 0.9, sz * 0.7], c2 = [0.16, 1.33, sz * 0.56], d = [-0.9, 1.33, sz * 0.56];
      vid.push(cara(a, b, c2, d, 0.1, 0.47, 0.2, 0.84), cara(a, b, c2, d, 0.53, 0.9, 0.2, 0.84));
    });
    if (punta > 0.06) vid.push(cara([0.7, 0.9, -0.7], [0.7, 0.9, 0.7], [0.16, 1.33, 0.56], [0.16, 1.33, -0.56], 0.08, 0.92, 0.18, 0.86));
    if (punta < -0.06) vid.push(cara([-1.2, 0.9, 0.7], [-1.2, 0.9, -0.7], [-0.9, 1.33, -0.56], [-0.9, 1.33, 0.56], 0.1, 0.9, 0.2, 0.84));
    var partes = [];
    if (atras.length) partes.push({ c: '#24313F', r: 9, k: 0.85, f: function (c) { atras.forEach(function (r) { poli(c, r.borde, 1.2); }); } });
    partes.push({ c: '#FF6F61', r: 28, k: 0.8, g: 1.15, f: function (c) { poli(c, casco(cuerpo.map(P)), RC * GI.k); } });
    partes.push({ c: '#FF6F61', r: 14, k: 0.6, g: 1.15, sobre: 1, f: function (c) { poli(c, casco(cabina.map(P)), 0.12 * GI.k); } });
    if (vid.length) partes.push({ c: '#2B4A66', r: 6, k: 0.45, sobre: 1, g: 1.35, f: function (c) { vid.forEach(function (v) { poli(c, v, 2.2); }); } });
    if (delante.length) {
      partes.push({ c: '#24313F', r: 9, k: 0.85, f: function (c) { delante.forEach(function (r) { poli(c, r.borde, 1.2); }); } });
      partes.push({ c: '#DCE5EE', r: 4, k: 0.8, sobre: 1, f: function (c) { delante.forEach(function (r) { poli(c, giAro(r.cx, 0.36, r.sz * 0.85, 0.17, 14, 'z').map(P), 0.8); }); } });
    }
    return { w: GI.w, h: GI.h, alisar: 3.2, partes: partes, deco: function (c) {
      var x = 1.86 + RC;
      if (punta > -0.04) {
        c.fillStyle = '#C8463A'; poli(c, [[x, 0.42, -0.36], [x, 0.42, 0.36], [x, 0.52, 0.36], [x, 0.52, -0.36]].map(P), 1.6);
        c.fillStyle = '#FFF8DC'; [-1, 1].forEach(function (sz) { poli(c, giAro(x, 0.6, sz * 0.56, 0.11, 12, 'x').map(P), 0.9); });
      }
      if (punta < 0.04) {
        c.fillStyle = '#B5352A'; [-1, 1].forEach(function (sz) { poli(c, [[-x, 0.64, sz * 0.48], [-x, 0.64, sz * 0.7], [-x, 0.74, sz * 0.7], [-x, 0.74, sz * 0.48]].map(P), 1.4); });
      }
    } };
  }
  /* huella en el piso para las sombras: ruedas (contacto) y carrocería (ambiente) */
  function giHuella(gr) {
    var th = (GI.rest + gr) * Math.PI / 180, co = Math.cos(th), se = Math.sin(th);
    function caja(ps) {
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      ps.forEach(function (p) { var q = giProy(p, co, se); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
      return [x0, y0, x1, y1];
    }
    return {
      amb: caja([[2.15, 0, 0.95], [2.15, 0, -0.95], [-2.15, 0, 0.95], [-2.15, 0, -0.95]]),
      con: caja([[1.5, 0, 0.8], [1.5, 0, -0.8], [-1.5, 0, 0.8], [-1.5, 0, -0.8]])
    };
  }

  CONSTRUCTORES.giro = function (raiz) {
    crear('span', 'gi-luz', raiz).setAttribute('aria-hidden', 'true');
    var auto = toyEl(raiz, 'gi-auto ctr');
    auto.style.aspectRatio = GI.w + ' / ' + GI.h;
    var sAmb = crear('span', 'gi-sombra amb', auto), sCon = crear('span', 'gi-sombra con', auto);
    var fotos = crear('span', 'gi-fotos', auto), cvs = [], hay = [], listos = [], n;
    for (n = 0; n < GI.n; n++) { var cv = crear('canvas', 'spr gi-foto', fotos); cv.width = cv.height = 1; cvs.push(cv); hay.push(false); listos.push(false); }
    var etiqueta = burbuja(raiz, 'gi-grados clara', '<span class="num">Foto 1 de ' + GI.n + '</span>');
    var pg = new Pop(etiqueta), num = $('span', etiqueta);
    var tira = crear('span', 'gi-tira', raiz, new Array(GI.n + 1).join('<i></i>')); tira.setAttribute('aria-hidden', 'true');
    var marcas = $$('i', tira);
    var c = new Cuerpo(auto, { inc: 0, amp: 0, respira: 0 });
    var th = new Muelle(70, 15, 0), meta = 0, t0 = -1, rect, pl = [0, 0, false], ultimo = -1, vistos = [-1, -1], esperaDemo = false;

    /* horneado: una foto detrás de otra; la primera ya, el resto solo cuando la tarjeta está cerca */
    var tam = 0, gen = 0, horneando = false, cercano = false, FACTOR = MOVIL ? 0.85 : 1;
    function siguiente() {
      if (horneando || !tam) return;
      var i = listos.indexOf(false);
      if (i < 0) { if (esperaDemo && t.visible && !quietud()) { esperaDemo = false; t.momento(); arrancar(); } return; }
      if (i > 0 && !cercano) return;
      horneando = true; var g = gen;
      pasosHorneado(giSpec(i), tam, FACTOR, function (cv) {
        horneando = false;
        if (g === gen) { volcar(cvs[i], cv); hay[i] = listos[i] = true; ultimo = -1; mostrar(th.x); }
        siguiente();
      }).forEach(function (f) { encolar(f); });
    }
    function medir() {
      var w = auto.clientWidth;
      if (!w || (tam && Math.abs(w - tam) / tam < 0.22)) return;
      tam = w; gen++; horneando = false; listos = listos.map(function () { return false; }); siguiente();
    }
    var tMedir = 0;
    window.addEventListener('resize', function () { clearTimeout(tMedir); tMedir = setTimeout(medir, 280); });
    var ioCerca = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { cercano = true; ioCerca.disconnect(); siguiente(); }
    }, { rootMargin: '360px 0px' });
    ioCerca.observe(raiz);

    function cerca(i) {
      for (var d = 0; d < GI.n / 2 + 1; d++) {
        if (hay[(i + d) % GI.n]) return (i + d) % GI.n;
        if (hay[(i - d + GI.n) % GI.n]) return (i - d + GI.n) % GI.n;
      }
      return -1;
    }
    function sombra(el, b, esc, alto) {
      var u = tam / GI.w, w = (b[2] - b[0]) * esc * u, h = Math.max(b[3] - b[1], alto) * u * 1.25;
      el.style.transform = 'translate(' + f2((b[0] + b[2]) / 2 * u - w / 2) + 'px,' + f2((b[1] + b[3]) / 2 * u - h / 2) + 'px) scale(' + (w / 100).toFixed(3) + ',' + (h / 100).toFixed(3) + ')';
    }
    function mostrar(a) {
      var f = (a / (360 / GI.n)) % GI.n; if (f < 0) f += GI.n;
      var i0 = Math.floor(f), tf = f - i0, i1 = (i0 + 1) % GI.n, base, otro, op = 0;
      raiz.classList.toggle('gi-fundir', quietud());
      if (quietud()) { base = cerca(Math.round(f) % GI.n); otro = -1; }
      else if (tf < 0.5) { base = cerca(i0); otro = cerca(i1); op = tf; }
      else { base = cerca(i1); otro = cerca(i0); op = 1 - tf; }
      if (otro === base) otro = -1;
      vistos.forEach(function (j) { if (j >= 0 && j !== base && j !== otro) cvs[j].style.opacity = 0; });
      if (base >= 0) { cvs[base].style.opacity = 1; cvs[base].style.zIndex = 1; }
      if (otro >= 0) { cvs[otro].style.opacity = op.toFixed(3); cvs[otro].style.zIndex = 2; }
      vistos = [base, otro];
      var k = Math.round(f) % GI.n;
      if (k !== ultimo) {
        if (ultimo >= 0 && marcas[ultimo]) marcas[ultimo].classList.remove('on');
        marcas[k].classList.add('on'); ultimo = k;
        num.textContent = 'Foto ' + (k + 1) + ' de ' + GI.n;
      }
      if (tam && base >= 0) {
        var hu = giHuella(a);
        sombra(sAmb, hu.amb, 1.12, 22); sombra(sCon, hu.con, 1.02, 9);
        sAmb.style.opacity = sCon.style.opacity = 1;
      }
    }
    var t = {
      leer: function () { rect = raiz.getBoundingClientRect(); pl = local(rect, 0); },
      paso: function (tt, dt) {
        if (t0 >= 0) {
          /* una vuelta que arranca con impulso y frena hasta quedarse quieta */
          var fr = clamp((tt - t0) / 3.4, 0, 1);
          meta = 360 * (1 - Math.pow(1 - fr, 2.6)) * suave(0, 0.12, fr);
          if (fr >= 1 && Math.abs(th.x - 360) < 0.4) { t0 = -1; meta = 0; th.x -= 360; }
        } else if (pl[2]) meta = Math.round((pl[0] + 1) / 2 * GI.n) * (360 / GI.n); /* se detiene siempre en una foto entera */
        mostrar(th.paso(dt, meta));
        c.paso(tt, dt, 0, 0); pg.paso(dt);
      },
      momento: function () {
        pg.ver(1);
        if (listos.indexOf(false) >= 0) { esperaDemo = true; return; }
        th.x = ((th.x % 360) + 360) % 360; t0 = reloj;
      },
      toque: function () {
        if (quietud()) { t.quieto(true); return; }
        c.golpe(0.8);
        if (t0 < 0) { th.x = ((th.x % 360) + 360) % 360; th.v = 0; t0 = reloj; esperaDemo = false; }
      },
      aviso: function () { return quietud() ? 'Auto en la foto ' + (ultimo + 1) + ' de ' + GI.n : 'El auto da una vuelta completa de 360°'; },
      quieto: function (av) {
        t0 = -1; esperaDemo = false; th.v = 0;
        th.x = av ? Math.round(th.x / 15) * 15 + 45 : 0; th.x %= 360; meta = th.x;
        mostrar(th.x); c.quieto(); pg.fijar(1);
      }
    };
    /* sin bucle (movimiento reducido o pausa) el cursor elige la foto y el cambio llega con un fundido */
    raiz.addEventListener('pointermove', function (e) {
      if (!quietud()) return;
      var r = raiz.getBoundingClientRect(), a = Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * GI.n) % GI.n * (360 / GI.n);
      if (a !== th.x) { th.x = meta = a; th.v = 0; mostrar(a); pg.fijar(1); }
    });
    c.paso(0, 0); pg.fijar(0);
    medir(); mostrar(0);
    return t;
  };

  /* Altiva Motors: la moto entra a la vitrina, frena (la suspensión se hunde y
     rebota), se enciende el foco, cruza el reflejo del cristal y alguien pregunta por ella */
  CONSTRUCTORES.altiva = function (raiz) {
    var haz = crear('span', 'al-haz', raiz), charco = crear('span', 'al-charco', raiz);
    haz.setAttribute('aria-hidden', 'true'); charco.setAttribute('aria-hidden', 'true');
    var sombra = piezaBase(raiz);
    var moto = toyEl(raiz, 'al-moto ctr');
    moto.style.aspectRatio = '300 / 190';
    var ruedas = ['at', 'de'].map(function (lado) {
      var r = crear('span', 'al-rueda ' + lado, moto), giro = crear('span', 'al-giro', r);
      montar(crear('span', 'al-capa', giro), 'al_llanta');
      var rayos = crear('span', 'al-capa', giro); montar(rayos, 'al_rayos');
      var borroso = crear('span', 'al-borroso', giro);
      return { el: r, giro: giro, rayos: rayos, borroso: borroso };
    });
    var humos = [0, 1, 2, 3].map(function () { return { el: crear('span', 'al-humo', moto), vida: 1, x0: 0 }; });
    /* las botellas de la horquilla y el guardabarros van detrás del cuerpo, así la etiqueta queda delante */
    var horq = crear('span', 'al-horq', moto); montar(horq, 'al_horq');
    var cuerpo = crear('span', 'al-cuerpo', moto); montar(cuerpo, 'al_cuerpo');
    var faro = crear('span', 'al-faro', cuerpo);
    var etiqueta = crear('span', 'al-etiqueta', cuerpo, '<b>Altiva</b>');
    var vidrio = crear('span', 'al-vidrio', raiz); vidrio.setAttribute('aria-hidden', 'true');
    var bur = burbuja(raiz, 'al-burbuja menta', '¿Sigue disponible?');
    var pop = new Pop(bur);
    var c = new Cuerpo(moto, { sombra: sombra, inc: 0, amp: 0, respira: 0 });
    var x = new Muelle(34, 11, REDUCIDO ? 0 : -900), metaX = REDUCIDO ? 0 : -900, vPrev = 0, rect, pl = [0, 0, false], ancho = 300, rw = 40, salida = -1;
    var susp = new Muelle(150, 7), pend = new Muelle(26, 3.2), foco = new Muelle(40, 12), vidrioT = -1, humoT = 0;
    function luz(v) { haz.style.opacity = (v * 0.9).toFixed(3); charco.style.opacity = v.toFixed(3); }
    var t = {
      leer: function () { rect = raiz.getBoundingClientRect(); pl = local(rect, 0); ancho = rect.width; rw = ruedas[0].el.offsetWidth / 2 || 40; },
      paso: function (tt, dt) {
        if (salida >= 0 && x.x > ancho * 0.95) { salida = -1; x.x = -ancho; x.v = 0; metaX = 0; }
        var px = x.paso(dt, metaX), acc = dt ? (x.v - vPrev) / dt : 0; vPrev = x.v;
        var vel = Math.abs(x.v);
        /* al frenar el peso se va adelante: la horquilla se hunde con resorte y rebota */
        var frena = x.v > 0 && acc < 0 ? clamp(-acc / 700, 0, 1.2) : 0;
        var cmp = susp.paso(dt, frena);
        var vib = pl[2] && vel < 20 ? Math.sin(tt * 95) * 0.35 : 0;
        cuerpo.style.transform = 'translateY(' + f2(cmp * 1.6 + vib) + '%) rotate(' + f2(cmp * 2.6) + 'deg)';
        horq.style.transform = 'translateY(' + f2(vib * 0.3) + '%)';
        c.ex = px;
        if (Math.abs(px) < 3 && vel < 20 && metaX === 0 && !t.llego) { t.llego = 1; pop.ver(1); vidrioT = tt; }
        /* rayos: a velocidad se vuelven un disco borroso */
        var ang = px / rw * 57.3, b = clamp((vel / rw - 5) / 9, 0, 1);
        ruedas.forEach(function (r) { r.giro.style.transform = 'rotate(' + f2(ang) + 'deg)'; r.rayos.style.opacity = (1 - b * 0.85).toFixed(3); r.borroso.style.opacity = b.toFixed(3); });
        /* la etiqueta cuelga del manubrio y sigue de largo cuando la moto frena */
        etiqueta.style.transform = 'rotate(' + f2(pend.paso(dt, clamp(acc * 0.018, -20, 20) + Math.sin(tt * 1.3) * 2)) + 'deg)';
        luz(clamp(foco.paso(dt, metaX === 0 && px > -ancho * 0.25 ? 1 : 0), 0, 1));
        faro.style.opacity = (0.8 + Math.sin(tt * 3.1) * 0.08).toFixed(3);
        if (vidrioT >= 0) {
          var fv = (tt - vidrioT - 0.25) / 1.1;
          vidrio.style.transform = 'translateX(' + f2(-110 + clamp(fv, 0, 1) * 220) + '%)';
          if (fv > 1) vidrioT = -1;
        }
        /* bocanadas de escape: seguidas al andar, de a una con el motor en ralentí bajo el cursor */
        humoT -= dt;
        if (humoT <= 0 && (vel > 40 || pl[2])) {
          humoT = vel > 40 ? 0.16 : 0.85;
          var h = humos.filter(function (h) { return h.vida >= 1; })[0];
          if (h) { h.vida = 0; h.x0 = px; }
        }
        humos.forEach(function (h) {
          if (h.vida >= 1) return;
          h.vida = Math.min(1, h.vida + dt / 0.9);
          var v = h.vida;
          h.el.style.opacity = v >= 1 ? 0 : ((1 - v) * 0.75).toFixed(3);
          h.el.style.transform = 'translate(' + f2(h.x0 - px - v * 26) + 'px,' + f2(-v * 16) + 'px) scale(' + (0.4 + v * 1.7).toFixed(3) + ')';
        });
        c.paso(tt, dt, 0, 0); pop.paso(dt);
      },
      momento: function () { x.x = -ancho; x.v = 0; metaX = 0; t.llego = 0; pop.ver(0); foco.x = 0; vidrio.style.transform = 'translateX(-110%)'; },
      toque: function () { if (quietud()) { t.quieto(); return; } pop.ver(0); t.llego = 0; metaX = ancho * 1.2; salida = 1; },
      aviso: function () { return 'La moto vuelve a la vitrina: ¿Sigue disponible?'; },
      quieto: function () {
        salida = -1; x.x = 0; x.v = 0; metaX = 0; vPrev = 0; t.llego = 1; vidrioT = -1; c.ex = 0; c.quieto(); pop.fijar(1);
        susp.x = susp.v = 0; pend.x = 4; pend.v = 0; foco.x = 1; foco.v = 0; luz(1);
        cuerpo.style.transform = 'none'; horq.style.transform = 'none'; etiqueta.style.transform = 'rotate(4deg)'; faro.style.opacity = 0.85;
        vidrio.style.transform = 'translateX(-110%)';
        ruedas.forEach(function (r) { r.giro.style.transform = 'none'; r.rayos.style.opacity = 1; r.borroso.style.opacity = 0; });
        humos.forEach(function (h) { h.vida = 1; h.el.style.opacity = 0; });
      }
    };
    c.ex = REDUCIDO ? 0 : -900; c.paso(0, 0); pop.fijar(0); luz(REDUCIDO ? 1 : 0);
    etiqueta.style.transform = 'rotate(4deg)';
    return t;
  };

  /* ---------- momentos clave al entrar en pantalla ---------- */
  function momentoAl(el, t, umbral) {
    if (REDUCIDO) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); if (!PAUSADO) t.momento(); } });
    }, { threshold: umbral || 0.55 });
    io.observe(el);
  }

  function construirEscenario(raiz) {
    var tipo = raiz.dataset.toy, f = CONSTRUCTORES[tipo];
    if (!f) return;
    var t = f(raiz), vivo = raiz.parentNode.querySelector('.sr[aria-live]'), tAviso = 0;
    registrar(t, raiz);
    raiz.addEventListener('click', function () {
      t.toque();
      if (quietud()) { raiz.classList.remove('fundido'); void raiz.offsetWidth; raiz.classList.add('fundido'); }
      arrancar();
      /* el resultado del toque también se anuncia, cuando la escena ya terminó */
      if (vivo && t.aviso) { clearTimeout(tAviso); vivo.textContent = ''; tAviso = setTimeout(function () { vivo.textContent = t.aviso(); }, quietud() ? 80 : 1300); }
    });
    if (REDUCIDO || PAUSADO) t.quieto(false);
    if (!REDUCIDO) momentoAl(raiz, t, 0.55);
  }


  const gallery = document.querySelector('#catalogo');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function applyMotion() {
    REDUCIDO = reduceMotion.matches;
    PAUSADO = gallery.querySelector('[data-pause]').getAttribute('aria-pressed') === 'true';
    if (quietud() || !gallery.open) {
      detener();
      activos.forEach(function (t) { if (t.quieto) t.quieto(false); });
    } else arrancar();
  }
  reduceMotion.addEventListener('change', applyMotion);
  new MutationObserver(applyMotion).observe(gallery,{attributes:true,subtree:true,attributeFilter:['aria-pressed','open']});
  const near = new IntersectionObserver(entries => {
    for(const entry of entries) {
      if (!entry.isIntersecting) continue;
      near.unobserve(entry.target);
      encolar(() => construirEscenario(entry.target));
    }
  },{rootMargin:'240px 0px'});
  applyMotion();
  for (const el of gallery.querySelectorAll('[data-toy]')) near.observe(el);
})();
