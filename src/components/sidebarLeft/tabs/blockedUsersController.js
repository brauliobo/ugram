import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
import backend, {BACKEND_EVENTS} from '@backend';
export function createBlockedUsersController(options) {
    const lifecycle = createAdapterLifecycle();
    let page = options.page;
    let loading = false;
    const add = (peerId, append) => {
        if (!options.list.has(peerId))
            options.list.add(peerId, append);
    };
    const onPeerBlock = (update) => {
        if (update.blockedMyStoriesFrom || lifecycle.disposed)
            return;
        if (update.blocked)
            add(update.peerId, false);
        else
            options.list.remove(update.peerId);
    };
    subscribeToRootScopeEvent(BACKEND_EVENTS.PEER_BLOCK, onPeerBlock, lifecycle, options.eventSource);
    const start = () => {
        page.items.forEach((peerId) => add(peerId, true));
    };
    const block = (peerId) => {
        void options.toggleBlock(peerId, true);
    };
    const unblock = (peerId) => {
        void options.toggleBlock(peerId, false);
    };
    const loadMore = async() => {
        if (loading || page.isEnd || lifecycle.disposed)
            return;
        loading = true;
        try {
            page = await backend.users.getBlocked({cursor: page.nextCursor, limit: 50});
            if (lifecycle.disposed)
                return;
            page.items.forEach((peerId) => add(peerId, true));
        }
        finally {
            loading = false;
        }
    };
    return {
        start,
        block,
        unblock,
        loadMore,
        dispose() {
            lifecycle.dispose();
        }
    };
}
