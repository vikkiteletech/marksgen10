/* Christmas lights around the UPI QR (physics version).
   XL.qr(url, mode) returns the QR wrapped in a string of lights drawn on two canvases (one behind the white
   frame, one over it, so the cable weaves in and out). The cable and bulbs are a small spring simulation:
   they sway on their own, get pushed by the pointer, and bulbs glow brighter as the pointer gets near.
   mode: "on", "off" or "auto" (auto = 1 Dec to 6 Jan). Falls back to the plain <img class="qr"> when off. */
(function () {
  "use strict";
  var SIZE = 170, PAD = 14, M = 32, EX = 30;                 /* QR px, frame px, room for bulbs, extra canvas room for glow */
  var CARD = SIZE + PAD * 2, BOX = CARD + M * 2, W = BOX + EX * 2, R = 18;
  var N = 20, NPB = 6, NN = N * NPB;                          /* bulbs, wire nodes per bulb, wire nodes */
  var X0 = M, Y0 = M, X1 = M + CARD, Y1 = M + CARD;
  var COLS = [[255, 70, 200], [48, 125, 255], [44, 240, 105], [255, 236, 74], [205, 84, 255]];
  var AX = 21;                                                /* distance from the wire to the middle of a globe, px */
  var STATE = new WeakMap(), RAF = 0, LAST = 0, IDLE = 0;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function on(mode) {
    if (mode === "off") return false;
    if (mode === "on") return true;
    var d = new Date(), m = d.getMonth();
    return m === 11 || (m === 0 && d.getDate() <= 6);
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rgba(c, a, k) { k = k == null ? 1 : k; return "rgba(" + Math.round(c[0] * k) + "," + Math.round(c[1] * k) + "," + Math.round(c[2] * k) + "," + a + ")"; }

  /* the rounded square, walked clockwise from the middle of its top-left corner */
  function track() {
    var side = CARD - 2 * R, P = [], d = Math.PI / 180;
    function arc(cx, cy, a0, a1) { P.push({ len: R * Math.abs(a1 - a0), at: function (t) { var a = a0 + (a1 - a0) * t; return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) }; } }); }
    function line(x0, y0, x1, y1, nx, ny) { P.push({ len: side, at: function (t) { return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, nx: nx, ny: ny }; } }); }
    arc(X0 + R, Y0 + R, 225 * d, 270 * d); line(X0 + R, Y0, X1 - R, Y0, 0, -1);
    arc(X1 - R, Y0 + R, 270 * d, 360 * d); line(X1, Y0 + R, X1, Y1 - R, 1, 0);
    arc(X1 - R, Y1 - R, 0, 90 * d); line(X1 - R, Y1, X0 + R, Y1, 0, 1);
    arc(X0 + R, Y1 - R, 90 * d, 180 * d); line(X0, Y1 - R, X0, Y0 + R, -1, 0);
    arc(X0 + R, Y0 + R, 180 * d, 225 * d);
    var L = 0; P.forEach(function (p) { p.s0 = L; L += p.len; });
    return function (s) {
      s = ((s % L) + L) % L;
      for (var i = 0; i < P.length; i++) { var p = P[i]; if (s <= p.s0 + p.len || i === P.length - 1) return p.at(clamp((s - p.s0) / p.len, 0, 1)); }
    };
  }
  var TL = 0;
  function layout() {                                           /* rest position of every wire node, computed once */
    if (TL) return TL;
    var at = track(), Lp = 4 * (CARD - 2 * R) + 2 * Math.PI * R, per = Lp / N, o = { rx: [], ry: [], nx: [], ny: [], ro: [], bulb: [] };
    for (var k = 0; k < NN; k++) {
      var s = k * Lp / NN, p = at(s), off = 0.8 + 5.2 * Math.cos(2 * Math.PI * s / per);   /* swings from 6px outside the frame to 4.4px over it */
      o.rx.push(p.x + p.nx * off); o.ry.push(p.y + p.ny * off); o.nx.push(p.nx); o.ny.push(p.ny); o.ro.push(off);
    }
    o.front = [];                                               /* every other dip passes over the frame, the rest tuck behind it */
    for (var i = 0; i < N; i += 2) {
      var a = 1e9, b = -1;
      for (var j = i * NPB; j <= i * NPB + NPB; j++) if (o.ro[j % NN] < 0.6) { a = Math.min(a, j); b = Math.max(b, j); }
      if (b > a) o.front.push([a - 1, b + 1]);
    }
    for (var q = 0; q < N; q++) {                                /* bulbs sit inline with the cable, like the real thing, leaning outward by a random amount */
      var k0 = q * NPB, tx = o.rx[(k0 + 1) % NN] - o.rx[(k0 + NN - 1) % NN], ty = o.ry[(k0 + 1) % NN] - o.ry[(k0 + NN - 1) % NN], tl = Math.hypot(tx, ty) || 1, sg = 1, a = (12 + ((q * 29) % 41)) * Math.PI / 180;
      tx /= tl; ty /= tl;
      o.bulb.push({ k: k0, phi: Math.atan2(ty * sg * Math.cos(a) + o.ny[k0] * Math.sin(a), tx * sg * Math.cos(a) + o.nx[k0] * Math.sin(a)), col: COLS[(q * 3 + (q >> 2)) % COLS.length] });
    }
    return (TL = o);
  }

  function init(el) {
    var G = layout(), S = { el: el, G: G, dpr: Math.min(2, window.devicePixelRatio || 1), vis: true, t0: 0,
      dx: new Float32Array(NN), dy: new Float32Array(NN), vx: new Float32Array(NN), vy: new Float32Array(NN), X: new Float32Array(NN), Y: new Float32Array(NN),
      th: new Float32Array(N), om: new Float32Array(N), I: new Float32Array(N).fill(0.8), hv: new Float32Array(N), pvl: new Float32Array(N),
      px: -999, py: -999, ptime: 0, ptr: false, red: !!(window.matchMedia && matchMedia("(prefers-reduced-motion:reduce)").matches) };
    var cs = el.querySelectorAll("canvas");
    S.bc = cs[0].getContext("2d"); S.fc = cs[1].getContext("2d");
    for (var i = 0; i < 2; i++) { cs[i].width = cs[i].height = Math.round(W * S.dpr); }
    function pos(e) { var r = el.getBoundingClientRect(), k = BOX / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; }
    function push(e) {
      var p = pos(e), now = performance.now(), dt = Math.max(1, now - (S.ptime || now - 16)), pvx = (p[0] - S.px) / dt, pvy = (p[1] - S.py) / dt;
      if (S.px < -900) pvx = pvy = 0;
      pvx = clamp(pvx, -3, 3); pvy = clamp(pvy, -3, 3);
      S.px = p[0]; S.py = p[1]; S.ptime = now; S.ptr = true;
      if (S.red) return;
      for (var k = 0; k < NN; k++) {                           /* sweep the cable with the pointer */
        var ddx = S.X[k] - S.px, ddy = S.Y[k] - S.py, d = Math.sqrt(ddx * ddx + ddy * ddy);
        if (d < 46) { var w = 1 - d / 46; S.vx[k] += pvx * w * 70; S.vy[k] += pvy * w * 70; }
      }
      for (var b = 0; b < N; b++) {                            /* and swing the bulbs */
        var bl = G.bulb[b], cx = S.X[bl.k], cy = S.Y[bl.k], ph = bl.phi + S.th[b], d2 = Math.hypot(cx + Math.cos(ph) * AX - S.px, cy + Math.sin(ph) * AX - S.py);
        if (d2 < 52) S.om[b] += (pvx * -Math.sin(ph) + pvy * Math.cos(ph)) * (1 - d2 / 52) * 4;
      }
    }
    function leave() { S.ptr = false; S.px = S.py = -999; S.ptime = 0; }
    el.addEventListener("pointermove", push); el.addEventListener("pointerdown", push);
    el.addEventListener("pointerleave", leave); el.addEventListener("pointercancel", leave);
    el.addEventListener("pointerup", function (e) { if (e.pointerType !== "mouse") setTimeout(leave, 700); });
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { S.vis = en[0].isIntersecting; }).observe(el);
    for (var k = 0; k < NN; k++) { S.X[k] = G.rx[k]; S.Y[k] = G.ry[k]; }
    return S;
  }

  function step(S, dt, t) {
    var G = S.G, dx = S.dx, dy = S.dy, vx = S.vx, vy = S.vy, k, b;
    if (!S.red) {
      for (k = 0; k < NN; k++) {
        var pk = (k + NN - 1) % NN, nk = (k + 1) % NN;
        var br = Math.sin(t * 1.1 + k * 0.31) * 2.4 + Math.sin(t * 0.55 + k * 0.11) * 1.6;
        var ax = -70 * dx[k] - 5.5 * vx[k] + 60 * ((dx[pk] + dx[nk]) * 0.5 - dx[k]) + G.nx[k] * br;
        var ay = -70 * dy[k] - 5.5 * vy[k] + 60 * ((dy[pk] + dy[nk]) * 0.5 - dy[k]) + G.ny[k] * br;
        if (S.ptr) {                                           /* gentle hold-off while the pointer rests on the cable */
          var ex = G.rx[k] + dx[k] - S.px, ey = G.ry[k] + dy[k] - S.py, d = Math.sqrt(ex * ex + ey * ey);
          if (d < 30 && d > 0.01) { var w = 1 - d / 30; ax += ex / d * w * w * 500; ay += ey / d * w * w * 500; }
        }
        vx[k] += ax * dt; vy[k] += ay * dt;
      }
      for (k = 0; k < NN; k++) {
        dx[k] += vx[k] * dt; dy[k] += vy[k] * dt;
        var m = Math.sqrt(dx[k] * dx[k] + dy[k] * dy[k]);       /* never wander far enough to cover the QR */
        if (m > 7) { dx[k] *= 7 / m; dy[k] *= 7 / m; }
      }
    }
    for (k = 0; k < NN; k++) { S.X[k] = G.rx[k] + dx[k]; S.Y[k] = G.ry[k] + dy[k]; }
    for (b = 0; b < N; b++) {
      var bl = G.bulb[b], kk = bl.k, ph = bl.phi + S.th[b], lat = vx[kk] * -Math.sin(ph) + vy[kk] * Math.cos(ph);
      if (!S.red) {
        S.om[b] += (-38 * S.th[b] - 2.2 * S.om[b] + Math.sin(t * 1.3 + b * 1.9) * 1.1) * dt - (lat - S.pvl[b]) * 0.03;
        S.th[b] = clamp(S.th[b] + S.om[b] * dt, -1.1, 1.1);
      }
      S.pvl[b] = lat;
      var cx = S.X[kk] + Math.cos(ph) * AX, cy = S.Y[kk] + Math.sin(ph) * AX, h = 0;
      if (S.ptr) { var dd = Math.hypot(cx - S.px, cy - S.py); h = dd < 15 ? 1 : clamp(1 - (dd - 15) / 40, 0, 1) * 0.55; }
      S.hv[b] += (h - S.hv[b]) * (1 - Math.exp(-dt * 8));
      var base = S.red ? 0.95 : 0.93 + 0.1 * Math.sin(t * (1.1 + 0.07 * (b % 5)) + b * 1.7);
      S.I[b] += (base + S.hv[b] * 1.05 - S.I[b]) * (1 - Math.exp(-dt * 9));
    }
  }

  function loopPath(c, X, Y) {
    var mx = (X[NN - 1] + X[0]) / 2, my = (Y[NN - 1] + Y[0]) / 2;
    c.beginPath(); c.moveTo(mx, my);
    for (var k = 0; k < NN; k++) { var k1 = (k + 1) % NN; c.quadraticCurveTo(X[k], Y[k], (X[k] + X[k1]) / 2, (Y[k] + Y[k1]) / 2); }
    c.closePath();
  }
  function runPath(c, X, Y, a, b) {
    c.beginPath(); c.moveTo(X[a % NN], Y[a % NN]);
    for (var k = a + 1; k < b; k++) { var i = k % NN, j = (k + 1) % NN; c.quadraticCurveTo(X[i], Y[i], (X[i] + X[j]) / 2, (Y[i] + Y[j]) / 2); }
    c.lineTo(X[b % NN], Y[b % NN]);
  }
  function cable(c, path) {
    c.lineCap = c.lineJoin = "round";
    path(); c.strokeStyle = "rgba(0,0,0,.45)"; c.lineWidth = 2.1; c.stroke();
    path(); c.strokeStyle = "#8d949b"; c.lineWidth = 1.05; c.stroke();
    c.save(); c.translate(-.2, -.3); path(); c.strokeStyle = "rgba(235,242,250,.35)"; c.lineWidth = .4; c.stroke(); c.restore();
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  function mix(a, b, f) { return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }
  function bulb(c, bl, I, ph, X, Y) {
    var col = bl.col, lit = clamp(I, 0.2, 1), core = clamp((I - 0.3) * 0.9, 0, 1);
    c.save(); c.translate(X, Y); c.rotate(ph - Math.PI / 2); c.scale(1.1, 1.1);
    var g = c.createLinearGradient(-3.4, 0, 3.4, 0);                         /* dark grey cylinder socket */
    g.addColorStop(0, "#0c0e10"); g.addColorStop(.3, "#7c848c"); g.addColorStop(.5, "#3a4046"); g.addColorStop(.82, "#15181b"); g.addColorStop(1, "#08090a");
    c.fillStyle = "#1a1d20"; rr(c, -1.5, -2.2, 3, 3.4, 1); c.fill();         /* where the cable goes in */
    c.fillStyle = g; rr(c, -3.4, 0, 6.8, 12.4, 1.4); c.fill();
    c.fillStyle = "rgba(0,0,0,.45)"; c.fillRect(-3.4, 8.6, 6.8, .8);
    c.fillStyle = "rgba(255,255,255,.14)"; c.fillRect(-3.4, 3.2, 6.8, .5);
    c.fillStyle = "#23272b"; rr(c, -4, 11, 8, 2.4, 1.1); c.fill();
    var body = new Path2D("M-2.6 12.6C-8.8 14.6-8.6 25.2 0 27 8.6 25.2 8.8 14.6 2.6 12.6Z");   /* the glass globe */
    var rg = c.createRadialGradient(-1.4, 19, .4, 0, 19.6, 9.4), pale = mix(col, [255, 255, 255], .55);
    rg.addColorStop(0, rgba([255, 255, 255], .35 + .65 * core));
    rg.addColorStop(.3, rgba(pale, 1, .55 + .45 * lit));
    rg.addColorStop(.68, rgba(col, 1, .4 + .6 * lit));
    rg.addColorStop(1, rgba(col, 1, .16 + .42 * lit));
    c.fillStyle = rg; c.fill(body);
    c.save(); c.clip(body); c.fillStyle = "rgba(0,0,0," + (.3 - .14 * lit) + ")";   /* soft crescent shadow on one side */
    c.beginPath(); c.arc(4.6, 22.2, 8.4, 0, 7); c.arc(1.9, 19.4, 8.6, 0, 7, true); c.fill("evenodd"); c.restore();
    c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = .5; c.stroke(body);
    c.fillStyle = "rgba(255,255,255," + (.3 + .25 * lit) + ")"; c.beginPath(); c.ellipse(-3.6, 17.2, 1, 2.4, 0.2, 0, 7); c.fill();
    c.restore();
  }

  function draw(S, t) {
    var G = S.G, X = S.X, Y = S.Y, dark = document.documentElement.getAttribute("data-theme") === "dark", b, c;
    c = S.bc; c.setTransform(S.dpr, 0, 0, S.dpr, EX * S.dpr, EX * S.dpr); c.clearRect(-EX, -EX, W, W);
    cable(c, function () { loopPath(c, X, Y); });
    c.globalCompositeOperation = dark ? "lighter" : "source-over";            /* glow */
    for (b = 0; b < N; b++) {
      var bl = G.bulb[b], I = S.I[b], ph = bl.phi + S.th[b], cx = X[bl.k] + Math.cos(ph) * AX, cy = Y[bl.k] + Math.sin(ph) * AX, r = 12 + 18 * I;
      var gr = c.createRadialGradient(cx, cy, 1, cx, cy, r), a = Math.min(.95, (dark ? .24 : .3) * I * I);
      gr.addColorStop(0, rgba(bl.col, a)); gr.addColorStop(.4, rgba(bl.col, a * .38)); gr.addColorStop(1, rgba(bl.col, 0));
      c.fillStyle = gr; c.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    c.globalCompositeOperation = "source-over";
    for (b = 0; b < N; b++) bulb(c, G.bulb[b], S.I[b], G.bulb[b].phi + S.th[b], X[G.bulb[b].k], Y[G.bulb[b].k]);

    c = S.fc; c.setTransform(S.dpr, 0, 0, S.dpr, EX * S.dpr, EX * S.dpr); c.clearRect(-EX, -EX, W, W);
    c.save(); rr(c, X0, Y0, CARD, CARD, R); c.clip();                          /* coloured light falling on the frame */
    for (b = 0; b < N; b++) {
      var k = G.bulb[b].k, sg = c.createRadialGradient(X[k], Y[k], 1, X[k], Y[k], 26);
      sg.addColorStop(0, rgba(G.bulb[b].col, .13 * Math.min(S.I[b], 1.9))); sg.addColorStop(1, rgba(G.bulb[b].col, 0));
      c.fillStyle = sg; c.fillRect(X[k] - 26, Y[k] - 26, 52, 52);
    }
    c.restore();
    c.save(); c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = 3; c.shadowOffsetY = 1.6;
    G.front.forEach(function (r) { cable(c, function () { runPath(c, X, Y, r[0], r[1]); }); });
    c.restore();
  }

  function loop(now) {
    var els = document.querySelectorAll(".xl");
    if (!els.length) { if (++IDLE > 180) { RAF = 0; return; } } else IDLE = 0;
    var dt = Math.min((now - LAST) / 1000, 1 / 30) || 0.016, t = now / 1000; LAST = now;
    for (var i = 0; i < els.length; i++) {
      var S = STATE.get(els[i]); if (!S) { S = init(els[i]); STATE.set(els[i], S); }
      if (S.vis) { step(S, dt, t); draw(S, t); }
    }
    RAF = requestAnimationFrame(loop);
  }

  function qr(url, mode, alt) {
    var img = '<img class="qr" src="' + esc(url) + '" alt="' + esc(alt || "UPI QR") + '" width="' + SIZE + '" height="' + SIZE + '">';
    if (!on(mode)) return img;
    if (!RAF) { LAST = performance.now(); IDLE = 0; RAF = requestAnimationFrame(loop); }
    return '<div class="xl" style="--xl-box:' + BOX + "px;--xl-card:" + CARD + "px;--xl-m:" + M + "px;--xl-pad:" + PAD + "px;--xl-x:" + EX + 'px">' +
      '<canvas class="xl-cv xl-back" aria-hidden="true"></canvas><div class="xl-card">' + img + '</div><canvas class="xl-cv xl-front" aria-hidden="true"></canvas></div>';
  }

  window.XL = { qr: qr, on: on };
})();
