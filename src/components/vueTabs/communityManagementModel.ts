import type {
  Chat,
  ChatFull,
  CommunityPeer,
  CommunityPeerRequest,
  User
} from '@layer';
import type {AvatarEditPayload} from '@components/avatarEdit';
import type Scrollable from '@components/scrollable';
import type SidebarSlider from '@components/slider';
import type {Middleware} from '@helpers/middleware';
import type {AppManagers} from '@lib/managers';
import type {UiManagers} from '@/vue/adapters/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {CommunityAddMode} from '@appManagers/utils/communities/communityAddMode';
import {getCommunityAddMode} from '@appManagers/utils/communities/communityAddMode';
import hasRights from '@appManagers/utils/chats/hasRights';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {
  COMMUNITY_TITLE_MAX_LENGTH,
  canSaveCommunityEdit,
  hasCommunityCreateChanges,
  hasCommunityEditChanges,
  saveCreatedCommunityFields,
  saveCurrentCommunityAvatar,
  type CommunityEditState,
  type SavedCommunityCreateState
} from '@components/communities/communityEditState';

export type CommunityManagementTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  scrollable: Scrollable,
  middleware: Middleware,
  slider: SidebarSlider,
  managers: AppManagers
};

export type CommunityManagementManagers = {
  appCommunitiesManager: Pick<UiManagers['appCommunitiesManager'],
    'getJoinedCommunities' |
    'createCommunity' |
    'getChatsToAdd' |
    'getBotsToAdd' |
    'canManageLinkedPeers' |
    'getPeersLimit' |
    'togglePeerLink' |
    'editDefaultBannedRightsMode' |
    'reloadCommunity' |
    'getPeerLinkRequests' |
    'togglePeerLinkRequestApproval' |
    'toggleAllPeerLinkRequestApproval'
  >,
  appChatsManager: Pick<UiManagers['appChatsManager'],
    'getChat' |
    'editTitle' |
    'editPhoto' |
    'delete'
  >,
  appProfileManager: Pick<UiManagers['appProfileManager'], 'getChatFull'>
};

export type CommunityChatVisibility = 'visible' | 'hidden';
export type CommunityChatSettingsMode = 'settings' | 'add';
export type CommunityPeerKind = 'bot' | 'channel' | 'group';

export type AddGroupToCommunityPayload = {
  peerId: PeerId
};

export type CreateCommunityPayload = {
  peerId: PeerId
};

export type CommunityChatSettingsPayload = {
  communityId?: ChatId,
  peerId: PeerId,
  mode?: CommunityChatSettingsMode,
  initialVisibility?: CommunityChatVisibility,
  onSave?: (visibility: CommunityChatVisibility) => MaybePromise<void>,
  returnToEditChat?: boolean,
  returnToEditCommunity?: boolean
};

export type EditCommunityPayload = {
  communityId: ChatId
};

export type AddChatToCommunityPayload = {
  communityId: ChatId
};

export type CommunityPendingRequestsPayload = {
  communityId: ChatId
};

export type CommunitySettingsReturnTarget = 'editChat' | 'editCommunity';

export type CommunityNavigation = {
  openCreateCommunity?: (peerId: PeerId) => MaybePromise<void>,
  openCommunityChatSettings?: (options: CommunityChatSettingsPayload) => MaybePromise<void>,
  openEditCommunity?: (communityId: ChatId) => MaybePromise<void>,
  openAddChatToCommunity?: (communityId: ChatId) => MaybePromise<void>,
  openNewGroup?: (options: {
    onCreate: (chatId: ChatId) => MaybePromise<void>
  }) => MaybePromise<void>,
  openNewChannel?: (options: {
    onCreate: (chatId: ChatId) => MaybePromise<void>
  }) => MaybePromise<void>,
  createEditCommunityTab?: (communityId: ChatId) => unknown,
  closeTo?: (target: CommunitySettingsReturnTarget) => MaybePromise<boolean>,
  openAdministrators?: (communityId: ChatId) => MaybePromise<void>,
  openRemovedUsers?: (communityId: ChatId) => MaybePromise<void>,
  openPendingRequests?: (communityId: ChatId) => MaybePromise<void>,
  openLinkedChat?: (options: {
    communityId: ChatId,
    peerId: PeerId,
    linked: CommunityPeer,
    joiningPeerIds: Set<PeerId>
  }) => MaybePromise<void>,
  removeLinkedChat?: (options: {
    communityId: ChatId,
    peerId: PeerId
  }) => MaybePromise<boolean>,
  sliceToEditChat?: (editCommunityTab: unknown) => MaybePromise<void>
};

export type CommunityPeerPresentation = {
  kind: CommunityPeerKind,
  titleKey: 'Community.AddBot' | 'Community.AddChannel' | 'Community.AddGroup',
  descriptionKey: 'Community.BotDescription' | 'Community.ChannelDescription' | 'Community.Description',
  suggestionKey: 'Community.AddBotConfirm' | 'Community.AddChannelConfirm' | 'Community.AddGroupConfirm',
  addedKey: 'Community.BotAdded' | 'Community.ChannelAdded' | 'Community.GroupAdded'
};

export function getCommunityPeerKind(peer?: Chat | User): CommunityPeerKind {
  if(peer?._ === 'user' && peer.pFlags.bot) {
    return 'bot';
  }
  if(peer?._ === 'channel' && peer.pFlags.broadcast) {
    return 'channel';
  }
  return 'group';
}

export function getCommunityPeerPresentation(peer?: Chat | User): CommunityPeerPresentation {
  const kind = getCommunityPeerKind(peer);
  if(kind === 'bot') {
    return {
      kind,
      titleKey: 'Community.AddBot',
      descriptionKey: 'Community.BotDescription',
      suggestionKey: 'Community.AddBotConfirm',
      addedKey: 'Community.BotAdded'
    };
  }
  if(kind === 'channel') {
    return {
      kind,
      titleKey: 'Community.AddChannel',
      descriptionKey: 'Community.ChannelDescription',
      suggestionKey: 'Community.AddChannelConfirm',
      addedKey: 'Community.ChannelAdded'
    };
  }
  return {
    kind,
    titleKey: 'Community.AddGroup',
    descriptionKey: 'Community.Description',
    suggestionKey: 'Community.AddGroupConfirm',
    addedKey: 'Community.GroupAdded'
  };
}

export type CommunityChatSettingsSaveOptions = {
  communityId?: ChatId,
  peerId: PeerId,
  mode: CommunityChatSettingsMode,
  visibility: CommunityChatVisibility,
  onSave?: (visibility: CommunityChatVisibility) => MaybePromise<void>,
  canManageLinkedPeers: (communityId: ChatId) => MaybePromise<boolean>,
  togglePeerLink: (options: {
    communityId: ChatId,
    peerId: PeerId,
    action: CommunityChatVisibility
  }) => MaybePromise<{status: 'linked' | 'unlinked' | 'requested'}>,
  getPeersLimit: (isBot: boolean) => MaybePromise<number>,
  confirmSuggestion: (suggestionKey: CommunityPeerPresentation['suggestionKey']) => Promise<boolean>,
  suggestionKey: CommunityPeerPresentation['suggestionKey'],
  showPeersLimit: (limit: number, isBot: boolean) => void,
  returnToEditChat?: boolean,
  returnToEditCommunity?: boolean,
  closeTo?: (target: CommunitySettingsReturnTarget) => MaybePromise<boolean>,
  close: () => unknown,
  notify: (key: 'Community.RequestSent' | 'Community.BotAdded' | 'Community.ChannelAdded' | 'Community.GroupAdded' | 'Error.AnError') => void,
  addedKey: 'Community.BotAdded' | 'Community.ChannelAdded' | 'Community.GroupAdded'
};

export async function saveCommunityChatSettings(
  options: CommunityChatSettingsSaveOptions
) {
  try {
    if(options.onSave) {
      await options.onSave(options.visibility);
    } else if(options.communityId) {
      if(
        !await options.canManageLinkedPeers(options.communityId) &&
        !await options.confirmSuggestion(options.suggestionKey)
      ) return false;
      const result = await options.togglePeerLink({
        communityId: options.communityId,
        peerId: options.peerId,
        action: options.visibility
      });
      options.notify(result.status === 'requested' ? 'Community.RequestSent' : options.addedKey);
    }

    const target = options.returnToEditChat ? 'editChat' :
      (options.returnToEditCommunity ? 'editCommunity' : undefined);
    if(target && await options.closeTo?.(target)) return true;
    options.close();
    return true;
  } catch(error) {
    if((error as ApiError).type === 'COMMUNITY_PEERS_TOO_MUCH') {
      try {
        const limit = await options.getPeersLimit(options.peerId.isUser());
        options.showPeersLimit(limit, options.peerId.isUser());
        return false;
      } catch(limitError) {
        console.error('load community peers limit error', limitError);
      }
    }
    options.notify('Error.AnError');
    throw error;
  }
}

export function validateCommunityTitle(title: string) {
  return !!title.trim() && [...title].length <= COMMUNITY_TITLE_MAX_LENGTH;
}

export type AddGroupSnapshot = {
  communities: Array<Chat.community | Chat.communityForbidden>,
  isLoading: boolean,
  isReady: boolean,
  error?: unknown
};

export type AddGroupController = {
  load: () => Promise<void>,
  subscribe: (listener: (snapshot: AddGroupSnapshot) => void) => () => void,
  getSnapshot: () => AddGroupSnapshot,
  dispose: () => void
};

export function createAddGroupController(options: {
  managers: Pick<CommunityManagementManagers['appCommunitiesManager'], 'getJoinedCommunities'>,
  profileManager: Pick<CommunityManagementManagers['appProfileManager'], 'getChatFull'>
}): AddGroupController {
  let snapshot: AddGroupSnapshot = {
    communities: [],
    isLoading: false,
    isReady: false
  };
  let disposed = false;
  const listeners = new Set<(snapshot: AddGroupSnapshot) => void>();
  const emit = () => {
    if(!disposed) listeners.forEach((listener) => listener(snapshot));
  };

  return {
    async load() {
      if(disposed || snapshot.isLoading) return;

      snapshot = {...snapshot, isLoading: true, error: undefined};
      emit();
      try {
        const communities = await options.managers.getJoinedCommunities();
        if(disposed) return;

        snapshot = {
          communities,
          isLoading: false,
          isReady: true
        };
        emit();
        void Promise.all(communities.map((community) => {
          return Promise.resolve(options.profileManager.getChatFull(community.id.toChatId()))
          .catch((): undefined => undefined);
        }));
      } catch(error) {
        if(disposed) return;
        snapshot = {
          ...snapshot,
          isLoading: false,
          isReady: true,
          error
        };
        emit();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}

export type CommunityCreateDraft = {
  title: string,
  visibility: CommunityChatVisibility,
  mode: CommunityAddMode,
  hasAvatarPreview: boolean
};

export type CommunityCreateController = {
  isSubmitting: () => boolean,
  submit: (draft: CommunityCreateDraft, uploadAvatar?: AvatarEditPayload) => Promise<boolean>,
  dispose: () => void
};

export function createCommunityCreateController(options: {
  peerId: PeerId,
  managers: Pick<CommunityManagementManagers['appCommunitiesManager'],
    'createCommunity' | 'togglePeerLink' | 'editDefaultBannedRightsMode'
  > & {
    appChatsManager: Pick<CommunityManagementManagers['appChatsManager'], 'editTitle' | 'editPhoto'>
  },
  isAlive: () => boolean,
  openEditCommunity: (communityId: ChatId) => MaybePromise<void>,
  sliceToEditChat?: (editCommunityTab: unknown) => MaybePromise<void>,
  createEditCommunityTab?: (communityId: ChatId) => unknown,
  notify: (key: 'Community.RequestSent' | 'Community.Created' | 'Error.AnError') => void,
  onError?: (error: unknown) => void
}): CommunityCreateController {
  let createdCommunityId: ChatId | undefined;
  let savedState: SavedCommunityCreateState<CommunityChatVisibility> | undefined;
  let submitting = false;
  let disposed = false;

  return {
    isSubmitting: () => submitting,
    async submit(draft, uploadAvatar) {
      const trimmedTitle = draft.title.trim();
      if(disposed || submitting || !validateCommunityTitle(trimmedTitle)) {
        return false;
      }

      submitting = true;
      let didRequestPeerLink = false;
      try {
        if(!createdCommunityId) {
          const communityId = await options.managers.createCommunity({
            title: trimmedTitle,
            peerId: options.peerId,
            hidden: draft.visibility === 'hidden'
          });
          if(!options.isAlive()) return false;

          createdCommunityId = communityId;
          savedState = {
            title: trimmedTitle,
            visibility: draft.visibility
          };
        }

        if(!savedState || !createdCommunityId || !options.isAlive()) return false;
        const current = {
          title: draft.title,
          visibility: draft.visibility,
          mode: draft.mode
        };
        await saveCreatedCommunityFields({
          current,
          saved: savedState,
          saveTitle: (title) => {
            if(!options.isAlive()) return Promise.resolve();
            return options.managers.appChatsManager.editTitle(createdCommunityId!, title);
          },
          saveVisibility: async(visibility) => {
            if(!options.isAlive()) return;
            const result = await options.managers.togglePeerLink({
              communityId: createdCommunityId!,
              peerId: options.peerId,
              action: visibility
            });
            didRequestPeerLink ||= result.status === 'requested';
          },
          saveMode: (mode) => {
            if(!options.isAlive()) return Promise.resolve();
            return options.managers.editDefaultBannedRightsMode(createdCommunityId!, mode);
          }
        });

        if(!options.isAlive()) return false;
        let avatarPending = draft.hasAvatarPreview;
        if(avatarPending && uploadAvatar) {
          await saveCurrentCommunityAvatar({
            getPayload: () => uploadAvatar,
            save: (upload) => options.managers.appChatsManager.editPhoto(createdCommunityId!, upload),
            clear: () => {
              avatarPending = false;
              uploadAvatar = undefined;
            }
          });
        }

        if(!options.isAlive()) return false;
        if(hasCommunityCreateChanges({
          title: draft.title,
          visibility: draft.visibility,
          mode: draft.mode
        }, savedState) || avatarPending) {
          return false;
        }

        options.notify(didRequestPeerLink ? 'Community.RequestSent' : 'Community.Created');
        await options.openEditCommunity(createdCommunityId);
        if(options.isAlive() && options.sliceToEditChat && options.createEditCommunityTab) {
          await options.sliceToEditChat(options.createEditCommunityTab(createdCommunityId));
        }
        return true;
      } catch(error) {
        if(options.isAlive()) {
          options.onError?.(error);
          options.notify('Error.AnError');
        }
        return false;
      } finally {
        submitting = false;
      }
    },
    dispose() {
      disposed = true;
    }
  };
}

export type CommunityEditSnapshot = {
  community: Chat.community | Chat.communityForbidden,
  full: ChatFull.communityFull
};

export type CommunityEditPermissions = {
  canEditInfo: boolean,
  canManageChats: boolean,
  canDeleteCommunity: boolean
};

export function getCommunityEditPermissions(
  community: Chat.community | Chat.communityForbidden
): CommunityEditPermissions {
  const hasPermission = (permission: Parameters<typeof hasRights>[1]) => {
    return hasRights(community, permission);
  };
  return {
    canEditInfo: hasPermission('change_info'),
    canManageChats: hasPermission('manage_linked_peers'),
    canDeleteCommunity: community._ === 'community' && !!community.pFlags.creator
  };
}

export function getCommunityEditInitialState(
  community: Chat.community | Chat.communityForbidden
): Pick<CommunityEditState, 'savedTitle' | 'title' | 'savedMode' | 'mode'> {
  const savedMode = getCommunityAddMode(
    community._ === 'community' ? community.default_banned_rights : undefined
  );
  return {
    savedTitle: community.title,
    title: community.title,
    savedMode,
    mode: savedMode
  };
}

export function getCommunityEditChanges(options: {
  title: string,
  savedTitle: string,
  mode: CommunityAddMode,
  savedMode: CommunityAddMode,
  hasAvatarPreview: boolean,
  permissions: CommunityEditPermissions,
  saving?: boolean
}) {
  const state: CommunityEditState = {
    title: options.title,
    savedTitle: options.savedTitle,
    mode: options.mode,
    savedMode: options.savedMode,
    hasAvatarPreview: options.hasAvatarPreview
  };
  const permissions = {
    canEditInfo: options.permissions.canEditInfo,
    canManageChats: options.permissions.canManageChats
  };
  return {
    dirty: hasCommunityEditChanges({...state, ...permissions}),
    canSave: canSaveCommunityEdit({...state, ...permissions, saving: !!options.saving})
  };
}

export type CommunityEditController = {
  load: () => Promise<CommunityEditSnapshot>,
  save: (options: {
    communityId: ChatId,
    title: string,
    savedTitle: string,
    mode: CommunityAddMode,
    savedMode: CommunityAddMode,
    hasAvatarPreview: boolean,
    permissions: CommunityEditPermissions,
    uploadAvatar?: AvatarEditPayload
  }) => Promise<{savedTitle: string, savedMode: CommunityAddMode, avatarSaved: boolean}>,
  delete: (communityId: ChatId) => Promise<void>,
  dispose: () => void
};

export function createCommunityEditController(options: {
  communityId: ChatId,
  managers: CommunityManagementManagers,
  onError?: (error: unknown) => void,
  notify: (key: 'Community.Deleted' | 'Error.AnError') => void,
  close: () => unknown
}): CommunityEditController {
  let disposed = false;
  return {
    async load() {
      let community = await options.managers.appChatsManager.getChat(options.communityId) as Chat.community | Chat.communityForbidden;
      if(community?._ !== 'community' && community?._ !== 'communityForbidden') {
        await options.managers.appCommunitiesManager.reloadCommunity(options.communityId, false);
        community = await options.managers.appChatsManager.getChat(options.communityId) as Chat.community | Chat.communityForbidden;
      }
      const full = await options.managers.appProfileManager.getChatFull(options.communityId) as ChatFull.communityFull;
      if(community?._ !== 'community' && community?._ !== 'communityForbidden' || full?._ !== 'communityFull') {
        throw new Error('Community data is unavailable');
      }
      return {community, full};
    },
    async save(saveOptions) {
      if(disposed) return {
        savedTitle: saveOptions.savedTitle,
        savedMode: saveOptions.savedMode,
        avatarSaved: false
      };
      const {permissions} = saveOptions;
      const changes = getCommunityEditChanges(saveOptions);
      if(!changes.canSave) {
        return {
          savedTitle: saveOptions.savedTitle,
          savedMode: saveOptions.savedMode,
          avatarSaved: false
        };
      }

      let savedTitle = saveOptions.savedTitle;
      let savedMode = saveOptions.savedMode;
      let avatarSaved = false;
      try {
        if(permissions.canEditInfo && saveOptions.title.trim() !== savedTitle) {
          await options.managers.appChatsManager.editTitle(options.communityId, saveOptions.title.trim());
          savedTitle = saveOptions.title.trim();
        }
        if(permissions.canManageChats && saveOptions.mode !== savedMode) {
          await options.managers.appCommunitiesManager.editDefaultBannedRightsMode(
            options.communityId,
            saveOptions.mode
          );
          savedMode = saveOptions.mode;
        }
        if(permissions.canEditInfo && saveOptions.hasAvatarPreview && saveOptions.uploadAvatar) {
          await saveCurrentCommunityAvatar({
            getPayload: () => saveOptions.uploadAvatar,
            save: (upload) => options.managers.appChatsManager.editPhoto(options.communityId, upload),
            clear: () => {
              avatarSaved = true;
              saveOptions.uploadAvatar = undefined;
            }
          });
        }
        return {savedTitle, savedMode, avatarSaved};
      } catch(error) {
        options.onError?.(error);
        options.notify('Error.AnError');
        throw error;
      }
    },
    async delete(communityId) {
      if(disposed) return;
      try {
        await options.managers.appChatsManager.delete(communityId);
        options.notify('Community.Deleted');
        options.close();
      } catch(error) {
        options.onError?.(error);
        options.notify('Error.AnError');
        throw error;
      }
    },
    dispose() {
      disposed = true;
    }
  };
}

export function filterCommunityCandidates(
  chats: Chat[],
  bots: User[],
  query: string
): PeerId[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const matches = (parts: Array<string | undefined>) => {
    return !normalizedQuery || parts
    .filter((part): part is string => !!part)
    .some((part) => part.toLocaleLowerCase().includes(normalizedQuery));
  };
  const chatPeerIds = chats
  .filter((chat): chat is Chat.channel => chat._ === 'channel' && matches([chat.title]))
  .map((chat) => chat.id.toPeerId(true));
  const botPeerIds = bots
  .filter((bot): bot is User.user => bot._ === 'user' && matches([
    bot.first_name,
    bot.last_name,
    bot.username
  ]))
  .map((bot) => bot.id.toPeerId(false));
  return [...chatPeerIds, ...botPeerIds];
}

export type CommunityCandidatesController = {
  load: () => Promise<void>,
  getPeerIds: (query: string) => PeerId[],
  dispose: () => void
};

export function createCommunityCandidatesController(options: {
  managers: Pick<CommunityManagementManagers['appCommunitiesManager'], 'getChatsToAdd' | 'getBotsToAdd'>
}): CommunityCandidatesController {
  let chats: Chat[] = [];
  let bots: User[] = [];
  let disposed = false;
  let promise: Promise<void> | undefined;
  return {
    load() {
      if(promise) return promise;
      promise = Promise.all([
        options.managers.getChatsToAdd(),
        options.managers.getBotsToAdd()
      ]).then(([nextChats, nextBots]) => {
        if(disposed) return;
        chats = nextChats;
        bots = nextBots;
      });
      return promise;
    },
    getPeerIds(query) {
      return filterCommunityCandidates(chats, bots, query);
    },
    dispose() {
      disposed = true;
    }
  };
}

export type CommunityPendingRequestsState = {
  loaded: boolean,
  totalCount: number,
  requests: CommunityPeerRequest[],
  nextOffset?: string
};

export type CommunityPendingRequestsSnapshot = {
  community?: Chat.community | Chat.communityForbidden,
  state?: CommunityPendingRequestsState,
  visibleRequests: CommunityPeerRequest[],
  loading: boolean,
  loadingMore: boolean,
  loadFailed: boolean,
  bulkWorking: boolean,
  retrying: boolean,
  onlyAdminsCanAdd: boolean
};

type PendingUndoOptions = {
  reject: boolean,
  onCommit: () => void,
  onUndo: () => void
};

export type CommunityPendingRequestsController = {
  start: () => Promise<void>,
  retry: () => Promise<void>,
  loadMore: () => Promise<void>,
  stage: (request: CommunityPeerRequest, reject: boolean) => void,
  applyAll: (reject: boolean) => Promise<void>,
  subscribe: (listener: (snapshot: CommunityPendingRequestsSnapshot) => void) => () => void,
  getSnapshot: () => CommunityPendingRequestsSnapshot,
  dispose: () => void
};

export function getVisibleCommunityRequests(
  state: CommunityPendingRequestsState | undefined,
  stagedPeerIds: Set<PeerId>
) {
  return (state?.requests || []).filter((request) => !stagedPeerIds.has(getPeerId(request.peer)));
}

export function createCommunityPendingRequestsController(options: {
  communityId: ChatId,
  managers: Pick<CommunityManagementManagers['appCommunitiesManager'],
    'getPeerLinkRequests' | 'togglePeerLinkRequestApproval' | 'toggleAllPeerLinkRequestApproval'
  > & {
    appChatsManager: Pick<CommunityManagementManagers['appChatsManager'], 'getChat'>
  },
  initialCommunity?: Chat.community | Chat.communityForbidden,
  initialState?: CommunityPendingRequestsState,
  confirmAll: (reject: boolean, count: number) => Promise<boolean>,
  showUndo: (options: PendingUndoOptions) => void,
  showError: (error: ApiError, request?: CommunityPeerRequest) => MaybePromise<void>,
  notify: (key: 'Community.RequestsLoadFailed' | 'Community.RequestsDeclined' | 'Community.RequestsAdded') => void,
  close: () => unknown
}): CommunityPendingRequestsController {
  let disposed = false;
  let activeAction: {
    peerId: PeerId,
    request: CommunityPeerRequest,
    reject: boolean,
    canceled: boolean,
    committed: boolean
  } | undefined;
  const commits = new Set<Promise<void>>();
  const stagedPeerIds = new Set<PeerId>();
  const listeners = new Set<(snapshot: CommunityPendingRequestsSnapshot) => void>();
  let community = options.initialCommunity;
  let state = options.initialState;
  let snapshot: CommunityPendingRequestsSnapshot = {
    community,
    state,
    visibleRequests: getVisibleCommunityRequests(state, stagedPeerIds),
    loading: !state,
    loadingMore: false,
    loadFailed: false,
    bulkWorking: false,
    retrying: false,
    onlyAdminsCanAdd: !!community && community._ === 'community' && !!community.default_banned_rights?.pFlags.manage_linked_peers
  };

  const emit = () => {
    snapshot = {
      ...snapshot,
      community,
      state,
      visibleRequests: getVisibleCommunityRequests(state, stagedPeerIds),
      onlyAdminsCanAdd: !!community && community._ === 'community' && !!community.default_banned_rights?.pFlags.manage_linked_peers
    };
    if(!disposed) listeners.forEach((listener) => listener(snapshot));
  };

  const commit = (action: NonNullable<typeof activeAction>) => {
    if(action.canceled || action.committed) return Promise.resolve();
    action.committed = true;
    if(activeAction === action) activeAction = undefined;
    const promise = options.managers.togglePeerLinkRequestApproval({
      communityId: options.communityId,
      peerId: action.peerId,
      reject: action.reject
    })
    .catch((error) => options.showError(error as ApiError, action.request))
    .then<void>(() => {})
    .finally(() => {
      commits.delete(promise);
      stagedPeerIds.delete(action.peerId);
      emit();
    });
    commits.add(promise);
    return promise;
  };

  const load = async() => {
    if(disposed) return;
    snapshot = {...snapshot, loading: true, retrying: true, loadFailed: false};
    emit();
    try {
      const [nextCommunity, result] = await Promise.all([
        community ? Promise.resolve(community) : options.managers.appChatsManager.getChat(options.communityId),
        options.managers.getPeerLinkRequests({communityId: options.communityId})
      ]);
      if(disposed) return;
      community = nextCommunity as Chat.community | Chat.communityForbidden;
      state = {
        loaded: true,
        totalCount: result.total_count,
        requests: result.requests,
        nextOffset: result.next_offset
      };
      snapshot = {...snapshot, loading: false, retrying: false, loadFailed: false};
      emit();
    } catch(error) {
      if(disposed) return;
      snapshot = {...snapshot, loading: false, retrying: false, loadFailed: true};
      emit();
      options.notify('Community.RequestsLoadFailed');
      throw error;
    }
  };

  return {
    start: async() => {
      if(state) {
        emit();
        return;
      }
      await load();
    },
    retry: load,
    async loadMore() {
      if(disposed || !state?.nextOffset || snapshot.loadingMore) return;
      snapshot = {...snapshot, loadingMore: true};
      emit();
      try {
        const result = await options.managers.getPeerLinkRequests({
          communityId: options.communityId,
          offset: state.nextOffset
        });
        if(disposed) return;
        const known = new Set(state.requests.map((request) => getPeerId(request.peer)));
        state = {
          ...state,
          requests: state.requests.concat(result.requests.filter((request) => {
            const peerId = getPeerId(request.peer);
            if(known.has(peerId)) return false;
            known.add(peerId);
            return true;
          })),
          totalCount: result.total_count,
          nextOffset: result.next_offset
        };
      } catch(error) {
        if(!disposed) {
          options.notify('Community.RequestsLoadFailed');
          await options.showError(error as ApiError);
        }
      } finally {
        snapshot = {...snapshot, loadingMore: false};
        emit();
      }
    },
    stage(request, reject) {
      const peerId = getPeerId(request.peer);
      if(disposed || stagedPeerIds.has(peerId)) return;
      if(activeAction) void commit(activeAction);
      const action = {
        peerId,
        request,
        reject,
        canceled: false,
        committed: false
      };
      activeAction = action;
      stagedPeerIds.add(peerId);
      emit();
      options.showUndo({
        reject,
        onCommit: () => void commit(action),
        onUndo: () => {
          if(action.committed) return;
          action.canceled = true;
          if(activeAction === action) activeAction = undefined;
          stagedPeerIds.delete(peerId);
          emit();
        }
      });
    },
    async applyAll(reject) {
      if(disposed || snapshot.bulkWorking) return;
      const count = state?.totalCount || snapshot.visibleRequests.length;
      if(!await options.confirmAll(reject, count)) return;
      snapshot = {...snapshot, bulkWorking: true};
      emit();
      try {
        if(activeAction) void commit(activeAction);
        await Promise.all([...commits]);
        await options.managers.toggleAllPeerLinkRequestApproval(options.communityId, reject);
        options.close();
        options.notify(reject ? 'Community.RequestsDeclined' : 'Community.RequestsAdded');
      } catch(error) {
        await options.showError(error as ApiError);
      } finally {
        snapshot = {...snapshot, bulkWorking: false};
        emit();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    dispose() {
      if(disposed) return;
      if(activeAction) void commit(activeAction);
      disposed = true;
      listeners.clear();
    }
  };
}
