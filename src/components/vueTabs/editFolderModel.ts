import type {DialogFilter, ExportedChatlistInvite, TextWithEntities} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import type {MyDialogFilter} from '@lib/storages/filters';
import copy from '@helpers/object/copy';
import deepEqual from '@helpers/object/deepEqual';
import trimRichText from '@lib/richTextProcessor/trimRichText';
import {createEmptyFolder} from '@components/vueTabs/chatFoldersModel';
import type {Middleware} from '@helpers/middleware';
import type ListenerSetter from '@helpers/listenerSetter';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {IncludedChatsFilter, IncludedChatsType} from '@components/vueTabs/includedChatsModel';
import type {LegacyAnimationData} from '@components/vueTabs/legacyAnimation';

export type EditFolderPayload = {
  animationData?: LegacyAnimationData,
  initFilter?: MyDialogFilter
};

export type EditFolderManagers = {
  filtersStorage: {
    reloadMissingPeerIds: (filterId: number, type?: 'pinned_peers' | 'include_peers' | 'exclude_peers') => MaybePromise<unknown>,
    getExportedInvites: (filterId: number) => MaybePromise<ExportedChatlistInvite[]>,
    createDialogFilter: (filter: MyDialogFilter) => MaybePromise<DialogFilter>,
    updateDialogFilter: (filter: MyDialogFilter) => MaybePromise<DialogFilter>,
    exportChatlistInvite: (filter: DialogFilter.dialogFilterChatlist) => MaybePromise<{
      filter: MyDialogFilter,
      invite: ExportedChatlistInvite
    }>,
    deleteExportedInvite: (filterId: number, slug: string) => MaybePromise<unknown>
  },
  apiManager: {
    getLimit: (key: 'chatlistInvites', premium?: boolean) => MaybePromise<number>
  }
};

export type EditFolderTabBridge = VueTabBridge & {
  container: HTMLElement,
  header: HTMLElement,
  title: HTMLElement,
  middleware: Middleware,
  listenerSetter: ListenerSetter,
  managers: EditFolderManagers
};

export type EditFolderNavigation = {
  openIncludedChats: (
    filter: IncludedChatsFilter,
    type: IncludedChatsType,
    onSetFilter: (filter: IncludedChatsFilter) => void
  ) => MaybePromise<void>,
  openSharedFolder: (filter: DialogFilter.dialogFilterChatlist, invite?: ExportedChatlistInvite) => MaybePromise<void>
};

export type EditFolderValidationError = 'name' | 'include' | 'types' | 'excluded' | undefined;

export type EditFolderSnapshot = {
  filter: MyDialogFilter,
  originalFilter: MyDialogFilter,
  isReady: boolean,
  isNew: boolean,
  isDirty: boolean,
  isSaving: boolean,
  isDeleting: boolean,
  includeCategoryKeys: string[],
  excludeCategoryKeys: string[],
  excludedPeersVisible: boolean,
  invites: ExportedChatlistInvite[],
  inviteLimit: number,
  invitePremiumLimit: number,
  validationError: EditFolderValidationError
};

export type EditFolderController = {
  getSnapshot: () => EditFolderSnapshot,
  subscribe: (listener: (snapshot: EditFolderSnapshot) => void) => () => void,
  load: () => Promise<void>,
  setTitle: (title: string) => void,
  setTitleValue: (title: TextWithEntities) => void,
  toggleCategory: (key: string) => void,
  setFilter: (filter: MyDialogFilter) => void,
  validate: () => EditFolderValidationError,
  save: () => Promise<MyDialogFilter | undefined>,
  deleteFolder: () => Promise<void>,
  createInvite: () => Promise<ExportedChatlistInvite | undefined>,
  deleteInvite: (invite: ExportedChatlistInvite) => Promise<void>,
  dispose: () => void
};

const INCLUDE_CATEGORIES = ['contacts', 'non_contacts', 'groups', 'broadcasts', 'bots'];
const EXCLUDE_CATEGORIES = ['exclude_muted', 'exclude_archived', 'exclude_read'];

function getDialogFilter(filter: MyDialogFilter) {
  return filter as DialogFilter.dialogFilter;
}

function getCategoryKeys(filter: MyDialogFilter, keys: string[]) {
  const flags = getDialogFilter(filter).pFlags || {};
  return keys.filter((key) => !!flags[key as keyof typeof flags]);
}

function getPeerCount(filter: MyDialogFilter) {
  const dialogFilter = getDialogFilter(filter);
  return (dialogFilter.includePeerIds?.length || dialogFilter.include_peers?.length || 0);
}

function sameFilter(left: MyDialogFilter, right: MyDialogFilter) {
  return deepEqual(
    {...left, updatedTime: 0, localId: 0},
    {...right, updatedTime: 0, localId: 0}
  );
}

export function createEditFolderController(options: {
  payload: EditFolderPayload,
  managers: EditFolderManagers,
  deleteFolder: (filterId: number) => MaybePromise<void>
}): EditFolderController {
  const listeners = new Set<(snapshot: EditFolderSnapshot) => void>();
  let disposed = false;
  let filter = copy(options.payload.initFilter || createEmptyFolder());
  let originalFilter = copy(filter);
  let isReady = false;
  let isNew = !filter.id;
  let isSaving = false;
  let isDeleting = false;
  let invites: ExportedChatlistInvite[] = [];
  let inviteLimit = 0;
  let invitePremiumLimit = 0;
  let validationError: EditFolderValidationError;

  const save = async() => {
    const error = validate();
    validationError = error;
    emit();
    if(error || isSaving) return undefined;

    setBusy(true, false);
    try {
      const saved = await (isNew ?
        options.managers.filtersStorage.createDialogFilter(filter) :
        options.managers.filtersStorage.updateDialogFilter(filter)) as MyDialogFilter;
      filter = copy(saved || filter);
      originalFilter = copy(filter);
      isNew = false;
      validationError = undefined;
      emit();
      return filter;
    } finally {
      setBusy(false, false);
    }
  };

  const getSnapshot = (): EditFolderSnapshot => ({
    filter,
    originalFilter,
    isReady,
    isNew,
    isDirty: !sameFilter(originalFilter, filter),
    isSaving,
    isDeleting,
    includeCategoryKeys: getCategoryKeys(filter, INCLUDE_CATEGORIES),
    excludeCategoryKeys: getCategoryKeys(filter, EXCLUDE_CATEGORIES),
    excludedPeersVisible: filter._ !== 'dialogFilterChatlist',
    invites: invites.slice(),
    inviteLimit,
    invitePremiumLimit,
    validationError
  });

  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const setBusy = (saving: boolean, deleting: boolean) => {
    isSaving = saving;
    isDeleting = deleting;
    emit();
  };

  const validate = (): EditFolderValidationError => {
    if(!filter.title.text.trim()) return 'name';
    if(!getPeerCount(filter) && !getCategoryKeys(filter, INCLUDE_CATEGORIES).length) return 'include';
    return undefined;
  };

  const setFilter = (nextFilter: MyDialogFilter) => {
    filter = copy(nextFilter);
    validationError = undefined;
    emit();
  };

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    async load() {
      const reloads = isNew ? [] : [
        options.managers.filtersStorage.reloadMissingPeerIds(filter.id, 'pinned_peers'),
        options.managers.filtersStorage.reloadMissingPeerIds(filter.id, 'include_peers'),
        options.managers.filtersStorage.reloadMissingPeerIds(filter.id, 'exclude_peers')
      ];
      const invitesPromise: Promise<ExportedChatlistInvite[]> = Promise.resolve(options.managers.filtersStorage.getExportedInvites(filter.id)).catch((error: ApiError): ExportedChatlistInvite[] => {
        if(error.type === 'FILTER_NOT_SUPPORTED') return [] as ExportedChatlistInvite[];
        throw error;
      });
      const [limit, premiumLimit, loadedInvites] = await Promise.all([
        options.managers.apiManager.getLimit('chatlistInvites'),
        options.managers.apiManager.getLimit('chatlistInvites', true),
        invitesPromise,
        ...reloads
      ]);
      if(disposed) return;
      inviteLimit = limit;
      invitePremiumLimit = premiumLimit;
      invites = loadedInvites;
      if(!isNew) {
        originalFilter = copy(filter);
      }
      isReady = true;
      emit();
    },
    setTitle(title) {
      filter.title = {_: 'textWithEntities', text: title.slice(0, 12), entities: []};
      validationError = undefined;
      emit();
    },
    setTitleValue(title) {
      filter.title = {
        ...copy(title),
        ...trimRichText(title.text || '', title.entities || [])
      };
      validationError = undefined;
      emit();
    },
    toggleCategory(key) {
      const flags = getDialogFilter(filter).pFlags || (getDialogFilter(filter).pFlags = {});
      const flag = key as keyof typeof flags;
      if(flags[flag]) delete flags[flag];
      else flags[flag] = true;
      validationError = undefined;
      emit();
    },
    setFilter,
    validate() {
      validationError = validate();
      emit();
      return validationError;
    },
    save,
    async deleteFolder() {
      if(isDeleting || isNew) return;
      setBusy(false, true);
      try {
        await options.deleteFolder(filter.id);
      } finally {
        setBusy(false, false);
      }
    },
    async createInvite() {
      if(isSaving || invites.length >= inviteLimit) return undefined;
      if(!filter.title.text.trim()) {
        validationError = 'name';
        emit();
        return undefined;
      }
      if(getCategoryKeys(filter, [...INCLUDE_CATEGORIES, ...EXCLUDE_CATEGORIES]).length) {
        validationError = 'types';
        emit();
        return undefined;
      }
      if(getDialogFilter(filter).excludePeerIds?.length) {
        validationError = 'excluded';
        emit();
        return undefined;
      }

      const saved = await save();
      if(!saved) return undefined;
      setBusy(true, false);
      try {
        const exported = await options.managers.filtersStorage.exportChatlistInvite({
          ...getDialogFilter(filter),
          _: 'dialogFilterChatlist',
          pFlags: filter._ === 'dialogFilter' ? {has_my_invites: true} : getDialogFilter(filter).pFlags
        });
        filter = copy(exported.filter);
        originalFilter = copy(filter);
        isNew = false;
        invites = [...invites, exported.invite];
        validationError = undefined;
        emit();
        return exported.invite;
      } finally {
        setBusy(false, false);
      }
    },
    async deleteInvite(invite) {
      await options.managers.filtersStorage.deleteExportedInvite(filter.id, invite.url);
      invites = invites.filter((current) => current.url !== invite.url);
      emit();
    },
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
