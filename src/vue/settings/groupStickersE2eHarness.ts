import type {Chat, ChatFull, StickerSet} from '@layer';
import {mountVue, type VueMountHandle} from '@/vue';
import GroupStickersTab from '@components/vueTabs/GroupStickersTab.vue';
import type {
  GroupStickersManagers,
  GroupStickersPayload,
  GroupStickersTabBridge,
  GroupStickersThumbRenderer
} from '@components/vueTabs/groupStickersModel';
import type SidebarSlider from '@components/slider';

type GroupStickersE2EState = {
  stickersApplied: boolean,
  emojiApplied: boolean,
  openedSetModes: string[],
  toasts: string[],
  botOpenCalls: number,
  destroy: () => void
};

type GroupStickersE2EProps = {
  tab: GroupStickersTabBridge,
  payload: GroupStickersPayload,
  managers: GroupStickersManagers,
  renderThumb: GroupStickersThumbRenderer,
  openSetAction: (set: StickerSet.stickerSet, isEmoji: boolean) => MaybePromise<void>,
  showToastAction: (key: import('@lib/langPack').LangPackKey) => MaybePromise<void>,
  openStickersBotAction: () => MaybePromise<void>
};

function stickerSet(id: number, shortName: string, emojis: boolean): StickerSet.stickerSet {
  return {
    _: 'stickerSet',
    id,
    access_hash: 1,
    title: emojis ? 'Emoji Faces' : 'Sticker Animals',
    short_name: shortName,
    count: 4,
    hash: 1,
    pFlags: emojis ? {emojis: true} : {}
  } as StickerSet.stickerSet;
}

function channel(level: number): Chat.channel {
  return {
    _: 'channel',
    id: 77,
    access_hash: 1,
    title: 'E2E Group',
    date: 1,
    pFlags: {megagroup: true},
    level
  } as Chat.channel;
}

function full(stickerSetValue: StickerSet.stickerSet, isEmoji: boolean): ChatFull.channelFull {
  return {
    _: 'channelFull',
    id: 77,
    about: '',
    participants_count: 1,
    admins_count: 1,
    kicked_count: 0,
    banned_count: 0,
    online_count: 0,
    read_inbox_max_id: 0,
    read_outbox_max_id: 0,
    unread_count: 0,
    bot_info: [],
    stickerset: isEmoji ? undefined : stickerSetValue,
    emojiset: isEmoji ? stickerSetValue : undefined
  } as unknown as ChatFull.channelFull;
}

function createManagers(
  currentSet: StickerSet.stickerSet,
  foundSet: StickerSet.stickerSet,
  isEmoji: boolean,
  applied: () => void
): GroupStickersManagers {
  const otherSet = stickerSet(isEmoji ? 5 : 6, isEmoji ? 'other_faces' : 'other_animals', isEmoji);
  return {
    appChatsManager: {
      getChat: async() => channel(3),
      setGroupStickerSet: async() => applied()
    },
    appProfileManager: {
      getChatFull: async() => full(currentSet, isEmoji)
    },
    appStickersManager: {
      getAllStickers: async() => ({_: 'messages.allStickers' as const, hash: 1, sets: [currentSet, otherSet]}),
      getEmojiStickers: async() => ({_: 'messages.allStickers' as const, hash: 1, sets: [currentSet, otherSet]}),
      getStickerSet: async() => ({set: foundSet})
    },
    getAppConfig: async() => ({group_emoji_stickers_level_min: 2})
  };
}

function createTab(container: HTMLElement): GroupStickersTabBridge {
  return {
    header: document.createElement('div'),
    title: document.createElement('div'),
    container,
    middleware: {} as GroupStickersTabBridge['middleware'],
    slider: {} as SidebarSlider,
    close: () => true,
    setConfirmationGuard: () => {}
  } as GroupStickersTabBridge;
}

function mountMode(
  parent: HTMLElement,
  payload: GroupStickersPayload,
  managers: GroupStickersManagers,
  renderThumb: GroupStickersThumbRenderer,
  state: GroupStickersE2EState
) {
  const host = document.createElement('div');
  host.className = `group-stickers-e2e-host group-stickers-e2e-${payload.isEmoji ? 'emoji' : 'stickers'}`;
  parent.append(host);
  const target = document.createElement('div');
  host.append(target);
  let mount: VueMountHandle | undefined;

  mount = mountVue<GroupStickersE2EProps>({
    component: GroupStickersTab,
    target,
    props: {
      tab: createTab(host),
      payload,
      managers,
      renderThumb,
      openSetAction: async(_set, isEmoji) => {
        state.openedSetModes.push(isEmoji ? 'emoji' : 'stickers');
      },
      showToastAction: async(key) => {
        state.toasts.push(key);
      },
      openStickersBotAction: async() => {
        state.botOpenCalls++;
      }
    }
  });

  return () => {
    mount?.unmount();
    mount = undefined;
    host.remove();
  };
}

export function mountGroupStickersE2E() {
  const root = document.createElement('div');
  root.className = 'group-stickers-e2e-root';
  document.body.append(root);
  const state: GroupStickersE2EState = {
    stickersApplied: false,
    emojiApplied: false,
    openedSetModes: [],
    toasts: [],
    botOpenCalls: 0,
    destroy: () => {}
  };
  const renderThumb: GroupStickersThumbRenderer = async(set, host) => {
    const rendered = document.createElement('span');
    rendered.className = 'group-stickers-thumb-rendered';
    rendered.dataset.setId = String(set.id);
    host.append(rendered);
  };
  const cleanupStickers = mountMode(
    root,
    {chatId: 77 as ChatId},
    createManagers(stickerSet(1, 'animals', false), stickerSet(2, 'search_animals', false), false, () => {
      state.stickersApplied = true;
    }),
    renderThumb,
    state
  );
  const cleanupEmoji = mountMode(
    root,
    {chatId: 77 as ChatId, isEmoji: true},
    createManagers(stickerSet(3, 'faces', true), stickerSet(4, 'search_faces', true), true, () => {
      state.emojiApplied = true;
    }),
    renderThumb,
    state
  );

  state.destroy = () => {
    cleanupStickers();
    cleanupEmoji();
    root.remove();
    delete (window as any).__groupStickersVueE2E;
  };
  (window as any).__groupStickersVueE2E = state;
  return state;
}
