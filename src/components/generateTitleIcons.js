import { attachClickEvent } from '@helpers/dom/clickEvent';
import { i18n } from '@lib/langPack';
import generateFakeIcon from '@components/generateFakeIcon';
import generatePremiumIcon from '@components/generatePremiumIcon';
import generateVerifiedIcon from '@components/generateVerifiedIcon';
import PopupPremium from '@components/popups/premium';
import PopupStarGiftInfo from '@components/popups/starGiftInfo';
import { openEmojiStatusPicker } from '@components/sidebarLeft/emojiStatusPicker';
import { wrapAdaptiveCustomEmoji } from '@components/wrappers/customEmojiSimple';
import wrapEmojiStatus from '@components/wrappers/emojiStatus';
import backend from '@backend';
import {EmojiStatusKind} from '@backend/model';
export default async function generateTitleIcons({ peerId, noVerifiedIcon, noBotVerifiedIcon, noFakeIcon, noPremiumIcon, noDirectMessagesBadge, peer, wrapOptions, clickableEmojiStatus = false }) {

        var _b;
        peer !== null && peer !== void 0 ? peer : (peer = backend.peers.peek(peerId));
        const elements = [];
        if (!peer) {
            return { elements };
        }
        if ((backend.model.peer.isFake(peer) || backend.model.peer.isScam(peer)) && !noFakeIcon) {
            elements.push(generateFakeIcon(backend.model.peer.isScam(peer)));
        }
        if(backend.supports('session.premium') && !noPremiumIcon && (wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.middleware)) {
            const emojiStatus = backend.model.peer.emojiStatus(peer);
            const isPremiumFeaturesHidden = await backend.session.peekPremiumFeaturesHidden();
            const emojiStatusId = backend.model.media.customEmojiId(emojiStatus);
            if (emojiStatusId && !isPremiumFeaturesHidden) {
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
                        if (peerId === backend.session.peekMyId()) {
                            openEmojiStatusPicker({
                                anchorElement: container
                            });
                        }
                        else if (backend.model.peer.emojiStatusKind(emojiStatus) === EmojiStatusKind.COLLECTIBLE) {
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
                                emojiStatusId
                            });
                        }
                    });
                    middleware.onDestroy(detach);
                }
                if (!middleware())
                    return { elements };
                elements.push(container);
            }
            else if (backend.model.peer.isPremium(peer) && !isPremiumFeaturesHidden) {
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
        if (backend.model.peer.isVerified(peer) && !noVerifiedIcon) {
            elements.push(generateVerifiedIcon());
        }
        if (backend.model.peer.isMonoforum(peer) && !noDirectMessagesBadge) {
            const span = document.createElement('span');
            span.append(i18n('ChannelDirectMessages.Badge'));
            span.classList.add('peer-title-direct-badge');
            elements.push(span);
        }
        let botVerification;
        const botVerificationIcon = backend.model.peer.verificationIconId(peer);
        if (botVerificationIcon && !noBotVerifiedIcon) {
            const { container } = wrapAdaptiveCustomEmoji({
                docId: botVerificationIcon,
                size: 24,
                wrapOptions
            });
            botVerification = container;
            container.classList.add('peer-title-bot-verification');
        }
        return { elements, botVerification };

}
