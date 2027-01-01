
import rootScope from '../../lib/rootScope';
import PaidMessagesInterceptor, { PAYMENT_REJECTED } from '../chat/paidMessagesInterceptor';
import { showSharingPickerPopup } from '../popups/pickUser';
import backend from '@backend';
import {ChatRight, InputMediaKind} from '@backend/model';
export function handleShareStory(options) {
    showSharingPickerPopup({
        onSelect: async (chosen) => {
            var _a;
            const { peerId, monoforumThreadId } = chosen[0];
            const storyPeerId = options.peerId;
            const preparedPaymentResult = await PaidMessagesInterceptor.prepareStarsForPayment({ messageCount: 1, peerId });
            if (preparedPaymentResult === PAYMENT_REJECTED)
                throw new Error();
            const inputPeer = await backend.peers.resolvePeerRef(storyPeerId);
            backend.messages.sendOther({
                peerId,
                inputMedia: backend.model.input.media({
                  kind: InputMediaKind.STORY,
                  id: options.story.id,
                  peer: inputPeer
                }),
                confirmedPaymentResult: preparedPaymentResult,
                replyToMonoforumPeerId: monoforumThreadId
            });
            (_a = options.onSend) === null || _a === void 0 ? void 0 : _a.call(options, peerId);
        },
        chatRightsActions: [ChatRight.SEND_MEDIA],
        onCloseAfterTimeout: options.onClose
    });
}
