import PeerTitle from '@components/peerTitle';
import {i18n} from '@lib/langPack';
import cancelEvent from '@helpers/dom/cancelEvent';
import {toastNew} from '@components/toast';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import IS_CALL_SUPPORTED from '@environment/callSupport';
import PopupMute from '@components/popups/mute';
import groupCallsController from '@lib/calls/groupCallsController';
import PopupElement from '@components/popups';
import confirmationPopup from '@components/confirmationPopup';
import {ChatType} from '@components/chat/chatType';
import assumeType from '@helpers/assumeType';
import {openRemoveFeePopup} from '@components/chat/removeFee.js';
import pause from '@helpers/schedulers/pause';
import appImManager from '@lib/appImManager';
import namedPromises from '@helpers/namedPromises';
import {wrapAsyncClickHandler} from '@helpers/wrapAsyncClickHandler';
import ButtonMenu from '@components/buttonMenu';
import Icon from '@components/icon';
import {getDefaultOptions} from '@components/sidebarLeft/tabs/autoDeleteMessages/options';
import {createAutoDeleteIcon} from '@components/autoDeleteIcon';
import {createChatHistorySubmenu} from '@components/chat/history/chatHistoryActions';
import {handleChannelsTooMuch} from '@components/popups/channelsTooMuch';
import handleCommunityChatJoinError from '@components/communities/handleCommunityChatJoinError';
import backend from '@backend';
import {ChatRight} from '@backend/model';
import {ChatInviteKind} from '@backend/model';

function isCurrentGroupCallChat(chatId) {
  return groupCallsController.groupCall?.chatId === chatId;
}

export const topbarActionMethods = {
  verifyButtons(e) {
    const isMenuOpen = !!e || !!(this.btnMore && this.btnMore.classList.contains('menu-open'));
    e && cancelEvent(e);
    const buttons = this.buttonsToVerify.concat(isMenuOpen ? this.menuButtons : []);
    void this.buttonVerificationGuard.verify(buttons);
  },

  async verifyRtmpButton() {
    if(!this.chat.isBroadcast || this.chat.type !== ChatType.Chat) {
      return false;
    }
    const chatId = this.peerId.toChatId();
    if(isCurrentGroupCallChat(chatId)) {
      return false;
    }
    const chat = this.chat.peer;
    if(!chat || backend.model.peer.hasCallActive(chat)) {
      return false;
    }
    return backend.model.peer.hasRights(chat, ChatRight.MANAGE_CALL);
  },

  async verifyVideoChatButton(type) {
    if(!IS_GROUP_CALL_SUPPORTED ||
      this.peerId.isUser() ||
      this.chat.type !== ChatType.Chat ||
      this.chat.threadId) {
      return false;
    }
    const chatId = this.peerId.toChatId();
    if(isCurrentGroupCallChat(chatId)) {
      return false;
    }
    if(type) {
      if((type === 'group' && !this.chat.isAnyGroup) ||
        (type === 'broadcast' && !this.chat.isBroadcast)) {
        return false;
      }
    }
    const chat = this.chat.peer;
    const isCallActive = backend.model.peer.hasCallActive(chat);
    const canManageCall = backend.model.peer.hasRights(chat, ChatRight.MANAGE_CALL);
    if(type === 'nonadmin' && canManageCall && this.chat.isBroadcast) {
      return false; // * hide live stream top button
    }
    const needActiveCall = !canManageCall;
    if(!isCallActive) {
      return !needActiveCall;
    }
    const fullChat = await backend.profile.getFull({peerId: chatId.toPeerId(true)});
    if(!('call' in fullChat) || !fullChat.call) {
      return false;
    }
    const groupCall = await backend.calls.getGroupCallFull(fullChat.call.id);
    if(!backend.model.call.isGroupCall(groupCall)) {
      return false;
    }
    return !backend.model.call.isRtmpStream(groupCall);
  },

  async verifyCallButton(type) {
    if(!IS_CALL_SUPPORTED || !this.peerId.isUser() || this.chat.type !== ChatType.Chat) {
      return false;
    }
    const userFull = backend.profile.peekFull(this.peerId);
    return !!userFull && (type === 'voice' ? backend.model.peer.hasPhoneCallsAvailable(userFull) : backend.model.peer.hasVideoCallsAvailable(userFull));
  },

  verifyIfCanReportChat() {
    if(this.chat.type !== ChatType.Chat ||
      this.chat.threadId ||
      this.chat.isMonoforum) {
      return false;
    }
    const peer = this.chat.peer;
    if(backend.model.peer.isUser(peer)) {
      return backend.model.peer.canReportBot(this.peerId, peer);
    }
    return !!peer &&
      (backend.model.peer.isChat(peer) || backend.model.peer.isChannel(peer)) &&
      !backend.model.peer.isForbidden(peer) &&
      !backend.model.peer.isCreator(peer);
  },

  async verifyIfCanClearHistory() {
    if(
      this.chat.type !== ChatType.Chat ||
      this.chat.threadId ||
      this.chat.monoforumThreadId ||
      this.chat.isMonoforum
    ) {
      return false;
    }
    return backend.model.peer.canClearHistory(this.chat.peer) &&
      !!(await backend.dialogs.get({peerId: this.peerId}));
  },

  async verifyIfCanDeleteChat() {
    if(this.peerId.isAnyChat() && !backend.supports('chats.groups')) return false;
    if(this.chat.isMonoforum) {
      const chat = this.chat.peer;
      return backend.model.peer.isChannel(chat) && !backend.model.peer.isForbidden(chat) && !backend.model.peer.isCreator(chat) && !backend.model.peer.isLeft(chat);
    }
    if(this.chat.type === ChatType.Saved) {
      return true;
    }
    return (this.chat.type === ChatType.Chat &&
      !!(await backend.dialogs.get({peerId: this.peerId})));
  },

  async verifyToggleFee(requirePayment) {
    if(!this.chat.monoforumThreadId) {
      return;
    }
    const {chat, dialog} = await namedPromises({
      chat: this.chat.peer,
      dialog: backend.monoforums.getDialogByParent(this.peerId, this.chat.monoforumThreadId)
    });
    if(!backend.model.peer.isChannel(chat) || backend.model.peer.isForbidden(chat) || !backend.model.peer.paidMessagesStars(chat)) {
      return false;
    }
    const isExempt = backend.model.dialog.hasNoPaidMessagesException(dialog);
    return requirePayment ? isExempt : !isExempt;
  },

  async onToggleFeeClick(requirePayment) {
    const peerId = this.chat.monoforumThreadId;
    const parentPeerId = this.chat.peerId;
    if(!peerId || !parentPeerId) {
      return;
    }
    try {
      await openRemoveFeePopup({peerId, parentPeerId, requirePayment});
    } catch(err) {
      void err;
    }
  },

  onJoinGroupCallClick() {
    this.chat.appImManager.joinGroupCall(this.peerId);
  },

  async onJoinClick(button) {
    const middleware = this.chat.bubbles.getMiddleware();
    button.setAttribute('disabled', 'true');
    const chatId = this.peerId.toChatId();
    const isChannel = await backend.chats.isChannel(chatId);
    const promise = handleChannelsTooMuch(() => {
      return isChannel ?
        backend.channels.join(chatId.toPeerId(true)) :
        backend.chats.addMembers({peerId: this.peerId, memberIds: [backend.session.peekMyId()]});
    });
    promise.then((result) => {
      if(backend.model.chatInvite.kind(result) === ChatInviteKind.WEB_VIEW) {
        void this.chat.appImManager.openJoinChatWebView(result);
      }
    }).catch((err) => {
      assumeType(err);
      const chat = this.chat.peer;
      const isBroadcast = backend.model.peer.isChannel(chat) && !backend.model.peer.isForbidden(chat) && backend.model.peer.isBroadcast(chat);
      if(handleCommunityChatJoinError({
        error: err,
        isBroadcast,
        communityId: backend.model.peer.isChannel(chat) && !backend.model.peer.isForbidden(chat) ?
          backend.model.peer.linkedCommunityId(chat) :
          undefined
      })) {
        return;
      }
      throw err;
    }).finally(() => {
      if(!middleware()) {
        return;
      }
      button.removeAttribute('disabled');
    });
  },

  async onDirectMessagesClick() {
    if(!this.canClickOnDirectMessagesBtn || !this.peerId.isAnyChat()) {
      return;
    }
    this.canClickOnDirectMessagesBtn = false;
    pause(200).then(() => this.canClickOnDirectMessagesBtn = true);
    const chat = this.chat.peer;
    if(!backend.model.peer.isChannel(chat) || backend.model.peer.isForbidden(chat)) {
      return;
    }
    appImManager.setInnerPeer({
      peerId: backend.model.peer.linkedMonoforumPeerId(chat)
    });
  },

  onMuteClick() {
    PopupElement.createPopup(PopupMute, this.peerId);
  },

  onUnmuteClick() {
    backend.dialogs.setMute({peerId: this.peerId, muted: false, threadId: this.chat.threadId});
  },

  async blockUser(showReport, showDelete, onConfirmed) {
    const peerId = this.peerId;
    const checkboxes = [
      showReport && {
        text: 'DeleteReportSpam',
        checked: true
      },
      showDelete && {
        text: 'DeleteThisChat',
        checked: true
      }
    ];
    const checked = await confirmationPopup({
      peerId,
      titleLangKey: 'BlockUser',
      descriptionLangKey: 'AreYouSureBlockContact2',
      descriptionLangArgs: [new PeerTitle({peerId}).element],
      button: {
        langKey: 'BlockUser',
        isDanger: true
      },
      checkboxes: checkboxes.filter(Boolean)
    });
    const [reportSpam, deleteChat] = Array.isArray(checked) ? checked : [];
    const promise = Promise.all([
      reportSpam && backend.messages.reportSpam(peerId),
      deleteChat && backend.messages.flushHistory({peerId, justClear: false, revoke: true}),
      backend.users.setBlocked({peerId, blocked: true})
    ]);
    onConfirmed?.(promise);
    await promise;
    toastNew({langPackKey: 'UserBlocked'});
  },

  async createAutoDeleteSubmenu() {
    const options = getDefaultOptions({
      offLabel: () => i18n('Never')
    });
    const menu = await ButtonMenu({
      buttons: [
        ...options.map((option) => ({
          iconElement: option.value === 0 ? Icon('auto_delete_circle_off') : createAutoDeleteIcon(option.value),
          regularText: option.label(),
          onClick: () => {
            backend.privacy.setPeerAutoDeletePeriod(this.peerId, option.value);
          }
        })),
        {
          icon: 'tools',
          text: 'Other',
          onClick: () => this.chat.openAutoDeleteMessagesCustomTimePopup()
        }
      ]
    });
    return menu;
  },

  async createHistorySubmenu(context) {
    return createChatHistorySubmenu({
      peerId: this.peerId,
      threadId: this.chat.threadId,
      chat: this.chat
    }, context);
  }
};

export function initTopbarBoundHandlers(topbar) {
  topbar.verifyButtons = topbar.verifyButtons.bind(topbar);
  topbar.verifyRtmpButton = topbar.verifyRtmpButton.bind(topbar);
  topbar.verifyVideoChatButton = topbar.verifyVideoChatButton.bind(topbar);
  topbar.verifyCallButton = topbar.verifyCallButton.bind(topbar);
  topbar.verifyIfCanReportChat = topbar.verifyIfCanReportChat.bind(topbar);
  topbar.verifyIfCanClearHistory = topbar.verifyIfCanClearHistory.bind(topbar);
  topbar.verifyIfCanDeleteChat = topbar.verifyIfCanDeleteChat.bind(topbar);
  topbar.verifyToggleFee = topbar.verifyToggleFee.bind(topbar);
  topbar.onToggleFeeClick = topbar.onToggleFeeClick.bind(topbar);
  topbar.onJoinGroupCallClick = topbar.onJoinGroupCallClick.bind(topbar);
  topbar.onJoinClick = topbar.onJoinClick.bind(topbar);
  topbar.onDirectMessagesClick = topbar.onDirectMessagesClick.bind(topbar);
  topbar.onMuteClick = topbar.onMuteClick.bind(topbar);
  topbar.onUnmuteClick = topbar.onUnmuteClick.bind(topbar);
  topbar.onFilterActionsClick = wrapAsyncClickHandler(async() => {
    const {default: LogFiltersPopup} = await import('@components/chat/logFiltersPopup');
    new LogFiltersPopup({
      channelId: topbar.peerId.toChatId(),
      isBroadcast: topbar.chat.isBroadcast,
      committedFilters: topbar.chat.bubbles.committedLogsFilters,
      onFinish: ({committedFilters}) => {
        topbar.chat.bubbles.setLogFilters(committedFilters);
      }
    }).show();
  });
}
