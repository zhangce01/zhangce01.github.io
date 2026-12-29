// Scroll-reveal: softly fade in elements as they enter the viewport.
(function () {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;

  var selectors = [
    'section > h2',
    '.pub-head > h2',
    'section > p',
    'section > ul > li',
    '.service',
    '.about-contact',
    '.intern-box',
    '.ri-map',
    '.year-jump',
    '.publications h2.year',
    '.publications ol.bibliography > li',
    '.entry',
    'details.news-more'
  ];

  var els = Array.prototype.slice.call(
    document.querySelectorAll(selectors.join(','))
  );
  if (!els.length) return;

  els.forEach(function (el) { el.classList.add('rv'); });

  var io = new IntersectionObserver(function (entries) {
    var n = 0;
    entries.forEach(function (e) {
      if (e.isIntersecting) {
        // things that arrive together follow one another by a beat
        var el = e.target, wait = Math.min(n++, 7) * 55;
        el.style.transitionDelay = wait + 'ms';
        setTimeout(function () { el.style.transitionDelay = ''; }, wait + 700);
        e.target.classList.add('rv-in');
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

  els.forEach(function (el) { io.observe(el); });
})();
