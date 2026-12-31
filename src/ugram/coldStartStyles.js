/**
 * Shared critical inline CSS and theme token resolver for the full cold-start
 * static HTML shell (`#ugram-cold-shell`) and its incremental Vue Vapor takeover.
 *
 * Kept completely self-contained (zero dependency on `main-*.css` or `tgico`
 * webfonts) so Frame 1 paints pixel-accurately before external CSS or JS loads.
 */

const DEFAULT_DARK_THEME = Object.freeze({
  isNight: true,
  backgroundColor: '#181818',
  surfaceColor: '#212121',
  primaryTextColor: '#ffffff',
  secondaryTextColor: '#aaaaaa',
  primaryColor: '#8774e1',
  lightPrimaryColor: 'rgba(135, 116, 225, 0.14)',
  borderColor: 'rgba(255, 255, 255, 0.08)',
  secondaryBgColor: '#2b2b2b',
  rootFontSize: '16px'
});

const DEFAULT_LIGHT_THEME = Object.freeze({
  isNight: false,
  backgroundColor: '#f4f4f5',
  surfaceColor: '#ffffff',
  primaryTextColor: '#000000',
  secondaryTextColor: '#707579',
  primaryColor: '#3390ec',
  lightPrimaryColor: 'rgba(51, 144, 236, 0.12)',
  borderColor: 'rgba(0, 0, 0, 0.08)',
  secondaryBgColor: '#f1f2f4',
  rootFontSize: '16px'
});

function sanitizeCssValue(value, fallback) {
  const str = typeof value === 'string' ? value.trim() : '';
  if(!str || str.length > 96 || /[;{}<>\\]/.test(str)) {
    return fallback;
  }
  return str;
}

export function readResolvedColdTheme(doc = typeof document !== 'undefined' ? document : null) {
  const root = doc?.documentElement;
  const isNight = Boolean(root?.classList?.contains('night'));
  const defaults = isNight ? DEFAULT_DARK_THEME : DEFAULT_LIGHT_THEME;
  if(!root || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return {...defaults};
  }
  try {
    const cs = window.getComputedStyle(root);
    const getVar = (name, fallback) => sanitizeCssValue(cs.getPropertyValue(name), fallback);
    return {
      isNight,
      backgroundColor: getVar('--background-color', defaults.backgroundColor),
      surfaceColor: getVar('--surface-color', defaults.surfaceColor),
      primaryTextColor: getVar('--primary-text-color', defaults.primaryTextColor),
      secondaryTextColor: getVar('--secondary-text-color', defaults.secondaryTextColor),
      primaryColor: getVar('--primary-color', defaults.primaryColor),
      lightPrimaryColor: getVar('--light-primary-color', defaults.lightPrimaryColor),
      borderColor: getVar('--border-color', defaults.borderColor),
      secondaryBgColor: getVar('--input-search-background-color', defaults.secondaryBgColor),
      rootFontSize: sanitizeCssValue(root.style?.fontSize || cs.fontSize, defaults.rootFontSize)
    };
  } catch(_err) {
    return {...defaults};
  }
}

export function buildRealDomColdShellCss({theme, htmlVarsCss = '', themeStyleCss = ''} = {}) {
  const base = theme?.isNight === false ? DEFAULT_LIGHT_THEME : DEFAULT_DARK_THEME;
  const bg = sanitizeCssValue(theme?.backgroundColor, base.backgroundColor);
  const text = sanitizeCssValue(theme?.primaryTextColor, base.primaryTextColor);
  const rootFontSize = sanitizeCssValue(theme?.rootFontSize, base.rootFontSize);

  return `html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:${bg};color:${text};font-size:${rootFontSize}}` +
    `#ugram-cold-shell{position:fixed;inset:0;z-index:2147483000;width:100%;height:100%;overflow:hidden;background:${bg};contain:layout style paint}` +
    `#ugram-cold-shell>#page-chats{display:flex!important;width:100%;height:100%}` +
    `#ugram-cold-shell .chatlist-chat.is-cold-selected{background:var(--light-primary-color,rgba(135,116,225,0.14))}` +
    `#ugram-cold-splash{position:fixed;inset:0;z-index:2147483100;display:flex;align-items:center;justify-content:center;background:${bg};opacity:1;transition:opacity 140ms ease;pointer-events:auto}` +
    `#ugram-cold-splash.is-hiding{opacity:0;pointer-events:none}` +
    (htmlVarsCss || '') +
    (themeStyleCss || '');
}

export function buildColdShellCriticalCss(themeInput) {
  const base = themeInput?.isNight === false ? DEFAULT_LIGHT_THEME : DEFAULT_DARK_THEME;
  const t = {
    isNight: themeInput?.isNight ?? base.isNight,
    backgroundColor: sanitizeCssValue(themeInput?.backgroundColor, base.backgroundColor),
    surfaceColor: sanitizeCssValue(themeInput?.surfaceColor, base.surfaceColor),
    primaryTextColor: sanitizeCssValue(themeInput?.primaryTextColor, base.primaryTextColor),
    secondaryTextColor: sanitizeCssValue(themeInput?.secondaryTextColor, base.secondaryTextColor),
    primaryColor: sanitizeCssValue(themeInput?.primaryColor, base.primaryColor),
    lightPrimaryColor: sanitizeCssValue(themeInput?.lightPrimaryColor, base.lightPrimaryColor),
    borderColor: sanitizeCssValue(themeInput?.borderColor, base.borderColor),
    secondaryBgColor: sanitizeCssValue(themeInput?.secondaryBgColor, base.secondaryBgColor),
    rootFontSize: sanitizeCssValue(themeInput?.rootFontSize, base.rootFontSize)
  };

  return `html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:${t.backgroundColor};color:${t.primaryTextColor};font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:${t.rootFontSize};-webkit-font-smoothing:antialiased}` +
    `#ugram-cold-shell{--cs-bg:${t.backgroundColor};--cs-surface:${t.surfaceColor};--cs-text:${t.primaryTextColor};--cs-muted:${t.secondaryTextColor};--cs-accent:${t.primaryColor};--cs-accent-soft:${t.lightPrimaryColor};--cs-border:${t.borderColor};--cs-input:${t.secondaryBgColor};position:fixed;inset:0;z-index:2147483000;display:flex;width:100%;height:100%;background:var(--cs-bg);color:var(--cs-text);contain:layout style paint}` +
    `.ugram-cold-sidebar{position:relative;display:flex;flex-direction:column;width:min(26.25rem,36vw);min-width:19rem;max-width:100%;height:100%;background:var(--cs-surface);border-right:1px solid var(--cs-border);box-sizing:border-box;flex:0 0 auto}` +
    `.ugram-cold-detail{flex:1 1 auto;min-width:0;height:100%;background:var(--cs-bg)}` +
    `.ugram-cold-header{display:flex;align-items:center;gap:0.625rem;height:3.5rem;padding:0 0.75rem;flex:0 0 auto;box-sizing:border-box}` +
    `.ugram-cold-burger{width:2.5rem;height:2.5rem;border:0;border-radius:50%;background:transparent;color:var(--cs-muted);display:flex;align-items:center;justify-content:center;padding:0;flex:0 0 auto;cursor:pointer}` +
    `.ugram-cold-search{flex:1 1 auto;min-width:0;height:2.5rem;border-radius:9999px;background:var(--cs-input);border:1px solid var(--cs-border);display:flex;align-items:center;gap:0.5rem;padding:0 0.875rem;color:var(--cs-muted);font-size:0.9375rem;box-sizing:border-box;cursor:text}` +
    `.ugram-cold-logo{width:2rem;height:2rem;flex:0 0 auto;display:flex;align-items:center;justify-content:center}` +
    `.ugram-cold-folders{display:flex;align-items:center;gap:0.375rem;padding:0.25rem 0.75rem 0.5rem;border-bottom:1px solid var(--cs-border);overflow-x:auto;scrollbar-width:none;flex:0 0 auto}` +
    `.ugram-cold-folders::-webkit-scrollbar{display:none}` +
    `.ugram-cold-folder{display:inline-flex;align-items:center;gap:0.375rem;padding:0.375rem 0.75rem;border:0;border-radius:9999px;background:transparent;color:var(--cs-muted);font:500 0.875rem/1.2 inherit;white-space:nowrap;cursor:pointer;flex:0 0 auto}` +
    `.ugram-cold-folder.is-active{color:var(--cs-accent);background:var(--cs-accent-soft)}` +
    `.ugram-cold-folder-badge{display:inline-flex;align-items:center;justify-content:center;min-width:1.25rem;height:1.25rem;padding:0 0.375rem;border-radius:9999px;font-size:0.75rem;font-weight:600;color:#fff;background:var(--cs-accent);box-sizing:border-box}` +
    `.ugram-cold-folder-badge.is-muted{background:rgba(160,160,160,0.45)}` +
    `.ugram-cold-list{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;padding:0.25rem 0.5rem;box-sizing:border-box;-webkit-overflow-scrolling:touch}` +
    `.ugram-cold-row{display:flex;align-items:center;gap:0.75rem;height:4.5rem;padding:0 0.5rem;border-radius:0.75rem;cursor:pointer;box-sizing:border-box;user-select:none}` +
    `.ugram-cold-row.is-archive{height:3rem}` +
    `.ugram-cold-row.is-cold-selected{background:var(--cs-accent-soft)}` +
    `.ugram-cold-avatar{flex:0 0 auto;width:3.375rem;height:3.375rem;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:1.1875rem;font-weight:600;color:#fff;background:linear-gradient(180deg,#82b1ff,#4f8df7);text-transform:uppercase}` +
    `.ugram-cold-avatar.is-forum{border-radius:37%}` +
    `.ugram-cold-row.is-archive .ugram-cold-avatar{width:2rem;height:2rem;font-size:0.8125rem;background:linear-gradient(180deg,#9aa0a6,#74797f)}` +
    `.ugram-cold-avatar[data-color="red"]{background:linear-gradient(180deg,#ff885e,#ff516a)}` +
    `.ugram-cold-avatar[data-color="orange"]{background:linear-gradient(180deg,#ffcd6a,#ffa85c)}` +
    `.ugram-cold-avatar[data-color="violet"]{background:linear-gradient(180deg,#82b1ff,#665fff)}` +
    `.ugram-cold-avatar[data-color="green"]{background:linear-gradient(180deg,#a0de7e,#54cb68)}` +
    `.ugram-cold-avatar[data-color="cyan"]{background:linear-gradient(180deg,#53edd6,#28c9b7)}` +
    `.ugram-cold-avatar[data-color="blue"]{background:linear-gradient(180deg,#72d5fd,#2a9ef1)}` +
    `.ugram-cold-avatar[data-color="pink"]{background:linear-gradient(180deg,#e0a2f3,#d669ed)}` +
    `.ugram-cold-avatar[data-color="archive"]{background:linear-gradient(180deg,#9aa0a6,#74797f)}` +
    `.ugram-cold-avatar-img{width:100%;height:100%;object-fit:cover;display:block}` +
    `.ugram-cold-body{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:0.1875rem}` +
    `.ugram-cold-top,.ugram-cold-bottom{display:flex;align-items:center;gap:0.5rem;min-width:0}` +
    `.ugram-cold-title{flex:1 1 auto;min-width:0;font-size:1rem;font-weight:600;line-height:1.3;color:var(--cs-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}` +
    `.ugram-cold-time{flex:0 0 auto;font-size:0.75rem;color:var(--cs-muted);white-space:nowrap}` +
    `.ugram-cold-subtitle{flex:1 1 auto;min-width:0;font-size:0.875rem;line-height:1.3;color:var(--cs-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}` +
    `.ugram-cold-badge{flex:0 0 auto;min-width:1.375rem;height:1.375rem;padding:0 0.4375rem;border-radius:9999px;background:var(--cs-accent);color:#fff;font-size:0.75rem;font-weight:600;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box}` +
    `.ugram-cold-badge.is-muted{background:rgba(160,160,160,0.45)}` +
    `.ugram-cold-pin{flex:0 0 auto;width:1rem;height:1rem;color:var(--cs-muted);display:inline-flex;align-items:center;justify-content:center}` +
    `.ugram-cold-fab{position:absolute;right:1rem;bottom:1.25rem;width:3.375rem;height:3.375rem;border-radius:50%;border:0;background:var(--cs-accent);color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,0.28);pointer-events:none}` +
    `#ugram-cold-splash{position:fixed;inset:0;z-index:2147483100;display:flex;align-items:center;justify-content:center;background:${t.backgroundColor};opacity:1;transition:opacity 140ms ease;pointer-events:auto}` +
    `#ugram-cold-splash.is-hiding{opacity:0;pointer-events:none}` +
    `@media (max-width:600px){.ugram-cold-sidebar{width:100%;min-width:0;border-right:0}.ugram-cold-detail{display:none}}`;
}
