import {formatFullSentTime, formatMonthsDuration} from '@helpers/date';
import liteMode from '@helpers/liteMode';
import clamp from '@helpers/number/clamp';
import I18n, {i18n, join} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import {getCountryEmoji} from '@vendor/emoji';
import AppSelectPeers from '@components/appSelectPeers';
import confirmationPopup, {ignoreConfirmationCancel} from '@components/confirmationPopup';
import wrapLocalSticker from '@components/wrappers/localSticker';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import PopupElement from '@components/popups';
import PopupGiftLink from '@components/popups/giftLink';
import Icon from '@components/icon';
import classNames from '@helpers/string/classNames';
import {setPeerColorToElement} from '@components/peerColors';
import backend from '@backend';
import {MediaKind} from '@backend/model';

export function DelimiterWithText({langKey}) {
  const element = document.createElement('span');
  const before = document.createElement('span');
  const after = document.createElement('span');
  element.className = 'delimiter-with-text';
  before.className = after.className = 'delimiter-with-text-stripe';
  element.append(before, i18n(langKey), after);
  return element;
}

export function getGiftAssetName(days) {
  const months = days === undefined ? days : Math.round(days / 30);
  const durationAssetMap = {3: 'Gift3', 6: 'Gift6', 12: 'Gift12'};
  return durationAssetMap[clamp(months ?? 0, 3, 12)];
}

function createDelimiter(langKey) {
  const element = document.createElement('span');
  const before = document.createElement('span');
  const after = document.createElement('span');
  element.className = 'delimiter-with-text';
  before.className = after.className = 'delimiter-with-text-stripe';
  element.append(before, i18n(langKey), after);
  return element;
}

export async function onGiveawayClick(message) {
  const giveaway = message.media;
  const giveawayInfo = await backend.payments.getGiveawayInfo(message.peerId, message.mid);
  const description = document.createDocumentFragment();
  const duration = formatMonthsDuration(giveaway.months, true);
  const giveawayPeerId = message.fwdFromId || message.peerId;
  const isMediaResults = backend.model.media.kind(giveaway) === MediaKind.GIVEAWAY_RESULTS;
  const isResults = backend.model.gift.isGiveawayInfoResults(giveawayInfo);
  const isRefunded = isResults && backend.model.media.isGiveawayRefunded(giveawayInfo);
  const isWinner = !isRefunded && isResults && backend.model.media.isGiveawayWinner(giveawayInfo);
  const isParticipating = !isResults && backend.model.media.isGiveawayParticipating(giveawayInfo);
  const onlyNewSubscribers = backend.model.media.isGiveawayOnlyNewSubscribers(giveaway);
  const details = backend.model.media.giveawayDetails(giveaway);
  const infoStatus = backend.model.gift.giveawayStatus(giveawayInfo);
  const quantity = isMediaResults ? details.winnersCount + details.unclaimedCount : details.quantity;
  const additionalPeersLength = isMediaResults ? details.additionalPeersCount || 0 : giveaway.channels.length - 1;
  const formatDate = (timestamp) => formatFullSentTime(timestamp, undefined, true);
  let subtitleKey = 'Giveaway.Info';
  const subtitleArgs = [
    formatDate(isResults ? infoStatus.finishDate : details.untilDate),
    i18n('Giveaway.Info.Users', [quantity]),
    await wrapPeerTitle({peerId: giveawayPeerId})
  ];
  if(additionalPeersLength) {
    subtitleKey += '.Several';
    subtitleArgs.push(i18n('Giveaway.Info.OtherChannels', [additionalPeersLength]));
  }
  if(onlyNewSubscribers) {
    subtitleKey += '.Date';
    subtitleArgs.push(formatDate(infoStatus.startDate));
  }
  if(isResults)
    subtitleKey += '.End';

  let subsubtitleKey;
  let subsubtitleArgs;
  let subsubtitleAtTop;
  if(isRefunded) {
    subsubtitleKey = 'BoostingGiveawayCanceledByPayment';
  }
  else if(isWinner) {
    subsubtitleKey = 'Giveaway.Won';
    subsubtitleArgs = [wrapEmojiText('🏆')];
    subsubtitleAtTop = true;
  }
  else if(isResults) {
    subsubtitleKey = 'BoostingGiveawayYouNotWon';
    subsubtitleAtTop = true;
  }
  else if(infoStatus.joinedTooEarlyDate) {
    subsubtitleKey = 'BoostingGiveawayNotEligible';
    subsubtitleArgs = [formatDate(infoStatus.joinedTooEarlyDate)];
  }
  else if(infoStatus.disallowedCountry) {
    subsubtitleKey = 'BoostingGiveawayNotEligibleCountry';
  }
  else if(infoStatus.disallowedChatId) {
    subsubtitleKey = 'BoostingGiveawayNotEligibleAdmin';
    subsubtitleArgs = [await wrapPeerTitle({peerId: infoStatus.disallowedChatId.toPeerId(true)})];
  }
  else {
    subsubtitleKey = isParticipating ? 'Giveaway.Participation' : 'Giveaway.TakePart';
    subsubtitleArgs = [await wrapPeerTitle({peerId: giveawayPeerId})];
    if(additionalPeersLength) {
      subsubtitleKey += '.Multi';
      subsubtitleArgs.push(i18n('Giveaway.Info.OtherChannels', [additionalPeersLength]));
    }
    if(!isParticipating && infoStatus.startDate)
      subsubtitleArgs.push(formatDate(details.untilDate));
  }

  const titleKey = giveaway.stars ?
    (isResults ? 'BoostingStarsGiveawayHowItWorksTextEnd' : 'BoostingStarsGiveawayHowItWorksText') :
    (isResults ? 'BoostingGiveawayHowItWorksTextEnd' : 'BoostingGiveawayHowItWorksText');
  const title = i18n(titleKey, [
    giveaway.stars || quantity,
    await wrapPeerTitle({peerId: giveawayPeerId}),
    quantity,
    duration
  ]);
  const subtitle = i18n(subtitleKey, subtitleArgs);
  const subsubtitle = i18n(subsubtitleKey, subsubtitleArgs);
  if(subsubtitleAtTop || isRefunded)
    subsubtitle.classList.add('popup-description-framed');
  if(isRefunded)
    subsubtitle.classList.add('popup-description-danger');
  description.append(...[
    ...(subsubtitleAtTop ? [subsubtitle, document.createElement('br')] : []),
    title,
    document.createElement('br'),
    document.createElement('br'),
    ...(details.prizeDescription ? [
      i18n('Giveaway.AlsoPrizes', [
        await wrapPeerTitle({peerId: giveawayPeerId}),
        quantity,
        wrapEmojiText(details.prizeDescription),
        i18n('Giveaway.AlsoPrizes2', [quantity])
      ]),
      document.createElement('br'),
      document.createElement('br')
    ] : []),
    subtitle,
    ...(isResults && infoStatus.activatedCount ? [
      ' ',
      i18n('BoostingGiveawayUsedLinksPlural', [infoStatus.activatedCount])
    ] : []),
    ...(!subsubtitleAtTop ? [document.createElement('br'), document.createElement('br'), subsubtitle] : [])
  ].filter(Boolean));
  try {
    await confirmationPopup({
      button: isWinner ? {langKey: 'BoostingGiveawayViewPrize'} : {isCancel: true, langKey: 'OK'},
      description,
      titleLangKey: isResults ? 'BoostingGiveawayEnd' : 'BoostingGiveAwayAbout'
    });
  } catch(err) {
    ignoreConfirmationCancel(err);
    return;
  }
  if(isWinner)
    PopupElement.createPopup(PopupGiftLink, infoStatus.giftCodeSlug);
}

function createEntity(peerId, middleware) {
  const entity = AppSelectPeers.renderEntity({avatarSize: 30, key: peerId, meAsSaved: false, middleware});
  setPeerColorToElement({element: entity.element, peerId});
  entity.element.classList.add('bubble-giveaway-channel', 'hover-primary');
  return entity.element;
}

function createRow(titleContent, bodyContent) {
  const row = document.createElement('div');
  const title = document.createElement('div');
  row.className = 'bubble-giveaway-row';
  title.className = 'bubble-giveaway-row-title';
  title.append(titleContent);
  row.append(title);
  if(bodyContent)
    row.append(bodyContent);
  return row;
}

export function createGiveaway({giveaway, loadPromises, middleware}) {
  const isResults = backend.model.media.kind(giveaway) === MediaKind.GIVEAWAY_RESULTS;
  const details = backend.model.media.giveawayDetails(giveaway);
  const quantity = isResults ? giveaway.stars ?? details.winnersCount : giveaway.stars ?? details.quantity;
  const element = document.createElement('div');
  const sticker = document.createElement('div');
  const counter = document.createElement('div');
  const header = document.createDocumentFragment();
  const middle = document.createDocumentFragment();
  const headerDuration = formatMonthsDuration(giveaway.months, true);

  element.className = classNames('bubble-giveaway', 'no-select', 'disable-hover', isResults && 'bubble-giveaway-results');
  sticker.className = 'bubble-giveaway-sticker';
  counter.className = classNames('bubble-giveaway-sticker-counter', giveaway.stars && 'bubble-giveaway-sticker-counter-stars');
  if(giveaway.stars)
    counter.append(Icon('star'));
  counter.append(giveaway.stars ? ` ${quantity}` : `X${quantity}`);
  sticker.append(counter);
  element.append(sticker);

  if(isResults) {
    const anchor = document.createElement('a');
    anchor.className = 'bubble-giveaway-link';
    anchor.dataset.savedFrom = `${details.channelPeerId}_${details.launchMessageId}`;
    header.append(i18n('Giveaway.Results.Subtitle', [details.winnersCount, anchor]));
  }
  else if(details.prizeDescription) {
    const quantityElement = document.createElement('b');
    quantityElement.textContent = `${quantity} `;
    header.append(
      quantityElement,
      wrapEmojiText(details.prizeDescription),
      createDelimiter('Giveaway.With'),
      giveaway.stars ?
        i18n('Giveaway.WithStars', [details.quantity, i18n('Giveaway.WithStars.Stars', [+giveaway.stars])]) :
        i18n(+quantity > 1 ? 'Giveaway.WithSubscriptionsPlural' : 'Giveaway.WithSubscriptionsSingle', [headerDuration])
    );
  }
  else {
    header.append(
      i18n(giveaway.stars ? 'BoostingStarsGiveawayMsgInfoPlural1' : 'BoostingGiveawayMsgInfoPlural1', [quantity]),
      document.createElement('br'),
      i18n(giveaway.stars ? 'BoostingStarsGiveawayMsgInfoPlural2' : 'BoostingGiveawayMsgInfoPlural2', [giveaway.stars ? details.quantity : headerDuration])
    );
  }

  if(isResults) {
    const channels = document.createElement('div');
    channels.className = 'bubble-giveaway-channels';
    channels.append(...giveaway.winners.map((userId) => createEntity(userId.toPeerId(false), middleware)));
    middle.append(channels);
    if(details.winnersCount > giveaway.winners.length) {
      const more = document.createElement('div');
      more.className = 'bubble-giveaway-and-more';
      more.append(i18n('Giveaway.Results.AndMore', [details.winnersCount - giveaway.winners.length]));
      middle.append(more);
    }
  }
  else {
    const channels = document.createElement('div');
    channels.className = 'bubble-giveaway-channels';
    channels.append(...giveaway.channels.map((chatId) => createEntity(chatId.toPeerId(true), middleware)));
    middle.append(
      i18n(backend.model.media.isGiveawayOnlyNewSubscribers(giveaway) ? 'BoostingGiveawayMsgNewSubsPlural' : 'BoostingGiveawayMsgAllSubsPlural', [giveaway.channels.length]),
      channels
    );
    if(details.countries.length) {
      const countries = details.countries.map((iso2) => {
        const country = I18n.countriesList.find((item) => item.iso2 === iso2);
        const item = document.createElement('span');
        item.className = 'bubble-giveaway-country';
        item.append(wrapEmojiText(getCountryEmoji(iso2) + ' ' + backend.model.auth.countryLabel(country)));
        return item;
      });
      const countriesElement = document.createElement('div');
      countriesElement.className = 'bubble-giveaway-countries';
      countriesElement.append(i18n('BoostingGiveAwayFromCountries', [join(countries)]));
      middle.append(countriesElement);
    }
  }

  const footer = document.createDocumentFragment();
  footer.append(isResults && giveaway.stars ?
    i18n('Giveaway.Results.Stars.Winners.Single', [i18n('Giveaway.Results.Stars.Winners.Stars', [quantity])]) :
    i18n(isResults ? 'Giveaway.Results.Footer' : 'BoostingWinnersDate', [quantity, giveaway.stars]));
  if(!isResults)
    footer.append(formatFullSentTime(details.untilDate));
  element.append(
    createRow(i18n(isResults ? 'Giveaway.Results.Title' : 'BoostingGiveawayPrizes', [isResults ? details.winnersCount : quantity]), header),
    createRow(i18n(isResults ? 'BoostingGiveawayResultsMsgWinners' : 'BoostingGiveawayMsgParticipants', [isResults ? details.winnersCount : quantity]), middle),
    createRow(footer)
  );

  const size = isResults ? 80 : 160;
  const promise = wrapLocalSticker({
    assetName: isResults ? 'Congratulations' : getGiftAssetName(giveaway.months),
    autoplay: liteMode.isAvailable('stickers_chat'),
    height: size,
    loop: false,
    middleware,
    width: size
  }).then(({container, promise}) => {
    sticker.style.position = 'relative';
    sticker.style.width = sticker.style.height = size + 'px';
    sticker.append(container);
    return promise;
  });
  loadPromises.push(promise);
  return element;
}
