// Toggle abstract / bibtex panels, copy bibtex to clipboard, and fold / unfold
// the cards: a collapsed card shows only its venue badge and its title. The
// Selected view leaves out the cards marked `collapsed` in publications.yml.
(function () {
  var cards = document.querySelectorAll('.publications ol.bibliography > li');

  var mq = window.matchMedia;
  var canMove = 'animate' in document.documentElement &&
    !(mq && mq('(prefers-reduced-motion: reduce)').matches);
  var EASE = 'cubic-bezier(.3, .7, .2, 1)';
  var DETAILS = '.author, .periodical, .place, .notes, .links, .hidden.open';

  function all(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

  function announce(li) {
    // tells teasers.js to stop or start this card's animation
    try { document.dispatchEvent(new CustomEvent('pubfold', { detail: li })); } catch (e) {}
  }

  function label(li, collapsed) {
    var b = li.querySelector('.pub-fold');
    if (!b) return;
    b.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    b.setAttribute('aria-label', collapsed ? 'Show details' : 'Hide details');
  }

  // An open abstract / BibTeX panel makes the text column much taller than the
  // teaser. The two columns are centred on each other, so hold them where they
  // are while a panel is open; otherwise the teaser would slide down the page.
  function columns(li) { return [li.querySelector('.pub-row .abbr'), li.querySelector('.pub-row .col-sm-9')]; }

  function hold(li) {
    var row = li.querySelector('.pub-row');
    if (li._held || getComputedStyle(row).flexDirection === 'column') return;
    var top = row.getBoundingClientRect().top;
    var cols = columns(li);
    var off = cols.map(function (n) { return n.getBoundingClientRect().top - top; });
    row.style.alignItems = 'flex-start';
    cols.forEach(function (n, i) { n.style.marginTop = off[i] + 'px'; });
    li._held = off;
  }

  function release(li) {
    li.querySelector('.pub-row').style.alignItems = '';
    columns(li).forEach(function (n) { n.style.marginTop = ''; });
    li._held = null;
  }

  // where things are, relative to the top of the entry
  function measure(li) {
    var r = li.getBoundingClientRect(), cs = getComputedStyle(li);
    var at = function (sel) {
      var n = li.querySelector(sel);
      if (!n) return null;
      var q = n.getBoundingClientRect();
      return { x: q.left - r.left, y: q.top - r.top };
    };
    var t = li.querySelector('.title').getBoundingClientRect();
    return { h: r.height, tw: t.width, th: t.height, mt: cs.marginTop, mb: cs.marginBottom, title: at('.title'), venue: at('.abbr abbr') };
  }

  // Brief <-> full. The venue and the title travel between their two places,
  // the entry grows or shrinks around them, and the teaser and the details fade
  // in (or out) as the room for them opens (or closes).
  function setFold(li, collapsed, instant) {
    if (li._finish) li._finish();
    if (li.classList.contains('is-collapsed') === collapsed) return;
    label(li, collapsed);

    function settle() {                              // the collapsed state, for good
      all(li, '.hidden.open').forEach(function (n) { n.classList.remove('open'); });
      release(li);
      li.classList.add('is-collapsed');
    }

    if (instant || !canMove) {
      if (collapsed) settle(); else li.classList.remove('is-collapsed');
      announce(li);
      return;
    }

    var from = measure(li), to;
    if (collapsed) {
      // look at the collapsed layout, then go back and animate towards it
      var held = li._held;
      release(li);
      li.classList.add('is-collapsed');
      to = measure(li);
      li.classList.remove('is-collapsed');
      if (held) {
        li.querySelector('.pub-row').style.alignItems = 'flex-start';
        columns(li).forEach(function (n, i) { n.style.marginTop = held[i] + 'px'; });
        li._held = held;
      }
      // the title takes its collapsed form at once (under the fade below), in the
      // room it had, so its lines do not break anew when the animation ends
      var ti = li.querySelector('.title');
      ti.style.width = to.tw + 'px';
      ti.style.minHeight = from.th + 'px';
      li.classList.add('is-closing');
    } else {
      li.classList.remove('is-collapsed');
      to = measure(li);
      announce(li);
    }

    var T = 480, runs = [];
    function run(n, frames, opts) {
      if (!n) return;
      opts.fill = 'both';
      opts.easing = opts.easing || EASE;
      runs.push(n.animate(frames, opts));
    }

    li.style.clipPath = 'inset(-8px -16px)';         // room for the hover wash
    run(li, [{ height: from.h + 'px', marginTop: from.mt, marginBottom: from.mb },
             { height: to.h + 'px', marginTop: to.mt, marginBottom: to.mb }], { duration: T });

    [['.title', 'title'], ['.abbr abbr', 'venue']].forEach(function (p) {
      var f = from[p[1]], t = to[p[1]];
      if (!f || !t) return;
      var dx = t.x - f.x, dy = t.y - f.y;
      run(li.querySelector(p[0]), collapsed
        ? [{ transform: 'none' }, { transform: 'translate(' + dx + 'px,' + dy + 'px)' }]
        : [{ transform: 'translate(' + -dx + 'px,' + -dy + 'px)' }, { transform: 'none' }], { duration: T });
    });

    // the title is set a little differently in the two views: soften the change
    run(li.querySelector('.title a'), [{ opacity: .25 }, { opacity: 1 }], { duration: 300 });

    var hid = { opacity: 0, transform: 'scale(.94)' }, seen = { opacity: 1, transform: 'none' };
    run(li.querySelector('.teaser'), collapsed ? [seen, hid] : [hid, seen],
      { duration: collapsed ? 260 : 420, delay: collapsed ? 0 : 60 });
    all(li, DETAILS).forEach(function (n, i) {
      var low = { opacity: 0, transform: 'translateY(8px)' };
      run(n, collapsed ? [seen, low] : [low, seen],
        { duration: collapsed ? 180 : 340, delay: collapsed ? 0 : 110 + i * 45 });
    });

    li._finish = function () {
      li._finish = null;
      clearTimeout(li._timer);
      if (collapsed) settle();
      li.classList.remove('is-closing');
      li.querySelector('.title').style.width = li.querySelector('.title').style.minHeight = '';
      li.style.clipPath = '';
      runs.forEach(function (r) { r.cancel(); });
      if (collapsed) announce(li);
    };
    li._timer = setTimeout(li._finish, collapsed ? T : 700);
  }

  for (var c = 0; c < cards.length; c++) {
    (function (li) {
      var btn = li.querySelector('.pub-fold');
      if (!btn) return;
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        setFold(li, !(li.classList.contains('is-collapsed') || li.classList.contains('is-closing')));
      });
      // a collapsed card opens on a click anywhere on it
      li.addEventListener('click', function (e) {
        if (!li.classList.contains('is-collapsed') || !e.target.closest) return;
        if (e.target.closest('button')) return;
        e.preventDefault();          // the title link does not navigate while the card is closed
        setFold(li, false);
      }, true);
    })(cards[c]);
  }

  // ---------- Selected / All ----------

  var picks = all(document, '.pub-filter button');
  var heads = all(document, '.publications h2.year');
  // the cards that start collapsed are the ones outside the selection
  var others = Array.prototype.filter.call(cards, function (li) { return li.classList.contains('is-collapsed'); });

  function show(mode, instant) {
    var everything = mode === 'all';
    picks.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-show') === mode ? 'true' : 'false'); });
    others.forEach(function (li) { li.classList.toggle('is-out', !everything); });
    // a year without a selected paper goes too; its link in the index grows faint
    heads.forEach(function (h) {
      var n = h.nextElementSibling, some = false;
      while (n && n.tagName !== 'H2') { if (n.tagName === 'LI' && !n.classList.contains('is-out')) some = true; n = n.nextElementSibling; }
      h.classList.toggle('is-out', !some);
      var a = document.querySelector('.year-jump a[href="#' + h.id + '"]');
      if (a) a.classList.toggle('is-dim', !some);
    });
    if (everything && !instant && canMove) others.forEach(function (li) {
      li.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: EASE });
    });
    window.dispatchEvent(new Event('resize'));       // the page got longer or shorter
  }

  if (picks.length) {
    picks.forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-show')); }); });
    // a link to something the selection leaves out (an old paper, 2023) brings it back first
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      var t = a && document.getElementById(a.getAttribute('href').slice(1));
      if (t && t.classList.contains('is-out')) show('all', true);
    }, true);
    show('selected', true);
  }

  // jumping to a collapsed card (a Research Interests pill, a shared link) opens it
  function openTarget(instant) {
    var id = decodeURIComponent((location.hash || '').slice(1));
    var li = id && document.getElementById(id);
    if (!li) return;
    var out = li.classList.contains('is-out');
    if (out) show('all', true);
    if (li.classList.contains('is-collapsed')) setFold(li, false, instant);
    // the browser could not scroll to it while it was hidden
    if (out) li.scrollIntoView({ behavior: 'instant', block: 'start' });
  }
  window.addEventListener('hashchange', function () { openTarget(false); });
  openTarget(true);

  // Star counts beside the Code links; without an answer the link just says Code
  if (window.fetch) all(document, '[data-stars]').forEach(function (a) {
    fetch(a.getAttribute('data-stars')).then(function (r) { return r.json(); }).then(function (d) {
      if (!/^[\d.]+k?$/.test(d.value)) return;
      var n = document.createElement('span');
      n.className = 'stars';
      n.textContent = '\u2605 ' + d.value;
      n.setAttribute('aria-label', d.value + ' stars on GitHub');
      a.appendChild(n);
    }).catch(function () {});
  });

  // Abstract and BibTeX panels slide open and shut
  function slide(el, open, done) {
    if (el._slide) el._slide.cancel();
    if (open) el.classList.add('open');
    if (!canMove) { if (!open) el.classList.remove('open'); done(); return; }
    var full = { height: el.offsetHeight + 'px', opacity: 1 }, shut = { height: '0px', opacity: 0 };
    var a = el._slide = el.animate(open ? [shut, full] : [full, shut], { duration: 340, easing: EASE });
    a.onfinish = function () {
      el._slide = null;
      if (!open) el.classList.remove('open');
      done();
    };
  }

  var toggles = document.querySelectorAll('.toggle-pub');
  for (var i = 0; i < toggles.length; i++) {
    toggles[i].addEventListener('click', function () {
      var el = document.getElementById(this.getAttribute('data-target'));
      if (!el) return;
      var li = el.closest('li');
      var open = el._goal = !(el._goal === undefined ? el.classList.contains('open') : el._goal);
      if (open) hold(li);
      slide(el, open, function () {
        el._goal = undefined;
        if (!li.querySelector('.hidden.open')) release(li);
      });
    });
  }

  window.addEventListener('resize', function () {
    for (var k = 0; k < cards.length; k++) if (cards[k]._held) {
      release(cards[k]);
      if (cards[k].querySelector('.hidden.open')) hold(cards[k]);
    }
  });

  // News "Show more" opens and closes the same way
  var more = document.querySelector('details.news-more');
  if (more && canMove) {
    var list = more.querySelector('ul'), busy = null;
    more.querySelector('summary').addEventListener('click', function (e) {
      e.preventDefault();
      if (busy) return;
      var open = !more.open;
      if (open) more.open = true;
      var full = { height: list.offsetHeight + 'px', opacity: 1 }, shut = { height: '0px', opacity: 0 };
      list.style.overflow = 'hidden';
      busy = list.animate(open ? [shut, full] : [full, shut], { duration: 380, easing: EASE });
      busy.onfinish = function () {
        busy = null;
        list.style.overflow = '';
        if (!open) more.open = false;
      };
    });
  }

  var copyBtns = document.querySelectorAll('.copy-bib');
  for (var j = 0; j < copyBtns.length; j++) {
    copyBtns[j].addEventListener('click', function () {
      var btn = this;
      var pre = btn.parentNode.querySelector('pre');
      if (!pre) return;
      var text = pre.innerText;
      var done = function () {
        var prev = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(function () { btn.textContent = prev; }, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {});
      } else {
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
        document.body.removeChild(ta);
      }
    });
  }
})();
