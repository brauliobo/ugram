var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '.';
import rootScope from '@lib/rootScope';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import PopupPeer from '@components/popups/peer';
export default class PopupDeleteDialog {
    constructor(peerId, 
    // actionType: 'leave' | 'delete',
    peerType, onSelect, threadId, monoforumParentPeerId) {
        this.peerId = peerId;
        this.peerType = peerType;
        this.onSelect = onSelect;
        this.threadId = threadId;
        this.monoforumParentPeerId = monoforumParentPeerId;
        this.construct();
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            let { peerId, peerType, onSelect, threadId, monoforumParentPeerId } = this;
            const isSavedDialog = yield rootScope.managers.appPeersManager.isSavedDialog(peerId, threadId);
            // if(isSavedDialog) {
            //   peerId = threadId;
            // }
            const peerTitleElement = yield wrapPeerTitle({
                peerId: isSavedDialog ? threadId : peerId,
                threadId: isSavedDialog ? undefined : threadId,
                meAsNotes: isSavedDialog
            });
            const managers = PopupElement.MANAGERS;
            if (peerType === undefined) {
                peerType = yield managers.appPeersManager.getDialogType(monoforumParentPeerId || peerId, monoforumParentPeerId ? peerId : threadId);
            }
            /* const callbackFlush = (checked: PopupPeerButtonCallbackCheckboxes) => {
              const promise = appMessagesManager.flushHistory(peerId, checkboxes ? !checked[checkboxes[0].text] : undefined);
              onSelect && onSelect(promise);
            }; */
            const callbackLeave = (e, checked, flush = checkboxes && !!checked.size) => {
                let promise = managers.appChatsManager.leave(peerId.toChatId());
                if (flush) {
                    promise = promise.then(() => {
                        return managers.appMessagesManager.flushHistory({ peerId });
                    });
                }
                onSelect === null || onSelect === void 0 ? void 0 : onSelect(promise);
            };
            const callbackDelete = (e, checked) => {
                let promise;
                if (monoforumParentPeerId) {
                    promise = managers.appMessagesManager.flushHistory({ peerId: monoforumParentPeerId, justClear: false, revoke: true, monoforumThreadId: peerId });
                }
                else if (isSavedDialog) {
                    promise = managers.appMessagesManager.flushHistory({ peerId, justClear: false, revoke: true, threadOrSavedId: threadId });
                }
                else if (threadId) {
                    promise = managers.appMessagesManager.flushHistory({ peerId, justClear: false, revoke: true, threadOrSavedId: threadId });
                }
                else if (peerId.isUser()) {
                    promise = managers.appMessagesManager.flushHistory({ peerId, justClear: false, revoke: checkboxes ? !!checked.size : undefined });
                }
                else {
                    if (checked.size) {
                        promise = managers.appChatsManager.delete(peerId.toChatId());
                    }
                    else {
                        return callbackLeave(e, checked);
                    }
                }
                onSelect === null || onSelect === void 0 ? void 0 : onSelect(promise);
            };
            let title, titleArgs, description, descriptionArgs, buttons, checkboxes;
            switch (peerType) {
                case 'channel': {
                    if ( /* actionType === 'delete' &&  */yield managers.appChatsManager.hasRights(peerId.toChatId(), 'delete_chat')) {
                        title = 'ChannelDeleteMenu';
                        description = 'AreYouSureDeleteAndExitChannel';
                        buttons = [{
                                langKey: 'ChannelDeleteMenu',
                                isDanger: true,
                                callback: callbackDelete
                            }];
                        checkboxes = [{
                                text: 'DeleteChannelForAll'
                            }];
                    }
                    else {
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
                /* case 'megagroup': {
                  title = 'Leave Group?';
                  description = `Are you sure you want to leave this group?`;
                  buttons = [{
                    text: 'LEAVE ' + peerTitleElement,
                    isDanger: true,
                    callback: callbackLeave
                  }];
          
                  break;
                } */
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
                            textArgs: [
                                yield wrapPeerTitle({ peerId })
                            ]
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
                    if (threadId) {
                        title = 'DeleteTopics';
                        titleArgs = [1];
                        description = 'DeleteSelectedTopic';
                        descriptionArgs = [peerTitleElement];
                        buttons = [{
                                langKey: 'Delete',
                                isDanger: true,
                                callback: callbackDelete
                            }];
                    }
                    else if ( /* actionType === 'delete' &&  */yield managers.appChatsManager.hasRights(peerId.toChatId(), 'delete_chat')) {
                        title = 'DeleteMegaMenu';
                        description = 'AreYouSureDeleteAndExit';
                        buttons = [{
                                langKey: 'DeleteMegaMenu',
                                isDanger: true,
                                callback: callbackDelete
                            }];
                        checkboxes = [{
                                text: 'DeleteChat.DeleteGroupForAll'
                            }];
                    }
                    else {
                        title = 'LeaveMegaMenu';
                        description = 'AreYouSureDeleteAndExitName';
                        descriptionArgs = [peerTitleElement];
                        buttons = [{
                                langKey: 'DeleteChatUser',
                                isDanger: true,
                                callback: (e, checkboxes) => callbackLeave(e, checkboxes, true)
                            }];
                    }
                    break;
                }
            }
            PopupElement.createPopup(PopupPeer, 'popup-delete-chat', {
                peerId,
                threadId,
                titleLangKey: title,
                titleLangArgs: titleArgs,
                descriptionLangKey: description,
                descriptionLangArgs: descriptionArgs,
                buttons,
                checkboxes
            }).show();
        });
    }
}
