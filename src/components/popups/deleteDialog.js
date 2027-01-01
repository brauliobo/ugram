import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import {transferChatOwnershipAndLeave} from '@components/popups/chatOwnership';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import rootScope from '@lib/rootScope';
import {getPeerDialogType} from '@helpers/peerDialogType';
import './peer.scss';
import backend from '@backend';
import {ChatRight} from '@backend/model';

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
    const isSavedDialog = peerId === backend.session.peekMyId() && !!threadId;
    const peerTitleElement = await wrapPeerTitle({
      peerId: isSavedDialog ? threadId : peerId,
      threadId: isSavedDialog ? undefined : threadId,
      meAsNotes: isSavedDialog
    });

    if(peerType === undefined) {
      const typePeerId = monoforumParentPeerId || peerId;
      peerType = getPeerDialogType(
        await backend.peers.get(typePeerId),
        typePeerId,
        monoforumParentPeerId ? peerId : threadId
      );
    }

    let title;
    let titleArgs;
    let description;
    let descriptionArgs;
    let buttons;
    let checkboxes;

    const callbackLeave = async(event, checked, flush = checkboxes && !!checked.size) => {
      const chatId = peerId.toChatId();
      const isCreator = backend.supports('chats.admin') && await backend.chats.canTransferOwnership(chatId.toPeerId(true));
      if(isCreator) {
        const transferred = await transferChatOwnershipAndLeave({chatId});
        if(transferred === false) return false;
      } else {
        await backend.chats.leave(chatId.toPeerId(true));
      }
      if(flush) await backend.messages.flushHistory({peerId});
      onSelect?.();
      return true;
    };
    const callbackDelete = async(event, checked) => {
      if(monoforumParentPeerId) {
        await backend.messages.flushHistory({
          peerId: monoforumParentPeerId,
          justClear: false,
          revoke: true,
          monoforumThreadId: peerId
        });
      } else if(isSavedDialog || threadId) {
        await backend.messages.flushHistory({
          peerId,
          justClear: false,
          revoke: true,
          threadOrSavedId: threadId
        });
      } else if(peerId.isUser()) {
        await backend.messages.flushHistory({
          peerId,
          justClear: false,
          revoke: checkboxes ? !!checked.size : undefined
        });
      } else if(checked.size) {
        await backend.chats.delete(peerId);
      } else {
        return callbackLeave(event, checked);
      }
      onSelect?.();
      return true;
    };

    switch(peerType) {
      case 'channel': {
        if(backend.supports('chats.admin') && backend.model.peer.hasRights(await backend.peers.get(peerId), ChatRight.DELETE_CHAT)) {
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
      case 'saved_dialog': {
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
        } else if(backend.supports('chats.admin') && backend.model.peer.hasRights(await backend.peers.get(peerId), ChatRight.DELETE_CHAT)) {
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
