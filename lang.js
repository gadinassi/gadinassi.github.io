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
  // A page written in one language (data-fixed-lang) keeps it; the other language has its own URL.
  var fixed = html.getAttribute('data-fixed-lang');
  if (fixed === 'he' && (new URLSearchParams(location.search).get('lang') === 'en' || /^#en-/.test(location.hash)))
    location.replace(location.pathname.replace(location.pathname.indexOf('/articles/') === 0 ? '/articles/' : /^\//,
      location.pathname.indexOf('/articles/') === 0 ? '/articles/en/' : '/en/') + location.hash);
  if (fixed) { try { localStorage.setItem('lang', fixed); } catch (e) {} }
  apply(fixed || pick());
  // On the two-language pages, links to one-language pages follow the chosen language.
  function localLinks() {
    if (fixed) return;
    var en = html.getAttribute('data-lang') === 'en';
    var links = document.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var u = new URL(links[i].getAttribute('href'), location.href);
      if (u.origin !== location.origin) continue;
      var m = u.pathname.match(/^\/(?:en\/)?((?:guide|features|tools|about|askal-app)\.html)$/), path = null;
      if (m) path = (en ? '/en/' : '/') + m[1];
      else if ((m = u.pathname.match(/^\/articles\/(?:en\/)?([^/]*)$/))) path = (en ? '/articles/en/' : '/articles/') + m[1];
      if (path) links[i].setAttribute('href', path + u.search + u.hash);
    }
  }
  document.addEventListener('DOMContentLoaded', localLinks);
  document.addEventListener('langchange', localLinks);
  window.toggleLang = function () {
    var l = html.getAttribute('data-lang') === 'he' ? 'en' : 'he';
    try { localStorage.setItem('lang', l); } catch (e) {}
    apply(l);
  };
})();
