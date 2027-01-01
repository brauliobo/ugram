import showInFolderButton from '@components/showInFolderButton';
import {musicActions} from '@components/profile/musicActions';
import {blockReplyAuthor} from '@components/popups/blockUser';
import {editRichDocument} from '@components/chat/contextMenu/messageHandlers';
import {canDeleteMessage} from '@/ui/messages/permissions';
import {copyTextToClipboard} from '@helpers/clipboard';
import {favedStickersStore, getCachedFavedStickers, getCachedSavedGifs, savedGifsStore} from '@stores/uiQueries';
import {i18n} from '@lib/langPack';
import assumeType from '@helpers/assumeType';
import {getAppWindow} from '@helpers/appWindow';
import appDownloadManager from '@lib/appDownloadManager';
import {wrapEmojiTextWithEntities} from '@lib/richTextProcessor/wrapEmojiText';
import showStickersPopup from '@components/popups/stickers';
import PopupElement from '@components/popups';
import confirmationPopup from '@components/confirmationPopup';
import {makeFullMid} from '@components/chat/bubbles/shared';
import {ChatType} from '@components/chat/chatType';
import PopupToggleReadDate from '@components/popups/toggleReadDate';
import InputField from '@components/inputField';
import {showAdReport, showMessageReport} from '@components/popups/reportAd';
import createSubmenuTrigger from '@components/createSubmenuTrigger';
import noop from '@helpers/noop';
import {canEditMessageMediaWithEditor, getEditMediaLangKey} from '@components/chat/editMessageMedia';
import {useIsFrozen} from '@stores/appState';
import {ContextMenuDeleteOptionText} from '@components/chat/contextMenuDeleteOptionText';
import getMarkupInSelection from '@helpers/dom/getMarkupInSelection';
import isNodeFullyInsideRange from '@helpers/dom/isNodeFullyInsideRange';
import {truncateTextWithEntities} from '@lib/richTextProcessor/truncateTextWithEntities';
import {
  canCopyMessageMedia,
  canDownloadMessage,
  downloadMessageMedia,
  getSponsoredMessageButtons,
  isTranscribableAudioMessage
} from '@components/chat/contextMenu/helpers';
import {
  createShareToSubmenuTrigger,
  createUgramSubmenuTrigger
} from '@components/chat/contextMenu/ugramActions';
import {
  canAndroidSystemShare,
  isAndroidNativeFilesSupported,
  openMediaWithAndroidSystem,
  shareMessageWithAndroidSystem
} from '@/ugram/androidShare';
import backend from '@backend';
import {ChatRight, DocumentKind, MediaKind, SpecialPeerKind} from '@backend/model';

export function buildLogButtons(ctx) {
  return [
    {
      icon: 'copy',
      text: 'Copy',
      onClick: ctx.onCopyClick,
      verify: () => !!ctx.selectedMessagesText
    },
    {
      icon: 'download',
      text: 'DownloadMedia',
      onClick: () => {
        const media = backend.model.message.media(ctx.messageFromLog, true);
        if(!media) {
          return;
        }
        appDownloadManager.downloadToDisc({media, queueId: ctx.chat.bubbles.lazyLoadQueue.queueId});
      },
      verify: () => ctx.messageFromLog && !!backend.model.message.media(ctx.messageFromLog)
    }
  ];
}

export function buildTagButtons(ctx) {
  const tagTitle = ctx.reactionElement.findTitle();
  const reactionCount = ctx.reactionElement.reactionCount;
  const renameTitle = tagTitle ? 'SavedTagRenameTag' : 'SavedTagLabelTag';
  return [
    {
      icon: 'tag_filter',
      text: 'SavedTagFilterByTag',
      onClick: () => {
        ctx.chat.initSearch({reaction: reactionCount.reaction});
      },
      verify: () => true
    },
    {
      icon: 'tag_name',
      text: renameTitle,
      onClick: async() => {
        const inputField = new InputField({
          maxLength: 12,
          label: 'SavedTagLabelPlaceholder'
        });
        tagTitle && inputField.setOriginalValue(tagTitle);
        await confirmationPopup({
          titleLangKey: renameTitle,
          descriptionLangKey: 'SavedTagLabelTagText',
          button: {
            langKey: 'Save'
          },
          inputField
        });
        backend.reactions.updateSavedTag(reactionCount.reaction, inputField.value);
      },
      verify: () => true
    },
    {
      icon: 'tag_crossed',
      text: 'SavedTagRemoveTag',
      onClick: () => {
        ctx.chat.sendReaction({message: ctx.message, reaction: reactionCount.reaction});
      },
      verify: () => true,
      danger: true
    },
    {
      text: 'Loading',
      onClick: () => {
        ctx.emojiInputsPromise.then((inputs) => {
          showStickersPopup(inputs, true, ctx.chat.input);
        });
      },
      verify: () => backend.model.reaction.isCustomEmoji(reactionCount.reaction),
      localName: 'emojis'
    }
  ];
}

export function buildAvatarButtons(ctx) {
  const openPeer = () => {
    ctx.chat.appImManager.setInnerPeer({
      peerId: ctx.avatarPeerId,
      stack: ctx.chat.appImManager.getStackFromElement(ctx.target)
    });
  };
  return [
    {
      icon: 'message',
      text: 'SendMessage',
      onClick: openPeer,
      verify: () => ctx.chat.peerId !== ctx.avatarPeerId && ctx.avatarPeerId.isUser()
    },
    {
      icon: 'newgroup',
      text: 'OpenGroup2',
      onClick: openPeer,
      verify: async() => ctx.chat.peerId !== ctx.avatarPeerId && backend.model.peer.isAnyGroup(await backend.peers.get(ctx.avatarPeerId))
    },
    {
      icon: 'newchannel',
      text: 'OpenChannel2',
      onClick: openPeer,
      verify: async() => ctx.chat.peerId !== ctx.avatarPeerId && backend.model.peer.isBroadcastChannel(await backend.peers.get(ctx.avatarPeerId))
    },
    {
      icon: 'mention',
      text: 'Mention',
      onClick: () => {
        ctx.chat.input.mentionUser(ctx.avatarPeerId, false);
      },
      verify: () => ctx.chat.canSend(ChatRight.SEND_TEXT)
    },
    {
      icon: 'search',
      text: 'Search',
      onClick: () => {
        ctx.chat.initSearch({filterPeerId: ctx.avatarPeerId});
      },
      verify: () => ctx.chat.isAnyGroup
    }
  ];
}

export function buildMessageButtons(ctx) {
  const noForwards = backend.model.message.isEphemeral(ctx.message) ? false : ctx.noForwards;
  const canDownload = () => canDownloadMessage(ctx.message, ctx.target, noForwards, ctx.chat.container);
  const track = ctx.message.media?.document;
  const music = track && !ctx.noForwards && backend.supports('profile.savedMusic') &&
    backend.model.media.documentKind(track) === DocumentKind.AUDIO && !backend.model.message.isEphemeral(ctx.message);
  const isGif = ctx.message.media?.document?.type === 'gif';
  const verifyFavoriteSticker = async(toAdd) => {
    const doc = ctx.message.media?.document;
    if(!doc?.sticker && !isGif) {
      return false;
    }
    const favedStickers = isGif ? getCachedSavedGifs() : getCachedFavedStickers();
    if(!favedStickers) {
      void (isGif ? savedGifsStore.request() : favedStickersStore.request());
      return false;
    }
    const found = favedStickers.some((_doc) => _doc.id === doc.id);
    return toAdd ? !found : found;
  };

  const pollVoteRestrictionsButton = {
    onClick: noop,
    keepOpen: true,
    secondary: true,
    separatorDown: true,
    className: 'is-static',
    verify: async() => {
      const textElement = await ctx.getPollVoteRestrictionsText();
      if(!textElement) {
        return false;
      }
      pollVoteRestrictionsButton.textElement = textElement;
      return true;
    }
  };

  const copyMediaButton = ctx.copyMediaButton = {
    icon: 'copy',
    text: 'MediaViewer.Context.Copy',
    onClick: ctx.onCopyMediaClick,
    verify: () => canCopyMessageMedia(ctx.message, ctx.target, ctx.noForwards, ctx.chat.container),
    keepOpen: true
  };

  return [
    pollVoteRestrictionsButton,
    {
      onClick: () => {
        if(ctx.canViewReadTime === false) {
          PopupElement.createPopup(PopupToggleReadDate, ctx.peerId, 'readTime');
        }
      },
      verify: () => ctx.peerId.isUser() && backend.supports('messages.readReceipts') && backend.messages.canViewReadParticipants(ctx.message),
      notDirect: () => true,
      localName: 'views',
      checkForClose: () => ctx.canViewReadTime !== undefined
    },
    createSubmenuTrigger({
      options: {
        icon: 'more',
        get regularText() {
          return ctx.checklistItem ? wrapEmojiTextWithEntities(ctx.checklistItem.item.title) : undefined;
        },
        verify: () => ctx.checklistItem !== undefined,
        separatorDown: true
      },
      createSubmenu: ctx.createChecklistItemSubmenu
    }),
    createSubmenuTrigger({
      options: {
        icon: 'more',
        get regularText() {
          if(!ctx.pollAnswer) {
            return undefined;
          }
          const truncated = truncateTextWithEntities(ctx.pollAnswer.value.text.text, ctx.pollAnswer.value.text.entities, 24);
          return wrapEmojiTextWithEntities(backend.model.input.textWithEntities(truncated.text, truncated.entities));
        },
        verify: () => ctx.pollAnswer !== undefined,
        separatorDown: true
      },
      createSubmenu: ctx.createPollAnswerSubmenu
    }),
    {
      icon: 'send2',
      text: 'MessageScheduleSend',
      onClick: ctx.onSendScheduledClick,
      verify: () => ctx.chat.type === ChatType.Scheduled && !backend.model.message.isOutgoing(ctx.message)
    },
    {
      icon: 'send2',
      text: 'Message.Context.Selection.SendNow',
      onClick: ctx.onSendScheduledClick,
      verify: () => ctx.chat.type === ChatType.Scheduled &&
        ctx.isSelected &&
        !ctx.chat.selection.selectionSendNowBtn.hasAttribute('disabled'),
      notDirect: () => true,
      withSelection: true
    },
    {
      icon: 'schedule',
      text: 'MessageScheduleEditTime',
      onClick: () => {
        ctx.chat.input.scheduleSending(() => {
          assumeType(ctx.message);
          backend.messages.edit({
            peerId: ctx.message.peerId,
            messageId: backend.model.message.id(ctx.message),
            scheduled: true,
            text: backend.model.message.text(ctx.message),
            scheduleDate: ctx.chat.input.scheduleDate,
            scheduleRepeatPeriod: ctx.chat.input.scheduleRepeatPeriod,
            entities: ctx.message.entities
          });
          ctx.chat.input.onMessageSent(false, false);
        }, new Date(backend.model.message.date(ctx.message) * 1000), backend.model.message.scheduleRepeatPeriod(ctx.message));
      },
      verify: () => ctx.chat.type === ChatType.Scheduled
    },
    {
      icon: 'message_quote',
      text: 'Quote',
      onClick: ctx.onQuoteClick,
      verify: async() => {
        return !backend.model.message.isEphemeral(ctx.message) &&
          !backend.model.message.isOutgoing(ctx.message) &&
          !!ctx.chat.input.messageInput &&
          !!backend.model.message.text(ctx.message) &&
          ctx.isTextSelected &&
          !ctx.isTextFromMultipleMessagesSelected &&
          (!ctx.chat.peerTranslation.enabled() || backend.model.message.isOut(ctx.message)) &&
          (ctx.chat.bubbles.canForward(ctx.message) || ctx.chat.canSend()) &&
          (() => {
            const {date} = getMarkupInSelection(['date'], true);
            return !date.elements[0] || isNodeFullyInsideRange(getAppWindow().getSelection().getRangeAt(0), date.elements[0].firstChild);
          })();
      }
    },
    {
      icon: 'reply',
      text: 'Reply',
      onClick: ctx.onReplyClick,
      verify: async() => {
        return !ctx.isLegacy &&
          !(backend.model.message.isEphemeral(ctx.message) && backend.model.message.isOut(ctx.message)) &&
          !backend.model.message.isOutgoing(ctx.message) &&
          !!ctx.chat.input.messageInput &&
          ctx.chat.type !== ChatType.Scheduled &&
          (ctx.chat.bubbles.canForward(ctx.message) || ctx.chat.canSend());
      }
    },
    {
      icon: 'bubblereply',
      text: 'ViewReplies',
      textArgs: [ctx.message?.replies?.replies],
      onClick: () => {
        ctx.chat.appImManager.openThread({
          peerId: ctx.message.peerId,
          threadId: backend.model.message.id(ctx.message),
          lastMsgId: 0
        });
      },
      verify: () => {
        if(ctx.chat.threadId) {
          return false;
        }
        const replies = ctx.message?.replies;
        return !!(replies && !backend.model.message.hasComments(ctx.message) && replies.replies);
      }
    },
    {
      icon: 'bubblereply',
      text: 'ViewAllReplies',
      onClick: () => {
        ctx.chat.appImManager.openThread({
          peerId: ctx.message.peerId,
          threadId: backend.model.message.replyInfo(ctx.message).topId,
          lastMsgId: backend.model.message.id(ctx.message)
        });
      },
      verify: () => {
        if(ctx.chat.threadId) {
          return false;
        }
        const replies = ctx.message?.replies;
        return !!(!replies && backend.model.message.replyInfo(ctx.message)?.topId);
      }
    },
    {
      icon: 'edit',
      text: 'Edit',
      onClick: ctx.onEditClick,
      verify: async() => {
        return (await backend.messages.canEdit(ctx.message, 'text')) &&
          !!ctx.chat.input.messageInput ||
          (backend.model.message.isRegular(ctx.message) && backend.model.message.isOut(ctx.message) && !!backend.model.message.suggestedPost(ctx.message) && !backend.model.message.isSuggestedPostAccepted(ctx.message) && !backend.model.message.isSuggestedPostRejected(ctx.message));
      }
    },
    {
      icon: 'brush',
      text: getEditMediaLangKey(ctx.message),
      onClick: ctx.onEditMediaClick,
      verify: async() => await canEditMessageMediaWithEditor(ctx.message) &&
        !!ctx.chat.input.messageInput &&
        await backend.messages.canEdit(ctx.message, 'text')
    },
    {
      icon: 'plusround',
      text: 'ChecklistAddTasks',
      onClick: ctx.onAddTaskClick,
      verify: async() => {
        if(!backend.model.message.isRegular(ctx.message) || backend.model.media.kind(ctx.message.media) !== MediaKind.TODO) {
          return false;
        }
        if(backend.model.message.isOutgoing(ctx.message)) {
          return false;
        }
        return backend.model.message.isOut(ctx.message) || backend.model.media.isTodoOthersCanAppend(ctx.message.media.todo);
      }
    },
    {
      icon: 'factcheck',
      text: ctx.mainMessage?.factcheck ? 'EditFactCheck' : 'AddFactCheck',
      onClick: ctx.onEditFactCheckClick,
      verify: () => backend.supports('messages.factCheck') && ctx.mainMessage && backend.messages.canEditFactCheck(ctx.mainMessage.peerId, backend.model.message.id(ctx.mainMessage))
    },
    {
      icon: 'pin',
      text: 'Message.Context.Pin',
      onClick: ctx.onPinClick,
      verify: async() => {
        return backend.supports('messages.pin') && !backend.model.message.isEphemeral(ctx.message) &&
          !ctx.isLegacy &&
          !ctx.chat.isMonoforum &&
          !backend.model.message.isOutgoing(ctx.message) &&
          !backend.model.message.isService(ctx.message) &&
          !backend.model.message.isPinned(ctx.message) &&
          backend.model.peer.canPinMessage(await backend.peers.get(ctx.message.peerId)) &&
          ctx.chat.type !== ChatType.Scheduled &&
          !useIsFrozen();
      }
    },
    {
      icon: 'unpin',
      text: 'Message.Context.Unpin',
      onClick: ctx.onUnpinClick,
      verify: async() => {
        return backend.supports('messages.pin') && !backend.model.message.isEphemeral(ctx.message) &&
          backend.model.message.isPinned(ctx.message) &&
          backend.model.peer.canPinMessage(await backend.peers.get(ctx.message.peerId)) &&
          !useIsFrozen();
      }
    },
    {
      icon: 'copy',
      text: 'Copy',
      onClick: ctx.onCopyClick,
      verify: () => (backend.model.message.isEphemeral(ctx.message) || !ctx.noForwards) &&
        !!backend.model.message.text(ctx.message) &&
        !ctx.isTextSelected &&
        (!ctx.isAnchorTarget || backend.model.message.text(ctx.message) !== ctx.target.innerText)
    },
    {
      icon: 'copy',
      text: 'Chat.CopySelectedText',
      onClick: ctx.onCopyClick,
      verify: () => (backend.model.message.isEphemeral(ctx.message) || !ctx.noForwards) &&
        !!backend.model.message.text(ctx.message) &&
        ctx.isTextSelected
    },
    copyMediaButton,
    {
      icon: 'copy',
      text: 'Message.Context.Selection.Copy',
      onClick: ctx.onCopyClick,
      verify: () => {
        if(!ctx.isSelected || (ctx.noForwards && !ctx.selectedMessages?.every((m) => backend.model.message.isEphemeral(m)))) {
          return false;
        }
        return ctx.selectedMessages.some((message) => backend.model.message.text(message));
      },
      notDirect: () => true,
      withSelection: true
    },
    {
      icon: 'copy',
      text: ctx.isEmailTarget ? 'Text.Context.Copy.Email' : 'CopyLink',
      onClick: ctx.onCopyAnchorLinkClick,
      verify: () => ctx.isAnchorTarget,
      withSelection: true
    },
    {
      icon: 'copy',
      text: 'Text.Context.Copy.Username',
      onClick: () => {
        copyTextToClipboard(ctx.target.textContent);
      },
      verify: () => ctx.isUsernameTarget,
      withSelection: true
    },
    {
      icon: 'copy',
      text: 'Text.Context.Copy.Hashtag',
      onClick: () => {
        copyTextToClipboard(ctx.target.textContent);
      },
      verify: () => ctx.target.classList.contains('anchor-hashtag'),
      withSelection: true
    },
    {
      icon: 'search',
      text: 'Chat.SearchSelected',
      onClick: () => {
        const selection = getAppWindow().getSelection();
        ctx.chat.initSearch({query: selection.toString()});
      },
      verify: () => !!backend.model.message.text(ctx.message) && ctx.isTextSelected
    },
    ...music ? musicActions(() => track) : [],
    {
      icon: isGif ? 'gifs' : 'favourites',
      text: isGif ? 'SaveToGIFs' : 'AddToFavorites',
      onClick: ctx.onFaveStickerClick.bind(ctx, false),
      verify: () => verifyFavoriteSticker(true)
    },
    {
      icon: isGif ? 'crossgif' : 'crossstar',
      text: isGif ? 'Message.Context.RemoveGif' : 'DeleteFromFavorites',
      onClick: ctx.onFaveStickerClick.bind(ctx, true),
      verify: () => verifyFavoriteSticker(false)
    },
    {
      icon: 'forward',
      text: 'Forward',
      onClick: ctx.onForwardClick,
      verify: () => !backend.model.message.isEphemeral(ctx.message) &&
        !ctx.noForwards &&
        ctx.chat.type !== ChatType.Scheduled &&
        (!backend.model.message.isOutgoing(ctx.message) || backend.model.peer.specialKind(backend.model.message.senderPeerId(ctx.message)) === SpecialPeerKind.SERVICE) &&
        !backend.model.message.isService(ctx.message)
    },
    {
      icon: 'forward',
      text: 'Message.Context.Selection.Forward',
      onClick: ctx.onForwardClick,
      verify: () => ctx.chat.selection.selectionForwardBtn &&
        ctx.isSelected &&
        !ctx.chat.selection.selectionForwardBtn.hasAttribute('disabled'),
      notDirect: () => true,
      withSelection: true
    },
    {
      icon: 'edit',
      text: 'AiEditor.Title',
      verify: () => backend.supports('ai.compose') && !!backend.model.message.richDocument(ctx.message) &&
        !backend.model.message.isScheduled(ctx.message) && backend.messages.canEdit(ctx.message, 'text'),
      onClick: () => editRichDocument(ctx.message)
    },
    {
      icon: 'premium_translate',
      text: 'TranslateMessage',
      onClick: ctx.onTranslateClick,
      verify: () => !!ctx.messageLanguage
    },
    createSubmenuTrigger({
      options: {
        icon: 'transcribe',
        text: 'Chat.AudioTranscription.Rate',
        localName: 'rateTranscription',
        verify: async() => {
          if(!backend.supports('messages.transcribe') || !ctx.message || !isTranscribableAudioMessage(ctx.message)) {
            return false;
          }
          const state = await backend.messages.getTranscriptionState(ctx.message);
          return Boolean(state?.transcriptionId && !state.rated);
        }
      },
      createSubmenu: ctx.createTranscriptionRatingSubmenu
    }),
    {
      icon: 'link',
      text: 'MessageContext.CopyMessageLink1',
      onClick: ctx.onCopyLinkClick,
      verify: async() => {
        return !backend.model.message.isEphemeral(ctx.message) &&
          !ctx.isLegacy &&
          backend.model.peer.isChannel(await backend.peers.get(ctx.peerId)) &&
          !ctx.chat.isMonoforum &&
          !backend.model.message.isOutgoing(ctx.message);
      }
    },
    {
      icon: 'download',
      text: 'MediaViewer.Context.Download',
      onClick: () => downloadMessageMedia(ctx.message, noForwards, ctx.chat.container),
      verify: canDownload
    },
    showInFolderButton(() => canDownload() && {
      peerId: ctx.message.peerId,
      mid: backend.model.message.id(ctx.message)
    }),
    {
      icon: 'download',
      text: 'Message.Context.Selection.Download',
      onClick: () => downloadMessageMedia(ctx.selectedMessages, ctx.selectedMessages?.every((m) => backend.model.message.isEphemeral(m)) ? false : ctx.noForwards, ctx.chat.container),
      verify: () => ctx.selectedMessages && canDownloadMessage(ctx.selectedMessages, undefined, ctx.selectedMessages.every((m) => backend.model.message.isEphemeral(m)) ? false : ctx.noForwards, ctx.chat.container),
      withSelection: true
    },
    {
      icon: 'checkretract',
      text: 'Chat.Poll.Unvote',
      onClick: ctx.onRetractVote,
      verify: () => {
        const poll = ctx.message.media?.poll;
        if(backend.model.poll.isClosed(poll) || !poll?.chosenIndexes?.length) {
          return false;
        }
        return !backend.model.poll.isRevotingDisabled(poll);
      }
    },
    {
      icon: 'stop',
      text: 'Chat.Poll.Stop',
      onClick: ctx.onStopPoll,
      verify: async() => {
        const poll = ctx.message.media?.poll;
        return (await backend.messages.canEdit(ctx.message, 'poll')) &&
          poll &&
          !backend.model.poll.isClosed(poll) &&
          !backend.model.message.isOutgoing(ctx.message);
      }
    },
    {
      icon: 'statistics',
      text: 'ViewStatistics',
      onClick: ctx.onStatisticsClick,
      verify: ctx.canViewMessageStatistics
    },
    {
      icon: 'statistics',
      text: 'PollStats.View',
      onClick: ctx.onPollStatisticsClick,
      verify: async() => ctx.canViewPollStatistics() && !(await ctx.canViewMessageStatistics())
    },
    {
      icon: 'user',
      text: 'ChatMessageAuthor',
      onClick: ctx.onMessageAuthorClick,
      verify: async() => {
        const message = ctx.message;
        return !!ctx.chat.isMonoforum &&
          !!ctx.chat.canManageDirectMessages &&
          backend.model.message.isRegular(message) &&
          !!backend.model.message.senderPeerId(message)?.isAnyChat() &&
          backend.model.peer.isChannel(await backend.peers.get(backend.model.message.senderPeerId(message)));
      }
    },
    {
      icon: 'newtab',
      regularText: 'Open with...',
      onClick: () => {
        const media = backend.model.message.media(ctx.message, true);
        if(media) {
          void openMediaWithAndroidSystem(media, {queueId: ctx.chat.bubbles.lazyLoadQueue.queueId});
        }
      },
      verify: () => isAndroidNativeFilesSupported() &&
        !ctx.noForwards &&
        Boolean(ctx.message && backend.model.message.media(ctx.message, true))
    },
    {
      icon: 'forward',
      regularText: 'Share...',
      onClick: () => {
        const selectedText = ctx.isTextSelected ? (window.getSelection?.()?.toString?.() || '') : '';
        const linkUrl = ctx.isAnchorTarget ? ctx.target?.href : undefined;
        void shareMessageWithAndroidSystem({
          message: ctx.message,
          selectedText,
          linkUrl,
          queueId: ctx.chat.bubbles.lazyLoadQueue.queueId
        });
      },
      verify: () => canAndroidSystemShare() && !ctx.noForwards && !!ctx.message
    },
    createShareToSubmenuTrigger(ctx),
    createUgramSubmenuTrigger(ctx),
    {
      icon: 'select',
      text: 'Message.Context.Select',
      onClick: ctx.onSelectClick,
      verify: () => !ctx.message.action && !ctx.isSelected && ctx.isSelectable,
      notDirect: () => true,
      withSelection: true
    },
    {
      icon: 'select',
      text: 'Message.Context.Selection.Clear',
      onClick: ctx.onClearSelectionClick,
      verify: () => ctx.isSelected,
      notDirect: () => true,
      withSelection: true
    },
    {
      icon: 'lock',
      text: 'BlockUser',
      onClick: () => blockReplyAuthor(ctx.message),
      verify: () => backend.supports('users.block') && backend.model.peer.specialKind(ctx.peerId) === SpecialPeerKind.REPLIES &&
        !!backend.model.message.forwardInfo(ctx.message)?.fromPeerId?.isUser()
    },
    {
      icon: 'flag',
      text: 'ReportChat',
      onClick: () => {
        const {selection} = ctx.chat;
        const selectedMids = selection.isSelecting && ctx.isSelected ? selection.selectedMids.get(ctx.messagePeerId) : undefined;
        showMessageReport(
          ctx.messagePeerId,
          selectedMids?.size ? [...selectedMids] : [ctx.mid],
          selectedMids?.size ? () => selection.cancelSelection() : undefined
        );
      },
      verify: async() => !backend.model.message.isOut(ctx.message) &&
        backend.model.message.isRegular(ctx.message) &&
        !backend.model.message.isOutgoing(ctx.message) &&
        (backend.model.message.isEphemeral(ctx.message) ? !ctx.chat.selection.isSelecting : backend.model.peer.isChannel(await backend.peers.get(ctx.messagePeerId))),
      notDirect: () => true,
      withSelection: true
    },
    {
      onClick: ctx.onViewsClick,
      verify: () => !ctx.peerId.isUser() &&
        !backend.model.message.isEphemeral(ctx.message) &&
        (!!backend.model.reaction.recentReactions(ctx.message.reactions).length || backend.supports('messages.readReceipts') && backend.messages.canViewReadParticipants(ctx.message)),
      notDirect: () => true,
      localName: 'views'
    },
    {
      icon: 'rotate_right',
      text: 'Resend',
      onClick: () => ctx.handleRepay(),
      verify: () => 'repayRequest' in ctx.message && !!ctx.message.repayRequest
    },
    {
      icon: 'delete',
      get className() {
        if(backend.model.message.autoDeletePeriod(ctx.message)) {
          return 'danger with-subtitle';
        }
        return 'danger';
      },
      get regularText() {
        const content = new ContextMenuDeleteOptionText();
        content.feedProps({
          dateTimestamp: backend.model.message.date(ctx.message),
          ttlPeriod: backend.model.message.autoDeletePeriod(ctx.message) || 0
        });
        return content;
      },
      onClick: ctx.onDeleteClick,
      verify: () => canDeleteMessage(ctx.message)
    },
    {
      regularText: i18n('Ephemeral.About'),
      className: 'ephemeral-context-about',
      separator: true,
      secondary: true,
      onClick: noop,
      verify: () => backend.model.message.isEphemeral(ctx.message)
    },
    {
      icon: 'delete',
      className: 'danger',
      text: 'Message.Context.Selection.Delete',
      onClick: ctx.onDeleteClick,
      verify: () => !!ctx.chat.selection.selectionDeleteBtn &&
        ctx.isSelected &&
        !ctx.chat.selection.selectionDeleteBtn.hasAttribute('disabled'),
      notDirect: () => true,
      withSelection: true
    },
    ...getSponsoredMessageButtons({
      message: ctx.sponsoredMessage,
      extraVerify: () => ctx.isSponsored,
      handleReportAd: () => {
        const {peerId} = ctx.message;
        const mid = backend.model.message.id(ctx.message);
        showAdReport(ctx.sponsoredMessage, () => {
          ctx.chat.bubbles.deleteMessagesByIds([makeFullMid(peerId, mid)], true);
        });
      },
      handleCopy: ctx.onCopyClick
    }),
    {
      text: 'Loading',
      onClick: () => {
        ctx.emojiInputsPromise.then((inputs) => {
          showStickersPopup(inputs, true, ctx.chat.input);
        });
      },
      verify: () => !!ctx.getUniqueCustomEmojisFromMessage().length,
      notDirect: () => true,
      localName: 'emojis'
    }
  ];
}
