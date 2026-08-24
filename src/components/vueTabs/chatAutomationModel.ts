import type {ConnectedBot, BusinessBotRecipients, BusinessBotRights} from '@layer';
import {join, type LangPackKey} from '@lib/langPack';
import deepEqual from '@helpers/object/deepEqual';
import isSameUserId from '@helpers/isSameUserId';
import {normalizeBusinessBotUsername} from '@appManagers/appBusinessManager';
import {
  changeChatAutomationRecipientMode,
  excludeChatAutomationUserIds,
  getChatAutomationRecipientCategoryKeys,
  getChatAutomationRecipientSectionKinds,
  makeChatAutomationRecipientsDraft,
  toBusinessBotRecipients,
  type ChatAutomationCategoryKey,
  type ChatAutomationRecipientSectionKind,
  type ChatAutomationRecipientsDraft
} from '@components/sidebarLeft/tabs/chatAutomationRecipients';
import type {UiManagers} from '@/vue/adapters/managers';

export type ChatAutomationRightKey = keyof BusinessBotRights.businessBotRights['pFlags'];

export type ChatAutomationManagers = {
  appBusinessManager: Pick<UiManagers['appBusinessManager'], 'searchBusinessBots' | 'updateConnectedBot'>,
  appUsersManager: Pick<UiManagers['appUsersManager'], 'getUser'>
};

export type ChatAutomationRightGroup = {
  id: string,
  title: LangPackKey,
  rights: Array<{key: ChatAutomationRightKey, title: LangPackKey}>,
  fixedRights?: LangPackKey[],
  standalone?: boolean,
  warning?: LangPackKey
};

export const CHAT_AUTOMATION_RIGHT_KEYS: readonly ChatAutomationRightKey[] = [
  'reply',
  'read_messages',
  'delete_sent_messages',
  'delete_received_messages',
  'edit_name',
  'edit_bio',
  'edit_profile_photo',
  'edit_username',
  'view_gifts',
  'sell_gifts',
  'change_gift_settings',
  'transfer_and_upgrade_gifts',
  'transfer_stars',
  'manage_stories'
];

export const CHAT_AUTOMATION_DEFAULT_RIGHTS = new Set<ChatAutomationRightKey>([
  'reply',
  'read_messages',
  'delete_sent_messages',
  'delete_received_messages'
]);

export const CHAT_AUTOMATION_RIGHT_GROUPS: readonly ChatAutomationRightGroup[] = [{
  id: 'messages',
  title: 'ChatAutomation.ManageMessages',
  fixedRights: ['ChatAutomation.ReadMessages'],
  rights: [
    {key: 'reply', title: 'ChatAutomation.Reply'},
    {key: 'read_messages', title: 'ChatAutomation.MarkRead'},
    {key: 'delete_sent_messages', title: 'ChatAutomation.DeleteSent'},
    {key: 'delete_received_messages', title: 'ChatAutomation.DeleteReceived'}
  ]
}, {
  id: 'profile',
  title: 'ChatAutomation.ManageProfile',
  warning: 'ChatAutomation.UsernameWarning',
  rights: [
    {key: 'edit_name', title: 'ChatAutomation.EditName'},
    {key: 'edit_bio', title: 'ChatAutomation.EditBio'},
    {key: 'edit_profile_photo', title: 'ChatAutomation.EditPhoto'},
    {key: 'edit_username', title: 'ChatAutomation.EditUsername'}
  ]
}, {
  id: 'gifts',
  title: 'ChatAutomation.ManageGifts',
  warning: 'ChatAutomation.GiftsAndStarsWarning',
  rights: [
    {key: 'view_gifts', title: 'ChatAutomation.ViewGifts'},
    {key: 'sell_gifts', title: 'ChatAutomation.SellGifts'},
    {key: 'change_gift_settings', title: 'ChatAutomation.ChangeGiftSettings'},
    {key: 'transfer_and_upgrade_gifts', title: 'ChatAutomation.TransferGifts'},
    {key: 'transfer_stars', title: 'ChatAutomation.TransferStars'}
  ]
}, {
  id: 'stories',
  title: 'ChatAutomation.ManageStories',
  standalone: true,
  rights: [
    {key: 'manage_stories', title: 'ChatAutomation.ManageStories'}
  ]
}];

export const CHAT_AUTOMATION_RECIPIENT_CATEGORIES: readonly {
  key: ChatAutomationCategoryKey,
  icon: Icon,
  text: LangPackKey
}[] = [{
  key: 'existingChats',
  icon: 'recent',
  text: 'ChatAutomation.ExistingChats'
}, {
  key: 'newChats',
  icon: 'adduser',
  text: 'ChatAutomation.NewChats'
}, {
  key: 'contacts',
  icon: 'user',
  text: 'ChatAutomation.Contacts'
}, {
  key: 'nonContacts',
  icon: 'noncontacts',
  text: 'ChatAutomation.NonContacts'
}];

export type ChatAutomationState = ChatAutomationRecipientsDraft & {
  botId?: UserId,
  rights: Record<ChatAutomationRightKey, boolean>
};

export type ChatAutomationSearchState = {
  query: string,
  editingBotQuery: boolean,
  searching: boolean,
  searchFinished: boolean,
  searchResults: UserId[],
  unsupportedUserId?: UserId,
  searchFailed: boolean
};

export type ChatAutomationSnapshot = ChatAutomationState & ChatAutomationSearchState & {
  saving: boolean,
  confirmingPermissions: boolean
};

export type ChatAutomationPickerOptions = {
  excludeUsersOnly: boolean,
  selectedUserIds: UserId[],
  selectedExtras: ChatAutomationCategoryKey[],
  categoryKeys: readonly ChatAutomationCategoryKey[]
};

export type ChatAutomationRecipientSelection = (
  peerIds: PeerId[],
  extras?: Set<string>
) => void;

export type ChatAutomationBotDialogOptions = {
  container: HTMLElement,
  userId: UserId,
  onAdd?: () => void
};

export type ChatAutomationPrimitives = {
  openRecipientsPicker: (
    options: ChatAutomationPickerOptions,
    onSelected: ChatAutomationRecipientSelection
  ) => void,
  renderBotDialog: (options: ChatAutomationBotDialogOptions) => () => void
};

export type ChatAutomationSaveError = Error & {type?: string};

export type ChatAutomationControllerOptions = {
  connectedBot?: ConnectedBot.connectedBot,
  managers: ChatAutomationManagers,
  searchDelay?: number,
  onRecipientsEmpty?: () => void,
  onSaveSuccess?: () => void,
  onSaveError?: (error: ChatAutomationSaveError) => void
};

export type ChatAutomationController = {
  getSnapshot: () => ChatAutomationSnapshot,
  subscribe: (listener: (snapshot: ChatAutomationSnapshot) => void) => () => void,
  hasChanges: () => boolean,
  updateBotQuery: (query: string) => void,
  selectBot: (userId: UserId) => void,
  removeBot: () => void,
  setRecipientMode: (excludeSelected: boolean) => void,
  getRecipientSectionKinds: () => readonly ChatAutomationRecipientSectionKind[],
  getRecipientSummary: (kind: ChatAutomationRecipientSectionKind, translate: (key: LangPackKey, args?: unknown[]) => string) => string,
  getPickerOptions: (excludeUsersOnly: boolean) => ChatAutomationPickerOptions,
  applyRecipientSelection: (excludeUsersOnly: boolean, peerIds: PeerId[], extras?: Set<string>) => void,
  setRights: (rights: Record<ChatAutomationRightKey, boolean>, confirm: (warningKey: LangPackKey) => Promise<boolean>) => Promise<boolean>,
  isGroupChecked: (group: ChatAutomationRightGroup) => boolean,
  isGroupFullySelected: (group: ChatAutomationRightGroup) => boolean,
  toggleGroup: (group: ChatAutomationRightGroup, confirm: (warningKey: LangPackKey) => Promise<boolean>) => Promise<boolean>,
  toggleRight: (key: ChatAutomationRightKey, checked: boolean, confirm: (warningKey: LangPackKey) => Promise<boolean>) => Promise<boolean>,
  save: () => Promise<boolean>,
  confirmClose: (confirmPendingBot: () => Promise<boolean>, confirmUnsaved: () => Promise<void>) => Promise<void>,
  saveAndClose: (close: () => void) => void,
  dispose: () => void
};

function makeRights(connectedBot?: ConnectedBot.connectedBot) {
  return Object.fromEntries(CHAT_AUTOMATION_RIGHT_KEYS.map((key) => [
    key,
    connectedBot ? !!connectedBot.rights?.pFlags?.[key] : CHAT_AUTOMATION_DEFAULT_RIGHTS.has(key)
  ])) as Record<ChatAutomationRightKey, boolean>;
}

function makeInitialState(connectedBot?: ConnectedBot.connectedBot): ChatAutomationState {
  return {
    ...makeChatAutomationRecipientsDraft(connectedBot?.recipients),
    botId: connectedBot?.bot_id as UserId,
    rights: makeRights(connectedBot)
  };
}

function getWarningKey(key: ChatAutomationRightKey): LangPackKey | undefined {
  if(key === 'edit_username') return 'ChatAutomation.UsernameWarning';
  if(key === 'transfer_stars') return 'ChatAutomation.StarsWarning';
  if(key === 'transfer_and_upgrade_gifts') return 'ChatAutomation.GiftsWarning';
}

function getStateSnapshot(state: ChatAutomationState): ChatAutomationState {
  return {
    botId: state.botId,
    excludeSelected: state.excludeSelected,
    categories: {...state.categories},
    userIds: [...state.userIds],
    excludedUserIds: [...state.excludedUserIds],
    rights: {...state.rights}
  };
}

function toRights(rights: Record<ChatAutomationRightKey, boolean>): BusinessBotRights.businessBotRights {
  const pFlags: BusinessBotRights.businessBotRights['pFlags'] = {};
  CHAT_AUTOMATION_RIGHT_KEYS.forEach((key) => {
    if(rights[key]) pFlags[key] = true;
  });
  return {_: 'businessBotRights', pFlags};
}

function toUserIds(peerIds: PeerId[]) {
  return peerIds.map((peerId) => peerId.toUserId());
}

function sameState(first: ChatAutomationState, second: ChatAutomationState) {
  if(!isSameUserId(first.botId, second.botId)) return false;
  return deepEqual(toBusinessBotRecipients(first), toBusinessBotRecipients(second)) &&
    deepEqual(toRights(first.rights), toRights(second.rights));
}

export function getChatAutomationSaveErrorKey(error: ChatAutomationSaveError): LangPackKey {
  if(error.type === 'BUSINESS_RECIPIENTS_EMPTY') return 'ChatAutomation.RecipientsEmpty';
  if(error.type === 'BOT_BUSINESS_MISSING') return 'ChatAutomation.BotUnsupported';
  return 'Error.AnError';
}

export function createChatAutomationController(
  options: ChatAutomationControllerOptions
): ChatAutomationController {
  const listeners = new Set<(snapshot: ChatAutomationSnapshot) => void>();
  const initialState = makeInitialState(options.connectedBot);
  let state = getStateSnapshot(initialState);
  let persistedState = getStateSnapshot(initialState);
  let search: ChatAutomationSearchState = {
    query: '',
    editingBotQuery: false,
    searching: false,
    searchFinished: false,
    searchResults: [],
    searchFailed: false
  };
  let saving = false;
  let confirmingPermissions = false;
  let disposed = false;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let searchRequestId = 0;
  let savePromise: Promise<boolean> | undefined;
  let closeAttemptPending = false;
  let navigationCloseRequested = false;

  const getSnapshot = (): ChatAutomationSnapshot => ({
    ...getStateSnapshot(state),
    ...search,
    saving,
    confirmingPermissions
  });

  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const hasChanges = () => !sameState(state, persistedState);

  const clearSearch = () => {
    search = {
      ...search,
      searching: false,
      searchFinished: false,
      searchResults: [],
      unsupportedUserId: undefined,
      searchFailed: false
    };
  };

  const loadBotUsername = (userId: UserId, onlyIfEmpty: boolean) => {
    void options.managers.appUsersManager.getUser(userId).then((user) => {
      if(disposed || !isSameUserId(state.botId, userId) || (onlyIfEmpty && search.query) || user?._ !== 'user') return;
      if(user.username) {
        search = {...search, query: user.username};
        emit();
      }
    });
  };

  const scheduleSearch = () => {
    if(searchTimer) clearTimeout(searchTimer);
    ++searchRequestId;
    search = {
      ...search,
      searchResults: [],
      unsupportedUserId: undefined,
      searchFailed: false,
      searchFinished: false
    };

    if(!search.editingBotQuery || !search.query.trim()) {
      search = {...search, searching: false};
      emit();
      return;
    }

    const requestId = searchRequestId;
    search = {...search, searching: true};
    emit();
    searchTimer = setTimeout(async() => {
      try {
        const result = await options.managers.appBusinessManager.searchBusinessBots(search.query);
        if(disposed || requestId !== searchRequestId) return;
        search = {...search, searchResults: result.userIds, unsupportedUserId: result.unsupportedUserId};
      } catch{
        if(disposed || requestId !== searchRequestId) return;
        search = {...search, searchFailed: true};
      } finally {
        if(!disposed && requestId === searchRequestId) {
          search = {...search, searching: false, searchFinished: true};
          emit();
        }
      }
    }, options.searchDelay ?? 400);
  };

  if(initialState.botId) loadBotUsername(initialState.botId, true);

  const controller: ChatAutomationController = {
    getSnapshot,

    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },

    hasChanges,

    updateBotQuery(query) {
      search = {...search, query, editingBotQuery: true};
      scheduleSearch();
    },

    selectBot(userId) {
      const normalizedQuery = normalizeBusinessBotUsername(search.query);
      if(normalizedQuery) search = {...search, query: normalizedQuery};
      if(!isSameUserId(state.botId, userId)) {
        state = {
          ...state,
          botId: userId,
          rights: isSameUserId(persistedState.botId, userId) ?
            {...persistedState.rights} :
            makeRights()
        };
      }
      search = {...search, editingBotQuery: false, searchResults: [], searchFinished: false};
      emit();
      loadBotUsername(userId, false);
    },

    removeBot() {
      state = {...state, botId: undefined};
      search = {...search, editingBotQuery: false, query: ''};
      clearSearch();
      emit();
    },

    setRecipientMode(excludeSelected) {
      if(state.excludeSelected === excludeSelected) return;
      state = {
        ...state,
        ...changeChatAutomationRecipientMode(state, excludeSelected)
      };
      emit();
    },

    getRecipientSectionKinds() {
      return getChatAutomationRecipientSectionKinds(state.excludeSelected);
    },

    getRecipientSummary(kind, translate) {
      const usesPrimarySelection = kind === 'included' || state.excludeSelected;
      const userIds = usesPrimarySelection ? state.userIds : state.excludedUserIds;
      const categoryKeys = usesPrimarySelection ?
        getChatAutomationRecipientCategoryKeys(!state.excludeSelected) : [];
      const categories = categoryKeys
      .filter((key) => state.categories[key])
      .map((key) => translate(CHAT_AUTOMATION_RECIPIENT_CATEGORIES.find((category) => category.key === key)!.text));
      const parts = [
        userIds.length ? translate('Users', [userIds.length]) : null,
        ...categories
      ].filter(Boolean) as string[];
      return parts.length ? join(parts, false) as unknown as string : translate('ChatAutomation.RecipientSummaryEmpty');
    },

    getPickerOptions(excludeUsersOnly) {
      const editIncluded = !state.excludeSelected;
      const categoryKeys = getChatAutomationRecipientCategoryKeys(editIncluded, excludeUsersOnly);
      return {
        excludeUsersOnly,
        selectedUserIds: [...(excludeUsersOnly ? state.excludedUserIds : state.userIds)],
        selectedExtras: excludeUsersOnly ? [] : categoryKeys.filter((key) => state.categories[key]),
        categoryKeys
      };
    },

    applyRecipientSelection(excludeUsersOnly, peerIds, extras = new Set()) {
      const userIds = toUserIds(peerIds);
      if(excludeUsersOnly) {
        state = {
          ...state,
          userIds: excludeChatAutomationUserIds(state.userIds, userIds),
          excludedUserIds: userIds
        };
      } else {
        state = {
          ...state,
          userIds,
          categories: {
            existingChats: extras.has('existingChats'),
            newChats: extras.has('newChats'),
            contacts: extras.has('contacts'),
            nonContacts: extras.has('nonContacts')
          },
          excludedUserIds: excludeChatAutomationUserIds(state.excludedUserIds, userIds)
        };
      }
      emit();
    },

    async setRights(rights, confirm) {
      if(confirmingPermissions) return false;
      const previousRights = {...state.rights};
      const enabled = CHAT_AUTOMATION_RIGHT_KEYS.filter((key) => !previousRights[key] && rights[key]);
      const enabledGroups = new Set(enabled.map((key) => CHAT_AUTOMATION_RIGHT_GROUPS.find((group) => group.rights.some((right) => right.key === key))));
      const warningKey = enabled.length > 1 && enabledGroups.size === 1 ?
        [...enabledGroups][0]?.warning :
        enabled.map(getWarningKey).find(Boolean);
      if(!warningKey) {
        state = {...state, rights: {...rights}};
        emit();
        return true;
      }

      confirmingPermissions = true;
      emit();
      try {
        if(!await confirm(warningKey)) return false;
        state = {...state, rights: {...rights}};
        return true;
      } finally {
        confirmingPermissions = false;
        emit();
      }
    },

    isGroupChecked(group) {
      return group.rights.every(({key}) => state.rights[key]);
    },

    isGroupFullySelected(group) {
      return group.rights.every(({key}) => state.rights[key]);
    },

    toggleGroup(group, confirm) {
      const checked = controller.isGroupChecked(group);
      const rights = {...state.rights};
      group.rights.forEach(({key}) => rights[key] = !checked);
      return controller.setRights(rights, confirm);
    },

    toggleRight(key, checked, confirm) {
      return controller.setRights({...state.rights, [key]: checked}, confirm);
    },

    save() {
      if(savePromise) return savePromise;
      if(!hasChanges()) return Promise.resolve(true);
      if(state.botId && !state.excludeSelected && !(
        state.userIds.length + Object.values(state.categories).filter(Boolean).length
      )) {
        options.onRecipientsEmpty?.();
        return Promise.reject(Object.assign(new Error('BUSINESS_RECIPIENTS_EMPTY'), {type: 'BUSINESS_RECIPIENTS_EMPTY'}));
      }

      saving = true;
      const snapshot = getStateSnapshot(state);
      const promise = options.managers.appBusinessManager.updateConnectedBot({
        botId: snapshot.botId,
        previousBotId: persistedState.botId,
        recipients: toBusinessBotRecipients(snapshot),
        rights: toRights(snapshot.rights)
      })
      .then(() => {
        persistedState = snapshot;
        const isCurrent = !hasChanges();
        if(isCurrent) options.onSaveSuccess?.();
        return isCurrent;
      })
      .catch((error) => {
        const typedError = error as ChatAutomationSaveError;
        options.onSaveError?.(typedError);
        throw typedError;
      })
      .finally(() => {
        saving = false;
        if(savePromise === promise) savePromise = undefined;
        emit();
      });
      savePromise = promise;
      emit();
      return promise;
    },

    async confirmClose(confirmPendingBot, confirmUnsaved) {
      if(closeAttemptPending) throw new Error('CLOSE_ATTEMPT_PENDING');
      closeAttemptPending = true;
      navigationCloseRequested = true;
      try {
        if(search.editingBotQuery && (
          !!search.unsupportedUserId ||
          search.searchResults.some((userId) => !isSameUserId(userId, state.botId))
        )) await confirmPendingBot();
        const pendingSave = savePromise;
        if(pendingSave) {
          if(!await pendingSave) throw new Error('CHAT_AUTOMATION_CHANGED_DURING_SAVE');
        } else {
          await confirmUnsaved();
        }
      } catch(error) {
        navigationCloseRequested = false;
        throw error;
      } finally {
        closeAttemptPending = false;
      }
    },

    saveAndClose(close) {
      if(saving) return;
      navigationCloseRequested = false;
      void controller.save().then((isCurrent) => {
        if(isCurrent && !navigationCloseRequested) close();
      }, () => {});
    },

    dispose() {
      if(disposed) return;
      disposed = true;
      ++searchRequestId;
      if(searchTimer) clearTimeout(searchTimer);
      listeners.clear();
    }
  };

  return controller;
}
