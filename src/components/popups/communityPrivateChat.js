import {mountVueRegion, VueRegionMode} from '@/vue';
import {AvatarNew} from '@components/avatarNew';
import CommunityPrivateChat from '@components/popups/CommunityPrivateChat.vue';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import apiManagerProxy from '@lib/apiManagerProxy';
import appImManager from '@lib/appImManager';
import {i18n} from '@lib/langPack';
import PopupElement from './index.js';
import styles from '@components/popups/communityPrivateChat.module.scss';
import backend from '@backend';

function text(key, args) {
  const value = i18n(key, args);
  return value?.element?.textContent || value?.textContent || String(value);
}

function getKind(peerId) {
  const peer = apiManagerProxy.getPeer(peerId);
  if(backend.model.peer.isBot(peer)) return 'bot';
  if(backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer) && backend.model.peer.isBroadcast(peer)) return 'channel';
  return 'group';
}

class PopupCommunityPrivateChat extends PopupElement {
  constructor(options) {
    super('popup-community-private-chat', {
      closable: true,
      overlayClosable: true,
      body: true,
      footer: true
    });
    this.options = options;
    this.element.classList.add(styles.popup);
    this.construct();
  }

  async construct() {
    const {options} = this;
    const kind = getKind(options.peerId);
    const title = await getPeerTitle({peerId: options.peerId, plainText: true});
    if(this.destroyed) return;

    const avatar = AvatarNew({peerId: options.peerId, size: 100, isBig: true});
    this.avatar = avatar;
    this.header.classList.add(styles.header);

    const host = document.createElement('div');
    host.style.display = 'contents';
    this.body.append(host);

    const subtitle = options.memberCount !== undefined ?
      text(kind === 'channel' ? 'Subscribers' : 'Members', [options.memberCount]) :
      undefined;
    const infoText = text(
      kind === 'bot' ?
        'Community.PrivateBotInfo' :
        kind === 'channel' ?
          'Community.PrivateChannelInfo' :
          'Community.PrivateChatInfo'
    );
    const openLabel = text(kind === 'channel' ? 'OpenChannel2' : 'OpenChat');
    const ownerLabel = text(
      kind === 'bot' ?
        'Community.MessageBotOwner' :
        kind === 'channel' ?
          'Community.MessageChannelOwner' :
          'Community.MessageOwner'
    );

    const mounted = mountVueRegion({
      mode: VueRegionMode.PURE_VAPOR,
      component: CommunityPrivateChat,
      target: host,
      props: {
        title,
        subtitle,
        infoText,
        openLabel,
        ownerLabel,
        canOpenChat: !!options.canOpenChat,
        ownerDisabled: !options.requestedByPeerId,
        avatarElement: avatar.element,
        footerTarget: this.footer,
        onOpenChat: () => {
          void appImManager.setInnerPeer({peerId: options.peerId});
          this.hide();
        },
        onMessageOwner: () => {
          if(!options.requestedByPeerId) return;
          void appImManager.setInnerPeer({peerId: options.requestedByPeerId});
          this.hide();
        }
      }
    });

    this.middlewareHelper.get().onDestroy(() => {
      mounted.unmount();
      avatar.dispose?.();
    });

    this.show();
  }
}

export function showCommunityPrivateChat(options) {
  const popup = new PopupCommunityPrivateChat(options);
  return () => popup.hide();
}

export default showCommunityPrivateChat;
