import type AppSelectPeers from '@components/appSelectPeers';
import type {Middleware} from '@helpers/middleware';
import type {AppManagers} from '@lib/managers';
import type SidebarSlider from '@components/slider';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {
  AdministratorParticipant,
  AdministratorsSource,
  AdministratorsTab
} from '@components/sidebarRight/tabs/administratorsSource';
import createChatAdministratorsSource from '@components/sidebarRight/tabs/chatAdministratorsSource';
import createCommunityAdministratorsSource from '@components/sidebarRight/tabs/communityAdministratorsSource';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import {isParticipantAdmin} from '@lib/appManagers/utils/chats/isParticipantAdmin';

export type ChatAdministratorsPayload =
  | {chatId: ChatId}
  | {communityId: ChatId};

export type ChatAdministratorsTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  middleware: Middleware,
  managers: AppManagers,
  slider: SidebarSlider
};

export type ChatAdministratorsSourceFactories = {
  chat: (options: {
    tab: ChatAdministratorsTabBridge,
    chatId: ChatId,
    middleware: Middleware
  }) => Promise<AdministratorsSource>,
  community: (options: {
    tab: ChatAdministratorsTabBridge,
    communityId: ChatId
  }) => Promise<AdministratorsSource>
};

export type ChatAdministratorsSnapshot = {
  source?: AdministratorsSource,
  selector?: AppSelectPeers,
  canAddAdmins: boolean,
  antiSpamChecked: boolean,
  antiSpamDisabled: boolean,
  isLoading: boolean,
  isReady: boolean,
  error?: unknown
};

export type ChatAdministratorsController = {
  start: () => Promise<void>,
  subscribe: (listener: (snapshot: ChatAdministratorsSnapshot) => void) => () => void,
  getSnapshot: () => ChatAdministratorsSnapshot,
  getParticipant: (participantId: PeerId) => AdministratorParticipant | undefined,
  openPermissions: (participantOrPeerId: AdministratorParticipant | PeerId) => void,
  openAddAdmin: () => void,
  toggleAntiSpam: (checked: boolean) => Promise<boolean>,
  dispose: () => void
};

const defaultSourceFactories: ChatAdministratorsSourceFactories = {
  chat: (options) => createChatAdministratorsSource({
    ...options,
    tab: options.tab as unknown as AdministratorsTab
  }),
  community: (options) => createCommunityAdministratorsSource({
    ...options,
    tab: options.tab as unknown as AdministratorsTab
  })
};

export function createChatAdministratorsController(options: {
  tab: ChatAdministratorsTabBridge,
  payload: ChatAdministratorsPayload,
  sourceFactories?: ChatAdministratorsSourceFactories,
  getSubtitleForElement?: (peerId: PeerId) => Promise<HTMLElement | DocumentFragment | undefined>,
  onError?: (error: unknown) => void
}): ChatAdministratorsController {
  const listeners = new Set<(snapshot: ChatAdministratorsSnapshot) => void>();
  const sourceFactories = options.sourceFactories || defaultSourceFactories;
  let snapshot: ChatAdministratorsSnapshot = {
    canAddAdmins: false,
    antiSpamChecked: false,
    antiSpamDisabled: false,
    isLoading: true,
    isReady: false
  };
  let source: AdministratorsSource;
  let selector: AppSelectPeers;
  let disposed = false;
  let started = false;

  const emit = () => {
    listeners.forEach((listener) => listener(snapshot));
  };

  const setSnapshot = (next: Partial<ChatAdministratorsSnapshot>) => {
    snapshot = {...snapshot, ...next};
    emit();
  };

  const isAlive = () => !disposed && options.tab.middleware();

  const syncParticipant = async(
    participantId: PeerId,
    updatedParticipant?: AdministratorParticipant
  ) => {
    if(!isAlive() || !selector) return;

    if(!updatedParticipant || !isParticipantAdmin(updatedParticipant)) {
      selector.participants.delete(participantId);
      selector.deletePeerId(participantId);
      return;
    }

    const updatedParticipantId = getParticipantPeerId(updatedParticipant);
    selector.participants.set(updatedParticipantId, updatedParticipant);
    if(!selector.getElementByKey(updatedParticipantId)) {
      await selector.renderResultsFunc([updatedParticipantId], false);
    }
  };

  const openPermissions = (participantOrPeerId: AdministratorParticipant | PeerId) => {
    if(!source) return;

    const participant = typeof participantOrPeerId === 'object' ?
      participantOrPeerId :
      selector?.participants.get(participantOrPeerId);
    const participantId = participant ?
      getParticipantPeerId(participant) :
      participantOrPeerId as PeerId;

    source.openPermissions({
      participantId,
      participant,
      onUpdated: (updatedParticipant) => syncParticipant(participantId, updatedParticipant)
    });
  };

  const start = async() => {
    if(started || disposed) return;
    started = true;

    try {
      const sourceOptions = 'communityId' in options.payload ?
        sourceFactories.community({
          tab: options.tab,
          communityId: options.payload.communityId
        }) :
        sourceFactories.chat({
          tab: options.tab,
          chatId: options.payload.chatId,
          middleware: options.tab.middleware
        });
      source = await sourceOptions;
      if(!isAlive()) return;

      options.tab.container.classList.add(
        'edit-peer-container',
        'chat-administrators-container'
      );

      const selectorResult = source.createSelector({
        appendTo: options.tab.content,
        managers: options.tab.managers,
        middleware: options.tab.middleware,
        getSubtitleForElement: options.getSubtitleForElement,
        onSelect: (participantId: PeerId) => {
          openPermissions(selector?.participants.get(participantId) || participantId);
        }
      });

      selector = selectorResult.selector;
      source.attachSelectorBehavior?.(selector);
      setSnapshot({
        source,
        selector,
        canAddAdmins: source.canAddAdmins,
        antiSpamChecked: !!source.antiSpam?.checked,
        antiSpamDisabled: !!source.antiSpam?.disabled,
        isReady: true
      });

      void selectorResult.loadPromise.then(() => {
        if(isAlive()) setSnapshot({isLoading: false});
      });
    } catch(error) {
      if(!disposed) {
        setSnapshot({error, isLoading: false});
        options.onError?.(error);
      }
    }
  };

  return {
    start,

    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },

    getSnapshot: () => snapshot,

    getParticipant: (participantId) => selector?.participants.get(participantId),

    openPermissions,

    openAddAdmin() {
      source?.openAddAdmin(openPermissions);
    },

    async toggleAntiSpam(checked) {
      const antiSpam = source?.antiSpam;
      if(!antiSpam || checked === snapshot.antiSpamChecked || !isAlive()) return false;

      const previousChecked = snapshot.antiSpamChecked;
      setSnapshot({antiSpamChecked: checked});
      try {
        await antiSpam.toggle(checked);
        return true;
      } catch(error) {
        if(!disposed) {
          setSnapshot({antiSpamChecked: previousChecked});
          options.onError?.(error);
        }
        return false;
      }
    },

    dispose() {
      if(disposed) return;
      disposed = true;
      selector?.destroy();
      selector?.container.remove();
      options.tab.container.classList.remove(
        'edit-peer-container',
        'chat-administrators-container'
      );
      listeners.clear();
    }
  };
}
