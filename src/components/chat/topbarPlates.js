/**
 * Single place where every topbar floating plate (except the per-peer
 * `pinnedMessage` plate) is constructed, mounted, and torn down. Topbar
 * holds one `plates` field, lists/peers/destroy go through here.
 *
 * The pinned-message plate is excluded because it is recreated per peer
 * (its prepare/reveal lifecycle is driven from `topbar.setupPinnedMessageForPeer`).
 */
import backend from '@backend';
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
    const requests = backend.supports('chats.invites') ? createChatRequestsPlate(topbar, chat) : undefined;
    const automation = backend.supports('business') ? createChatAutomationPlate(topbar, chat) : undefined;
    const actions = backend.supports('profile.edit') ? createChatActionsPlate(topbar, chat, automation) : undefined;
    const live = backend.supports('calls.livestream') && IS_LIVE_STREAM_SUPPORTED ? createChatLivePlate(topbar, chat) : undefined;
    const groupCall = backend.supports('calls.group') && IS_GROUP_CALL_SUPPORTED ? createChatGroupCallPlate(topbar, chat) : undefined;
    const translation = backend.supports('translations') ? createChatTranslationPlate(topbar, chat) : undefined;
    const removeFee = backend.supports('payments.stars') ? createChatRemoveFeePlate(topbar, chat) : undefined;
    const sponsored = backend.supports('ads') ? createChatSponsoredPlate(topbar, chat) : undefined;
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
