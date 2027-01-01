
import PopupElement, { addCancelButton } from '.';
import PopupPeer from '@components/popups/peer';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import backend from '@backend';
export default class PopupPinMessage {
    constructor(peerId, mid, unpin, onConfirm) {
        this.peerId = peerId;
        this.mid = mid;
        this.unpin = unpin;
        this.onConfirm = onConfirm;
        this.construct();
    }
    async construct() {
        
            const { peerId, mid, unpin, onConfirm } = this;
            let title, description, descriptionArgs;
            const buttons = [], checkboxes = [];
            const canUnpin = backend.model.peer.canPinMessage(await backend.peers.get(peerId));
            const callback = (e, checked, oneSide, silent) => {
                setTimeout(() => {
                    let promise;
                    if (unpin && !mid) {
                        if (canUnpin) {
                            promise = backend.messages.unpinAll(peerId);
                        }
                        else {
                            promise = backend.messages.hidePinnedBar(peerId);
                        }
                    }
                    else {
                        promise = backend.messages.setPinned({peerId, messageId: mid, pinned: !unpin, silent, oneSide});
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
                        descriptionArgs = ['' + ((await backend.messages.getPinnedCount(peerId)) || 1)];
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
                    if (backend.model.peer.isBroadcastChannel(await backend.peers.get(peerId))) {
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
                    if (peerId === backend.session.peekMyId()) {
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
                            textArgs: [await wrapPeerTitle({ peerId })],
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
        
    }
}
