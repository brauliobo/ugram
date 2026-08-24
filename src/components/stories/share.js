var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '../../lib/rootScope';
import PaidMessagesInterceptor, { PAYMENT_REJECTED } from '../chat/paidMessagesInterceptor';
import { showSharingPickerPopup } from '../popups/pickUser';
export function handleShareStory(options) {
    showSharingPickerPopup({
        onSelect: (chosen) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const { peerId, monoforumThreadId } = chosen[0];
            const storyPeerId = options.peerId;
            const preparedPaymentResult = yield PaidMessagesInterceptor.prepareStarsForPayment({ messageCount: 1, peerId });
            if (preparedPaymentResult === PAYMENT_REJECTED)
                throw new Error();
            const inputPeer = yield rootScope.managers.appPeersManager.getInputPeerById(storyPeerId);
            rootScope.managers.appMessagesManager.sendOther({
                peerId,
                inputMedia: {
                    _: 'inputMediaStory',
                    id: options.story.id,
                    peer: inputPeer
                },
                confirmedPaymentResult: preparedPaymentResult,
                replyToMonoforumPeerId: monoforumThreadId
            });
            (_a = options.onSend) === null || _a === void 0 ? void 0 : _a.call(options, peerId);
        }),
        chatRightsActions: ['send_media'],
        onCloseAfterTimeout: options.onClose
    });
}
