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
import AppStatisticsTab from '@components/sidebarRight/tabs/statistics';
import {ChatType} from '@components/chat/chatType';
import {formatFullSentTime} from '@helpers/date';
import rootScope from '@lib/rootScope';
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

export async function createChecklistItemSubmenu(ctx, {middleware}) {
  const {item, completion} = ctx.checklistItem;
  const message = ctx.message;
  const canEdit = await ctx.managers.appMessagesManager.canEditMessage(message, 'text');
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
      verify: () => message.media.todo.pFlags.others_can_complete || message.fromId === ctx.managers.rootScope.myId,
      onClick: () => {
        ctx.managers.appMessagesManager.updateTodo({
          peerId: message.peerId,
          mid: message.mid,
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
        await ctx.managers.appMessagesManager.editMessage(message, message.message, {
          newMedia: {
            _: 'inputMediaTodo',
            todo: {
              ...message.media.todo,
              list: message.media.todo.list.filter((v) => v.id !== item.id)
            }
          }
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
    !message.pFlags.is_outgoing &&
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
  ctx.managers.appMessagesManager.rateTranscribedAudio(message, good).then((rated) => {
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
    ctx.managers.appGifsManager.saveGif(docId, unfave);
  } else {
    ctx.managers.appStickersManager.faveSticker(docId, unfave);
  }
}

export function onEditClick(ctx) {
  const message = ctx.getMessageWithText();
  if(message._ === 'message' && message.media?._ === 'messageMediaToDo') {
    showChecklistPopup({
      chat: ctx.chat,
      editMessage: message
    });
    return;
  }
  if(message?._ === 'message' && message.suggested_post) {
    ctx.chat.input.initSuggestPostChange(message.mid);
    return;
  }
  ctx.chat.input.initMessageEditing(ctx.isTargetAGroupedItem ? ctx.mid : message.mid);
}

export function onEditMediaClick(ctx) {
  ctx.chat.input.initMessageMediaEditing(ctx.message.mid);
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
  const newTextWithEntities = text ? {_: 'textWithEntities', text, entities} : undefined;
  if(factCheck && deepEqual(factCheck.text, newTextWithEntities)) {
    return;
  }
  ctx.managers.appMessagesManager.updateFactCheck(message.peerId, message.mid, newTextWithEntities).then(() => {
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
    const author = await ctx.managers.appMessagesManager.getMessageAuthor(message.peerId.toChatId(), message.mid);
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
  ctx.managers.appPollsManager.sendVote(ctx.message, []);
}

export function onStopPoll(ctx) {
  ctx.managers.appPollsManager.stopPoll(ctx.message);
}

export async function onAddTaskClick(ctx) {
  if(!rootScope.premium) {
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
  const {peerId, mid} = message;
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
  const appConfig = await ctx.managers.apiManager.getAppConfig();
  let maxLength = appConfig.quote_length_max ?? 1024;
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

export function onStatisticsClick(ctx) {
  ctx.chat.topbar.appSidebarRight.createTab(AppStatisticsTab).open(ctx.messagePeerId.toChatId(), ctx.mid);
  ctx.chat.topbar.appSidebarRight.toggleSidebar(true);
}

export async function canViewMessageStatistics(ctx) {
  return (await ctx.managers.appPeersManager.isBroadcast(ctx.messagePeerId)) &&
    (await ctx.managers.appProfileManager.canViewStatistics(ctx.messagePeerId)) &&
    !ctx.message.pFlags.is_outgoing;
}

export function canViewPollStatistics(ctx) {
  return canViewPollStatisticsForMessage(ctx.message, ![ChatType.Logs, ChatType.Static, ChatType.Scheduled].includes(ctx.chat.type));
}

export function onPollStatisticsClick(ctx) {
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
  ctx.managers.appMessagesManager.confirmRepayRequest(ctx.message.repayRequest.id, preparedPaymentResult);
}
