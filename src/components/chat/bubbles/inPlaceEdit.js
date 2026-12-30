import {createInlineReplyMarkup} from '@components/chat/bubbleParts/replyMarkupLayout';
import {MessageRender} from '@components/chat/messageRender';
import {decorateUgramHistoryBadge, decorateUgramShadowHide} from '@components/chat/ugramHistory';
import {getFullDate} from '@helpers/date/getFullDate';
import deepEqual from '@helpers/object/deepEqual';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import isRTL, {endsWithRTL} from '@helpers/string/isRTL';
import I18n from '@lib/langPack';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {useAppConfig} from '@stores/appState';

function isEmojiOnlyMessage(message) {
  const text = message?.message;
  if(typeof text !== 'string' || !text.trim() || message?.media || message?.factcheck) {
    return false;
  }
  const entities = message.totalEntities;
  if(!Array.isArray(entities) || !entities.length) {
    return false;
  }
  const emojiEntities = [];
  for(let i = 0, length = entities.length; i < length; ++i) {
    const entity = entities[i];
    if(entity._ === 'messageEntityCustomEmoji') {
      ++i;
      emojiEntities.push(entity);
    } else if(entity._ === 'messageEntityEmoji') {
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
  return !markup || markup._ === 'replyInlineMarkup';
}

export function canPatchBubbleTextInPlace(bubbles, bubble, message) {
  if(!bubble || !message || message._ !== 'message') {
    return false;
  }
  const prev = bubble._ugramMessage;
  if(!prev || prev._ !== 'message') {
    return false;
  }
  const context = bubbles.contexts?.get?.(bubble);
  if(!context || !context.middleware?.() || !context.messageDiv || !context.needToSetHTML) {
    return false;
  }
  if(context.bigEmojis || context.isMessageEmpty || context.isStandaloneMedia || context.hasOriginalMessage) {
    return false;
  }
  if(prev.grouped_id || message.grouped_id) {
    return false;
  }
  if(
    prev.pFlags?.sponsored || message.pFlags?.sponsored ||
    prev.pFlags?.is_scheduled || message.pFlags?.is_scheduled ||
    prev.pFlags?.is_outgoing || message.pFlags?.is_outgoing ||
    prev.pFlags?.currentlyTyping || message.pFlags?.currentlyTyping ||
    prev.pFlags?.invert_media !== message.pFlags?.invert_media ||
    prev.pFlags?.noforwards !== message.pFlags?.noforwards ||
    prev.pFlags?.edit_hide !== message.pFlags?.edit_hide ||
    prev.pFlags?.out !== message.pFlags?.out
  ) {
    return false;
  }
  if(
    prev.rich_message || message.rich_message ||
    prev.factcheck || message.factcheck ||
    prev.suggested_post || message.suggested_post ||
    Boolean(prev.summary_from_language) !== Boolean(message.summary_from_language) ||
    prev.fromId !== message.fromId ||
    prev.fwdFromId !== message.fwdFromId ||
    prev.post_author !== message.post_author ||
    prev.viaBotId !== message.viaBotId
  ) {
    return false;
  }
  if(!prev.message || !message.message || isEmojiOnlyMessage(message)) {
    return false;
  }
  if(!isSupportedInlineMarkup(prev.reply_markup) || !isSupportedInlineMarkup(message.reply_markup)) {
    return false;
  }
  if(!deepEqual(prev.reply_to, message.reply_to)) {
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
  if(deepEqual(prevMessage.reply_markup, message.reply_markup)) {
    return;
  }
  const contentWrapper = context.contentWrapper || bubble.querySelector('.bubble-content-wrapper');
  if(!contentWrapper) {
    return;
  }
  const existing = contentWrapper.querySelector(':scope > .reply-markup');
  const nextMarkup = message.reply_markup;
  if(nextMarkup?._ === 'replyInlineMarkup' && nextMarkup.rows?.length) {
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

function canReuseBubbleTimeSpan(prevMessage, message) {
  if(!prevMessage || !message) {
    return false;
  }
  if(prevMessage.date !== message.date) {
    return false;
  }
  const prevEdited = Boolean(prevMessage.edit_date && !prevMessage.pFlags?.edit_hide);
  const nextEdited = Boolean(message.edit_date && !message.pFlags?.edit_hide);
  if(prevEdited !== nextEdited) {
    return false;
  }
  if(nextEdited && useAppConfig?.()?.message_primary_edited_date && prevMessage.edit_date !== message.edit_date) {
    return false;
  }
  if(
    prevMessage.views !== message.views ||
    prevMessage.forwards !== message.forwards ||
    prevMessage.post_author !== message.post_author ||
    prevMessage.via_business_bot_id !== message.via_business_bot_id ||
    Boolean(prevMessage.pFlags?.pinned) !== Boolean(message.pFlags?.pinned) ||
    prevMessage.effect !== message.effect ||
    prevMessage.paid_message_stars !== message.paid_message_stars ||
    prevMessage.schedule_repeat_period !== message.schedule_repeat_period
  ) {
    return false;
  }
  if(!deepEqual(prevMessage.fwd_from, message.fwd_from)) {
    return false;
  }
  if(!deepEqual(prevMessage.media?.game_outcome, message.media?.game_outcome)) {
    return false;
  }
  return true;
}

function buildMessageTimeTitle(message) {
  const fwdFrom = message.fwd_from;
  let title = getFullDate(new Date(message.date * 1000));
  if(message.edit_date && !message.pFlags?.edit_hide) {
    title += `\nEdited: ${getFullDate(new Date(message.edit_date * 1000))}`;
  }
  if(fwdFrom) {
    title += `\nOriginal: ${getFullDate(new Date(fwdFrom.saved_date || fwdFrom.date * 1000))}`;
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
  const haveRTLChar = isRTL(message.message, true);
  const needsBlock = I18n.getIsRTL() ? !endsWithRTL(message.message) : haveRTLChar;

  if(canReuseBubbleTimeSpan(prevMessage, message)) {
    prevTimeSpan.classList.toggle('is-block', needsBlock);
    const inner = prevTimeSpan.querySelector('.time-inner');
    if(inner) {
      const nextTitle = buildMessageTimeTitle(message);
      if(inner.title !== nextTitle) {
        inner.title = nextTitle;
      }
    }
    decorateUgramHistoryBadge({
      managers: bubbles.managers,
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
  decorateUgramHistoryBadge({
    managers: bubbles.managers,
    bubble,
    message,
    timeSpan: nextTimeSpan,
    middleware: context.middleware
  });
  prevTimeSpan.replaceWith(nextTimeSpan);
  bubble.timeSpan = nextTimeSpan;
  if(Array.isArray(bubble.timeAppenders)) {
    for(const appender of bubble.timeAppenders) {
      if(appender?.element === context.messageDiv) {
        const clearfixEl = context.messageDiv.querySelector(':scope > .clearfix');
        appender.callback = () => {
          context.messageDiv.append(nextTimeSpan, ...(clearfixEl ? [clearfixEl] : []));
        };
      }
    }
  }
}

export function tryPatchMessageBubbleInPlace({bubbles, bubble, message}) {
  if(!canPatchBubbleTextInPlace(bubbles, bubble, message)) {
    return false;
  }
  const prevMessage = bubble._ugramMessage;
  const context = bubbles.contexts.get(bubble);
  const textChanged = prevMessage.message !== message.message ||
    !deepEqual(prevMessage.totalEntities, message.totalEntities);

  if(textChanged) {
    if(context.translatableElement && typeof context.translatableElement.updateMessage === 'function') {
      context.translatableElement.updateMessage(message);
    } else if(context.textNodesHost) {
      const wrapped = wrapRichText(message.message, context.getRichTextOptions(message.totalEntities));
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
  context.messageMessage = message.message;
  bubbles.bubbleGroups?.changeBubbleMessage?.(bubble, message);
  return true;
}
