import {flattenRichMessageSummary, isRichMessagePart} from '@lib/richMessage';
import ButtonMenu from '@components/buttonMenu';
import PopupDeleteMessages from '@components/popups/deleteMessages';
import showForwardPopup from '@components/popups/forward';
import PopupPinMessage from '@components/popups/unpinMessage';
import {copyTextToClipboard} from '@helpers/clipboard';
import PopupSendNow from '@components/popups/sendNow';
import {toastNew} from '@components/toast';
import I18n from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import isSelectionEmpty from '@helpers/dom/isSelectionEmpty';
import {getAppWindow} from '@helpers/appWindow';
import filterAsync from '@helpers/array/filterAsync';
import PopupElement from '@components/popups';
import confirmationPopup from '@components/confirmationPopup';
import PopupPremium from '@components/popups/premium';
import {ChatType} from '@components/chat/chatType';
import {formatFullSentTime} from '@helpers/date';
import InputField from '@components/inputField';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import deepEqual from '@helpers/object/deepEqual';
import wrapDraftText from '@lib/richTextProcessor/wrapDraftText';
import {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import showChecklistPopup from '@components/popups/checklist';
import noop from '@helpers/noop';
import {pollOptionToLink} from '@components/chat/bubbleParts/pollMessageContent/pollToOptionLink';
import {canViewPollStatistics as canViewPollStatisticsForMessage} from '@components/chat/bubbleParts/pollMessageContent/pollStatistics';
import copyMessageMediaWithFeedback from '@components/copyMessageMediaWithFeedback';
import backend from '@backend';
import {InputMediaKind, MediaKind} from '@backend/model';

export async function createChecklistItemSubmenu(ctx, {middleware}) {
  const {item, completion} = ctx.checklistItem;
  const message = ctx.message;
  const canEdit = await backend.messages.canEdit(message, 'text');
  const buttons = [
    {
      icon: 'check',
      regularText: completion ? formatFullSentTime(completion.date) : undefined,
      separatorDown: true,
      verify: () => !!completion,
      onClick: noop
    },
    {
      icon: completion ? 'checklist_undone' : 'checklist_done',
      text: completion ? 'ChecklistUncheck' : 'ChecklistCheck',
      verify: () => backend.model.media.isTodoOthersCanComplete(message.media.todo) || backend.model.message.senderPeerId(message) === backend.session.peekMyId(),
      onClick: () => {
        backend.messages.toggleChecklistItems({
          peerId: message.peerId,
          mid: backend.model.message.id(message),
          taskId: item.id,
          action: completion ? 'uncomplete' : 'complete'
        });
      }
    },
    {
      icon: 'copy',
      text: 'Copy',
      onClick: () => copyTextToClipboard(item.title.text)
    },
    {
      icon: 'edit',
      text: 'ChecklistEditItem',
      verify: () => canEdit,
      onClick: () => {
        showChecklistPopup({
          chat: ctx.chat,
          editMessage: message,
          focusItemId: item.id
        });
      }
    },
    {
      icon: 'delete',
      text: 'ChecklistDeleteItem',
      verify: () => canEdit,
      separator: true,
      danger: true,
      onClick: async() => {
        const todo = message.media.todo;
        await backend.messages.edit({
          peerId: message.peerId,
          messageId: backend.model.message.id(message),
          scheduled: backend.model.message.isScheduled(message),
          text: backend.model.message.text(message),
          media: backend.model.input.media({
            kind: InputMediaKind.TODO,
            othersCanAppend: backend.model.media.isTodoOthersCanAppend(todo),
            othersCanComplete: backend.model.media.isTodoOthersCanComplete(todo),
            title: todo.title?.text || '',
            titleEntities: todo.title?.entities || [],
            tasks: todo.list.filter((v) => v.id !== item.id).map((v) => ({
              id: v.id,
              text: v.title?.text || '',
              entities: v.title?.entities || []
            }))
          })
        });
      }
    }
  ];
  const filteredButtons = await filterAsync(buttons, (button) => button.verify?.() ?? true);
  if(!middleware()) {
    return;
  }
  const menu = await ButtonMenu({buttons: filteredButtons});
  menu.classList.add('chat-contextmenu-submenu');
  return menu;
}

export async function createPollAnswerSubmenu(ctx, {middleware}) {
  const pollAnswer = ctx.pollAnswer?.value;
  const message = ctx.message;
  const canReply = !ctx.isLegacy &&
    !backend.model.message.isOutgoing(message) &&
    !!ctx.chat.input.messageInput &&
    ctx.chat.type !== ChatType.Scheduled &&
    (ctx.chat.bubbles.canForward(message) || (await ctx.chat.canSend()));
  const canCopyLink = !!ctx.linkToMessage;
  const buttons = [
    {
      icon: 'reply',
      text: 'Chat.Poll.ReplyToOption',
      verify: () => canReply,
      onClick: () => ctx.onReplyToPollOptionClick(pollAnswer)
    },
    {
      icon: 'copy',
      text: 'Chat.Poll.CopyOption',
      onClick: () => copyTextToClipboard(pollAnswer.text.text)
    },
    {
      icon: 'delete',
      text: 'Chat.Poll.DeleteOption',
      danger: true,
      verify: () => {
        const {poll} = message.media;
        if(!backend.supports('polls') || !pollAnswer.date || backend.model.poll.isClosed(poll)) return false;
        return backend.model.poll.isCreator(poll) ||
          (backend.model.poll.answerAuthor(pollAnswer) === backend.session.peekMyId() &&
            Date.now() / 1000 - pollAnswer.date < backend.session.peekLimits().pollAnswerDeletePeriod);
      },
      onClick: async() => {
        try {
          await backend.polls.deleteAnswer({
            peerId: message.peerId,
            mid: backend.model.message.id(message),
            option: pollAnswer.option
          });
        } catch{
          toastNew({langPackKey: 'Error.AnError'});
        }
      }
    },
    {
      icon: 'link',
      text: 'Chat.Poll.CopyOptionLink',
      verify: () => canCopyLink,
      onClick: () => {
        const {url, isPrivate} = ctx.linkToMessage;
        const optionParam = pollOptionToLink(pollAnswer.option);
        const fullUrl = url + (url.includes('?') ? '&' : '?') + 'option=' + optionParam;
        const key = isPrivate ? 'LinkCopiedPrivateInfo' : 'LinkCopied';
        toastNew({langPackKey: key});
        copyTextToClipboard(fullUrl);
      }
    }
  ];
  const filteredButtons = await filterAsync(buttons, (button) => button.verify?.() ?? true);
  if(!middleware()) {
    return;
  }
  const menu = await ButtonMenu({buttons: filteredButtons});
  menu.classList.add('chat-contextmenu-submenu');
  return menu;
}

export async function createTranscriptionRatingSubmenu(ctx, {middleware}) {
  const buttons = [
    {
      icon: 'up',
      text: 'Chat.AudioTranscription.Good',
      onClick: () => ctx.rateTranscription(true)
    },
    {
      icon: 'down',
      text: 'Chat.AudioTranscription.Bad',
      onClick: () => ctx.rateTranscription(false)
    }
  ];
  if(!middleware()) {
    return ButtonMenu({buttons: []});
  }
  const menu = await ButtonMenu({buttons});
  menu.classList.add('chat-contextmenu-submenu');
  return menu;
}

export function rateTranscription(ctx, good) {
  const message = ctx.message;
  backend.messages.rateTranscription(message, good).then((rated) => {
    if(rated) {
      toastNew({langPackKey: 'Chat.AudioTranscription.FeedbackTip'});
    }
  }).catch(noop);
}

export async function onSendScheduledClick(ctx) {
  if(ctx.chat.selection.isSelecting) {
    simulateClickEvent(ctx.chat.selection.selectionSendNowBtn);
  } else {
    PopupElement.createPopup(PopupSendNow, ctx.peerId, await ctx.chat.getMidsByMid(ctx.messagePeerId, ctx.mid));
  }
}

export async function onReplyClick(ctx) {
  const {peerId, message} = ctx;
  const replyTo = ctx.chat.input.getChatInputReplyToFromMessage(message);
  if(!(await ctx.chat.canSend())) {
    replyTo.replyToPeerId = peerId;
    ctx.chat.input.createReplyPicker(replyTo);
    return;
  }
  ctx.chat.input.initMessageReply(replyTo);
}

export async function onReplyToPollOptionClick(ctx, pollAnswer) {
  const {peerId, message} = ctx;
  const replyTo = ctx.chat.input.getChatInputReplyToFromMessage(message);
  replyTo.replyToPollOption = pollAnswer.option;
  if(!(await ctx.chat.canSend())) {
    replyTo.replyToPeerId = peerId;
    ctx.chat.input.createReplyPicker(replyTo);
    return;
  }
  ctx.chat.input.initMessageReply(replyTo);
}

export function onFaveStickerClick(ctx, unfave) {
  const document = ctx.message.media.document;
  const docId = document.id;
  if(document.type === 'gif') {
    backend.gifs.save(docId, unfave);
  } else {
    backend.stickers.faveSticker(docId, unfave);
  }
}

export async function editRichDocument(message) {
  const {peerId} = message;
  const messageId = backend.model.message.id(message);
  try {
    const {openAiEditorPopup} = await import('@components/popups/aiEditorPopup');
    const document = backend.model.message.richDocument(message);
    const richDocument = isRichMessagePart(document) ? await backend.messages.getRichPage(peerId, messageId) : document;
    openAiEditorPopup({
      peerId,
      richDocument,
      text: flattenRichMessageSummary(richDocument, 0),
      onApply: ({text, entities}, result) => {
        backend.messages.edit({peerId, messageId, text, entities, richDocument: result})
        .catch(() => toastNew({langPackKey: 'EditMessageError'}));
      }
    });
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  }
}

export function onEditClick(ctx) {
  const message = ctx.getMessageWithText();
  if(backend.model.message.isRegular(message) && backend.model.media.kind(message.media) === MediaKind.TODO) {
    showChecklistPopup({
      chat: ctx.chat,
      editMessage: message
    });
    return;
  }
  if(backend.model.message.isRegular(message) && backend.model.message.suggestedPost(message)) {
    ctx.chat.input.initSuggestPostChange(backend.model.message.id(message));
    return;
  }
  ctx.chat.input.initMessageEditing(ctx.isTargetAGroupedItem ? ctx.mid : backend.model.message.id(message));
}

export function onEditMediaClick(ctx) {
  ctx.chat.input.initMessageMediaEditing(backend.model.message.id(ctx.message));
}

export async function onEditFactCheckClick(ctx) {
  const {mainMessage: message} = ctx;
  const factCheck = message.factcheck;
  const buttonTextElement = new I18n.IntlElement({key: 'Done'});
  const buttonOptions = {
    text: buttonTextElement.element
  };
  const inputField = new InputField({
    placeholder: 'FactCheckPlaceholder',
    withLinebreaks: true,
    onRawInput: factCheck ? (value) => {
      buttonTextElement.compareAndUpdate({key: value ? 'Done' : 'Remove'});
      if(!buttonOptions.element) {
        return;
      }
      buttonOptions.element.classList.toggle('primary', !!value);
      buttonOptions.element.classList.toggle('danger', !value);
    } : undefined,
    canHaveFormatting: ['bold', 'italic', 'link']
  });
  if(factCheck) {
    inputField.setValueSilently(wrapDraftText(factCheck.text.text, {entities: factCheck.text.entities}));
  }
  try {
    await confirmationPopup({
      titleLangKey: 'FactCheckDialog',
      inputField,
      button: buttonOptions,
      confirmShortcutIsSendShortcut: true
    });
  } catch(err) {
    return;
  }
  const {value: text, entities} = getRichValueWithCaret(inputField.input, true, false);
  const newTextWithEntities = text ? backend.model.input.textWithEntities(text, entities) : undefined;
  if(factCheck && deepEqual(factCheck.text, newTextWithEntities)) {
    return;
  }
  backend.messages.updateFactCheck({peerId: message.peerId, messageId: backend.model.message.id(message), text: newTextWithEntities}).then(() => {
    toastNew({
      langPackKey: text ? 'FactCheckEdited' : 'FactCheckDeleted'
    });
  });
}

export async function onCopyClick(ctx) {
  if(isSelectionEmpty()) {
    const {text, html} = ctx.selectedMessagesText;
    copyTextToClipboard(text, html);
  } else {
    getAppWindow().document.execCommand('copy');
  }
}

export function onCopyMediaClick(ctx) {
  copyMessageMediaWithFeedback({
    message: ctx.message,
    button: ctx.copyMediaButton
  });
}

export function onCopyAnchorLinkClick(ctx) {
  const href = ctx.target.href.replace(/^mailto:/, '');
  copyTextToClipboard(href);
}

export function onCopyLinkClick(ctx) {
  const {url, isPrivate} = ctx.linkToMessage;
  const key = isPrivate ? 'LinkCopiedPrivateInfo' : 'LinkCopied';
  toastNew({langPackKey: key});
  copyTextToClipboard(url);
}

export async function onMessageAuthorClick(ctx) {
  const message = ctx.message;
  if(!message) {
    return;
  }
  try {
    const author = await backend.messages.getAuthor(message.peerId, backend.model.message.id(message));
    if(author) {
      ctx.chat.appImManager.setInnerPeer({peerId: author.id.toPeerId(false)});
    }
  } catch(error) {
    toastNew({langPackKey: 'Error.AnError'});
  }
}

export function onPinClick(ctx) {
  PopupElement.createPopup(PopupPinMessage, ctx.messagePeerId, ctx.mid);
}

export function onUnpinClick(ctx) {
  PopupElement.createPopup(PopupPinMessage, ctx.messagePeerId, ctx.mid, true);
}

export function onRetractVote(ctx) {
  backend.polls.sendVote(ctx.message, []);
}

export function onStopPoll(ctx) {
  backend.polls.stopPoll(ctx.message);
}

export async function onAddTaskClick(ctx) {
  if(!backend.session.peekPremium()) {
    PopupPremium.show();
    return;
  }
  showChecklistPopup({
    chat: ctx.chat,
    editMessage: ctx.message,
    appending: true
  });
}

export async function onForwardClick(ctx) {
  if(ctx.chat.selection.isSelecting) {
    simulateClickEvent(ctx.chat.selection.selectionForwardBtn);
  } else {
    const peerId = ctx.messagePeerId;
    const mids = ctx.isTargetAGroupedItem ? [ctx.mid] : await ctx.chat.getMidsByMid(peerId, ctx.mid);
    showForwardPopup({
      [peerId]: mids
    });
  }
}

export function onSelectClick(ctx) {
  ctx.chat.selection.toggleByElement(findUpClassName(ctx.target, 'grouped-item') || findUpClassName(ctx.target, 'bubble'));
}

export function onClearSelectionClick(ctx) {
  ctx.chat.selection.cancelSelection();
}

export async function onDeleteClick(ctx) {
  if(ctx.chat.selection.isSelecting) {
    simulateClickEvent(ctx.chat.selection.selectionDeleteBtn);
    return;
  }
  const {message} = ctx;
  const {peerId} = message;
  const mid = backend.model.message.id(message);
  PopupElement.createPopup(
    PopupDeleteMessages,
    peerId,
    ctx.isTargetAGroupedItem ? [mid] : await ctx.chat.getMidsByMid(peerId, mid),
    ctx.chat.type
  );
}

export async function onQuoteClick(ctx) {
  const messageWithText = ctx.getMessageWithText();
  const {peerId} = messageWithText;
  let {text: value, entities = [], offset: startIndex} = ctx.getQuotedText();
  const limits = await backend.session.getLimits();
  let maxLength = limits.quoteLength;
  const whitespaceLength = value.length - value.trimEnd().length;
  if(whitespaceLength) {
    maxLength = Math.min(value.length - whitespaceLength, maxLength);
  }
  if(value.length > maxLength) {
    value = value.slice(0, maxLength);
    entities = entities
      .filter((entity) => entity.offset < maxLength)
      .map((entity) => {
        if((entity.offset + entity.length) > maxLength) {
          entity.length = maxLength - entity.offset;
        }
        return entity;
      });
  }
  const quote = {
    text: value,
    entities: entities.length ? entities : undefined,
    offset: startIndex
  };
  const replyTo = ctx.chat.input.getChatInputReplyToFromMessage(messageWithText, quote);
  if(!(await ctx.chat.canSend())) {
    replyTo.replyToPeerId = peerId;
    ctx.chat.input.createReplyPicker(replyTo);
    return;
  }
  ctx.chat.input.initMessageReply(replyTo);
}

export async function onStatisticsClick(ctx) {
  const {default: AppStatisticsTab} = await import('@components/sidebarRight/tabs/statistics');
  ctx.chat.topbar.appSidebarRight.createTab(AppStatisticsTab).open(ctx.messagePeerId.toChatId(), ctx.mid);
  ctx.chat.topbar.appSidebarRight.toggleSidebar(true);
}

export async function canViewMessageStatistics(ctx) {
  return backend.model.peer.isBroadcastChannel(await backend.peers.get(ctx.messagePeerId)) &&
    backend.model.peer.canViewStats(backend.profile.peekFull(ctx.messagePeerId)) &&
    !backend.model.message.isOutgoing(ctx.message);
}

export function canViewPollStatistics(ctx) {
  return canViewPollStatisticsForMessage(ctx.message, ![ChatType.Logs, ChatType.Static, ChatType.Scheduled].includes(ctx.chat.type));
}

export async function onPollStatisticsClick(ctx) {
  const {default: AppStatisticsTab} = await import('@components/sidebarRight/tabs/statistics');
  ctx.chat.topbar.appSidebarRight.createTab(AppStatisticsTab).open(ctx.messagePeerId, ctx.mid, undefined, 'poll');
  ctx.chat.topbar.appSidebarRight.toggleSidebar(true);
}

export async function handleRepay(ctx) {
  if(!('repayRequest' in ctx.message) || !ctx.message.repayRequest) {
    return;
  }
  const preparedPaymentResult = await ctx.chat.input.paidMessageInterceptor.prepareStarsForPayment(ctx.message.repayRequest.messageCount);
  if(preparedPaymentResult === PAYMENT_REJECTED) {
    return;
  }
  backend.payments.confirmRepay(ctx.message.repayRequest.id, preparedPaymentResult);
}
