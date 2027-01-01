import getPeerTitle from '@components/wrappers/getPeerTitle';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import backend from '@backend';

export function getBotId(webApp) {
  return webApp.webViewOptions?.botId ?? backend.model.peer.attachMenuBot(webApp.attachMenuBot)?.peerId;
}

export function getBotPeerId(webApp) {
  const botId = getBotId(webApp);
  if(botId === undefined || botId === null) return undefined;
  return typeof botId.toPeerId === 'function' ? botId.toPeerId(false) : botId;
}

export function dispatchWebViewEvent(webApp, eventType, eventData) {
  if(webApp.destroyed) return;
  webApp.telegramWebView?.dispatchWebViewEvent(eventType, eventData);
}

export async function getBotTitleText(webApp) {
  const shortName = backend.model.peer.attachMenuBot(webApp.attachMenuBot)?.shortName;
  if(shortName) return shortName;
  const peerId = getBotPeerId(webApp);
  if(peerId === undefined) return '';
  try {
    return await getPeerTitle({peerId, plainText: true});
  } catch{
    return String(peerId);
  }
}

export async function getBotTitleNode(webApp) {
  const peerId = getBotPeerId(webApp);
  if(peerId === undefined) return '';
  try {
    return await wrapPeerTitle({peerId});
  } catch{
    return String(peerId);
  }
}

export function debouncePopupMethod(webApp, callback, resultType, debouncedResult) {
  let isOpen = false;
  let debouncing = false;
  let timerId;

  const wrapped = async(...args) => {
    if(isOpen || webApp.destroyed) {
      return;
    }
    const webView = webApp.telegramWebView;
    const lastEvent = webView?.lastDispatchedWebViewEvent;
    if(!debouncing && lastEvent?.type === resultType && lastEvent.count >= 3) {
      debouncing = true;
      timerId = setTimeout(() => {
        if(webApp.telegramWebView?.lastDispatchedWebViewEvent === lastEvent) {
          webApp.telegramWebView.lastDispatchedWebViewEvent.count = 0;
        }
        debouncing = false;
        timerId = undefined;
      }, 3000);
    }
    if(debouncing) {
      dispatchWebViewEvent(webApp, resultType, debouncedResult);
      return;
    }
    isOpen = true;
    try {
      await callback(...args);
    } finally {
      isOpen = false;
    }
  };

  wrapped.cleanup = () => {
    if(timerId !== undefined) {
      clearTimeout(timerId);
      timerId = undefined;
    }
  };

  return wrapped;
}
