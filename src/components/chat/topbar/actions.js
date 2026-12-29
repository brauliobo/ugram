import rootScope from '@lib/rootScope';
import PeerTitle from '@components/peerTitle';
import {i18n} from '@lib/langPack';
import cancelEvent from '@helpers/dom/cancelEvent';
import {toastNew} from '@components/toast';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import IS_CALL_SUPPORTED from '@environment/callSupport';
import PopupMute from '@components/popups/mute';
import hasRights from '@appManagers/utils/chats/hasRights';
import groupCallsController from '@lib/calls/groupCallsController';
import PopupElement from '@components/popups';
import confirmationPopup from '@components/confirmationPopup';
import canClearHistory from '@appManagers/utils/chats/canClearHistory';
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
import canReportBot from '@appManagers/utils/bots/canReportBot';
import {createChatHistorySubmenu} from '@components/chat/history/chatHistoryActions';
import {handleChannelsTooMuch} from '@components/popups/channelsTooMuch';
import handleCommunityChatJoinError from '@components/communities/handleCommunityChatJoinError';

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
    if(!chat || chat.pFlags?.call_active) {
      return false;
    }
    return hasRights(chat, 'manage_call');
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
    const isCallActive = !!chat?.pFlags?.call_active;
    const canManageCall = hasRights(chat, 'manage_call');
    if(type === 'nonadmin' && canManageCall && this.chat.isBroadcast) {
      return false; // * hide live stream top button
    }
    const needActiveCall = !canManageCall;
    if(!isCallActive) {
      return !needActiveCall;
    }
    const fullChat = await this.managers.appProfileManager.getChatFull(chatId);
    if(!('call' in fullChat) || !fullChat.call) {
      return false;
    }
    const groupCall = await this.managers.appGroupCallsManager.getGroupCallFull(fullChat.call.id);
    if(groupCall?._ !== 'groupCall') {
      return false;
    }
    return !groupCall.pFlags.rtmp_stream;
  },

  async verifyCallButton(type) {
    if(!IS_CALL_SUPPORTED || !this.peerId.isUser() || this.chat.type !== ChatType.Chat) {
      return false;
    }
    const userId = this.peerId.toUserId();
    const userFull = await this.managers.appProfileManager.getCachedFullUser(userId);
    return !!userFull && !!(type === 'voice' ? userFull.pFlags.phone_calls_available : userFull.pFlags.video_calls_available);
  },

  verifyIfCanReportChat() {
    if(this.chat.type !== ChatType.Chat ||
      this.chat.threadId ||
      this.chat.isMonoforum) {
      return false;
    }
    const peer = this.chat.peer;
    if(peer?._ === 'user') {
      return canReportBot(this.peerId, peer);
    }
    return !!peer && (peer._ === 'chat' || peer._ === 'channel') && !peer.pFlags.creator;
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
    return canClearHistory(this.chat.peer) &&
      !!(await this.managers.appMessagesManager.getDialogOnly(this.peerId));
  },

  async verifyIfCanDeleteChat() {
    if(this.chat.isMonoforum) {
      const chat = this.chat.peer;
      return chat?._ === 'channel' && !chat.pFlags?.creator && !chat.pFlags?.left;
    }
    if(this.chat.type === ChatType.Saved) {
      return true;
    }
    return (this.chat.type === ChatType.Chat &&
      !!(await this.managers.appMessagesManager.getDialogOnly(this.peerId)));
  },

  async verifyToggleFee(requirePayment) {
    if(!this.chat.monoforumThreadId) {
      return;
    }
    const {chat, dialog} = await namedPromises({
      chat: this.chat.peer,
      dialog: this.managers.monoforumDialogsStorage.getDialogByParent(this.peerId, this.chat.monoforumThreadId)
    });
    if(chat?._ !== 'channel' || !chat?.send_paid_messages_stars) {
      return false;
    }
    const isExempt = !!dialog?.pFlags?.nopaid_messages_exception;
    return requirePayment ? isExempt : !isExempt;
  },

  async onToggleFeeClick(requirePayment) {
    const peerId = this.chat.monoforumThreadId;
    const parentPeerId = this.chat.peerId;
    if(!peerId || !parentPeerId) {
      return;
    }
    try {
      await openRemoveFeePopup({peerId, parentPeerId, requirePayment, managers: this.managers});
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
    const isChannel = await this.managers.appChatsManager.isChannel(chatId);
    const promise = handleChannelsTooMuch(() => {
      return isChannel ?
        this.managers.appChatsManager.joinChannel(chatId) :
        this.managers.appChatsManager.addChatUser(chatId, rootScope.myId);
    });
    promise.then((result) => {
      if(result?._ === 'chatInviteJoinWebView') {
        void this.chat.appImManager.openJoinChatWebView(result);
      }
    }).catch((err) => {
      assumeType(err);
      const chat = this.chat.peer;
      const isBroadcast = chat?._ === 'channel' && !!chat.pFlags.broadcast;
      if(handleCommunityChatJoinError({
        error: err,
        isBroadcast,
        communityId: chat?._ === 'channel' && chat.linked_community_id ?
          chat.linked_community_id.toChatId() :
          undefined,
        managers: this.managers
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
    if(chat._ !== 'channel') {
      return;
    }
    appImManager.setInnerPeer({
      peerId: chat.linked_monoforum_id.toPeerId(true)
    });
  },

  onMuteClick() {
    PopupElement.createPopup(PopupMute, this.peerId);
  },

  onUnmuteClick() {
    this.managers.appMessagesManager.togglePeerMute({peerId: this.peerId, threadId: this.chat.threadId});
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
      reportSpam && this.managers.appMessagesManager.reportSpam(peerId),
      deleteChat && this.managers.appMessagesManager.flushHistory({peerId, justClear: false, revoke: true}),
      this.managers.appUsersManager.toggleBlock(peerId, true)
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
            this.managers.appPrivacyManager.setAutoDeletePeriodFor(this.peerId, option.value);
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
      chat: this.chat,
      managers: this.managers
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
