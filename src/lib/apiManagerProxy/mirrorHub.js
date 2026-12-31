export function createMirrorHub() {
  const listeners = new Map();
  const mirrors = {
    state: {},
    commonSettings: undefined,
    thumbs: {},
    stickerThumbs: {},
    availableReactions: undefined,
    messages: {},
    groupedMessages: {},
    peers: {},
    fullPeers: {},
    communityFull: {},
    communityDialogs: {},
    communityPeerLinkRequests: {},
    avatars: {},
    historyStorages: {},
    dialogs: {},
    dialogLists: {monoforum: {}, saved: {}, topics: {}}
  };

  return {
    mirrors,
    subscribe(name, listener) {
      let set = listeners.get(name);
      if(!set) {
        set = new Set();
        listeners.set(name, set);
      }
      set.add(listener);
      return () => {
        set.delete(listener);
      };
    },
    emit(name, event) {
      const set = listeners.get(name);
      if(!set || !set.size) {
        return;
      }
      for(const listener of set) {
        listener(event);
      }
    }
  };
}

export const defaultMirrorHub = createMirrorHub();
