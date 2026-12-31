import PopupElement from '@components/popups';
import PopupMute from '@components/popups/mute';
import backend from '@backend';
/**
 * Muting a Community is ONE notify setting on the Community itself — not one per chat
 * inside it. Both entry points (the chat-list row and the Community panel menu) go
 * through here so the popup's positional arguments stay in a single place.
 */
export function showCommunityMutePopup(communityId) {
    PopupElement.createPopup(PopupMute, undefined, undefined, communityId);
}
export function unmuteCommunity(communityId, managers) {
    return backend.communities.muteCommunity(communityId, 0);
}
