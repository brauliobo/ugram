import confirmationPopup from '@components/confirmationPopup';
import Icon from '@components/icon';
import {createStarGiftBackdrop} from '@components/stargifts/stargiftBackdropNative';
import {transferStarGiftConfirmationPopup} from '@components/popups/transferStarGift';
import wrapSticker from '@components/wrappers/sticker';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import formatDuration, {DurationType} from '@helpers/formatDuration';
import liteMode from '@helpers/liteMode';
import tsNow from '@helpers/tsNow';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import styles from '@components/chat/bubbles/starGiftOffer.module.scss';
import backend from '@backend';

function wrapExpiresIn(duration) {
  const formatted = formatDuration(duration, 2);
  if(formatted[0].type <= DurationType.Minutes) formatted.splice(1, Infinity);
  return wrapFormattedDuration(formatted);
}

function getStatus(action, now) {
  if(backend.model.message.isActionAccepted(action)) return {key: 'StarGiftOffer.Accepted'};
  if(backend.model.message.isActionDeclined(action)) return {key: 'StarGiftOffer.Rejected'};
  const expiresAt = backend.model.message.actionDetails(action)?.expiresAt;
  if(expiresAt > now) {
    return {args: [wrapExpiresIn(expiresAt - now)], key: 'StarGiftOffer.ExpiresIn'};
  }
  return {key: 'StarGiftOffer.Expired'};
}

export function createStarGiftOfferBubble({action, gift, middleware, modifyBubble, onOpen, title}) {
  const container = document.createElement('div');
  const giftWrap = document.createElement('div');
  const titleElement = document.createElement('div');
  const statusElement = document.createElement('div');

  container.className = styles.wrap;
  giftWrap.className = styles.giftWrap;
  titleElement.className = styles.title;
  statusElement.className = styles.status;

  giftWrap.append(createStarGiftBackdrop({
    backdrop: gift.collectibleAttributes.backdrop,
    canvasClass: styles.giftBackdropCanvas,
    middleware,
    patternEmoji: gift.collectibleAttributes.pattern.document,
    small: true
  }));

  const sticker = document.createElement('div');
  giftWrap.append(sticker);
  void wrapSticker({
    div: sticker,
    doc: gift.collectibleAttributes.model.document,
    height: 48,
    middleware,
    play: liteMode.isAvailable('stickers_chat'),
    width: 48
  }).then(result => result.render);

  titleElement.append(title);
  const updateStatus = () => {
    const status = getStatus(action, tsNow(true));
    statusElement.replaceChildren(i18n(status.key, status.args));
  };
  updateStatus();
  container.append(giftWrap, titleElement, statusElement);

  const onClick = () => onOpen(gift);
  container.addEventListener('click', onClick);
  middleware.onClean(() => container.removeEventListener('click', onClick));

  if(showStarGiftOfferButtons(action)) {
    const interval = self.setInterval(() => {
      const update = () => {
        updateStatus();
        if(!showStarGiftOfferButtons(action)) self.clearInterval(interval);
      };
      modifyBubble ? void modifyBubble(update) : update();
    }, 30000);
    middleware.onClean(() => self.clearInterval(interval));
  }

  return container;
}

export function showStarGiftOfferButtons(action) {
  const expiresAt = backend.model.message.actionDetails(action)?.expiresAt;
  return !backend.model.message.isActionAccepted(action) && !backend.model.message.isActionDeclined(action) && expiresAt > tsNow(true);
}

function createReplyButton({icon, middleware, onClick, position, text}) {
  const button = document.createElement('button');
  const label = document.createElement('span');

  button.type = 'button';
  button.classList.add('reply-markup-button', position);
  label.classList.add('reply-markup-button-text', 'reply-markup-suggested-action');
  label.append(Icon(icon), i18n(text));
  button.append(label);
  button.addEventListener('click', onClick);
  middleware.onClean(() => button.removeEventListener('click', onClick));
  return button;
}

export function createStarGiftOfferReplyMarkup({gift, message, middleware}) {
  const container = document.createElement('div');
  const row = document.createElement('div');
  container.classList.add('reply-markup');
  row.classList.add('reply-markup-row');

  const onReject = async() => {
    await confirmationPopup({
      button: {isDanger: true, langKey: 'StarGiftOffer.Reject'},
      descriptionLangArgs: [await wrapPeerTitle({peerId: message.peerId})],
      descriptionLangKey: 'StarGiftOffer.RejectOfferText',
      titleLangKey: 'StarGiftOffer.RejectOfferTitle'
    });
    await backend.payments.resolveGiftOffer(message.id, 'reject');
  };
  const onAccept = () => transferStarGiftConfirmationPopup({
    fromOffer: message.action,
    gift,
    handleSubmit: async() => {
      await backend.payments.resolveGiftOffer(message.id, 'accept');
    },
    recipient: message.peerId
  });

  row.append(
    createReplyButton({
      icon: 'crossround_filled',
      middleware,
      onClick: () => void onReject(),
      position: 'is-first',
      text: 'StarGiftOffer.Reject'
    }),
    createReplyButton({
      icon: 'checkround_filled',
      middleware,
      onClick: onAccept,
      position: 'is-last',
      text: 'StarGiftOffer.Accept'
    })
  );
  container.append(row);
  return container;
}
