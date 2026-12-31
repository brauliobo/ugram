
import rootScope from '@lib/rootScope';
import { toastNew } from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import appImManager from '@lib/appImManager';
import PaidMessagesInterceptor, { PAYMENT_REJECTED } from '@components/chat/paidMessagesInterceptor';
import { showSharingPickerPopup } from '@components/popups/pickUser';
import backend from '@backend';
export default function shareUrlToPeers(options) {
    showSharingPickerPopup({
        multiSelect: options.multiSelect,
        onSelect: async (chosen) => {
            let sent = 0;
            for (const { peerId, threadId, monoforumThreadId } of chosen) {
                const preparedPayment = await PaidMessagesInterceptor.prepareStarsForPayment({
                    messageCount: 1,
                    peerId
                });
                if (preparedPayment === PAYMENT_REJECTED)
                    continue;
                backend.messages.sendText({
                    peerId,
                    threadId,
                    text: options.url,
                    replyToMonoforumPeerId: monoforumThreadId,
                    confirmedPaymentResult: preparedPayment
                });
                ++sent;
            }
            if (!sent)
                return;
            const isMulti = chosen.length > 1;
            const single = chosen[0];
            if (!isMulti && options.openAfter) {
                appImManager.setInnerPeer({ peerId: single.peerId });
                return;
            }
            if (isMulti) {
                const key = options.toastKeyForMany || options.toastKey;
                if (key) {
                    toastNew({ langPackKey: key, langPackArguments: [sent] });
                }
            }
            else if (options.toastKey || options.toastKeyForSelf) {
                const isSelf = single.peerId === rootScope.myId;
                const key = isSelf ? (options.toastKeyForSelf || options.toastKey) : options.toastKey;
                if (key) {
                    toastNew({
                        langPackKey: key,
                        langPackArguments: [await wrapPeerTitle({ peerId: single.peerId })]
                    });
                }
            }
        }
    });
}
