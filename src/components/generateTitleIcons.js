import { attachClickEvent } from '@helpers/dom/clickEvent';
import { i18n } from '@lib/langPack';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import generateFakeIcon from '@components/generateFakeIcon';
import generatePremiumIcon from '@components/generatePremiumIcon';
import generateVerifiedIcon from '@components/generateVerifiedIcon';
import PopupPremium from '@components/popups/premium';
import PopupStarGiftInfo from '@components/popups/starGiftInfo';
import { openEmojiStatusPicker } from '@components/sidebarLeft/emojiStatusPicker';
import { wrapAdaptiveCustomEmoji } from '@components/wrappers/customEmojiSimple';
import wrapEmojiStatus from '@components/wrappers/emojiStatus';
import backend from '@backend';
export default async function generateTitleIcons({ peerId, noVerifiedIcon, noBotVerifiedIcon, noFakeIcon, noPremiumIcon, noDirectMessagesBadge, peer, wrapOptions, clickableEmojiStatus = false }) {

        var _b;
        peer !== null && peer !== void 0 ? peer : (peer = apiManagerProxy.getPeer(peerId));
        const elements = [];
        if (!peer) {
            return { elements };
        }
        if ((peer.pFlags.fake || peer.pFlags.scam) && !noFakeIcon) {
            elements.push(generateFakeIcon(peer.pFlags.scam));
        }
        if (!noPremiumIcon && (wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.middleware)) {
            const emojiStatus = peer.emoji_status;
            const isPremiumFeaturesHidden = await apiManagerProxy.isPremiumFeaturesHidden();
            if (emojiStatus && 'document_id' in emojiStatus && !isPremiumFeaturesHidden) {
                const { middleware } = wrapOptions;
                const container = await wrapEmojiStatus({
                    emojiStatus,
                    wrapOptions
                });
                if (clickableEmojiStatus) {
                    container.classList.add('clickable');
                    let busy = false;
                    const detach = attachClickEvent(container, async (e) => {
                        e.stopPropagation();
                        if (peerId === rootScope.myId) {
                            openEmojiStatusPicker({
                                managers: undefined,
                                anchorElement: container
                            });
                        }
                        else if (emojiStatus._ === 'emojiStatusCollectible') {
                            if (busy)
                                return;
                            busy = true;
                            const gift = await backend.payments.getGiftBySlug(emojiStatus.slug);
                            PopupStarGiftInfo.open(gift);
                            busy = false;
                        }
                        else {
                            PopupPremium.show({
                                peerId,
                                emojiStatusId: emojiStatus.document_id
                            });
                        }
                    });
                    middleware.onDestroy(detach);
                }
                if (!middleware())
                    return { elements };
                elements.push(container);
            }
            else if (peer.pFlags.premium && !isPremiumFeaturesHidden) {
                const premiumIcon = generatePremiumIcon();
                if (clickableEmojiStatus) {
                    premiumIcon.classList.add('clickable');
                    const detach = attachClickEvent(premiumIcon, (e) => {
                        e.stopPropagation();
                        PopupPremium.show({
                            peerId
                        });
                    });
                    wrapOptions.middleware.onDestroy(detach);
                }
                elements.push(premiumIcon);
            }
        }
        if (peer.pFlags.verified && !noVerifiedIcon) {
            elements.push(generateVerifiedIcon());
        }
        if ((peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && ((_b = peer.pFlags) === null || _b === void 0 ? void 0 : _b.monoforum) && !noDirectMessagesBadge) {
            const span = document.createElement('span');
            span.append(i18n('ChannelDirectMessages.Badge'));
            span.classList.add('peer-title-direct-badge');
            elements.push(span);
        }
        let botVerification;
        if (peer.bot_verification_icon && !noBotVerifiedIcon) {
            const { container } = wrapAdaptiveCustomEmoji({
                docId: peer.bot_verification_icon,
                size: 24,
                wrapOptions
            });
            botVerification = container;
            container.classList.add('peer-title-bot-verification');
        }
        return { elements, botVerification };

}
