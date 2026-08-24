var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement, { addCancelButton } from '.';
import PopupPeer from '@components/popups/peer';
import rootScope from '@lib/rootScope';
import wrapPeerTitle from '@components/wrappers/peerTitle';
export default class PopupPinMessage {
    constructor(peerId, mid, unpin, onConfirm) {
        this.peerId = peerId;
        this.mid = mid;
        this.unpin = unpin;
        this.onConfirm = onConfirm;
        this.construct();
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            const { peerId, mid, unpin, onConfirm } = this;
            let title, description, descriptionArgs;
            const buttons = [], checkboxes = [];
            const managers = PopupElement.MANAGERS;
            const canUnpin = yield managers.appPeersManager.canPinMessage(peerId);
            const callback = (e, checked, oneSide, silent) => {
                setTimeout(() => {
                    let promise;
                    if (unpin && !mid) {
                        if (canUnpin) {
                            promise = managers.appMessagesManager.unpinAllMessages(peerId);
                        }
                        else {
                            promise = managers.appMessagesManager.hidePinnedMessages(peerId);
                        }
                    }
                    else {
                        promise = managers.appMessagesManager.updatePinnedMessage(peerId, mid, unpin, silent, oneSide);
                    }
                    if (onConfirm) {
                        promise.then(onConfirm);
                    }
                }, 300);
            };
            if (unpin) {
                let buttonText = 'UnpinMessage';
                if (!mid) {
                    if (canUnpin) {
                        title = 'Popup.Unpin.AllTitle';
                        description = 'Chat.UnpinAllMessagesConfirmation';
                        descriptionArgs = ['' + ((yield managers.appMessagesManager.getPinnedMessagesCount(peerId)) || 1)];
                    }
                    else {
                        title = 'Popup.Unpin.HideTitle';
                        description = 'Popup.Unpin.HideDescription';
                        buttonText = 'Popup.Unpin.Hide';
                    }
                }
                else {
                    title = 'UnpinMessageAlertTitle';
                    description = 'Chat.Confirm.Unpin';
                }
                buttons.push({
                    langKey: buttonText,
                    isDanger: true,
                    callback
                });
            }
            else {
                title = 'PinMessageAlertTitle';
                const pinButtonText = 'PinMessage';
                if (peerId.isAnyChat()) {
                    buttons.push({
                        langKey: pinButtonText,
                        callback: (e, checked) => callback(e, checked, false, !checked.size)
                    });
                    if (yield managers.appChatsManager.isBroadcast(peerId.toChatId())) {
                        description = 'PinMessageAlertChannel';
                    }
                    else {
                        description = 'PinMessageAlert';
                        checkboxes.push({
                            text: 'PinNotify',
                            checked: true
                        });
                    }
                }
                else {
                    description = 'PinMessageAlertChat';
                    if (peerId === rootScope.myId) {
                        buttons.push({
                            langKey: pinButtonText,
                            callback
                        });
                    }
                    else {
                        buttons.push({
                            langKey: pinButtonText,
                            callback: (e, checked) => callback(e, checked, !checked.size)
                        });
                        checkboxes.push({
                            text: 'PinAlsoFor',
                            textArgs: [yield wrapPeerTitle({ peerId })],
                            checked: true
                        });
                    }
                }
            }
            addCancelButton(buttons);
            const popup = PopupElement.createPopup(PopupPeer, 'popup-delete-chat', {
                peerId,
                titleLangKey: title,
                descriptionLangKey: description,
                descriptionLangArgs: descriptionArgs,
                buttons,
                checkboxes
            });
            popup.show();
        });
    }
}
