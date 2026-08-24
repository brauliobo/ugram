import { createMemo } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import createMemoOrReturn from '@helpers/solid/createMemoOrReturn';
import isCollapsedCommunity from '@appManagers/utils/communities/isCollapsedCommunity';
import { appState } from '@stores/appState';
import { usePeers } from '@stores/peers';
const [communityFull, setCommunityFull] = createStore({});
const [communityDialogs, setCommunityDialogs] = createStore({});
const [communityPeerLinkRequests, setCommunityPeerLinkRequests] = createStore({});
export function useCommunityDialogs() {
    return communityDialogs;
}
/**
 * Builds the projection key by looking up only the handful of known Community ids.
 *
 * It must never enumerate `peers`: that is a store proxy holding every peer the client
 * knows, so `Object.values(peers)` hits the `get` trap for every key, allocates a signal
 * per peer and per touched property, and subscribes the caller to ALL of them. On a large
 * account that measured ~1s of main thread, re-run on any peer update whatsoever — an
 * unrelated user coming online was enough.
 */
export function collectCollapsedCommunityDialogsKey(peers, dialogs, joinedCommunityIds) {
    const communityIds = new Set(joinedCommunityIds || []);
    for (const communityId of Object.keys(dialogs)) {
        communityIds.add(communityId.toChatId());
    }
    return [...communityIds]
        .filter((communityId) => isCollapsedCommunity(peers[communityId.toPeerId(true)]))
        .sort((a, b) => +a - +b)
        .map((communityId) => {
        var _a;
        const peerIds = ((_a = dialogs[communityId]) === null || _a === void 0 ? void 0 : _a.dialogs.map(({ peerId }) => peerId).sort((a, b) => a - b)) || [];
        return `${communityId}:${peerIds.join(',')}`;
    }).join(';');
}
export function useCollapsedCommunityDialogsKey() {
    const peers = usePeers();
    return createMemo(() => collectCollapsedCommunityDialogsKey(peers, communityDialogs, appState.joinedCommunityIds));
}
export function useCommunityFulls() {
    return communityFull;
}
export function useJoinedCommunities() {
    const peers = usePeers();
    return createMemo(() => {
        const communityIds = appState.joinedCommunityIds;
        if (!communityIds) {
            return null;
        }
        const result = communityIds
            .map((communityId) => peers[communityId.toPeerId(true)])
            .filter((community) => {
            return (community === null || community === void 0 ? void 0 : community._) === 'community' || (community === null || community === void 0 ? void 0 : community._) === 'communityForbidden';
        });
        return result.length === communityIds.length ? result : null;
    });
}
export function useCommunity(communityId) {
    const peers = usePeers();
    return createMemoOrReturn(communityId, (communityId) => {
        const community = peers[communityId === null || communityId === void 0 ? void 0 : communityId.toPeerId(true)];
        return (community === null || community === void 0 ? void 0 : community._) === 'community' || (community === null || community === void 0 ? void 0 : community._) === 'communityForbidden' ?
            community :
            undefined;
    });
}
export function useCommunityFull(communityId) {
    return createMemoOrReturn(communityId, (communityId) => communityFull[communityId]);
}
export function useCommunityDialog(communityId) {
    return createMemoOrReturn(communityId, (communityId) => communityDialogs[communityId]);
}
export function useCommunityPeerLinkRequests(communityId) {
    return createMemoOrReturn(communityId, (communityId) => communityPeerLinkRequests[communityId]);
}
export function useCommunityPendingRequestsCount(communityId) {
    return createMemoOrReturn(communityId, (communityId) => {
        var _a, _b, _c, _d;
        return (_d = (_b = (_a = communityPeerLinkRequests[communityId]) === null || _a === void 0 ? void 0 : _a.totalCount) !== null && _b !== void 0 ? _b : (_c = communityFull[communityId]) === null || _c === void 0 ? void 0 : _c.peer_link_requests_pending) !== null && _d !== void 0 ? _d : 0;
    });
}
export function reconcileCommunityFull(communityId, full) {
    setCommunityFull(communityId, full === undefined ? undefined : reconcile(full, { key: null }));
}
export function reconcileCommunityFulls(value) {
    setCommunityFull(reconcile(value, { key: null }));
}
export function reconcileCommunityDialog(communityId, dialog) {
    setCommunityDialogs(communityId, dialog === undefined ? undefined : reconcile(dialog, { key: null }));
}
export function reconcileCommunityDialogs(value) {
    setCommunityDialogs(reconcile(value, { key: null }));
}
export function reconcileCommunityPeerLinkRequestsState(communityId, state) {
    setCommunityPeerLinkRequests(communityId, state === undefined ? undefined : reconcile(state, { key: null }));
}
export function reconcileCommunityPeerLinkRequests(value) {
    setCommunityPeerLinkRequests(reconcile(value, { key: null }));
}
