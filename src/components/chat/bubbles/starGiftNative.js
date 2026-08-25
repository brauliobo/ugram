import Button from '@components/button';
import Icon from '@components/icon';
import PeerTitle from '@components/peerTitle';
import {Sparkles} from '@components/sparkles';
import {createStarGiftBackdrop} from '@components/stargifts/stargiftBackdropNative';
import wrapSticker from '@components/wrappers/sticker';
import {createSessionAvatarController} from '@components/vueTabs/sessionAvatarController';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';
import {rgbIntToHex} from '@helpers/color';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import formatNumber from '@helpers/number/formatNumber';
import classNames from '@helpers/string/classNames';
import {i18n} from '@lib/langPack';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import styles from '@components/chat/bubbles/starGift.module.scss';
import stylesCommon from '@components/chat/bubbles/service.module.scss';
import badgeStyles from '@components/stargifts/stargiftBadge.module.scss';

function createCompactAvatar(peerId, middleware) {
  const avatar = document.createElement('span');
  const controller = createSessionAvatarController({middleware, peerId, size: 16});
  avatar.className = 'avatar avatar-16 avatar-gradient';
  avatar.style.setProperty('--size', '16px');

  const render = (snapshot) => {
    avatar.dataset.color = snapshot.color || '';
    avatar.setAttribute('aria-label', snapshot.label);
    avatar.replaceChildren();
    if(snapshot.imageUrl && !snapshot.imageError) {
      const image = document.createElement('img');
      image.className = 'avatar-photo';
      image.alt = '';
      image.decoding = 'async';
      image.src = snapshot.imageUrl;
      image.addEventListener('error', controller.imageFailed, {once: true});
      avatar.append(image);
    } else if(snapshot.icon) {
      avatar.append(Icon(snapshot.icon, 'avatar-icon'));
    } else {
      const initials = document.createElement('span');
      initials.className = 'avatar-abbreviation';
      initials.textContent = snapshot.initials;
      avatar.append(initials);
    }
  };

  const unsubscribe = controller.subscribe(render);
  middleware.onClean(() => {
    unsubscribe();
    controller.dispose();
  });
  render(controller.getSnapshot());
  void controller.refresh();
  return avatar;
}

function createGiftMessage(options) {
  const {gift} = options;
  if(gift.raw._ === 'starGiftUnique') {
    const info = document.createElement('div');
    const title = document.createElement('div');
    const properties = document.createElement('div');
    info.className = styles.uniqueGiftInfo;
    title.className = styles.uniqueGiftTitle;
    properties.className = styles.uniqueGiftProps;
    title.textContent = getCollectibleName(gift.raw);
    const values = [
      ['StarGiftModel', gift.collectibleAttributes.model.name],
      ['StarGiftBackdrop', gift.collectibleAttributes.backdrop.name],
      ['StarGiftPattern', gift.collectibleAttributes.pattern.name]
    ];
    values.forEach(([key, value]) => {
      const name = i18n(key);
      const content = document.createElement('div');
      name.classList.add(styles.uniqueGiftPropName);
      content.className = styles.uniqueGiftPropValue;
      content.textContent = value;
      properties.append(name, content);
    });
    info.append(title, properties);
    return info;
  }
  if(options.message) return wrapRichText(options.message.text, {entities: options.message.entities});
  if(options.asUpgrade) {
    return i18n(options.ownerId ? 'StarGiftDefaultMessageUpgradeOut' : 'StarGiftDefaultMessageUpgrade', options.ownerId ? [new PeerTitle({peerId: options.ownerId}).element] : undefined);
  }
  if(gift.raw.convert_stars !== undefined && !gift.isUpgraded) {
    const key = gift.isIncoming ? 'StarGiftDefaultMessageConvertable' : 'StarGiftDefaultMessageConvertableOut';
    const args = gift.isIncoming ? [String(gift.raw.convert_stars)] : [new PeerTitle({peerId: options.ownerId}).element, String(gift.raw.convert_stars)];
    return i18n(key, args);
  }
  const key = gift.isIncoming ? 'StarGiftDefaultMessage' : 'StarGiftDefaultMessageOut';
  return i18n(key, gift.isIncoming ? undefined : [new PeerTitle({peerId: options.ownerId}).element]);
}

function createBadge(gift) {
  const badge = document.createElement('div');
  const text = document.createElement('div');
  badge.className = classNames(badgeStyles.badge, styles.badge);
  text.className = badgeStyles.text;
  const backdrop = gift.collectibleAttributes?.backdrop;
  if(backdrop) badge.style.background = `linear-gradient(180deg, ${rgbIntToHex(backdrop.center_color)} 0%, ${rgbIntToHex(backdrop.edge_color)} 100%)`;
  text.append(i18n('StarGiftLimitedBadgeNum', [formatNumber(gift.raw.availability_total, 1)]));
  badge.append(text);
  return badge;
}

export function createStarGiftBubble(options) {
  const {gift, middleware} = options;
  const container = document.createElement('div');
  container.className = classNames(styles.bubble, gift.raw._ === 'starGiftUnique' && styles.bubbleIsUnique, stylesCommon.addon);
  if(gift.raw.availability_total) container.append(createBadge(gift));
  if(gift.collectibleAttributes) {
    container.append(createStarGiftBackdrop({
      backdrop: gift.collectibleAttributes.backdrop,
      className: styles.backdrop,
      middleware,
      patternEmoji: gift.collectibleAttributes.pattern.document
    }));
  }

  const sticker = document.createElement('div');
  sticker.className = styles.sticker;
  container.append(sticker);
  void wrapSticker({
    ...options.wrapStickerOptions,
    div: sticker,
    doc: gift.sticker,
    height: 120,
    middleware,
    width: 120
  });

  const fromUser = document.createElement('div');
  fromUser.className = styles.fromUser;
  fromUser.append(createCompactAvatar(options.fromId, middleware), new PeerTitle({peerId: options.fromId}).element);
  const from = i18n(options.asPrepaidUpgrade ? 'StarGiftUpgradeFrom' : 'StarGiftFrom', [fromUser]);
  from.classList.add(styles.from);
  const message = document.createElement('div');
  message.className = styles.message;
  message.append(createGiftMessage(options));

  const button = Button(classNames('bubble-service-button', options.asUpgrade && styles.upgradeButton), {
    noRipple: true,
    text: options.asUpgrade ? 'ActionGiftPremiumUnpack' : 'ActionGiftPremiumView'
  });
  button.prepend(Sparkles({isDiv: true, mode: 'button'}));
  if(options.asUpgrade) button.append(Icon('unpack', 'button-icon'));
  const onView = () => void options.onViewClick();
  button.addEventListener('click', onView);
  middleware.onClean(() => button.removeEventListener('click', onView));
  container.append(from, message, button);
  return container;
}

export function createUniqueStarGiftWebPageBox(options) {
  const box = document.createElement('div');
  box.className = styles.webPageBox;
  box.append(createStarGiftBackdrop({
    backdrop: options.gift.collectibleAttributes.backdrop,
    canvasClass: styles.webPageBackdropCanvas,
    className: styles.webPageBackdrop,
    middleware: options.middleware,
    patternEmoji: options.gift.collectibleAttributes.pattern.document
  }));
  const sticker = document.createElement('div');
  sticker.className = styles.webPageSticker;
  box.append(sticker);
  void wrapSticker({
    ...options.wrapStickerOptions,
    div: sticker,
    doc: options.gift.collectibleAttributes.model.document,
    height: 120,
    middleware: options.middleware,
    width: 120
  });
  const onClick = (event) => simulateClickEvent(event.target.closest('.webpage-quote'));
  box.addEventListener('click', onClick);
  options.middleware.onClean(() => box.removeEventListener('click', onClick));
  return box;
}
