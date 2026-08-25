import PopupReactedList from '@components/popups/reactedList';
import '@helpers/peerIdPolyfill';

const fire = {_: 'reactionEmoji', emoticon: '🔥'};
const heart = {_: 'reactionCustomEmoji', document_id: 42};
const chatPeerId = 100..toPeerId(true);

function makeMessage(empty = false) {
  return {
    _: 'message',
    date: 1,
    id: 50,
    message: '',
    mid: 50,
    pFlags: {out: true},
    peerId: chatPeerId,
    reactions: {
      _: 'messageReactions',
      pFlags: {can_see_list: true},
      results: empty ? [] : [
        {_: 'reactionCount', count: 3, reaction: fire},
        {_: 'reactionCount', count: 2, reaction: heart}
      ]
    }
  };
}

export function mountReactedListE2E() {
  const calls = [];
  const mediaLoads = [];
  let failInit = false;
  let failList = false;
  let emptyMode = false;
  let popup;
  let stickerControllerId = 0;
  const fireDocument = {_: 'document', id: 'fire', mime_type: 'image/webp', sticker: 1};
  const heartDocument = {_: 'document', id: 'heart', mime_type: 'image/webp', sticker: 1};
  const peers = new Map([
    [11, {_: 'user', first_name: 'Ada', id: 11, pFlags: {status: true}, status: {_: 'userStatusOnline'}}],
    [12, {_: 'user', first_name: 'Grace', id: 12, pFlags: {}, status: {_: 'userStatusRecently'}}],
    [13, {_: 'user', first_name: 'Katherine', id: 13, pFlags: {}, status: {_: 'userStatusOffline', was_online: 1}}],
    [14, {_: 'user', first_name: 'Alan', id: 14, pFlags: {}, status: {_: 'userStatusRecently'}}]
  ]);
  const row = (peerId, reaction, isMyReaction = false) => ({
    date: 1_700_000_000 + peerId,
    isMyReaction,
    peerId: peerId.toPeerId(false),
    reaction
  });
  const managers = {
    appEmojiManager: {
      getCustomEmojiDocuments: async() => {
        calls.push('document:custom:42');
        return [heartDocument];
      }
    },
    appMessagesManager: {
      canViewMessageReadParticipants: async() => !emptyMode,
      getGroupsFirstMessage: async(message) => {
        if(failInit) {
          failInit = false;
          throw new Error('fixture init failure');
        }
        return message;
      },
      getMessageReadParticipants: async() => [{date: 1_700_000_014, user_id: 14}],
      getMessageReactionsListAndReadParticipants: async(message, limit, reaction, offset, skipRead, skipReactions) => {
        calls.push(`load:${reaction?._ === 'reactionEmoji' ? reaction.emoticon : reaction?._ === 'reactionCustomEmoji' ? 'custom' : skipReactions ? 'read' : 'all'}:${offset || 'first'}`);
        if(failList) {
          failList = false;
          throw new Error('fixture list failure');
        }
        if(skipReactions) return {combined: [row(14)], nextOffset: undefined};
        if(reaction?._ === 'reactionCustomEmoji') return {combined: [row(12, heart)], nextOffset: undefined};
        if(reaction?._ === 'reactionEmoji') return {combined: [row(11, fire), row(13, fire)], nextOffset: undefined};
        if(!offset) return {combined: [row(11, fire), row(12, heart)], nextOffset: 'page-2'};
        return {combined: [row(12, heart), row(13, fire)], nextOffset: 'page-2'};
      }
    },
    appPeersManager: {
      getPeer: async(peerId) => peers.get(Number(peerId))
    },
    appReactionsManager: {
      canDeleteParticipantReactions: async() => true,
      getReaction: async() => {
        calls.push('document:emoji:🔥');
        return {static_icon: fireDocument};
      }
    },
    appStickersManager: {}
  };
  const navigation = {
    setInnerPeer: async({peerId}) => calls.push(`peer:${peerId}`)
  };
  const avatarControllerFactory = ({peerId}) => ({
    dispose() {},
    getSnapshot: () => ({
      color: 'blue',
      error: undefined,
      forum: false,
      hasPhoto: false,
      icon: undefined,
      imageError: false,
      imageUrl: undefined,
      initials: peers.get(Number(peerId))?.first_name.charAt(0) || '?',
      label: peers.get(Number(peerId))?.first_name || 'Avatar',
      loading: false,
      monoforum: false,
      subscribed: false,
      videoUrl: undefined
    }),
    imageFailed() {},
    refresh: async() => {},
    subscribe: () => () => {},
    update: async() => {},
    videoFailed() {}
  });
  const stickerControllerFactory = () => {
    const id = ++stickerControllerId;
    const listeners = new Set();
    let snapshot = {status: 'loading', kind: undefined, url: undefined};
    return {
      dispose() {},
      getSnapshot: () => snapshot,
      loadDocument: async(document) => {
        mediaLoads.push(`${id}:${document.id}`);
        snapshot = {status: 'ready', kind: 'image', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw='};
        for(const listener of listeners) listener(snapshot);
      },
      loadSet: async() => {},
      mediaFailed() {},
      mountLottie: async() => {},
      setPlayback() {},
      setTextColor() {},
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }
    };
  };
  const launcher = document.createElement('button');
  launcher.dataset.testid = 'reacted-list-launcher';
  launcher.textContent = 'Open';
  document.body.append(launcher);

  const state = {
    calls,
    mediaLoads,
    failInit() {
      failInit = true;
    },
    failList() {
      failList = true;
    },
    loadMore() {
      return popup.loadSelectedTab();
    },
    show({empty = false, initialReaction, rtl = false} = {}) {
      emptyMode = empty;
      popup = new PopupReactedList(makeMessage(empty), initialReaction, {
        animate: false,
        animateApp: false,
        appImManager: navigation,
        avatarControllerFactory,
        managers,
        navigation: false,
        rtl,
        stickerControllerFactory,
        testId: 'fixture-reacted'
      });
    },
    showFiltered() {
      this.show({initialReaction: heart});
    },
    destroy() {
      popup?.forceHide();
      document.querySelectorAll('.vue-popup-host').forEach((host) => host.remove());
      launcher.remove();
      delete window.__reactedListE2E;
    }
  };
  window.__reactedListE2E = state;
  return state;
}
