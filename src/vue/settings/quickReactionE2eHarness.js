import {mountVue} from '@/vue';
import QuickReactionTab from '@components/vueTabs/QuickReactionTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';
import {BACKEND_EVENTS} from '@backend';

function reaction(value, title, inactive = false) {
  return {
    _: 'availableReaction',
    pFlags: inactive ? {inactive: true} : {},
    reaction: value,
    static_icon: undefined,
    title
  };
}

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    emit(name, value) {
      listeners.get(name)?.(value);
    },
    removeEventListener(name) {
      listeners.delete(name);
    }
  };
}

export function mountQuickReactionE2E() {
  const host = document.createElement('div');
  host.className = 'quick-reaction-e2e-host';
  document.body.append(host);
  const eventSource = createEventSource();
  let failNext = false;
  let mount;
  const state = {
    errors: 0,
    saves: [],
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      host.remove();
      delete window.__quickReactionVueE2E;
    },
    failNextSave() {
      failNext = true;
    },
    setAuthoritative(value) {
      eventSource.emit(BACKEND_EVENTS.QUICK_REACTION, {_: 'reactionEmoji', emoticon: value});
    }
  };
  const restoreBackend = patchE2eBackend({
    reactions: {
      async getAvailableReactions() {
        return [
          reaction('👍', 'Like'),
          reaction('❤️', 'Heart'),
          reaction('🔥', 'Fire'),
          reaction('👎', 'Inactive', true)
        ];
      },
      async getQuickReaction() {
        return {_: 'reactionEmoji', emoticon: '👍'};
      },
      async setDefaultReaction(value) {
        if(failNext) {
          failNext = false;
          throw new Error('save failed');
        }
        state.saves.push(value.emoticon);
      }
    }
  });

  mount = mountVue({
    component: QuickReactionTab,
    props: {
      eventSource,
      onError: () => state.errors++
    },
    target: host
  });
  window.__quickReactionVueE2E = state;
  return state;
}
