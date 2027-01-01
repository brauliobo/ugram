import {compareMessageDates} from '@components/chat/utils';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {copyTextToClipboard} from '@helpers/clipboard';
import {i18n} from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import isSelectionEmpty from '@helpers/dom/isSelectionEmpty';
import PopupSponsored from '@components/popups/sponsored';
import appDownloadManager from '@lib/appDownloadManager';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import PopupElement from '@components/popups';
import PopupPremium from '@components/popups/premium';
import {ChatType} from '@components/chat/chatType';
import {flattenRichMessageSummaryText} from '@lib/richMessage';
import detectLanguageForTranslation from '@helpers/detectLanguageForTranslation';
import showAboutAdPopup from '@components/popups/aboutAd';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import {getFullDate} from '@helpers/date/getFullDate';
import {isSensitive} from '@helpers/restrictions';
import {hasSensitiveSpoiler} from '@components/wrappers/mediaSpoiler';
import prepareTextWithEntitiesForCopying from '@helpers/prepareTextWithEntitiesForCopying';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import {concatTextsWithEntities} from '@lib/richTextProcessor/concatTextsWithEntities';
import {shouldShufflePollOptions, shufflePollOptions} from '@components/chat/bubbleParts/pollMessageContent/shuffle';
import {getPollVoteRestrictionText} from '@components/chat/bubbleParts/pollMessageContent/pollVoteRestriction';
import {canCopyMediaToClipboard} from '@helpers/copyMediaToClipboard';
import backend from '@backend';
import {DocumentKind, MediaKind} from '@backend/model';

export function isTranscribableAudioMessage(message) {
  const doc = message?.media?.document;
  if(!doc) {
    return false;
  }
  if(doc.type === 'voice' || doc.type === 'round') {
    return true;
  }
  const kind = backend.model.media.documentKind(doc);
  return kind === DocumentKind.VOICE || kind === DocumentKind.ROUND_VIDEO;
}

export function getSponsoredMessageButtons(options) {
  const {message, extraVerify = () => true, handleReportAd, handleCopy} = options;
  if(!message) {
    return [];
  }
  const canReport = backend.model.peer.isSponsoredPeer(message) ? true : backend.model.message.canReport(message);
  const sponsoredDetails = backend.model.message.sponsoredDetails(message);
  return [
    {
      icon: 'info',
      text: 'Chat.Message.Sponsored.What',
      onClick: () => {
        PopupElement.createPopup(PopupSponsored);
      },
      verify: () => extraVerify() && !canReport,
      isSponsored: true
    },
    {
      icon: 'info',
      text: 'AboutRevenueSharingAds',
      onClick: () => {
        showAboutAdPopup();
      },
      verify: () => extraVerify() && !!canReport,
      isSponsored: true
    },
    {
      icon: 'hand',
      text: 'HideAd',
      onClick: () => {
        PopupPremium.show({feature: 'no_ads'});
      },
      verify: () => extraVerify() && !canReport,
      isSponsored: true
    },
    {
      icon: 'hand',
      text: 'ReportAd',
      onClick: handleReportAd,
      verify: () => extraVerify() && !!canReport,
      isSponsored: true
    },
    {
      icon: 'crossround',
      text: 'RemoveAds',
      onClick: () => {
        PopupPremium.show({feature: 'no_ads'});
      },
      verify: () => extraVerify() && !!canReport,
      isSponsored: true
    },
    {
      icon: 'copy',
      text: 'Copy',
      onClick: handleCopy,
      verify: () => handleCopy != null && extraVerify(),
      isSponsored: true
    },
    {
      regularText: sponsoredDetails?.sponsorInfo ? wrapEmojiText(sponsoredDetails.sponsorInfo) : undefined,
      separator: true,
      secondary: true,
      onClick: () => copyTextToClipboard(sponsoredDetails.sponsorInfo),
      verify: () => extraVerify() && !!sponsoredDetails?.sponsorInfo,
      isSponsored: true
    },
    {
      regularText: sponsoredDetails?.additionalInfo ? wrapEmojiText(sponsoredDetails.additionalInfo) : undefined,
      separator: true,
      secondary: true,
      onClick: () => copyTextToClipboard(sponsoredDetails.additionalInfo),
      verify: () => extraVerify() && !!sponsoredDetails?.additionalInfo,
      isSponsored: true
    }
  ];
}

export function canDownloadMessage(message, withTarget, noForwards, container) {
  if(Array.isArray(message)) {
    return message.some((item) => canDownloadMessage(item, withTarget, noForwards, container));
  }
  if(!backend.model.message.canSaveMedia(message, noForwards)) {
    return false;
  }
  const photo = message.media?.photo;
  const document = message.media?.document;
  const isPhoto = !!photo;
  let isGoodType = false;
  if(isPhoto) {
    isGoodType = true;
  } else {
    if(!document) {
      return false;
    }
    isGoodType = true;
  }
  let hasTarget = !withTarget || !!IS_TOUCH_SUPPORTED;
  if(isGoodType && withTarget) {
    hasTarget ||= !!(
      findUpClassName(withTarget, 'document') ||
      findUpClassName(withTarget, 'audio') ||
      findUpClassName(withTarget, 'media-sticker-wrapper') ||
      findUpClassName(withTarget, 'media-photo') ||
      findUpClassName(withTarget, 'media-video')
    );
  }
  const restrictionReasons = backend.model.message.restrictionReasons(message);
  if(container && restrictionReasons.length && isSensitive(restrictionReasons)) {
    const item = container.querySelector(`[data-peer-id="${message.peerId}"][data-mid="${backend.model.message.id(message)}"]`) ||
      container.querySelector(`[data-mid="${backend.model.message.id(message)}"]:not([data-peer-id])`);
    return isGoodType && hasTarget && !!item && !hasSensitiveSpoiler(item);
  }
  return isGoodType && hasTarget;
}

export function canCopyMessageMedia(message, withTarget, noForwards, container) {
  return canDownloadMessage(message, withTarget, noForwards, container) &&
    canCopyMediaToClipboard(backend.model.message.media(message, true));
}

export function downloadMessageMedia(messages, noForwards, container) {
  if(Array.isArray(messages)) {
    return messages.map((message) => downloadMessageMedia(message, noForwards, container));
  }
  if(!canDownloadMessage(messages, undefined, noForwards, container)) {
    return;
  }
  return appDownloadManager.downloadToDisc({
    media: backend.model.message.media(messages, true),
    peerId: messages.peerId,
    mid: backend.model.message.id(messages)
  });
}

export async function getUrlToMessage(ctx) {
  if(!ctx.message || ctx.messagePeerId.isUser()) {
    return;
  }
  let threadMessage;
  const {peerId} = ctx.message;
  const mid = backend.model.message.id(ctx.message);
  const threadId = ctx.chat.threadId;
  if(ctx.chat.type === ChatType.Discussion) {
    threadMessage = await backend.messages.get({peerId, messageId: threadId});
  }
  const threadFwdInfo = backend.model.message.forwardInfo(threadMessage);
  const isDiscussionFromChannel = !!(threadFwdInfo?.channelPostId && threadFwdInfo.savedMessageId);
  const sourcePeerId = isDiscussionFromChannel ? backend.model.message.senderPeerId(threadMessage) : peerId;
  const sourceMid = isDiscussionFromChannel ? threadFwdInfo.channelPostId : mid;
  const username = backend.model.peer.activeUsernames(await backend.peers.get(sourcePeerId))[0] || '';
  const exportedLink = await backend.messages.exportLink({
    peerId: sourcePeerId,
    messageId: sourceMid,
    isThread: !!threadId || isDiscussionFromChannel
  }).catch(() => undefined);
  if(exportedLink) {
    return {url: exportedLink, isPrivate: !username};
  }
  const msgId = backend.model.message.serverId(mid);
  let url = 'https://t.me/';
  if(username) {
    url += username;
    if(isDiscussionFromChannel) {
      url += `/${backend.model.message.serverId(threadFwdInfo.channelPostId)}?comment=${msgId}`;
    } else if(threadId) {
      url += `/${backend.model.message.serverId(threadId)}/${msgId}`;
    } else {
      url += '/' + msgId;
    }
  } else {
    url += 'c/' + peerId.toChatId();
    if(threadMessage) {
      url += `/${msgId}?thread=${backend.model.message.serverId(backend.model.message.id(threadMessage))}`;
    } else if(threadId) {
      url += `/${backend.model.message.serverId(threadId)}/${msgId}`;
    } else {
      url += '/' + msgId;
    }
  }
  return {url, isPrivate: !username};
}

export async function getSelectedMessagesText(ctx) {
  if(ctx.avatarPeerId || !isSelectionEmpty()) {
    return;
  }
  let rawMessages;
  if(ctx.isSponsored) {
    const {message, entities} = ctx.sponsoredMessage;
    return message ? prepareTextWithEntitiesForCopying([{text: message, entities}], []) : undefined;
  } else if(!ctx.chat.selection.isSelecting) {
    const message = ctx.getMessageWithText();
    if(!message) {
      return;
    }
    rawMessages = [message];
  } else {
    rawMessages = await ctx.chat.selection.getSelectedMessages();
  }
  const messages = rawMessages
    .filter((message) => backend.model.message.text(message))
    .sort(compareMessageDates);
  const meta = messages.length > 1 ? await Promise.all(messages.map(async(message) => {
    const peerTitle = await getPeerTitle({
      peerId: backend.model.message.senderPeerId(message),
      plainText: true
    });
    const date = getFullDate(new Date(backend.model.message.date(message) * 1000), {
      noSeconds: true,
      monthAsNumber: true,
      timeJoiner: ' ',
      leadingZero: true
    });
    return peerTitle + ', [' + date + ']';
  })) : [];
  return prepareTextWithEntitiesForCopying(messages.map((message) => ({
    text: backend.model.message.text(message),
    entities: message.totalEntities || message.entities
  })), meta);
}

export async function getPollVoteRestrictionsText(ctx) {
  const media = backend.model.message.isRegular(ctx.message) && ctx.message.media;
  if(!media || backend.model.media.kind(media) !== MediaKind.POLL || backend.model.poll.isClosed(media.poll)) {
    return;
  }
  const poll = media.poll;
  const result = document.createElement('span');
  const appendRestriction = (restriction) => {
    if(result.childNodes.length) {
      result.append('\n');
    }
    result.append(i18n(restriction.langPackKey, restriction.langPackArguments));
  };
  if(backend.model.poll.isSubscribersOnly(poll)) {
    const sourcePeerId = backend.model.poll.voteRestrictionPeerId(ctx.message);
    const isBroadcast = sourcePeerId.isAnyChat() && backend.model.peer.isBroadcastChannel(await backend.peers.get(sourcePeerId));
    const peerName = isBroadcast ? await getPeerTitle({
      peerId: sourcePeerId,
      plainText: true,
      useManagers: true
    }) : undefined;
    appendRestriction(getPollVoteRestrictionText(poll, peerName ? 'subscribersOnly' : 'subscribersJoinedTooRecently', peerName));
  }
  if(backend.model.poll.allowedCountries(poll).length) {
    appendRestriction(getPollVoteRestrictionText(poll, 'countries'));
  }
  return result.childNodes.length ? result : undefined;
}

export async function getPollTextWithEntities(ctx, message) {
  if(!backend.model.message.isRegular(message) || backend.model.media.kind(message.media) !== MediaKind.POLL) {
    return;
  }
  const listDotText = '🔘 ';
  const listDotEntities = parseEntities(listDotText);
  const listDot = backend.model.input.textWithEntities(listDotText, listDotEntities);
  const lineBreakText = '\n';
  const lineBreakEntities = parseEntities(lineBreakText);
  const lineBreak = backend.model.input.textWithEntities(lineBreakText, lineBreakEntities);
  const {poll, results} = await backend.polls.getPoll(message.media.poll.id);
  if(!poll) {
    return;
  }
  let answers = poll.answers.filter((answer) => backend.model.poll.isPollAnswer(answer));
  if(shouldShufflePollOptions(poll)) {
    answers = shufflePollOptions({
      options: answers,
      userId: backend.session.peekMyId(),
      pollId: poll.id
    });
  }
  const solution = backend.model.poll.solution(results);
  const parts = [
    backend.model.input.textWithEntities(backend.model.message.text(message), message.entities),
    lineBreak,
    poll.question,
    lineBreak,
    ...answers.filter((answer) => backend.model.poll.isPollAnswer(answer)).map((answer) => concatTextsWithEntities([
      listDot,
      answer.text,
      lineBreak
    ])),
    ...(solution?.text ? [
      backend.model.input.textWithEntities(solution.text, solution.entities ?? [])
    ] : [])
  ];
  return concatTextsWithEntities(parts);
}

export async function getMessageLanguage(ctx) {
  if(backend.session.peekFreeze() || ctx.selectedMessages || !ctx.message) {
    return;
  }
  if(backend.model.message.isRegular(ctx.message) && backend.model.media.kind(ctx.message.media) === MediaKind.POLL) {
    const text = (await getPollTextWithEntities(ctx, ctx.message))?.text;
    if(!text) {
      return;
    }
    return detectLanguageForTranslation(text);
  }
  const document = backend.model.message.richDocument(ctx.message);
  return detectLanguageForTranslation(document ? flattenRichMessageSummaryText(document) : backend.model.message.text(ctx.message));
}
