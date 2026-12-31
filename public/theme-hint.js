(function() {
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
