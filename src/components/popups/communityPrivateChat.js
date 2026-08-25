import {AvatarNew} from '@components/avatarNew';
import Icon from '@components/icon';
import MediaHeader from '@components/mediaHeader';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {i18n} from '@lib/langPack';
import appImManager from '@lib/appImManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import PopupElement from './index.js';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import styles from '@components/popups/communityPrivateChat.module.scss';

function text(key, args) {
  const value = i18n(key, args);
  return value?.element?.textContent || value?.textContent || String(value);
}

function getKind(peerId) {
  const peer = apiManagerProxy.getPeer(peerId);
  if(peer?._ === 'user' && peer.pFlags?.bot) return 'bot';
  if(peer?._ === 'channel' && peer.pFlags?.broadcast) return 'channel';
  return 'group';
}

function button(label, callback, secondary = false) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = `popup-footer-button btn-primary${secondary ? ' btn-transparent primary text-bold' : ''}`;
  element.textContent = label;
  attachClickEvent(element, callback);
  return element;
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
    this.middlewareHelper.get().onDestroy(() => avatar.dispose?.());

    this.header.classList.add(styles.header);
    const header = MediaHeader({marginBottom: true, class: styles.mediaHeader});
    header.append(
      MediaHeader.Sticker({size: 100, element: avatar.element}),
      MediaHeader.Title({children: title})
    );
    if(options.memberCount !== undefined) {
      header.append(MediaHeader.Subtitle({
        secondary: true,
        children: text(kind === 'channel' ? 'Subscribers' : 'Members', [options.memberCount])
      }));
    }
    this.body.append(header);

    const info = document.createElement('div');
    info.className = `${styles.info} popup-community-private-chat-info`;
    info.append(Icon('eye2', 'inline-icon inline-icon-left'));
    info.append(text(kind === 'bot' ? 'Community.PrivateBotInfo' : kind === 'channel' ? 'Community.PrivateChannelInfo' : 'Community.PrivateChatInfo'));
    this.body.append(info);

    const ownerLabel = text(kind === 'bot' ? 'Community.MessageBotOwner' : kind === 'channel' ? 'Community.MessageChannelOwner' : 'Community.MessageOwner');
    if(options.canOpenChat) {
      this.footer.append(button(text(kind === 'channel' ? 'OpenChannel2' : 'OpenChat'), () => {
        void appImManager.setInnerPeer({peerId: options.peerId});
        this.hide();
      }, true));
    }
    const ownerButton = button(ownerLabel, () => {
      if(!options.requestedByPeerId) return;
      void appImManager.setInnerPeer({peerId: options.requestedByPeerId});
      this.hide();
    });
    ownerButton.disabled = !options.requestedByPeerId;
    this.footer.append(ownerButton);
    this.show();
  }
}

export function showCommunityPrivateChat(options) {
  const popup = new PopupCommunityPrivateChat(options);
  return () => popup.hide();
}

export default showCommunityPrivateChat;
