var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import assumeType from '@helpers/assumeType';
import { i18n } from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
export default function addPaidServiceMessage({ isAnyGroup, bubble, message, our, peerId, groupedMessages }) {
    assumeType(message);
    const paidStars = Number(message.paid_message_stars);
    const repayRequest = message.repayRequest;
    if (paidStars && !isAnyGroup)
        return (() => __awaiter(this, void 0, void 0, function* () {
            bubble.classList.add('has-fake-service', 'is-forced-rounded');
            bubble.dataset.isPaid = '1';
            const paidServiceMessage = document.createElement('div');
            paidServiceMessage.classList.add('service-msg');
            const messageCount = (groupedMessages === null || groupedMessages === void 0 ? void 0 : groupedMessages.length) || 1;
            const totalStars = paidStars * messageCount;
            const i18nElement = repayRequest ?
                i18n('PaidMessages.FailedToPayForMessage', [messageCount, i18n('Stars', [totalStars])]) :
                our ?
                    i18n('PaidMessages.YouPaidToSendMessages', [messageCount, i18n('Stars', [totalStars])]) :
                    i18n('PaidMessages.YouReceivedStarsFrom', [yield wrapPeerTitle({ peerId: peerId, onlyFirstName: true }), i18n('Stars', [totalStars])]);
            i18nElement.classList.add('service-msg-i18n-element');
            paidServiceMessage.append(i18nElement);
            bubble.prepend(paidServiceMessage);
        }))();
}
