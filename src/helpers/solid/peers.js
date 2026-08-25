import {createRoot} from 'solid-js';
import {createStore, reconcile} from 'solid-js/store';
import createMemoOrReturn from '@helpers/solid/createMemoOrReturn';
import {peersSource} from '@stores/peers';

const state = createRoot(() => {
  const [state, setState] = createStore(peersSource.getSnapshot().value);
  peersSource.subscribe(({value}) => setState(reconcile(value)));
  return state;
});

export function usePeers() {
  return state;
}

export function usePeer(peerId) {
  return createMemoOrReturn(peerId, (peerId) => state[peerId]);
}

export function useChat(chatId) {
  return createMemoOrReturn(chatId, (chatId) => state[chatId?.toPeerId(true)]);
}

export function useUser(userId) {
  return createMemoOrReturn(userId, (userId) => state[userId?.toPeerId(false)]);
}
