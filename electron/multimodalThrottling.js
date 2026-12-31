const {
  getUsableWebContents,
  isExternalMode,
  isWindowUsable,
  makeViewKey
} = require('./multimodalConstants');

const THROTTLEABLE_BACKGROUND_MODES = new Set(['x', 'reddit']);
const ANIMATION_SUSPENDABLE_MODES = new Set(['x', 'reddit', 'whatsapp']);
const lastAppliedVisibility = new WeakMap();

const SUSPEND_EXTERNAL_ANIMATIONS_SCRIPT = `(() => {
  try {
    if(!document.getElementById('ugram-bg-pause')) {
      const st = document.createElement('style');
      st.id = 'ugram-bg-pause';
      st.textContent = '*{animation-play-state:paused!important;transition-duration:0s!important}';
      (document.head || document.documentElement)?.appendChild(st);
    }
    for(const v of document.querySelectorAll('video')) { if(!v.paused) v.pause(); }
    if(typeof document.getAnimations === 'function') {
      const s = window.__ugramPausedAnims || (window.__ugramPausedAnims = new Set());
      for(const a of document.getAnimations()) {
        if(a.playState === 'running') { a.pause(); s.add(a); }
      }
    }
  } catch(_e) {}
})()`;

const RESUME_EXTERNAL_ANIMATIONS_SCRIPT = `(() => {
  try {
    document.getElementById('ugram-bg-pause')?.remove();
    const s = window.__ugramPausedAnims;
    if(!s) return;
    for(const a of Array.from(s)) {
      s.delete(a);
      try { if(a.playState === 'paused') a.play(); } catch(_e) {}
    }
  } catch(_e) {}
})()`;

/**
 * Dynamically throttles heavy external feed WebContentsViews (X, Reddit) whenever
 * they are not actively visible on screen and suspends their background videos and
 * CSS/Web animations, while leaving Telegram and WhatsApp unthrottled so calls,
 * messages, and notifications remain instant.
 */
function syncExternalViewThrottling({
  destroyed,
  mainWindow,
  activeMode,
  overlayVisible,
  getActiveAccountId,
  views,
  force = false,
  targetWc = null
}) {
  if(destroyed || !isWindowUsable(mainWindow)) {
    return;
  }
  const isWindowVisibleNow = typeof mainWindow.isVisible === 'function' ? Boolean(mainWindow.isVisible()) : true;
  const isMinimizedNow = typeof mainWindow.isMinimized === 'function' ? Boolean(mainWindow.isMinimized()) : false;
  const activeKey = isExternalMode(activeMode)
    ? makeViewKey(activeMode, getActiveAccountId(activeMode))
    : null;

  for(const [viewKey, view] of views.entries()) {
    const wc = getUsableWebContents(view);
    if(!wc || (targetWc && wc !== targetWc)) {
      continue;
    }
    const mode = String(viewKey).split(':')[0];
    if(!ANIMATION_SUSPENDABLE_MODES.has(mode)) {
      continue;
    }
    const isActiveAndVisible = isWindowVisibleNow && !isMinimizedNow && !overlayVisible && viewKey === activeKey;
    if(THROTTLEABLE_BACKGROUND_MODES.has(mode) && typeof wc.setBackgroundThrottling === 'function') {
      wc.setBackgroundThrottling(!isActiveAndVisible);
    }
    const prevVisible = lastAppliedVisibility.get(wc);
    if(force || prevVisible !== isActiveAndVisible) {
      lastAppliedVisibility.set(wc, isActiveAndVisible);
      if(typeof wc.executeJavaScript === 'function') {
        const script = isActiveAndVisible ? RESUME_EXTERNAL_ANIMATIONS_SCRIPT : SUSPEND_EXTERNAL_ANIMATIONS_SCRIPT;
        Promise.resolve(wc.executeJavaScript(script, true)).catch(() => {});
      }
    }
  }
}

module.exports = {
  THROTTLEABLE_BACKGROUND_MODES,
  syncExternalViewThrottling
};
