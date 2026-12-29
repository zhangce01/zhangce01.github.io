// Cursor trail. On mouse devices the pointer becomes a small glowing dot that
// draws a line along the path it has just travelled. Every point of the line
// lives for about half a second (and the line never gets longer than MAXLEN),
// so it thins and fades from the tail. Around it a small network surfaces from
// the background: scattered nodes, joined to their neighbours and, close by, to
// the pointer. It fades with distance and disappears when the pointer leaves.
//
// Two fixed canvases are created here: .fx-field, behind the content, carries
// the network; .fx-trail, above everything, carries the line and the dot. The
// loop stops once everything has settled, so a resting page costs nothing.
// Touch, reduced-motion, high-contrast and no-canvas visitors get a plain
// background and their normal cursor.
//
// Over anything with a cursor of its own (links and buttons, the zoom-in
// magnifier on the teasers, the zoom-out of the enlarged teaser, the grab hand
// on the globe) the system cursor comes back (html.fx-native) and the dot
// steps aside; the line keeps following it.
(function () {
  if (!window.matchMedia || !window.requestAnimationFrame || !window.PointerEvent) return;
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // people who ask for more contrast often rely on a large system cursor
  if (matchMedia('(prefers-contrast: more)').matches || matchMedia('(forced-colors: active)').matches) return;

  var LIFE = 520;     // ms a point of the line lives
  var MAXLEN = 640;   // px, the line is never longer than this
  var NET = 190;      // px, radius of the network around the pointer
  var CELL = 58;      // px, one node is scattered in every cell of this size
  var EDGE = 82;      // px, nodes closer than this are joined
  // the glow: [width as a multiple of the line's, alpha] from wide and faint inwards
  var GLOWS = [[7.5, 0.016], [5.4, 0.028], [3.7, 0.045], [2.3, 0.075]];
  var TAU = Math.PI * 2;

  // elements whose own cursor (pointer, zoom-in / zoom-out, grab, text) says what a click does
  var NATIVE = 'a[href], button, summary, select, input, textarea, [role="button"], ' +
    '.teaser-anim, .teaser-lightbox, .vg-canvas, .vg-tick, .vg-step, .back-to-top, .theme-toggle';

  // acc = network / line glow, core = the pointer dot
  // (centre, edge), rim = hairline that keeps the pointer visible on any content
  var LIGHT = {
    acc: [154, 91, 60],
    line: [154, 91, 60], lineA: 0.90, glowA: 0.9,
    core: [[232, 170, 134], [154, 91, 60]], rim: 'rgba(255,255,255,0.95)', haloA: 0.26
  };
  var DARK = {
    acc: [200, 148, 114],
    line: [236, 190, 158], lineA: 0.95, glowA: 1.5,
    core: [[255, 244, 234], [228, 176, 142]], rim: 'rgba(20,18,15,0.55)', haloA: 0.40
  };

  var root = document.documentElement;
  var field = document.createElement('canvas');
  var trail = document.createElement('canvas');
  var fg = field.getContext && field.getContext('2d');
  var tg = trail.getContext && trail.getContext('2d');
  if (!fg || !tg) return;

  field.className = 'fx-field';
  trail.className = 'fx-trail';
  field.setAttribute('aria-hidden', 'true');
  trail.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(field, document.body.firstChild);
  document.body.appendChild(trail);

  var mqDark = matchMedia('(prefers-color-scheme: dark)');
  var pal = null, isDark = null;

  // pointer state: show / nat / press ease towards their targets every frame
  // (nat = how far the dot has stepped aside for the system cursor)
  var mx = 0, my = 0, inside = false, live = false, broken = false;
  var fx = 0, fy = 0;     // centre of the network, a little behind the pointer
  var show = 0, nat = 0, natT = 0, press = 0, pressT = 0;

  // raw samples of the path, oldest first
  var sx = [], sy = [], st = [];
  // control points of this frame's line (samples + the live pointer)
  var cx = [], cy = [], cl = [], cn = 0;
  // the smoothed line, tail to head, with each vertex's remaining life (0..1)
  var vx = [], vy = [], vl = [], vn = 0, v0 = 0;
  var prevField = null;   // rectangle drawn on the field canvas last frame
  var prevTrail = null;   // rectangle drawn on the trail canvas last frame
  var raf = 0, lastT = 0, dead = false;

  function rgba(c, a) {
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a < 0 ? 0 : a > 1 ? 1 : a).toFixed(3) + ')';
  }

  function theme() {
    var c = root.classList;
    var dark = c.contains('theme-dark') || (!c.contains('theme-light') && mqDark.matches);
    if (dark === isDark) return false;
    isDark = dark;
    pal = dark ? DARK : LIGHT;
    return true;
  }

  // ---------- the network ----------

  // a fixed pseudo-random number in 0..1 for a cell, so nodes stay where they are
  function rnd(a, b) {
    var v = Math.sin(a + b) * 43758.5453;
    return v - Math.floor(v);
  }

  function stroke(ax, ay, bx, by, alpha) {
    fg.strokeStyle = rgba(pal.acc, alpha);
    fg.beginPath();
    fg.moveTo(ax, ay);
    fg.lineTo(bx, by);
    fg.stroke();
  }

  function paintField() {
    if (prevField) fg.clearRect(prevField[0], prevField[1], prevField[2], prevField[2]);
    prevField = null;
    if (show < 0.01) return;

    var pts = [], i, j, a, b, d;
    var i0 = Math.floor((fx - NET) / CELL) - 1, i1 = Math.ceil((fx + NET) / CELL);
    var j0 = Math.floor((fy - NET) / CELL) - 1, j1 = Math.ceil((fy + NET) / CELL);
    for (i = i0; i <= i1; i++) {
      for (j = j0; j <= j1; j++) {
        var px = (i + 0.15 + 0.7 * rnd(i * 127.1, j * 311.7)) * CELL;
        var py = (j + 0.15 + 0.7 * rnd(i * 269.5, j * 183.3)) * CELL;
        d = 1 - Math.sqrt((px - fx) * (px - fx) + (py - fy) * (py - fy)) / NET;
        if (d > 0) pts.push([px, py, d]);
      }
    }

    fg.lineWidth = 1;
    for (i = 0; i < pts.length; i++) {
      a = pts[i];
      for (j = i + 1; j < pts.length; j++) {
        b = pts[j];
        d = Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]));
        if (d < EDGE) stroke(a[0], a[1], b[0], b[1], 0.5 * Math.min(a[2], b[2]) * (1 - d / 100) * show);
      }
      if (a[2] > 0.5) stroke(a[0], a[1], fx, fy, (a[2] - 0.5) * 0.9 * show);
      fg.fillStyle = rgba(pal.acc, 0.75 * a[2] * show);
      fg.beginPath();
      fg.arc(a[0], a[1], 1.2 + 1.2 * a[2], 0, TAU);
      fg.fill();
    }
    prevField = [Math.floor(fx - NET - 4), Math.floor(fy - NET - 4), 2 * NET + 9];
  }

  // ---------- the line ----------

  function vert(x, y, l) {
    vx[vn] = x; vy[vn] = y; vl[vn] = l; vn++;
  }

  // straight piece, cut every ~6px so width and alpha can change along it
  function straight(ax, ay, al, bx, by, bl) {
    var k = Math.ceil(Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) / 6) || 1;
    for (var s = 1; s <= k; s++) {
      var u = s / k;
      vert(ax + (bx - ax) * u, ay + (by - ay) * u, al + (bl - al) * u);
    }
  }

  // Smooth the control points into vx/vy/vl: a quadratic B-spline through the
  // midpoints of the polyline, which irons out sensor jitter and event-rate
  // corners. Then cut the line to MAXLEN, measured back from the head.
  function buildLine(now) {
    var i, n = sx.length;
    cn = 0;
    for (i = 0; i < n; i++) {
      cx[cn] = sx[i]; cy[cn] = sy[i];
      cl[cn] = Math.min(1, 1 - (now - st[i]) / LIFE);
      cn++;
    }
    if (inside && n) {
      var hx = mx - sx[n - 1], hy = my - sy[n - 1];
      if (hx * hx + hy * hy > 0.25) { cx[cn] = mx; cy[cn] = my; cl[cn] = 1; cn++; }
    }

    vn = 0; v0 = 0;
    if (cn < 2) return;
    var last = cn - 1;
    var ax = cx[0], ay = cy[0], al = cl[0];
    vert(ax, ay, al);
    for (i = 1; i < last; i++) {
      var bx = (cx[i] + cx[i + 1]) / 2, by = (cy[i] + cy[i + 1]) / 2, bl = (cl[i] + cl[i + 1]) / 2;
      var len = Math.sqrt((cx[i] - ax) * (cx[i] - ax) + (cy[i] - ay) * (cy[i] - ay)) +
                Math.sqrt((bx - cx[i]) * (bx - cx[i]) + (by - cy[i]) * (by - cy[i]));
      var k = Math.min(12, Math.ceil(len / 5)) || 1;
      for (var s = 1; s <= k; s++) {
        var u = s / k, w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u;
        vert(w0 * ax + w1 * cx[i] + w2 * bx, w0 * ay + w1 * cy[i] + w2 * by, w0 * al + w1 * cl[i] + w2 * bl);
      }
      ax = bx; ay = by; al = bl;
    }
    straight(ax, ay, al, cx[last], cy[last], cl[last]);

    // length cap: life also runs out with distance from the head
    var run = 0;
    for (i = vn - 1; i >= 0; i--) {
      if (i < vn - 1) {
        run += Math.sqrt((vx[i + 1] - vx[i]) * (vx[i + 1] - vx[i]) + (vy[i + 1] - vy[i]) * (vy[i + 1] - vy[i]));
      }
      var cap = 1 - run / MAXLEN;
      if (cap < vl[i]) vl[i] = cap;
      if (vl[i] <= 0) { vl[i] = 0; v0 = i; break; }
    }
  }

  function paintTrail() {
    if (prevTrail) tg.clearRect(prevTrail[0], prevTrail[1], prevTrail[2] - prevTrail[0], prevTrail[3] - prevTrail[1]);
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    var a, b, k;

    if (vn - v0 >= 2) {
      tg.lineCap = 'butt';
      tg.lineJoin = 'round';
      // Drawn as short runs so width and alpha follow each stretch's remaining
      // life. Additive blending makes the butt joints between runs seamless
      // (the two half-covered edges sum to exactly one) and lets the wide soft
      // passes of the glow build up into a smooth falloff under the line.
      tg.globalCompositeOperation = 'lighter';
      for (var p = 0; p <= GLOWS.length; p++) {
        var pass = GLOWS[p];
        for (a = v0; a < vn - 1; a += 3) {
          b = Math.min(a + 3, vn - 1);
          var la = vl[a], lb = vl[b], lm = (la + lb) / 2;
          var w = 0.5 + 2.1 * Math.pow(lm, 0.8);
          tg.beginPath();
          tg.moveTo(vx[a], vy[a]);
          for (k = a + 1; k <= b; k++) tg.lineTo(vx[k], vy[k]);
          if (pass) {
            tg.lineWidth = w * pass[0];
            tg.strokeStyle = rgba(pal.acc, pass[1] * pal.glowA * Math.pow(lm, 1.4));
          } else {
            tg.lineWidth = w;
            var gx = vx[b] - vx[a], gy = vy[b] - vy[a];
            if (gx * gx + gy * gy > 1) {
              var g = tg.createLinearGradient(vx[a], vy[a], vx[b], vy[b]);
              g.addColorStop(0, rgba(pal.line, pal.lineA * Math.pow(la, 1.4)));
              g.addColorStop(1, rgba(pal.line, pal.lineA * Math.pow(lb, 1.4)));
              tg.strokeStyle = g;
            } else {
              tg.strokeStyle = rgba(pal.line, pal.lineA * Math.pow(lm, 1.4));
            }
          }
          tg.stroke();
        }
      }
      tg.globalCompositeOperation = 'source-over';
      for (k = v0; k < vn; k++) {
        if (vx[k] < x0) x0 = vx[k];
        if (vy[k] < y0) y0 = vy[k];
        if (vx[k] > x1) x1 = vx[k];
        if (vy[k] > y1) y1 = vy[k];
      }
    }

    if (show * (1 - nat) > 0.01) {
      paintDot();
      if (mx < x0) x0 = mx;
      if (my < y0) y0 = my;
      if (mx > x1) x1 = mx;
      if (my > y1) y1 = my;
    }

    prevTrail = x1 >= x0 ? [Math.floor(x0 - 24), Math.floor(y0 - 24), Math.ceil(x1 + 24), Math.ceil(y1 + 24)] : null;
  }

  // The pointer: a small lit bead with a soft halo; pressing squeezes it. It
  // fades out where the system cursor takes over.
  function paintDot() {
    var sq = 1 - 0.18 * press;
    var g;
    tg.globalAlpha = show * (1 - nat);

    var hr = 13 * sq;
    g = tg.createRadialGradient(mx, my, 0, mx, my, hr);
    g.addColorStop(0, rgba(pal.acc, pal.haloA));
    g.addColorStop(1, rgba(pal.acc, 0));
    tg.fillStyle = g;
    tg.beginPath();
    tg.arc(mx, my, hr, 0, TAU);
    tg.fill();

    var cr = 3.3 * (1 + 0.15 * press);
    tg.beginPath();
    tg.arc(mx, my, cr + 1.1, 0, TAU);
    tg.fillStyle = pal.rim;
    tg.fill();
    g = tg.createRadialGradient(mx - cr * 0.3, my - cr * 0.35, 0, mx, my, cr);
    g.addColorStop(0, rgba(pal.core[0], 1));
    g.addColorStop(1, rgba(pal.core[1], 1));
    tg.fillStyle = g;
    tg.beginPath();
    tg.arc(mx, my, cr, 0, TAU);
    tg.fill();

    tg.globalAlpha = 1;
  }

  // ---------- loop ----------

  function ease(v, target, dt, tau) {
    v = target + (v - target) * Math.exp(-dt / tau);
    return Math.abs(v - target) < 0.004 ? target : v;
  }

  function step(now) {
    var dt = lastT ? Math.min(100, Math.max(0, now - lastT)) : 16;
    lastT = now;

    var gone = 0;
    while (gone < st.length && now - st[gone] >= LIFE) gone++;
    if (gone) { sx.splice(0, gone); sy.splice(0, gone); st.splice(0, gone); }

    var showT = inside ? 1 : 0;
    show = ease(show, showT, dt, inside ? 60 : 140);
    // the system cursor appears at once, so the dot may fade; when it goes, the dot is back at once
    nat = natT ? ease(nat, natT, dt, 50) : 0;
    press = ease(press, pressT, dt, 50);

    // the network glides after the pointer; it starts right under it
    if (show < 0.02 && inside) { fx = mx; fy = my; }
    var glide = 1 - Math.exp(-dt / 70);
    fx += (mx - fx) * glide;
    fy += (my - fy) * glide;
    var moving = show > 0.01 && Math.abs(mx - fx) + Math.abs(my - fy) > 0.3;

    buildLine(now);
    paintField();
    paintTrail();

    if (sx.length || moving || show !== showT || nat !== natT || press !== pressT) kick();
    else lastT = 0;
  }

  function frame(now) {
    raf = 0;
    if (dead) return;
    try {
      step(now);
    } catch (err) {
      shutdown();
    }
  }

  function kick() {
    if (!raf && !dead) raf = requestAnimationFrame(frame);
  }

  // anything goes wrong: give the visitor their cursor back
  function shutdown() {
    dead = true;
    root.classList.remove('fx-cursor');
    root.classList.remove('fx-native');
    root.classList.remove('fx-field-on');
    if (field.parentNode) field.parentNode.removeChild(field);
    if (trail.parentNode) trail.parentNode.removeChild(trail);
  }

  function resize() {
    var w = field.clientWidth, h = field.clientHeight;
    if (!w || !h) return;
    var d = Math.min(window.devicePixelRatio || 1, 2);
    field.width = trail.width = Math.round(w * d);
    field.height = trail.height = Math.round(h * d);
    fg.setTransform(field.width / w, 0, 0, field.height / h, 0, 0);
    tg.setTransform(trail.width / w, 0, 0, trail.height / h, 0, 0);
    prevField = null;
    prevTrail = null;
    kick();
  }

  function retheme() {
    if (dead || !theme()) return;
    kick();
  }

  // ---------- input ----------

  function stamp(e) {
    var n = performance.now(), t = e.timeStamp;
    return t > 0 && t <= n + 50 && n - t < 250 ? t : n;
  }

  function sample(x, y, t) {
    var n = sx.length;
    if (n) {
      var dx = x - sx[n - 1], dy = y - sy[n - 1];
      if (dx * dx + dy * dy < 9) return;
    }
    sx.push(x); sy.push(y); st.push(t);
  }

  // show the system cursor (and let the dot step aside) over elements that have their own
  function native(el) {
    var on = el && el.closest && el.closest(NATIVE) ? 1 : 0;
    if (on !== natT) {
      natT = on;
      root.classList.toggle('fx-native', !!on);
    }
  }

  function leave() {
    inside = false;
    broken = true;
    kick();
  }

  window.addEventListener('pointermove', function (e) {
    if (dead || e.pointerType === 'touch') return;
    var x = e.clientX, y = e.clientY;
    // over a scrollbar the browser shows its own arrow
    if (x >= root.clientWidth || y >= root.clientHeight) { if (inside) leave(); return; }
    if (!live) {
      live = true;
      root.classList.add('fx-cursor');
    }
    if (broken) {
      // the pointer left and came back somewhere else: start a new line
      broken = false;
      sx.length = sy.length = st.length = 0;
    }
    var list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (list) {
      for (var i = 0; i < list.length; i++) sample(list[i].clientX, list[i].clientY, stamp(list[i]));
    }
    sample(x, y, stamp(e));
    mx = x; my = y;
    inside = true;
    native(e.target);
    kick();
  }, { passive: true });

  // scrolling slides other elements under a resting pointer
  var scrollRaf = 0;
  window.addEventListener('scroll', function () {
    if (dead || !inside || scrollRaf) return;
    scrollRaf = requestAnimationFrame(function () {
      scrollRaf = 0;
      native(document.elementFromPoint(mx, my));
      kick();
    });
  }, { passive: true });

  window.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'touch') { if (inside) leave(); return; }
    pressT = 1;
    kick();
  }, { passive: true });

  function release() { pressT = 0; kick(); }
  window.addEventListener('pointerup', release, { passive: true });
  window.addEventListener('pointercancel', release, { passive: true });

  // pointer left the window, or a native drag took it over
  root.addEventListener('mouseleave', leave);
  window.addEventListener('dragstart', leave);

  window.addEventListener('resize', resize, { passive: true });
  new MutationObserver(retheme).observe(root, { attributes: true, attributeFilter: ['class'] });
  if (mqDark.addEventListener) mqDark.addEventListener('change', retheme);
  else if (mqDark.addListener) mqDark.addListener(retheme);

  theme();
  resize();
  root.classList.add('fx-field-on');
})();
