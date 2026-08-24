var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
export function createBlockedUsersController(options) {
    const lifecycle = createAdapterLifecycle();
    const loadCount = options.loadCount || 50;
    let loading = false;
    let canLoadMore = true;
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
    subscribeToRootScopeEvent('peer_block', onPeerBlock, lifecycle, options.eventSource);
    const start = () => {
        options.peerIds.forEach((peerId) => add(peerId, true));
    };
    const block = (peerId) => {
        void options.toggleBlock(peerId, true);
    };
    const unblock = (peerId) => {
        void options.toggleBlock(peerId, false);
    };
    const loadMore = () => __awaiter(this, void 0, void 0, function* () {
        if (loading || !canLoadMore || lifecycle.disposed)
            return;
        loading = true;
        try {
            const result = yield options.getBlocked(options.list.count(), loadCount);
            if (lifecycle.disposed)
                return;
            result.peerIds.forEach((peerId) => add(peerId, true));
            if (result.peerIds.length < loadCount || options.list.count() === result.count) {
                canLoadMore = false;
            }
        }
        finally {
            loading = false;
        }
    });
    return {
        start,
        block,
        unblock,
        loadMore,
        dispose() {
            lifecycle.dispose();
            canLoadMore = false;
        }
    };
}
