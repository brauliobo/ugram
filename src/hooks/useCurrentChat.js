import { createSignal, onCleanup, onMount } from 'solid-js';
import appImManager from '@lib/appImManager';
export function useCurrentPeerId() {
    const [peerId, setPeerId] = createSignal(appImManager.chat.peerId);
    const onChange = (chat) => {
        setPeerId(chat.peerId);
    };
    onMount(() => {
        appImManager.addEventListener('peer_changed', onChange);
    });
    onCleanup(() => {
        appImManager.removeEventListener('peer_changed', onChange);
    });
    return peerId;
}
