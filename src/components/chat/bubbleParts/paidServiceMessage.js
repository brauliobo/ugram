import backend from '@backend';
import assumeType from '@helpers/assumeType';
import { i18n } from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
export default function addPaidServiceMessage({ isAnyGroup, bubble, message, our, peerId, groupedMessages }) {
    assumeType(message);
    const paidStars = Number(backend.model.message.paidStars(message));
    const repayRequest = message.repayRequest;
    if (paidStars && !isAnyGroup)
        return (async () => {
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
                    i18n('PaidMessages.YouReceivedStarsFrom', [await wrapPeerTitle({ peerId: peerId, onlyFirstName: true }), i18n('Stars', [totalStars])]);
            i18nElement.classList.add('service-msg-i18n-element');
            paidServiceMessage.append(i18nElement);
            bubble.prepend(paidServiceMessage);
        })();
}
