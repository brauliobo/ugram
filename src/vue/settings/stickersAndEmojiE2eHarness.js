import {mountVue} from '@/vue';
import StickersAndEmojiTab from '@components/vueTabs/StickersAndEmojiTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';
import createStickerMediaE2eController from './stickerMediaE2eController';
import {BACKEND_EVENTS} from '@backend';

function stickerSet(id) {
  return {
    _: 'stickerSet',
    id,
    access_hash: 1,
    title: `Sticker Set ${id}`,
    short_name: `sticker_set_${id}`,
    count: 1,
    hash: 1,
    installed_date: 1
  };
}

function stickerDocument(id) {
  return {_: 'document', id, attributes: [], pFlags: {}, sticker: 1};
}

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      const values = listeners.get(name) || new Set();
      values.add(listener);
      listeners.set(name, values);
    },
    removeEventListener(name, listener) {
      listeners.get(name)?.delete(listener);
    },
    emit(name, value) {
      listeners.get(name)?.forEach((listener) => listener(value));
    },
    count() {
      return [...listeners.values()].reduce((total, values) => total + values.size, 0);
    }
  };
}

export function mountStickersAndEmojiE2E() {
  const host = document.createElement('div');
  host.className = 'stickers-and-emoji-e2e-host';
  document.body.append(host);
  const target = document.createElement('div');
  host.append(target);
  const eventSource = createEventSource();
  const sets = [stickerSet(11), stickerSet(12)];
  const settingWrites = [];
  const reorderCalls = [];
  let quickReactionCalls = 0;
  let mediaDisposals = 0;
  let mount;
  const settings = {
    stickers: {suggest: 'all', loop: true, dynamicPackOrder: true},
    emoji: {suggest: true, big: true}
  };
  const settingsAdapter = {
    getSnapshot: () => structuredClone(settings),
    subscribe: () => () => {},
    async setPath(path, value) {
      settingWrites.push([path.join('.'), value]);
      settings[path[0]][path[1]] = value;
    }
  };
  const restoreBackend = patchE2eBackend({
    stickers: {
      async getAllStickers() {
        return {_: 'messages.allStickers', sets: sets.slice()};
      },
      async getMyStickerSets() {
        return {count: 0, sets: []};
      },
      async getStickerSet(input) {
        const set = sets.find((item) => String(item.id) === String(input.id)) || sets[0];
        return {_: 'messages.stickerSet', set, documents: [stickerDocument(Number(set.id) + 100)]};
      },
      async toggleStickerSet(set) {
        if(set.installed_date) {
          delete set.installed_date;
          eventSource.emit(BACKEND_EVENTS.STICKERS_DELETED, set);
        } else {
          set.installed_date = 1;
          eventSource.emit(BACKEND_EVENTS.STICKERS_INSTALLED, set);
        }
        return true;
      },
      async reorderStickerSets(order) {
        reorderCalls.push(order);
        return true;
      }
    },
    reactions: {
      getQuickReaction: async() => ({_: 'availableReaction', static_icon: stickerDocument(9)})
    }
  });
  const mediaControllerFactory = () => createStickerMediaE2eController(() => mediaDisposals++);
  const state = {
    settingWrites,
    reorderCalls,
    get quickReactionCalls() {
      return quickReactionCalls;
    },
    installFirst() {
      sets[0].installed_date = 1;
      eventSource.emit(BACKEND_EVENTS.STICKERS_INSTALLED, sets[0]);
    },
    reverseOrder() {
      eventSource.emit(BACKEND_EVENTS.STICKERS_ORDER, {type: 'stickers', order: ['12', '11']});
    },
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      window.__stickersAndEmojiVueCleanup = {listeners: eventSource.count(), mediaDisposals};
      host.remove();
      delete window.__stickersAndEmojiVueE2E;
    }
  };
  mount = mountVue({
    component: StickersAndEmojiTab,
    target,
    props: {
      tab: {openQuickReaction: () => quickReactionCalls++},
      eventSource,
      settingsAdapter,
      mediaControllerFactory
    }
  });
  window.__stickersAndEmojiVueE2E = state;
  return state;
}
