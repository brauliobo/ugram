(function() {
  try {
    // Set <base href> before any relative asset (emoji, tgs, audio, stream) or module resolves
    // so Rails-style pushState routes (/chats/@foo, /settings/privacy) keep resolving from base.
    var routeRe = /\/(?:chats|profiles|settings|archived|contacts|calls|search|folders|auth)(?:\/.*)?$/i;
    var pathname = location.pathname || '/';
    if(/\/index\.html$/i.test(pathname)) {
      pathname = pathname.slice(0, -'index.html'.length) || '/';
    }
    var match = pathname.match(routeRe);
    var base = match ? (pathname.slice(0, match.index) || '/') : pathname;
    if(!base.endsWith('/')) {
      base += '/';
    }
    window.__ugramBasePath = base;
    if(document.head && !document.querySelector('base')) {
      var baseEl = document.createElement('base');
      baseEl.href = base;
      document.head.insertBefore(baseEl, document.head.firstChild);
    }
    var url = new URL(location.href);
    var redirectedRoute = url.searchParams.get('__ugram_route');
    if(redirectedRoute !== null) {
      url.searchParams.delete('__ugram_route');
      var cleanRoute = String(redirectedRoute).replace(/^\/+/, '');
      var target = base + cleanRoute + (url.search ? url.search : '') + (url.hash || '');
      history.replaceState(null, '', target);
    }
  } catch(_e) {}

  try {
    var raw = localStorage.getItem('ugram_theme_hint');
    var hint = raw ? JSON.parse(raw) : null;
    window.__ugramThemeHint = hint;
    var isNight = hint && typeof hint.isNight === 'boolean'
      ? hint.isNight
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var root = document.documentElement;
    root.classList.toggle('night', !!isNight);
    var bg = (hint && hint.backgroundColor) || (isNight ? '#181818' : '#ffffff');
    var surface = (hint && hint.surfaceColor) || (isNight ? '#212121' : '#ffffff');
    root.style.backgroundColor = bg;
    root.style.setProperty('--background-color', bg);
    root.style.setProperty('--surface-color', surface);
    var schemeMeta = document.querySelector('meta[name="color-scheme"]');
    if(schemeMeta) schemeMeta.setAttribute('content', isNight ? 'dark' : 'light');
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if(themeMeta) themeMeta.setAttribute('content', surface);
    if(hint && hint.defaultInterfaceScale === false && typeof hint.interfaceScale === 'number') {
      var scale = Math.max(75, Math.min(150, Math.round(hint.interfaceScale / 5) * 5));
      root.style.fontSize = (16 * (scale / 100)) + 'px';
    }
  } catch(_e) {}
})();
