var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import { toastNew } from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import appImManager from '@lib/appImManager';
import PaidMessagesInterceptor, { PAYMENT_REJECTED } from '@components/chat/paidMessagesInterceptor';
import { showSharingPickerPopup } from '@components/popups/pickUser';
export default function shareUrlToPeers(options) {
    showSharingPickerPopup({
        multiSelect: options.multiSelect,
        onSelect: (chosen) => __awaiter(this, void 0, void 0, function* () {
            let sent = 0;
            for (const { peerId, threadId, monoforumThreadId } of chosen) {
                const preparedPayment = yield PaidMessagesInterceptor.prepareStarsForPayment({
                    messageCount: 1,
                    peerId
                });
                if (preparedPayment === PAYMENT_REJECTED)
                    continue;
                rootScope.managers.appMessagesManager.sendText({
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
                        langPackArguments: [yield wrapPeerTitle({ peerId: single.peerId })]
                    });
                }
            }
        })
    });
}
