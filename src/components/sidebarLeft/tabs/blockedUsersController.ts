import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent, type RootScopeEventSource} from '@/vue/adapters/rootScope';

export type BlockedUsersListAdapter = {
  count: () => number,
  has: (peerId: PeerId) => boolean,
  add: (peerId: PeerId, append: boolean) => void,
  remove: (peerId: PeerId) => void
};

export type BlockedUsersControllerOptions = {
  peerIds: PeerId[],
  getBlocked: (offset: number, limit: number) => Promise<{count: number, peerIds: PeerId[]}>,
  toggleBlock: (peerId: PeerId, block: boolean) => Promise<unknown>,
  list: BlockedUsersListAdapter,
  eventSource?: RootScopeEventSource,
  loadCount?: number
};

export type BlockedUsersController = {
  start: () => void,
  block: (peerId: PeerId) => void,
  unblock: (peerId: PeerId) => void,
  loadMore: () => Promise<void>,
  dispose: () => void
};

export function createBlockedUsersController(options: BlockedUsersControllerOptions): BlockedUsersController {
  const lifecycle = createAdapterLifecycle();
  const loadCount = options.loadCount || 50;
  let loading = false;
  let canLoadMore = true;

  const add = (peerId: PeerId, append: boolean) => {
    if(!options.list.has(peerId)) options.list.add(peerId, append);
  };

  const onPeerBlock = (update: {peerId: PeerId, blocked?: boolean, blockedMyStoriesFrom?: boolean}) => {
    if(update.blockedMyStoriesFrom || lifecycle.disposed) return;

    if(update.blocked) add(update.peerId, false);
    else options.list.remove(update.peerId);
  };

  subscribeToRootScopeEvent('peer_block', onPeerBlock, lifecycle, options.eventSource);

  const start = () => {
    options.peerIds.forEach((peerId) => add(peerId, true));
  };

  const block = (peerId: PeerId) => {
    void options.toggleBlock(peerId, true);
  };

  const unblock = (peerId: PeerId) => {
    void options.toggleBlock(peerId, false);
  };

  const loadMore = async() => {
    if(loading || !canLoadMore || lifecycle.disposed) return;

    loading = true;
    try {
      const result = await options.getBlocked(options.list.count(), loadCount);
      if(lifecycle.disposed) return;

      result.peerIds.forEach((peerId) => add(peerId, true));
      if(result.peerIds.length < loadCount || options.list.count() === result.count) {
        canLoadMore = false;
      }
    } finally {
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
      canLoadMore = false;
    }
  };
}
