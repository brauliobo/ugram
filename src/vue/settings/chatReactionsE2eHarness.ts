import type {AvailableReaction, ChatFull, ChatReactions} from '@layer';
import {mountVue, type VueMountHandle} from '@/vue';
import ChatReactionsTab from '@components/vueTabs/ChatReactionsTab.vue';
import type {ChatReactionsManagers} from '@components/vueTabs/chatReactionsModel';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';

type ChatReactionsE2EState = {
  saves: ChatReactions[],
  destroy: () => void
};

function createAvailableReaction(reaction: string, title: string): AvailableReaction {
  return {
    _: 'availableReaction',
    reaction,
    title,
    static_icon: undefined,
    pFlags: {}
  } as AvailableReaction;
}

export function mountChatReactionsE2E() {
  const host = document.createElement('div');
  host.className = 'chat-reactions-e2e-host';
  document.body.append(host);
  const target = document.createElement('div');
  host.append(target);

  let mount: VueMountHandle | undefined;
  const saves: ChatReactions[] = [];
  const availableReactions = [
    createAvailableReaction('👍', 'Like'),
    createAvailableReaction('🔥', 'Fire')
  ];
  const state: ChatReactionsE2EState = {
    saves,
    destroy() {
      mount?.unmount();
      mount = undefined;
      host.remove();
      delete (window as any).__chatReactionsVueE2E;
    }
  };
  const managers: ChatReactionsManagers = {
    reactionsManager: {
      getActiveAvailableReactions: async() => availableReactions
    },
    profileManager: {
      getChatFull: async() => ({
        _: 'chatFull',
        available_reactions: {
          _: 'chatReactionsSome',
          reactions: [{_: 'reactionEmoji', emoticon: '👍'}]
        }
      } as ChatFull)
    },
    chatsManager: {
      isBroadcast: async() => false,
      setChatAvailableReactions: async(_chatId, reactions) => {
        saves.push(reactions);
      }
    }
  };
  const tab: VueTabBridge & {container: HTMLElement} = {
    header: document.createElement('div'),
    container: host,
    close: () => true,
    setConfirmationGuard: () => {}
  };

  mount = mountVue({
    component: ChatReactionsTab,
    target,
    props: {
      tab,
      chatId: 55 as ChatId,
      managers
    }
  });

  (window as any).__chatReactionsVueE2E = state;
  return state;
}
