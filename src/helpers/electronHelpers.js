/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */

import {PLATFORM_IDS, getPlatformHost} from '@/ugram/platform';

/**
 * Returns the underlying Electron host helpers only when running under a verified
 * Electron host (DOM-clobbering safe, via `@/ugram/platform`).
 */
export function getElectronHelpers(win) {
  const host = getPlatformHost(win);
  if(host.id === PLATFORM_IDS.ELECTRON && host.capabilities.externalLinks) {
    return host.raw;
  }
  return undefined;
}

const EXTERNAL_ANCHOR_ATTRIBUTE = 'data-open-external';
let listening = false;

function listenForExternalAnchors() {
  if(listening) {
    return;
  }
  listening = true;
  document.addEventListener('click', (e) => {
    if(e.defaultPrevented) {
      return;
    }
    const host = getPlatformHost();
    if(!host.isNative || !host.capabilities.externalLinks || typeof host.shell.openExternal !== 'function') {
      return;
    }
    const anchor = e.target?.closest?.('a[' + EXTERNAL_ANCHOR_ATTRIBUTE + ']');
    if(!anchor?.href) {
      return;
    }
    e.preventDefault();
    host.shell.openExternal(anchor.href);
  });
}

/**
 * Mark an anchor as belonging to the system browser. The URL stays in `href` as data and is read
 * back at click time — it is never interpolated into executable markup, so a URL containing quotes
 * cannot escape into script.
 */
export default function setExternalToAnchor(anchor) {
  anchor.setAttribute(EXTERNAL_ANCHOR_ATTRIBUTE, '');
  listenForExternalAnchors();
  return anchor;
}
