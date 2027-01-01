import {createInlineReplyMarkup} from '@components/chat/bubbleParts/replyMarkupLayout';
import {ChatType} from '@components/chat/chatType';
import {MessageRender} from '@components/chat/messageRender';
import {decorateUgramHistoryBadge, decorateUgramShadowHide} from '@components/chat/ugramHistory';
import {getFullDate} from '@helpers/date/getFullDate';
import deepEqual from '@helpers/object/deepEqual';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import isRTL, {endsWithRTL} from '@helpers/string/isRTL';
import I18n, {_i18n} from '@lib/langPack';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {useAvailability} from '@stores/sessionConfig';
import backend from '@backend';
import {EntityKind, KeyboardMarkupKind} from '@backend/model';

function isEmojiOnlyMessage(message) {
  const text = backend.model.message.text(message);
  if(typeof text !== 'string' || !text.trim() || message?.media || message?.factcheck) {
    return false;
  }
  const entities = message.totalEntities;
  if(!Array.isArray(entities) || !entities.length) {
    return false;
  }
  const entityModel = backend.model.entity;
  const emojiEntities = [];
  for(let i = 0, length = entities.length; i < length; ++i) {
    const entity = entities[i];
    const entityKind = entityModel.kind(entity);
    if(entityKind === EntityKind.CUSTOM_EMOJI) {
      ++i;
      emojiEntities.push(entity);
    } else if(entityKind === EntityKind.EMOJI) {
      emojiEntities.push(entity);
    }
  }
  if(!emojiEntities.length) {
    return false;
  }
  const strLength = text.replace(/\s/g, '').length;
  const emojiStrLength = emojiEntities.reduce((acc, curr) => acc + curr.length, 0);
  return emojiStrLength === strLength;
}

function isSupportedInlineMarkup(markup) {
  return !markup || backend.model.keyboard.markupKind(markup) === KeyboardMarkupKind.INLINE;
}

function canPatchBubbleTextInPlace(bubbles, bubble, message) {
  if(!bubble || !message || !backend.model.message.isRegular(message)) {
    return false;
  }
  const prev = bubble._ugramMessage;
  if(!prev || !backend.model.message.isRegular(prev)) {
    return false;
  }
  const context = bubbles.contexts?.get?.(bubble);
  if(!context || !context.middleware?.() || !context.messageDiv || !context.needToSetHTML) {
    return false;
  }
  if(context.bigEmojis || context.isMessageEmpty || context.isStandaloneMedia || context.hasOriginalMessage) {
    return false;
  }
  const msgModel = backend.model.message;
  if(msgModel.groupedId(prev) || msgModel.groupedId(message)) {
    return false;
  }
  if(
    msgModel.isSponsored(prev) || msgModel.isSponsored(message) ||
    msgModel.isScheduled(prev) || msgModel.isScheduled(message) ||
    msgModel.isOutgoing(prev) || msgModel.isOutgoing(message) ||
    msgModel.isCurrentlyTyping(prev) || msgModel.isCurrentlyTyping(message) ||
    msgModel.isInvertMedia(prev) !== msgModel.isInvertMedia(message) ||
    msgModel.isNoForwards(prev) !== msgModel.isNoForwards(message) ||
    msgModel.isEditHide(prev) !== msgModel.isEditHide(message) ||
    msgModel.isOut(prev) !== msgModel.isOut(message)
  ) {
    return false;
  }
  if(
    msgModel.richDocument(prev) || msgModel.richDocument(message) ||
    prev.factcheck || message.factcheck ||
    msgModel.suggestedPost(prev) || msgModel.suggestedPost(message) ||
    Boolean(msgModel.summaryLanguage(prev)) !== Boolean(msgModel.summaryLanguage(message)) ||
    backend.model.message.senderPeerId(prev) !== backend.model.message.senderPeerId(message) ||
    prev.fwdFromId !== message.fwdFromId ||
    msgModel.postAuthor(prev) !== msgModel.postAuthor(message) ||
    prev.viaBotId !== message.viaBotId
  ) {
    return false;
  }
  if(!backend.model.message.text(prev) || !backend.model.message.text(message) || isEmojiOnlyMessage(message)) {
    return false;
  }
  if(!isSupportedInlineMarkup(msgModel.replyMarkup(prev)) || !isSupportedInlineMarkup(msgModel.replyMarkup(message))) {
    return false;
  }
  if(msgModel.replyHeaderKind(prev) !== msgModel.replyHeaderKind(message) || !deepEqual(msgModel.replyInfo(prev), msgModel.replyInfo(message))) {
    return false;
  }
  if(!deepEqual(prev.media, message.media)) {
    return false;
  }
  if(!deepEqual(prev.reactions, message.reactions)) {
    return false;
  }
  if(!context.translatableElement && !context.textNodesHost) {
    return false;
  }
  return true;
}

function patchInlineReplyMarkup(bubbles, bubble, prevMessage, message, context) {
  const msgModel = backend.model.message;
  const nextMarkup = msgModel.replyMarkup(message);
  if(deepEqual(msgModel.replyMarkup(prevMessage), nextMarkup)) {
    return;
  }
  const contentWrapper = context.contentWrapper || bubble.querySelector('.bubble-content-wrapper');
  if(!contentWrapper) {
    return;
  }
  const existing = contentWrapper.querySelector(':scope > .reply-markup');
  if(backend.model.keyboard.markupKind(nextMarkup) === KeyboardMarkupKind.INLINE && nextMarkup.rows?.length) {
    const nextEl = createInlineReplyMarkup({
      rows: nextMarkup.rows,
      chat: bubbles.chat,
      message,
      wrapOptions: {
        lazyLoadQueue: bubbles.lazyLoadQueue,
        middleware: context.middleware,
        customEmojiSize: bubbles.chat.appImManager.customEmojiSize,
        animationGroup: bubbles.chat.animationGroup
      }
    });
    if(nextEl.childElementCount) {
      if(existing) {
        existing.replaceWith(nextEl);
      } else {
        contentWrapper.append(nextEl);
      }
      bubble.classList.add('with-reply-markup');
      return;
    }
  }
  existing?.remove();
  bubble.classList.remove('with-reply-markup');
}

function canReuseBubbleTimeSpan(prevMessage, message, chatType) {
  if(!prevMessage || !message) {
    return false;
  }
  if(backend.model.message.date(prevMessage) !== backend.model.message.date(message)) {
    return false;
  }
  const msgModel = backend.model.message;
  const prevEditDate = msgModel.editDate(prevMessage);
  const nextEditDate = msgModel.editDate(message);
  const prevEdited = Boolean(prevEditDate && !msgModel.isEditHide(prevMessage));
  const nextEdited = Boolean(nextEditDate && !msgModel.isEditHide(message));
  const primaryEditedDate = Boolean(useAvailability()().primaryEditedDate);
  const canPatchFirstEditInPlace = !prevEdited && nextEdited && !primaryEditedDate && chatType !== ChatType.Scheduled;
  if(prevEdited !== nextEdited && !canPatchFirstEditInPlace) {
    return false;
  }
  if(nextEdited && primaryEditedDate && prevEditDate !== nextEditDate) {
    return false;
  }
  if(
    prevMessage.views !== message.views ||
    prevMessage.forwards !== message.forwards ||
    msgModel.postAuthor(prevMessage) !== msgModel.postAuthor(message) ||
    msgModel.viaBusinessBotPeerId(prevMessage) !== msgModel.viaBusinessBotPeerId(message) ||
    msgModel.isPinned(prevMessage) !== msgModel.isPinned(message) ||
    prevMessage.effect !== message.effect ||
    msgModel.paidStars(prevMessage) !== msgModel.paidStars(message) ||
    msgModel.scheduleRepeatPeriod(prevMessage) !== msgModel.scheduleRepeatPeriod(message)
  ) {
    return false;
  }
  if(!deepEqual(msgModel.forwardInfo(prevMessage), msgModel.forwardInfo(message))) {
    return false;
  }
  if(!deepEqual(backend.model.media.gameOutcome(prevMessage.media), backend.model.media.gameOutcome(message.media))) {
    return false;
  }
  return true;
}

function insertTimeEditedInPlace(target) {
  if(!target || target.querySelector(':scope > .time-edited')) {
    return;
  }
  const edited = document.createElement('i');
  edited.classList.add('time-edited', 'time-part');
  _i18n(edited, 'EditedMessage');
  let insertAfter = null;
  for(const child of target.children) {
    if(
      child.classList.contains('time-replies') ||
      child.classList.contains('time-sending-status') ||
      child.classList.contains('time-pinned')
    ) {
      insertAfter = child;
    } else {
      break;
    }
  }
  if(insertAfter) {
    insertAfter.after(edited);
  } else {
    target.prepend(edited);
  }
}

function preserveTimeSpanPrefixNodes(prevTarget, nextTarget) {
  if(!prevTarget || !nextTarget) {
    return;
  }
  const nodes = [];
  for(const child of Array.from(prevTarget.children)) {
    if(child.classList.contains('time-sending-status') && !nextTarget.querySelector(':scope > .time-sending-status')) {
      nodes.push(child);
    } else if(child.classList.contains('time-replies') && !nextTarget.querySelector(':scope > .time-replies')) {
      nodes.push(child);
    }
  }
  if(nodes.length) {
    nextTarget.prepend(...nodes);
  }
}

function buildMessageTimeTitle(message) {
  const msgModel = backend.model.message;
  const fwdInfo = msgModel.forwardInfo(message);
  const editDate = msgModel.editDate(message);
  let title = getFullDate(new Date(backend.model.message.date(message) * 1000));
  if(editDate && !msgModel.isEditHide(message)) {
    title += `\nEdited: ${getFullDate(new Date(editDate * 1000))}`;
  }
  if(fwdInfo) {
    title += `\nOriginal: ${getFullDate(new Date(fwdInfo.savedDate || fwdInfo.date * 1000))}`;
  }
  if(message.views) {
    title += '\n' + I18n.format('ViewsTooltip', true, [numberThousandSplitter(message.views)]);
    if(message.forwards) {
      title += '\n' + I18n.format('SharesTooltip', true, [numberThousandSplitter(message.forwards)]);
    }
  }
  return title;
}

function patchBubbleTimeSpan(bubbles, bubble, prevMessage, message, context) {
  const prevTimeSpan = bubble.timeSpan;
  if(!prevTimeSpan || !prevTimeSpan.parentElement) {
    return;
  }
  const haveRTLChar = isRTL(backend.model.message.text(message), true);
  const needsBlock = I18n.getIsRTL() ? !endsWithRTL(backend.model.message.text(message)) : haveRTLChar;

  const chatType = bubbles.chat?.type;
  if(canReuseBubbleTimeSpan(prevMessage, message, chatType)) {
    prevTimeSpan.classList.toggle('is-block', needsBlock);
    const inner = prevTimeSpan.querySelector('.time-inner');
    const prevEdited = Boolean(backend.model.message.editDate(prevMessage) && !backend.model.message.isEditHide(prevMessage));
    const nextEdited = Boolean(backend.model.message.editDate(message) && !backend.model.message.isEditHide(message));
    if(!prevEdited && nextEdited && chatType !== ChatType.Scheduled) {
      insertTimeEditedInPlace(prevTimeSpan);
      insertTimeEditedInPlace(inner);
    }
    if(inner) {
      const nextTitle = buildMessageTimeTitle(message);
      if(inner.title !== nextTitle) {
        inner.title = nextTitle;
      }
    }
    decorateUgramHistoryBadge({
      bubble,
      message,
      timeSpan: prevTimeSpan,
      middleware: context.middleware
    });
    return;
  }

  const loadPromises = [];
  const nextTimeSpan = MessageRender.setTime({
    chat: bubbles.chat,
    chatType: bubbles.chat.type,
    groupedMessagesCount: undefined,
    message,
    reactionsMessage: message,
    isOut: context.isOut,
    middleware: context.middleware,
    loadPromises
  });
  if(prevTimeSpan.classList.contains('is-floating')) {
    nextTimeSpan.classList.add('is-floating');
  }
  if(needsBlock) {
    nextTimeSpan.classList.add('is-block');
  }
  preserveTimeSpanPrefixNodes(prevTimeSpan, nextTimeSpan);
  preserveTimeSpanPrefixNodes(
    prevTimeSpan.querySelector(':scope > .time-inner'),
    nextTimeSpan.querySelector(':scope > .time-inner')
  );
  decorateUgramHistoryBadge({
    bubble,
    message,
    timeSpan: nextTimeSpan,
    middleware: context.middleware
  });
  prevTimeSpan.replaceWith(nextTimeSpan);
  bubble.timeSpan = nextTimeSpan;
  if(Array.isArray(bubble.timeAppenders)) {
    for(const appender of bubble.timeAppenders) {
      if(!appender?.element) {
        continue;
      }
      const targetEl = appender.element;
      const clearfixEl = targetEl.querySelector?.(':scope > .clearfix');
      appender.callback = () => {
        const currentTimeSpan = bubble.timeSpan || nextTimeSpan;
        targetEl.append(currentTimeSpan, ...(clearfixEl ? [clearfixEl] : []));
      };
    }
  }
}

export function tryPatchMessageBubbleInPlace({bubbles, bubble, message}) {
  if(!canPatchBubbleTextInPlace(bubbles, bubble, message)) {
    return false;
  }
  const prevMessage = bubble._ugramMessage;
  const context = bubbles.contexts.get(bubble);
  const textChanged = backend.model.message.text(prevMessage) !== backend.model.message.text(message) ||
    !deepEqual(prevMessage.totalEntities, message.totalEntities);

  if(textChanged) {
    if(context.translatableElement && typeof context.translatableElement.updateMessage === 'function') {
      context.translatableElement.updateMessage(message);
    } else if(context.textNodesHost) {
      const wrapped = wrapRichText(backend.model.message.text(message), context.getRichTextOptions(message.totalEntities));
      context.textNodesHost.replaceChildren(wrapped);
    } else {
      return false;
    }
  }

  patchBubbleTimeSpan(bubbles, bubble, prevMessage, message, context);
  patchInlineReplyMarkup(bubbles, bubble, prevMessage, message, context);
  decorateUgramShadowHide(bubble, message);

  bubble._ugramMessage = message;
  context.message = message;
  context.messageMessage = backend.model.message.text(message);
  bubbles.bubbleGroups?.changeBubbleMessage?.(bubble, message);
  return true;
}
