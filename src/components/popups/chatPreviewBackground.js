import {createChatBackground} from '@components/chat/bubbles/chatBackground';
import {resolveChatPreviewBackground} from '@components/popups/chatPreviewModel';
import themeController from '@helpers/themeController';
import rootScope from '@lib/rootScope';
import {appStateSource, getAppState} from '@stores/appStateSource';
import {getFullPeerAccessor} from '@stores/fullPeers';

export default function mountChatPreviewBackground({chat, element, peerId}) {
  const fullPeer = getFullPeerAccessor(peerId);
  const background = createChatBackground({
    height: 540,
    onHighlightColor(hsla) {
      themeController.applyHighlightingColor({element: chat.container, hsla});
    },
    transition: 'auto',
    width: 432
  });
  element.append(background.element);

  function resolve() {
    return resolveChatPreviewBackground(fullPeer.getSnapshot(), getAppState().accountThemes);
  }

  function refresh(forceTheme = false) {
    const next = resolve();
    chat.currentTheme = next.theme;
    chat.applyContainerTheme();
    const renderTheme = next.theme || themeController.getTheme();
    void background.update({
      ...next,
      theme: forceTheme ? {...renderTheme} : renderTheme
    });
  }

  const unsubscribePeer = fullPeer.subscribe(() => refresh());
  const unsubscribeState = appStateSource.subscribe((_state, change) => {
    if(change?.keys.includes('accountThemes')) refresh();
  });
  const refreshTheme = () => refresh(true);
  rootScope.addEventListener('theme_changed', refreshTheme);
  refresh();

  return () => {
    unsubscribePeer();
    unsubscribeState();
    rootScope.removeEventListener('theme_changed', refreshTheme);
    background.destroy();
  };
}
