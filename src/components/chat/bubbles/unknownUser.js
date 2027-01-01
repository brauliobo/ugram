import appSidebarRight from '@components/sidebarRight';
import Icon from '@components/icon';
import PeerTitle from '@components/peerTitle';
import StackedAvatars from '@components/stackedAvatars';
import {wrapAdaptiveCustomEmoji} from '@components/wrappers/customEmojiSimple';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import formatDuration from '@helpers/formatDuration';
import classNames from '@helpers/string/classNames';
import {monthsLocalized} from '@helpers/date';
import rootScope from '@lib/rootScope';
import I18n, {i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {getCountryEmoji} from '@vendor/emoji';
import stylesCommon from '@components/chat/bubbles/service.module.scss';
import styles from '@components/chat/bubbles/unknownUser.module.scss';
import backend from '@backend';

export function getUnknownUserCountryName(phoneCountry) {
  const country = I18n.countriesList.find(value => value.iso2 === phoneCountry);
  return backend.model.auth.countryLabel(country) || undefined;
}

export function formatUnknownUserRegistrationDate(registrationMonth) {
  const match = registrationMonth.match(/^(\d{2})\.(\d{4})$/);
  if(!match) return registrationMonth;

  const [, month, year] = match;
  return monthsLocalized[Number(month) - 1] + ' ' + year;
}

function createFooter(icon, text) {
  const footer = document.createElement('div');
  const iconContainer = document.createElement('span');
  const textContainer = document.createElement('span');

  footer.classList.add(styles.footer);
  iconContainer.classList.add(styles.footerIcon);
  textContainer.classList.add(styles.footerText);
  iconContainer.append(icon);
  textContainer.append(text);
  footer.append(iconContainer, textContainer);
  return footer;
}

function createTableRow(left, right) {
  return {left: i18n(left), right};
}

function createCommonChats({count, middleware, peerId}) {
  const commonChats = document.createElement('div');
  const avatars = new StackedAvatars({avatarSize: 18, middleware});
  const arrow = Icon('next', styles.commonChatsArrow);

  commonChats.classList.add(styles.commonChats);
  commonChats.append(i18n('RequestPeer.MultipleLimit.Groups', [String(count)]), avatars.container, arrow);

  const onClick = () => appSidebarRight.toggleSidebar(true);
  commonChats.addEventListener('click', onClick);
  middleware.onClean(() => commonChats.removeEventListener('click', onClick));

  backend.contacts.getCommonChats({peerId, limit: 3, cursor: 0}).then(result => {
    if(!middleware()) return;
    avatars.render(result.chats.map(chat => chat.id.toPeerId(true)));
  }, () => undefined);

  return commonChats;
}

export function createUnknownUserBubble({middleware, peerId, peerSettings, user, userFull}) {
  const fragment = document.createDocumentFragment();
  const unknownInfo = backend.model.peer.unknownSenderInfo(peerSettings);
  if(!unknownInfo?.phoneCountry && !unknownInfo?.registrationMonth) return fragment;

  const spacerTop = document.createElement('div');
  const bubble = document.createElement('div');
  const head = document.createElement('div');
  const peerTitle = new PeerTitle({peerId}).element;
  const table = document.createElement('div');
  const tableLeft = document.createElement('div');
  const tableRight = document.createElement('div');
  const rows = [];

  spacerTop.classList.add(styles.spacerTop);
  bubble.className = classNames(stylesCommon.addon, styles.bubble);
  head.classList.add(styles.head);
  peerTitle.classList.add(styles.peerTitle);
  table.classList.add(styles.table);
  tableLeft.classList.add(styles.tableLeft);
  tableRight.classList.add(styles.tableRight);

  head.append(peerTitle);
  if(!backend.model.peer.isContact(user)) {
    const notAContact = i18n('UnknownUserNotAContact');
    notAContact.classList.add(styles.notAContact);
    head.append(notAContact);
  }

  if(unknownInfo.phoneCountry) {
    const country = document.createElement('div');
    country.classList.add(styles.phoneCountry);
    country.append(
      wrapEmojiText(getCountryEmoji(unknownInfo.phoneCountry)),
      getUnknownUserCountryName(unknownInfo.phoneCountry) ?? ''
    );
    rows.push(createTableRow('UnknownUserPhoneNumber', country));
  }

  if(unknownInfo.registrationMonth) {
    rows.push(createTableRow(
      'UnknownUserRegistrationDate',
      document.createTextNode(formatUnknownUserRegistrationDate(unknownInfo.registrationMonth))
    ));
  }

  const commonChatsCount = backend.model.peer.commonChatsCount(userFull);
  if(commonChatsCount) {
    rows.push(createTableRow('UnknownUserSharedGroups', createCommonChats({
      count: commonChatsCount,
      middleware,
      peerId
    })));
  }

  rows.forEach(row => {
    tableLeft.append(row.left);
    tableRight.append(row.right);
  });
  table.append(tableLeft, tableRight);
  bubble.append(head, table);

  const verificationIconId = backend.model.peer.verificationIconId(user);
  if(!backend.model.peer.isVerified(user) && !backend.model.peer.isSupport(user) && !verificationIconId) {
    bubble.append(createFooter(Icon('info2'), i18n('UnknownUserUnofficial')));
  }

  if(verificationIconId) {
    const verificationIcon = wrapAdaptiveCustomEmoji({
      as: 'span',
      docId: verificationIconId,
      size: 32,
      wrapOptions: {middleware, textColor: 'white'}
    });
    bubble.append(createFooter(
      verificationIcon.container,
      wrapRichText(backend.model.peer.verificationDescription(userFull))
    ));
  }

  const spacerBottom = document.createElement('div');
  spacerBottom.classList.add(styles.spacerBottom);
  fragment.append(spacerTop, bubble, spacerBottom);

  if(unknownInfo.nameChangedAt) {
    const text = i18n('UnknownUserName', [wrapFormattedDuration(formatDuration(
      (Date.now() - unknownInfo.nameChangedAt * 1000) / 1000,
      1
    ))]);
    text.classList.add(stylesCommon.text, styles.text);
    fragment.append(text);
  }

  if(unknownInfo.photoChangedAt) {
    const text = i18n('UnknownUserPhoto', [wrapFormattedDuration(formatDuration(
      (Date.now() - unknownInfo.photoChangedAt * 1000) / 1000,
      1
    ))]);
    text.classList.add(stylesCommon.text, styles.text);
    fragment.append(text);
  }

  return fragment;
}
