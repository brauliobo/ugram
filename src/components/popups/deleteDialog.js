import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import {transferChatOwnershipAndLeave} from '@components/popups/chatOwnership';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import rootScope from '@lib/rootScope';
import './peer.scss';

export default class PopupDeleteDialog {
  constructor(
    peerId,
    // actionType: 'leave' | 'delete',
    peerType,
    onSelect,
    threadId,
    monoforumParentPeerId
  ) {
    this.peerId = peerId;
    this.peerType = peerType;
    this.onSelect = onSelect;
    this.threadId = threadId;
    this.monoforumParentPeerId = monoforumParentPeerId;
    void this.construct();
  }

  async construct() {
    const {peerId, onSelect, threadId, monoforumParentPeerId} = this;
    let {peerType} = this;
    const managers = rootScope.managers;
    const isSavedDialog = await managers.appPeersManager.isSavedDialog(peerId, threadId);
    const peerTitleElement = await wrapPeerTitle({
      peerId: isSavedDialog ? threadId : peerId,
      threadId: isSavedDialog ? undefined : threadId,
      meAsNotes: isSavedDialog
    });

    if(peerType === undefined) {
      peerType = await managers.appPeersManager.getDialogType(
        monoforumParentPeerId || peerId,
        monoforumParentPeerId ? peerId : threadId
      );
    }

    let title;
    let titleArgs;
    let description;
    let descriptionArgs;
    let buttons;
    let checkboxes;

    const callbackLeave = (event, checked, flush = checkboxes && !!checked.size) => {
      const promise = (async() => {
        const chatId = peerId.toChatId();
        const isCreator = await managers.appChatsManager.canTransferOwnership(chatId);
        if(isCreator) {
          await transferChatOwnershipAndLeave({chatId, managers});
        } else {
          await managers.appChatsManager.leave(chatId);
        }
        if(flush) await managers.appMessagesManager.flushHistory({peerId});
      })();
      onSelect?.(promise);
    };
    const callbackDelete = (event, checked) => {
      let promise;
      if(monoforumParentPeerId) {
        promise = managers.appMessagesManager.flushHistory({
          peerId: monoforumParentPeerId,
          justClear: false,
          revoke: true,
          monoforumThreadId: peerId
        });
      } else if(isSavedDialog || threadId) {
        promise = managers.appMessagesManager.flushHistory({
          peerId,
          justClear: false,
          revoke: true,
          threadOrSavedId: threadId
        });
      } else if(peerId.isUser()) {
        promise = managers.appMessagesManager.flushHistory({
          peerId,
          justClear: false,
          revoke: checkboxes ? !!checked.size : undefined
        });
      } else if(checked.size) {
        promise = managers.appChatsManager.delete(peerId.toChatId());
      } else {
        return callbackLeave(event, checked);
      }
      onSelect?.(promise);
    };

    switch(peerType) {
      case 'channel': {
        if(await managers.appChatsManager.hasRights(peerId.toChatId(), 'delete_chat')) {
          title = 'ChannelDeleteMenu';
          description = 'AreYouSureDeleteAndExitChannel';
          buttons = [{
            langKey: 'ChannelDeleteMenu',
            isDanger: true,
            callback: callbackDelete
          }];
          checkboxes = [{text: 'DeleteChannelForAll'}];
        } else {
          title = 'LeaveChannelMenu';
          description = 'ChannelLeaveAlertWithName';
          descriptionArgs = [peerTitleElement];
          buttons = [{
            langKey: 'LeaveChannel',
            isDanger: true,
            callback: callbackLeave
          }];
        }
        break;
      }
      case 'monoforum': {
        title = 'LeaveMonoforum';
        description = 'MonoforumLeaveAlertWithName';
        descriptionArgs = [peerTitleElement];
        buttons = [{
          langKey: 'LeaveMonoforum',
          isDanger: true,
          callback: callbackLeave
        }];
        break;
      }
      case 'monoforum_thread': {
        title = 'DeleteChatUser';
        description = 'AreYouSureDeleteThisChatWithUser';
        descriptionArgs = [peerTitleElement];
        buttons = [{
          langKey: 'DeleteChatUser',
          isDanger: true,
          callback: callbackDelete
        }];
        break;
      }
      case 'chat': {
        title = 'DeleteChatUser';
        description = 'AreYouSureDeleteThisChatWithUser';
        descriptionArgs = [peerTitleElement];
        buttons = [{
          langKey: 'DeleteChatUser',
          isDanger: true,
          callback: callbackDelete
        }];
        checkboxes = [{
          text: 'DeleteMessagesOptionAlso',
          textArgs: [await wrapPeerTitle({peerId})]
        }];
        break;
      }
      case 'saved': {
        title = 'DeleteChatUser';
        description = 'AreYouSureDeleteThisChatSavedMessages';
        buttons = [{
          langKey: 'DeleteChatUser',
          isDanger: true,
          callback: callbackDelete
        }];
        break;
      }
      case 'savedDialog': {
        title = 'DeleteChatUser';
        description = 'DeleteSavedDialogDescription';
        descriptionArgs = [peerTitleElement];
        buttons = [{
          langKey: 'DeleteChatUser',
          isDanger: true,
          callback: callbackDelete
        }];
        break;
      }
      case 'megagroup':
      case 'group':
      case 'botforum_thread': {
        if(threadId) {
          title = 'DeleteTopics';
          titleArgs = [1];
          description = 'DeleteSelectedTopic';
          descriptionArgs = [peerTitleElement];
          buttons = [{
            langKey: 'Delete',
            isDanger: true,
            callback: callbackDelete
          }];
        } else if(await managers.appChatsManager.hasRights(peerId.toChatId(), 'delete_chat')) {
          title = 'DeleteMegaMenu';
          description = 'AreYouSureDeleteAndExit';
          buttons = [{
            langKey: 'DeleteMegaMenu',
            isDanger: true,
            callback: callbackDelete
          }];
          checkboxes = [{text: 'DeleteChat.DeleteGroupForAll'}];
        } else {
          title = 'LeaveMegaMenu';
          description = 'AreYouSureDeleteAndExitName';
          descriptionArgs = [peerTitleElement];
          buttons = [{
            langKey: 'DeleteChatUser',
            isDanger: true,
            callback: (event, checked) => callbackLeave(event, checked, true)
          }];
        }
        break;
      }
    }

    this.popup = createVuePopup({
      buttons: withCancelButton(buttons),
      checkboxes,
      className: 'popup-peer popup-delete-chat',
      descriptionArgs,
      descriptionLangKey: description,
      meAsNotes: isSavedDialog,
      peerId,
      testId: 'delete-dialog-popup',
      threadId,
      titleArgs,
      titleLangKey: title
    });
    this.popup.show();
  }
}
