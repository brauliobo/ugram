/**
 * Single place where every topbar floating plate (except the per-peer
 * `pinnedMessage` plate) is constructed, mounted, and torn down. Topbar
 * holds one `plates` field, lists/peers/destroy go through here.
 *
 * The pinned-message plate is excluded because it is recreated per peer
 * (its prepare/reveal lifecycle is driven from `topbar.setupPinnedMessageForPeer`).
 */
import IS_LIVE_STREAM_SUPPORTED from '@environment/liveStreamSupport';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import createChatRequestsPlate from '@components/chat/requests.js';
import createChatActionsPlate from '@components/chat/actions.js';
import createChatRemoveFeePlate from '@components/chat/removeFee.js';
import createChatLivePlate from '@components/chat/topbarLive/container';
import createChatGroupCallPlate from '@components/chat/topbarGroupCall/container';
import createChatTranslationPlate from '@components/chat/translationVue';
import createChatSponsoredPlate from '@components/chat/topbarSponsored';
import createChatAutomationPlate from '@components/chat/chatAutomation';
export function createTopbarPlates(topbar, chat) {
    const requests = createChatRequestsPlate(topbar, chat);
    const automation = createChatAutomationPlate(topbar, chat);
    const actions = createChatActionsPlate(topbar, chat, automation);
    const live = IS_LIVE_STREAM_SUPPORTED ? createChatLivePlate(topbar, chat) : undefined;
    const groupCall = IS_GROUP_CALL_SUPPORTED ? createChatGroupCallPlate(topbar, chat) : undefined;
    const translation = createChatTranslationPlate(topbar, chat);
    const removeFee = createChatRemoveFeePlate(topbar, chat);
    const sponsored = createChatSponsoredPlate(topbar, chat);
    // Order matches the visual stack inside `floatingPlatesWrapper`.
    const all = [requests, actions, automation, live, groupCall, translation, removeFee, sponsored].filter(Boolean);
    return {
        requests,
        actions,
        automation,
        removeFee,
        live,
        groupCall,
        translation,
        sponsored,
        all,
        mount: (host) => host.append(...all.map((plate) => plate.container)),
        destroy: () => all.forEach((plate) => plate.destroy())
    };
}
