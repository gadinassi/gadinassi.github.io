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
  if (fixed === 'he' && new URLSearchParams(location.search).get('lang') === 'en')
    location.replace(location.pathname.replace('/articles/', '/articles/en/') + location.hash);
  if (fixed) { try { localStorage.setItem('lang', fixed); } catch (e) {} }
  apply(fixed || pick());
  // On the two-language pages, article links follow the chosen language.
  function articleLinks() {
    if (fixed) return;
    var en = html.getAttribute('data-lang') === 'en';
    var links = document.querySelectorAll('a[href*="articles/"]');
    for (var i = 0; i < links.length; i++) {
      var h = links[i].getAttribute('href').replace('articles/en/', 'articles/');
      links[i].setAttribute('href', en ? h.replace('articles/', 'articles/en/') : h);
    }
  }
  document.addEventListener('DOMContentLoaded', articleLinks);
  document.addEventListener('langchange', articleLinks);
  // A #link can match one copy per language: scroll to the copy that is shown.
  function jump() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    var els = document.querySelectorAll('[id="' + id.replace(/"/g, '') + '"]');
    for (var i = 0; i < els.length; i++) {
      if (els[i].offsetParent !== null) { els[i].scrollIntoView(); break; }
    }
  }
  document.addEventListener('DOMContentLoaded', jump);
  window.addEventListener('load', jump); // again once images have their size
  window.toggleLang = function () {
    var l = html.getAttribute('data-lang') === 'he' ? 'en' : 'he';
    try { localStorage.setItem('lang', l); } catch (e) {}
    apply(l);
  };
})();
