const {
  ACCOUNT_POPOVER_MAX_HEIGHT,
  ACCOUNT_POPOVER_MIN_HEIGHT,
  ACCOUNT_POPOVER_WIDTH,
  clampBounds,
  createBaseWebPreferences,
  DEFAULT_SHELL_BAR_HEIGHT,
  getUsableWebContents,
  MULTIMODAL_CHANNELS
} = require('../multimodalConstants');
const {disposeView} = require('./sessionPermissions');

function createAccountPopoverController({
  mainWindow,
  WebContentsView,
  session,
  isDev,
  shellUrl,
  telegramPreloadPath,
  isDestroyed,
  getState,
  syncViewLayout,
  emitStateChange
}) {
  let accountPopoverView = null;
  let accountPopoverMounted = false;
  let accountPopoverOpen = false;
  const accountPopoverRect = {
    x:      252,
    y:      DEFAULT_SHELL_BAR_HEIGHT,
    width:  ACCOUNT_POPOVER_WIDTH,
    height: 180
  };

  function resolveAccountPopoverUrl() {
    const base = (typeof shellUrl === 'string' && shellUrl.trim())
      ? shellUrl.trim()
      : (mainWindow?.webContents?.getURL?.() || '');
    if(!base) {
      return '';
    }
    try {
      const parsed = new URL(base);
      parsed.searchParams.set('popover', 'accounts');
      return parsed.toString();
    } catch(_error) {
      return '';
    }
  }

  function computeBounds() {
    const contentBounds = mainWindow?.getContentBounds?.() || {x: 0, y: 0, width: 1280, height: 860};
    const maxWidth = Math.max(220, Math.min(360, contentBounds.width - 16));
    const width = Math.max(220, Math.min(maxWidth, Math.round(accountPopoverRect.width || ACCOUNT_POPOVER_WIDTH)));
    const maxHeight = Math.max(
      ACCOUNT_POPOVER_MIN_HEIGHT,
      Math.min(ACCOUNT_POPOVER_MAX_HEIGHT, contentBounds.height - DEFAULT_SHELL_BAR_HEIGHT - 8)
    );
    const height = Math.max(
      ACCOUNT_POPOVER_MIN_HEIGHT,
      Math.min(maxHeight, Math.round(accountPopoverRect.height || 180))
    );
    const maxX = Math.max(4, contentBounds.width - width - 4);
    const x = Math.max(4, Math.min(maxX, Math.round(accountPopoverRect.x || 0)));
    const maxY = Math.max(DEFAULT_SHELL_BAR_HEIGHT, contentBounds.height - height - 4);
    const y = Math.max(DEFAULT_SHELL_BAR_HEIGHT, Math.min(maxY, Math.round(accountPopoverRect.y || DEFAULT_SHELL_BAR_HEIGHT)));
    return clampBounds({x, y, width, height});
  }

  function close({emit = true} = {}) {
    if(!accountPopoverOpen) {
      return false;
    }
    accountPopoverOpen = false;
    syncViewLayout();
    if(emit) {
      emitStateChange();
    }
    return true;
  }

  function ensureView() {
    if(getUsableWebContents(accountPopoverView)) {
      return accountPopoverView;
    }

    const view = new WebContentsView({
      webPreferences: createBaseWebPreferences(isDev, {
        session:             session?.defaultSession,
        preload:             telegramPreloadPath,
        additionalArguments: ['--ugram-popover']
      })
    });

    view.setBackgroundColor?.('#00000000');

    const wc = view.webContents;
    const lockPopoverZoom = () => {
      wc.setZoomLevel?.(0);
      wc.setZoomFactor?.(1);
      wc.setVisualZoomLevelLimits?.(1, 1)?.catch?.(() => {});
    };
    lockPopoverZoom();
    wc.on?.('did-finish-load', () => {
      lockPopoverZoom();
      wc.send?.(MULTIMODAL_CHANNELS.stateChanged, getState());
    });

    wc.on?.('blur', () => {
      if(!accountPopoverOpen || isDestroyed()) {
        return;
      }
      if(mainWindow?.webContents?.isFocused?.()) {
        return;
      }
      close();
    });

    accountPopoverView = view;
    view.setVisible?.(false);

    const popoverUrl = resolveAccountPopoverUrl();
    if(popoverUrl && typeof wc.loadURL === 'function') {
      Promise.resolve(wc.loadURL(popoverUrl)).catch((error) => {
        console.warn(`Failed to load Account Popover view (${popoverUrl}):`, error);
      });
    }

    return view;
  }

  function setAccountPopover(input) {
    let nextOpen = accountPopoverOpen;
    if(input && typeof input === 'object') {
      if(input.open !== undefined) {
        nextOpen = !!input.open;
      }
      if(input.x !== undefined && Number.isFinite(Number(input.x))) {
        accountPopoverRect.x = Math.round(Number(input.x));
      }
      if(input.y !== undefined && Number.isFinite(Number(input.y))) {
        accountPopoverRect.y = Math.round(Number(input.y));
      }
      if(input.width !== undefined && Number.isFinite(Number(input.width)) && Number(input.width) > 0) {
        accountPopoverRect.width = Math.round(Number(input.width));
      }
      if(input.height !== undefined && Number.isFinite(Number(input.height)) && Number(input.height) > 0) {
        accountPopoverRect.height = Math.round(Number(input.height));
      }
    } else {
      nextOpen = !!input;
    }

    if(nextOpen) {
      const wasOpen = accountPopoverOpen;
      const view = ensureView();
      accountPopoverOpen = true;
      syncViewLayout();
      if(!wasOpen) {
        getUsableWebContents(view)?.focus?.();
        emitStateChange();
      }
    } else {
      close({emit: true});
    }

    return getState();
  }

  function syncLayout(contentView, {overlayVisible, workspaceJustMounted}) {
    if(accountPopoverOpen && !overlayVisible) {
      const popoverView = ensureView();
      if(getUsableWebContents(popoverView)) {
        const children = contentView?.children;
        const alreadyOnTop = accountPopoverMounted && !workspaceJustMounted &&
          (!Array.isArray(children) || children[children.length - 1] === popoverView);
        if(!alreadyOnTop) {
          if(accountPopoverMounted) {
            contentView?.removeChildView?.(popoverView);
          }
          contentView?.addChildView?.(popoverView);
          accountPopoverMounted = true;
        }
        popoverView.setVisible?.(true);
        popoverView.setBounds?.(computeBounds());
      }
    } else if(accountPopoverView) {
      if(accountPopoverMounted) {
        contentView?.removeChildView?.(accountPopoverView);
        accountPopoverMounted = false;
      }
      accountPopoverView.setVisible?.(false);
    }
  }

  function dispose(contentView) {
    if(accountPopoverView) {
      disposeView(accountPopoverView, accountPopoverMounted, contentView);
      accountPopoverMounted = false;
      accountPopoverOpen = false;
      accountPopoverView = null;
    }
  }

  return {
    close,
    dispose,
    getView:    () => accountPopoverView,
    isOpen:     () => accountPopoverOpen,
    setOpenRaw: (val) => {
      accountPopoverOpen = Boolean(val);
    },
    setAccountPopover,
    syncLayout
  };
}

module.exports = {
  createAccountPopoverController
};
