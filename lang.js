// Hebrew or English: ?lang=, then the visitor's last choice, then the browser language.
(function () {
  var html = document.documentElement;
  function pick() {
    var q = new URLSearchParams(location.search).get('lang');
    if (q === 'he' || q === 'en') return q;
    try { var s = localStorage.getItem('lang'); if (s === 'he' || s === 'en') return s; } catch (e) {}
    return /^(he|iw)/i.test(navigator.language || '') ? 'he' : 'en';
  }
  function apply(l) {
    html.setAttribute('data-lang', l);
    html.lang = l;
    html.dir = l === 'he' ? 'rtl' : 'ltr';
    var t = document.querySelector('meta[name="title-' + l + '"]');
    if (t) document.title = t.content;
    try { document.dispatchEvent(new Event('langchange')); } catch (e) {}
  }
  apply(pick());
  window.toggleLang = function () {
    var l = html.getAttribute('data-lang') === 'he' ? 'en' : 'he';
    try { localStorage.setItem('lang', l); } catch (e) {}
    apply(l);
  };
})();
