import { createStore, reconcile } from 'solid-js/store';
import createMemoOrReturn from '@helpers/solid/createMemoOrReturn';
const [state, setState] = createStore({});
export function usePeers() {
    return state;
}
export function usePeer(peerId) {
    return createMemoOrReturn(peerId, (peerId) => state[peerId]);
}
export function useChat(chatId) {
    return createMemoOrReturn(chatId, (chatId) => state[chatId === null || chatId === void 0 ? void 0 : chatId.toPeerId(true)]);
}
export function useUser(userId) {
    return createMemoOrReturn(userId, (userId) => state[userId === null || userId === void 0 ? void 0 : userId.toPeerId(false)]);
}
export function reconcilePeer(peerId, peer) {
    setState(peerId, peer === undefined ? undefined : reconcile(peer));
}
export function reconcilePeers(peers) {
    setState(/* reconcile */ (peers));
}
