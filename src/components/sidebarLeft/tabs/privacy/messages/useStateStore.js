import { createComputed, createMemo } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import deepEqual from '@helpers/object/deepEqual';
import { MessagesPrivacyOption } from '@components/sidebarLeft/tabs/privacy/messages/config';
const useStateStore = ({ isReady, globalPrivacy, currentOption, currentAllowedChats, currentAllowedUsers }) => {
    let initialState = {};
    const [store, setStore] = createStore({});
    createComputed(() => {
        if (!isReady())
            return;
        initialState = {
            option: currentOption(),
            stars: Number(globalPrivacy().noncontact_peers_paid_stars) || undefined,
            chosenPeers: [...currentAllowedUsers(), ...currentAllowedChats()]
        };
        setStore(reconcile(structuredClone(initialState)));
    });
    const isPaid = createMemo(() => store.option === MessagesPrivacyOption.Paid);
    const hasChanges = createMemo(() => {
        const ignoreKeys = !!!isPaid() ? ['chosenPeers', 'stars'] : [];
        return !deepEqual(store, initialState, ignoreKeys);
    });
    const chosenPeersByType = () => ({
        chats: store.chosenPeers.filter(peer => peer.isAnyChat()).map(peer => peer.toChatId()),
        users: store.chosenPeers.filter(peer => peer.isUser())
    });
    return [
        store,
        setStore,
        { hasChanges, isPaid, chosenPeersByType }
    ];
};
export default useStateStore;
