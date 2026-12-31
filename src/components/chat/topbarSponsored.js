import {NULL_PEER_ID} from '@appManagers/constants';
import classNames from '@helpers/string/classNames';
import styles from '@components/chat/topbarSponsored.module.scss';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import appImManager from '@lib/appImManager';
import wrapPhoto from '@components/wrappers/photo';
import PopupPremium from '@components/popups/premium';
import createContextMenu from '@helpers/dom/createContextMenu';
import {copyTextToClipboard} from '@helpers/clipboard';
import {getSponsoredMessageButtons} from '@components/chat/contextMenu';
import {showAdReport} from '@components/popups/reportAd';
import {getMiddleware} from '@helpers/middleware';
import Icon from '@components/icon';
import {i18n} from '@lib/langPack';
import {createTopbarPlate} from '@components/chat/topbarPlate';
import backend from '@backend';
import {MediaKind} from '@backend/model';

function getSponsoredPhoto(message) {
  if(message.photo) return message.photo;
  if(backend.model.media.kind(message.media) === MediaKind.PHOTO) return message.media.photo;
}

function createSponsoredBody({message, setHidden, chat}) {
  if(!message) return document.createDocumentFragment();
  const fragment = document.createDocumentFragment();
  const container = document.createElement('div');
  container.className = classNames(styles.container, 'quote-like-hoverable', 'overflow-hidden');
  const photo = getSponsoredPhoto(message);
  const middleware = getMiddleware();
  const handleReportAd = () => showAdReport(message, () => setHidden(false));
  createContextMenu({
    listenTo: container,
    buttons: getSponsoredMessageButtons({
      message,
      handleReportAd,
      handleCopy: () => copyTextToClipboard(message.message)
    }),
    middleware: middleware.get()
  });
  container.addEventListener('click', () => appImManager.onSponsoredMessageClick(message));
  if(photo) {
    const photoWrap = document.createElement('div');
    photoWrap.className = classNames(styles.photoWrap, 'disable-hover');
    const photoElement = document.createElement('div');
    photoElement.className = styles.photo;
    photoWrap.append(photoElement);
    container.append(photoWrap);
    wrapPhoto({
      photo,
      container: photoElement,
      boxWidth: 32,
      boxHeight: 32,
      withoutPreloader: true,
      middleware: middleware.get()
    });
  }
  const content = document.createElement('div');
  content.className = classNames(styles.content, 'disable-hover');
  const title = document.createElement('div');
  title.className = 'text-bold';
  const adLabel = i18n('SponsoredMessageAd');
  adLabel.classList.add('primary');
  title.append(adLabel, document.createTextNode(' '), wrapEmojiText(message.title));
  const text = document.createElement('div');
  text.className = 'pre-wrap';
  text.append(wrapRichText(message.message, {entities: message.entities}));
  content.append(title, text);
  container.append(content);
  const close = document.createElement('button');
  close.className = 'btn-icon';
  close.type = 'button';
  close.append(Icon('close'));
  close.addEventListener('click', (event) => {
    event.stopPropagation();
    PopupPremium.show({feature: 'no_ads'});
  });
  fragment.append(container, close);
  return {fragment, middleware};
}

export default function createChatSponsoredPlate(topbar, chat) {
  let currentPeerId = NULL_PEER_ID;
  let body;
  let requestVersion = 0;
  const plate = createTopbarPlate({
    modifier: 'sponsored',
    height: 'auto',
    onVisibilityChange: () => topbar.setFloating(),
    render: ({setHidden}) => {
      body = document.createElement('div');
      body.className = 'pinned-sponsored-body';
      body.setHidden = setHidden;
      return body;
    }
  });
  const render = (message, setHidden) => {
    const rendered = createSponsoredBody({message, setHidden, chat});
    body.replaceChildren(rendered.fragment);
    body._sponsoredMiddleware?.destroy?.();
    body._sponsoredMiddleware = rendered.middleware;
  };
  const setPeerId = (peerId) => {
    currentPeerId = peerId;
    const version = ++requestVersion;
    plate.setHidden(true);
    if(peerId === NULL_PEER_ID || !peerId.isUser() || !chat.isBot) return;
    backend.messages.getSponsoredMessage(peerId).then((result) => {
      if(version !== requestVersion || currentPeerId !== peerId || !body) return;
      const message = !backend.model.message.isSponsoredMessagesEmpty(result) && result?.messages?.length ? result.messages[0] : undefined;
      if(!message) return;
      render(message, plate.setHidden);
      plate.setHidden(false);
    });
  };
  return {
    ...plate,
    setPeerId,
    destroy() {
      requestVersion++;
      body?._sponsoredMiddleware?.destroy?.();
      plate.destroy();
    }
  };
}
