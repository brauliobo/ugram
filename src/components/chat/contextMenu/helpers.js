import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {copyTextToClipboard} from '@helpers/clipboard';
import {i18n} from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import isSelectionEmpty from '@helpers/dom/isSelectionEmpty';
import PopupSponsored from '@components/popups/sponsored';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import appDownloadManager from '@lib/appDownloadManager';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import canSaveMessageMedia from '@appManagers/utils/messages/canSaveMessageMedia';
import PopupElement from '@components/popups';
import PopupPremium from '@components/popups/premium';
import {ChatType} from '@components/chat/chatType';
import rootScope from '@lib/rootScope';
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
import {getPollVoteRestrictionPeerId} from '@appManagers/utils/polls/pollVoteRestriction';
import {getPollVoteRestrictionText} from '@components/chat/bubbleParts/pollMessageContent/pollVoteRestriction';
import {canCopyMediaToClipboard} from '@helpers/copyMediaToClipboard';

export function isTranscribableAudioMessage(message) {
  const doc = message?.media?.document;
  if(!doc) {
    return false;
  }
  if(doc.type === 'voice' || doc.type === 'round') {
    return true;
  }
  return Array.isArray(doc.attributes) && doc.attributes.some((attr) => (
    (attr?._ === 'documentAttributeAudio' && attr.pFlags?.voice) ||
    (attr?._ === 'documentAttributeVideo' && attr.pFlags?.round_message)
  ));
}

export function getSponsoredMessageButtons(options) {
  const {message, extraVerify = () => true, handleReportAd, handleCopy} = options;
  if(!message) {
    return [];
  }
  const canReport = message._ === 'sponsoredPeer' ? true : message.pFlags.can_report;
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
      regularText: message.sponsor_info ? wrapEmojiText(message.sponsor_info) : undefined,
      separator: true,
      secondary: true,
      onClick: () => copyTextToClipboard(message.sponsor_info),
      verify: () => extraVerify() && !!message.sponsor_info,
      isSponsored: true
    },
    {
      regularText: message.additional_info ? wrapEmojiText(message.additional_info) : undefined,
      separator: true,
      secondary: true,
      onClick: () => copyTextToClipboard(message.additional_info),
      verify: () => extraVerify() && !!message.additional_info,
      isSponsored: true
    }
  ];
}

export function canDownloadMessage(message, withTarget, noForwards, container) {
  if(Array.isArray(message)) {
    return message.some((item) => canDownloadMessage(item, withTarget, noForwards, container));
  }
  if(!canSaveMessageMedia(message, noForwards)) {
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
  if(container && message.restriction_reason && isSensitive(message.restriction_reason)) {
    const item = container.querySelector(`[data-peer-id="${message.peerId}"][data-mid="${message.mid}"]`) ||
      container.querySelector(`[data-mid="${message.mid}"]:not([data-peer-id])`);
    return isGoodType && hasTarget && !!item && !hasSensitiveSpoiler(item);
  }
  return isGoodType && hasTarget;
}

export function canCopyMessageMedia(message, withTarget, noForwards, container) {
  return canDownloadMessage(message, withTarget, noForwards, container) &&
    canCopyMediaToClipboard(getMediaFromMessage(message, true));
}

export function downloadMessageMedia(messages, noForwards, container) {
  if(Array.isArray(messages)) {
    return messages.map((message) => downloadMessageMedia(message, noForwards, container));
  }
  if(!canDownloadMessage(messages, undefined, noForwards, container)) {
    return;
  }
  return appDownloadManager.downloadToDisc({media: getMediaFromMessage(messages, true)});
}

export async function getUrlToMessage(ctx) {
  if(!ctx.message || ctx.messagePeerId.isUser()) {
    return;
  }
  let threadMessage;
  const {peerId, mid} = ctx.message;
  const threadId = ctx.chat.threadId;
  if(ctx.chat.type === ChatType.Discussion) {
    threadMessage = await ctx.managers.appMessagesManager.getMessageByPeer(peerId, threadId);
  }
  const isDiscussionFromChannel = !!(threadMessage?.fwd_from?.channel_post && threadMessage.fwd_from.saved_from_msg_id);
  const sourcePeerId = isDiscussionFromChannel ? threadMessage.fromId : peerId;
  const sourceMid = isDiscussionFromChannel ? threadMessage.fwd_from.channel_post : mid;
  const username = await ctx.managers.appPeersManager.getPeerUsername(sourcePeerId);
  const exportedLink = await ctx.managers.appMessagesManager.exportMessageLink({
    peerId: sourcePeerId,
    mid: sourceMid,
    isThread: !!threadId || isDiscussionFromChannel
  }).catch(() => undefined);
  if(exportedLink) {
    return {url: exportedLink, isPrivate: !username};
  }
  const msgId = getServerMessageId(mid);
  let url = 'https://t.me/';
  if(username) {
    url += username;
    if(isDiscussionFromChannel) {
      url += `/${getServerMessageId(threadMessage.fwd_from.channel_post)}?comment=${msgId}`;
    } else if(threadId) {
      url += `/${getServerMessageId(threadId)}/${msgId}`;
    } else {
      url += '/' + msgId;
    }
  } else {
    url += 'c/' + peerId.toChatId();
    if(threadMessage) {
      url += `/${msgId}?thread=${getServerMessageId(threadMessage.mid)}`;
    } else if(threadId) {
      url += `/${getServerMessageId(threadId)}/${msgId}`;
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
    rawMessages = [ctx.sponsoredMessage];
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
    .filter((message) => message?.message)
    .sort((a, b) => a.date - b.date || a.mid - b.mid);
  const meta = messages.length > 1 ? await Promise.all(messages.map(async(message) => {
    const peerTitle = await getPeerTitle({
      peerId: message.fromId,
      plainText: true
    });
    const date = getFullDate(new Date(message.date * 1000), {
      noSeconds: true,
      monthAsNumber: true,
      timeJoiner: ' ',
      leadingZero: true
    });
    return peerTitle + ', [' + date + ']';
  })) : [];
  return prepareTextWithEntitiesForCopying(messages.map((message) => ({
    text: message.message,
    entities: message.totalEntities || message.entities
  })), meta);
}

export async function getPollVoteRestrictionsText(ctx) {
  const media = ctx.message?._ === 'message' && ctx.message.media;
  if(!media || media._ !== 'messageMediaPoll' || media.poll.pFlags.closed) {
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
  if(poll.pFlags.subscribers_only) {
    const sourcePeerId = getPollVoteRestrictionPeerId(ctx.message);
    const isBroadcast = sourcePeerId.isAnyChat() && (await ctx.managers.appPeersManager.isBroadcast(sourcePeerId));
    const peerName = isBroadcast ? await getPeerTitle({
      peerId: sourcePeerId,
      plainText: true,
      managers: ctx.managers,
      useManagers: true
    }) : undefined;
    appendRestriction(getPollVoteRestrictionText(poll, peerName ? 'subscribersOnly' : 'subscribersJoinedTooRecently', peerName));
  }
  if(poll.countries_iso2?.length) {
    appendRestriction(getPollVoteRestrictionText(poll, 'countries'));
  }
  return result.childNodes.length ? result : undefined;
}

export async function getPollTextWithEntities(ctx, message) {
  if(message?._ !== 'message' || message.media?._ !== 'messageMediaPoll') {
    return;
  }
  const listDotText = '🔘 ';
  const listDotEntities = parseEntities(listDotText);
  const listDot = {_: 'textWithEntities', text: listDotText, entities: listDotEntities};
  const lineBreakText = '\n';
  const lineBreakEntities = parseEntities(lineBreakText);
  const lineBreak = {_: 'textWithEntities', text: lineBreakText, entities: lineBreakEntities};
  const {poll, results} = await ctx.managers.appPollsManager.getPoll(message.media.poll.id);
  if(!poll) {
    return;
  }
  let answers = poll.answers.filter((answer) => answer._ === 'pollAnswer');
  if(shouldShufflePollOptions(poll)) {
    answers = shufflePollOptions({
      options: answers,
      userId: rootScope.myId,
      pollId: poll.id
    });
  }
  const parts = [
    {
      _: 'textWithEntities',
      text: message.message,
      entities: message.entities
    },
    lineBreak,
    poll.question,
    lineBreak,
    ...answers.filter((answer) => answer._ === 'pollAnswer').map((answer) => concatTextsWithEntities([
      listDot,
      answer.text,
      lineBreak
    ])),
    ...(results?.solution ? [
      {
        _: 'textWithEntities',
        text: results.solution,
        entities: results.solution_entities ?? []
      }
    ] : [])
  ];
  return concatTextsWithEntities(parts);
}

export async function getMessageLanguage(ctx) {
  if(ctx.chat.appConfig.freeze_since_date || ctx.selectedMessages || !ctx.message) {
    return;
  }
  if(ctx.message._ === 'message' && ctx.message.media?._ === 'messageMediaPoll') {
    const text = (await getPollTextWithEntities(ctx, ctx.message))?.text;
    if(!text) {
      return;
    }
    return detectLanguageForTranslation(text);
  }
  return detectLanguageForTranslation(ctx.message.message);
}
