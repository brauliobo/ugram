import type {AvailableReaction, ChatReactions, Reaction} from '@layer';
import type {UiManagers} from '@/vue/adapters/managers';

export type ChatReactionsManagers = {
  reactionsManager: Pick<UiManagers['appReactionsManager'], 'getActiveAvailableReactions'>,
  profileManager: Pick<UiManagers['appProfileManager'], 'getChatFull'>,
  chatsManager: Pick<UiManagers['appChatsManager'], 'isBroadcast' | 'setChatAvailableReactions'>
};

export type ChatReactionsState = {
  chatReactions: ChatReactions,
  availableReactions: AvailableReaction[],
  isBroadcast: boolean
};

export type ChatReactionsController = {
  getState: () => ChatReactions,
  getSelectedEmoticons: () => Set<string>,
  setMode: (mode: ChatReactions['_']) => void,
  setBroadcastEnabled: (enabled: boolean) => void,
  toggleEmoticon: (emoticon: string, enabled: boolean) => void,
  hasChanges: () => boolean,
  save: () => Promise<boolean>,
  dispose: () => void
};

function makeSome(reactions: string[]): ChatReactions.chatReactionsSome {
  return {
    _: 'chatReactionsSome',
    reactions: reactions.map((emoticon) => ({_: 'reactionEmoji', emoticon}))
  };
}

function cloneReactions(reactions: ChatReactions): ChatReactions {
  if(reactions._ === 'chatReactionsSome') {
    return makeSome(reactions.reactions.map((reaction) => (reaction as Reaction.reactionEmoji).emoticon));
  }

  if(reactions._ === 'chatReactionsAll') {
    return {
      _: 'chatReactionsAll',
      pFlags: reactions.pFlags ? {...reactions.pFlags} : undefined
    };
  }

  return {_: 'chatReactionsNone'};
}

function getEmoticons(reactions: ChatReactions) {
  if(reactions._ !== 'chatReactionsSome') return new Set<string>();
  return new Set(reactions.reactions.map((reaction) => (reaction as Reaction.reactionEmoji).emoticon));
}

function equalReactions(left: ChatReactions, right: ChatReactions) {
  if(left._ !== right._) return false;
  if(left._ !== 'chatReactionsSome' || right._ !== 'chatReactionsSome') return true;

  const leftEmoticons = getEmoticons(left);
  const rightEmoticons = getEmoticons(right);
  return leftEmoticons.size === rightEmoticons.size && [...leftEmoticons].every((emoticon) => rightEmoticons.has(emoticon));
}

export function createChatReactionsController(
  initial: ChatReactions,
  availableReactions: AvailableReaction[],
  isBroadcast: boolean,
  saveReactions: (reactions: ChatReactions) => Promise<unknown> | unknown
): ChatReactionsController {
  let original = cloneReactions(initial);
  let current = cloneReactions(initial);
  let disposed = false;

  return {
    getState: () => current,
    getSelectedEmoticons: () => getEmoticons(current),

    setMode(mode) {
      if(disposed || isBroadcast) return;
      if(mode === 'chatReactionsAll') {
        current = {_: 'chatReactionsAll', pFlags: {allow_custom: true}};
      } else if(mode === 'chatReactionsNone') {
        current = {_: 'chatReactionsNone'};
      } else {
        const selected = getEmoticons(current);
        if(!selected.size) selected.add('👍');
        current = makeSome([...selected]);
      }
    },

    setBroadcastEnabled(enabled) {
      if(disposed || !isBroadcast) return;
      if(!enabled) {
        current = {_: 'chatReactionsNone'};
      } else if(current._ !== 'chatReactionsSome') {
        current = makeSome(availableReactions.map(({reaction}) => reaction));
      }
    },

    toggleEmoticon(emoticon, enabled) {
      if(disposed) return;
      const selected = getEmoticons(current);
      if(enabled) selected.add(emoticon);
      else selected.delete(emoticon);
      current = makeSome([...selected]);
    },

    hasChanges: () => !equalReactions(original, current),

    async save() {
      if(disposed || !equalReactions(original, current)) {
        if(disposed) return false;
        const next: ChatReactions = current._ === 'chatReactionsSome' && !current.reactions.length ?
          {_: 'chatReactionsNone'} :
          cloneReactions(current);
        await saveReactions(next);
        original = cloneReactions(next);
        current = cloneReactions(next);
        return true;
      }

      return false;
    },

    dispose() {
      disposed = true;
    }
  };
}

export function getInitialChatReactions(chatFull: {_: string, available_reactions?: ChatReactions}): ChatReactions {
  return chatFull._ === 'communityFull' ? {_: 'chatReactionsNone'} : chatFull.available_reactions || {_: 'chatReactionsNone'};
}

export function getReactionMode(reactions: ChatReactions): ChatReactions['_'] {
  return reactions._;
}
