const {getUsableWebContents, isExternalMode, isWindowUsable, makeViewKey} = require('./multimodalConstants');

const THROTTLEABLE_BACKGROUND_MODES = new Set(['x', 'reddit']);

/**
 * Dynamically throttles heavy external feed WebContentsViews (X, Reddit) whenever
 * they are not actively visible on screen, while leaving Telegram and WhatsApp
 * unthrottled so calls, messages, and notifications remain instant.
 */
function syncExternalViewThrottling({
  destroyed,
  mainWindow,
  activeMode,
  overlayVisible,
  getActiveAccountId,
  views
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
    if(!wc || typeof wc.setBackgroundThrottling !== 'function') {
      continue;
    }
    const mode = String(viewKey).split(':')[0];
    if(!THROTTLEABLE_BACKGROUND_MODES.has(mode)) {
      continue;
    }
    const isActiveAndVisible = isWindowVisibleNow && !isMinimizedNow && !overlayVisible && viewKey === activeKey;
    wc.setBackgroundThrottling(!isActiveAndVisible);
  }
}

module.exports = {
  THROTTLEABLE_BACKGROUND_MODES,
  syncExternalViewThrottling
};
