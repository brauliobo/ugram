import type {
  Chat,
  ChatFull,
  ChatInviteImporter,
  ExportedChatInvite,
  MessagesExportedChatInvite,
  MessagesExportedChatInvites,
  User
} from '@layer';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import type {UiManagers} from '@/vue/adapters/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import {inviteTitle, isActiveInvite, type ChatInvite} from '@components/vueTabs/inviteLinkSharedModel';

export type {ChatInvite} from '@components/vueTabs/inviteLinkSharedModel';

type ChatInviteManager = UiManagers['appChatInvitesManager'];

export type ChatInviteLinksInit = {
  invites: MaybePromise<Awaited<ReturnType<ChatInviteManager['getExportedChatInvites']>>>,
  invitesRevoked: MaybePromise<Awaited<ReturnType<ChatInviteManager['getExportedChatInvites']>>>,
  adminsInvites?: MaybePromise<Awaited<ReturnType<ChatInviteManager['getAdminsWithInvites']>>>,
  chatFull: MaybePromise<ChatFull>
};

export type ChatInviteLinksPayload = {
  chatId: ChatId,
  adminId?: UserId,
  p?: ChatInviteLinksInit
};

export type ChatInviteLinksManagers = {
  appChatsManager: Pick<UiManagers['appChatsManager'], 'getChat'>,
  appProfileManager: Pick<UiManagers['appProfileManager'], 'getChatFull'>,
  appChatInvitesManager: Pick<UiManagers['appChatInvitesManager'],
    'getExportedChatInvites' |
    'getAdminsWithInvites' |
    'exportChatInvite' |
    'editExportedChatInvite' |
    'deleteExportedChatInvite' |
    'deleteRevokedExportedChatInvites'
  >
};

export type ChatInviteLinksTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  managers: import('@lib/managers').AppManagers,
  scrollable: {
    container: HTMLElement
  }
};

export type ChatInviteLinkActions = {
  copyLink?: (invite: ChatInvite) => MaybePromise<void>,
  shareLink?: (invite: ChatInvite) => MaybePromise<void>,
  editLink?: (invite: ChatInvite) => MaybePromise<void>,
  revokeLink?: (invite: ChatInvite) => MaybePromise<void>,
  deleteLink?: (invite: ChatInvite) => MaybePromise<void>
};

export type ChatInviteLinksNavigation = {
  openInvite: (invite: ChatInvite) => MaybePromise<void>,
  openEditor?: (invite: ChatInvite) => MaybePromise<void>,
  openAdmin?: (adminId: UserId) => MaybePromise<void>,
  createInvite?: () => MaybePromise<void>
};

export type ChatInviteRow = {
  invite: ChatInvite,
  revoked: boolean,
  title: string,
  joined: number,
  requested: number,
  expired: boolean,
  remaining?: number
};

export type ChatInviteLinksSnapshot = {
  isLoading: boolean,
  isSaving: boolean,
  filter: string,
  chat?: Chat,
  primaryInvite?: ChatInvite,
  active: ChatInviteRow[],
  revoked: ChatInviteRow[],
  admins: Array<{id: UserId, invitesCount: number}>,
  error?: unknown
};

export type ChatInviteLinksController = {
  getSnapshot: () => ChatInviteLinksSnapshot,
  subscribe: (listener: (snapshot: ChatInviteLinksSnapshot) => void) => () => void,
  load: () => Promise<boolean>,
  setFilter: (filter: string) => void,
  getVisibleRows: (rows: ChatInviteRow[]) => ChatInviteRow[],
  createInvite: (draft: ChatInviteDraft) => Promise<ChatInvite | undefined>,
  editInvite: (invite: ChatInvite, draft: ChatInviteDraft) => Promise<ChatInvite | undefined>,
  revokeInvite: (invite: ChatInvite) => Promise<ChatInvite | undefined>,
  deleteInvite: (invite: ChatInvite) => Promise<boolean>,
  deleteAllRevoked: () => Promise<boolean>,
  dispose: () => void
};

export type ChatInviteDraft = {
  title?: string,
  expireDate?: number,
  usageLimit?: number,
  requestNeeded?: boolean,
  stars?: number
};

export type ChatInviteLinkPayload = {
  chatId: ChatId,
  chatInvite: ChatInvite,
  actions?: ChatInviteLinkActions,
  onUpdate?: (chatInvite: ChatInvite) => MaybePromise<void>
};

export type ChatInviteLinkManagers = {
  appChatsManager: Pick<UiManagers['appChatsManager'], 'hideChatJoinRequest'>,
  appChatInvitesManager: Pick<UiManagers['appChatInvitesManager'], 'getChatInviteImporters'>
};

export type ChatInviteLinkTabBridge = VueTabBridge & {
  container: HTMLElement,
  title: HTMLElement,
  managers: import('@lib/managers').AppManagers
};

export type ChatInviteLinkNavigation = {
  openPeer?: (peerId: PeerId) => MaybePromise<void>,
  openEditor?: (invite: ChatInvite) => MaybePromise<void>
};

export type ChatInviteImporterRow = {
  peerId: PeerId,
  title: string,
  username?: string,
  date: number,
  requested: boolean
};

export type ChatInviteLinkSnapshot = {
  rows: ChatInviteImporterRow[],
  isLoading: boolean,
  isEnd: boolean,
  query: string,
  actionPeerId?: PeerId,
  error?: unknown
};

export type ChatInviteLinkController = {
  getSnapshot: () => ChatInviteLinkSnapshot,
  subscribe: (listener: (snapshot: ChatInviteLinkSnapshot) => void) => () => void,
  load: (query?: string) => Promise<boolean>,
  loadMore: () => Promise<boolean>,
  toggleRequest: (peerId: PeerId, approved: boolean) => Promise<boolean>,
  dispose: () => void
};

function peerKey(peerId: PeerId) {
  return String(peerId);
}

function asChatInvite(value: ExportedChatInvite | undefined) {
  return value?._ === 'chatInviteExported' ? value : undefined;
}

function toRow(invite: ChatInvite, revoked: boolean): ChatInviteRow {
  const joined = invite.usage || 0;
  const requested = invite.requested || 0;
  const now = Math.floor(Date.now() / 1000);
  const expired = !!invite.expire_date && invite.expire_date <= now;
  const remaining = invite.usage_limit ? Math.max(0, invite.usage_limit - joined) : undefined;

  return {
    invite,
    revoked,
    title: inviteTitle(invite),
    joined,
    requested,
    expired,
    remaining
  };
}

function responseInvites(response: MessagesExportedChatInvites) {
  return response.invites
    .map((invite) => asChatInvite(invite))
    .filter((invite): invite is ChatInvite => !!invite);
}

function getPrimaryInvite(chat: Chat, chatFull: ChatFull, adminId: UserId | undefined, invites: ChatInvite[]) {
  if(adminId) return invites[0];
  if(getPeerActiveUsernames(chat).length || chatFull._ === 'communityFull') return undefined;
  return asChatInvite(chatFull.exported_invite);
}

function getUserTitle(user: User | undefined, peerId: PeerId) {
  if(!user || user._ === 'userEmpty') return String(peerId);
  return [user.first_name, user.last_name].filter(Boolean).join(' ') || String(peerId);
}

function createImporterRows(importers: ChatInviteImporter[], users: User[], requested: boolean) {
  return importers.map((importer) => {
    const peerId = (importer.user_id as UserId).toPeerId(false);
    const user = users.find((candidate) => String(candidate.id) === String(importer.user_id));
    return {
      peerId,
      title: getUserTitle(user, peerId),
      username: user && user._ !== 'userEmpty' ? user.username : undefined,
      date: importer.date,
      requested
    };
  });
}

export function createChatInviteLinksController(options: {
  payload: ChatInviteLinksPayload,
  managers: ChatInviteLinksManagers,
  onUpdate?: (invite: ChatInvite) => MaybePromise<void>
}): ChatInviteLinksController {
  const listeners = new Set<(snapshot: ChatInviteLinksSnapshot) => void>();
  let disposed = false;
  let isLoading = false;
  let isSaving = false;
  let filter = '';
  let chat: Chat | undefined;
  let primaryInvite: ChatInvite | undefined;
  let active: ChatInvite[] = [];
  let revoked: ChatInvite[] = [];
  let admins: Array<{id: UserId, invitesCount: number}> = [];
  let error: unknown;

  const getSnapshot = (): ChatInviteLinksSnapshot => ({
    isLoading,
    isSaving,
    filter,
    chat,
    primaryInvite,
    active: active.map((invite) => toRow(invite, false)),
    revoked: revoked.map((invite) => toRow(invite, true)),
    admins,
    error
  });

  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const replaceInvite = (previous: ChatInvite, next: ChatInvite) => {
    const replace = (items: ChatInvite[]) => items.map((invite) => invite.link === previous.link ? next : invite);
    active = replace(active);
    revoked = replace(revoked);
    if(primaryInvite?.link === previous.link) primaryInvite = next;
  };

  const runSave = async<T>(action: () => Promise<T>) => {
    if(disposed || isSaving) return undefined;
    isSaving = true;
    emit();
    try {
      return await action();
    } finally {
      isSaving = false;
      emit();
    }
  };

  return {
    getSnapshot,

    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },

    async load() {
      if(disposed) return false;
      isLoading = true;
      error = undefined;
      emit();
      try {
        const p = options.payload.p;
        const [loadedChat, chatFull, inviteResponse, revokedResponse, adminResponse] = await Promise.all([
          options.managers.appChatsManager.getChat(options.payload.chatId),
          p?.chatFull || options.managers.appProfileManager.getChatFull(options.payload.chatId),
          p?.invites || options.managers.appChatInvitesManager.getExportedChatInvites({chatId: options.payload.chatId, adminId: options.payload.adminId}),
          p?.invitesRevoked || options.managers.appChatInvitesManager.getExportedChatInvites({chatId: options.payload.chatId, adminId: options.payload.adminId, revoked: true}),
          options.payload.adminId || !options.payload.p?.adminsInvites ?
            (options.payload.adminId ? undefined : options.managers.appChatInvitesManager.getAdminsWithInvites(options.payload.chatId)) :
            options.payload.p.adminsInvites
        ]);

        if(disposed) return false;
        chat = loadedChat;
        const allActive = responseInvites(inviteResponse as MessagesExportedChatInvites);
        const allRevoked = responseInvites(revokedResponse as MessagesExportedChatInvites);
        primaryInvite = getPrimaryInvite(chat, chatFull as ChatFull, options.payload.adminId, allActive);
        active = allActive.filter((invite) => invite.link !== primaryInvite?.link);
        revoked = allRevoked;
        const loadedAdmins = adminResponse as Awaited<ReturnType<ChatInviteManager['getAdminsWithInvites']>> | undefined;
        admins = (loadedAdmins?.admins || []).map((admin) => ({
          id: admin.admin_id as UserId,
          invitesCount: admin.invites_count
        }));
        isLoading = false;
        emit();
        return true;
      } catch(nextError) {
        error = nextError;
        isLoading = false;
        emit();
        return false;
      }
    },

    setFilter(value) {
      filter = value;
      emit();
    },

    getVisibleRows(rows) {
      const query = filter.trim().toLocaleLowerCase();
      if(!query) return rows;
      return rows.filter((row) => `${row.title} ${row.invite.link}`.toLocaleLowerCase().includes(query));
    },

    async createInvite(draft) {
      const result = await runSave(() => options.managers.appChatInvitesManager.exportChatInvite({
        chatId: options.payload.chatId,
        title: draft.title,
        expireDate: draft.expireDate,
        usageLimit: draft.usageLimit,
        requestNeeded: draft.requestNeeded,
        stars: draft.stars
      }));
      const invite = asChatInvite(result as ExportedChatInvite);
      if(invite) {
        active = [invite, ...active];
        await options.onUpdate?.(invite);
        emit();
      }
      return invite;
    },

    async editInvite(previous, draft) {
      const result = await runSave(() => options.managers.appChatInvitesManager.editExportedChatInvite({
        chatId: options.payload.chatId,
        link: previous.link,
        expireDate: draft.expireDate,
        usageLimit: draft.usageLimit,
        requestNeeded: draft.requestNeeded,
        title: draft.title
      }));
      const invite = asChatInvite((result as MessagesExportedChatInvite).invite);
      if(invite) {
        replaceInvite(previous, invite);
        await options.onUpdate?.(invite);
        emit();
      }
      return invite;
    },

    async revokeInvite(invite) {
      const result = await runSave(() => options.managers.appChatInvitesManager.editExportedChatInvite({
        chatId: options.payload.chatId,
        link: invite.link,
        revoked: true
      }));
      const revokedInvite = asChatInvite((result as MessagesExportedChatInvite).invite);
      const replacement = asChatInvite((result as MessagesExportedChatInvite.messagesExportedChatInviteReplaced).new_invite);
      if(revokedInvite) {
        active = active.filter((candidate) => candidate.link !== invite.link);
        revoked = [revokedInvite, ...revoked.filter((candidate) => candidate.link !== invite.link)];
        if(primaryInvite?.link === invite.link) primaryInvite = replacement;
        await options.onUpdate?.(revokedInvite);
        emit();
      }
      return revokedInvite;
    },

    async deleteInvite(invite) {
      const result = await runSave(() => options.managers.appChatInvitesManager.deleteExportedChatInvite(
        options.payload.chatId,
        invite.link
      ));
      if(result === undefined && disposed) return false;
      revoked = revoked.filter((candidate) => candidate.link !== invite.link);
      active = active.filter((candidate) => candidate.link !== invite.link);
      emit();
      return true;
    },

    async deleteAllRevoked() {
      const result = await runSave(() => options.managers.appChatInvitesManager.deleteRevokedExportedChatInvites(
        options.payload.chatId,
        options.payload.adminId
      ));
      if(result === undefined && disposed) return false;
      revoked = [];
      emit();
      return true;
    },

    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}

export function createChatInviteLinkController(options: {
  payload: ChatInviteLinkPayload,
  managers: ChatInviteLinkManagers,
  navigation?: ChatInviteLinkNavigation,
  onError?: (error: unknown) => void
}): ChatInviteLinkController {
  const listeners = new Set<(snapshot: ChatInviteLinkSnapshot) => void>();
  let disposed = false;
  let rows: ChatInviteImporterRow[] = [];
  let isLoading = false;
  let isEnd = false;
  let query = '';
  let actionPeerId: PeerId | undefined;
  let generation = 0;

  const getSnapshot = (): ChatInviteLinkSnapshot => ({rows: [...rows], isLoading, isEnd, query, actionPeerId});
  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const load = async(nextQuery = query) => {
    if(disposed) return false;
    if(nextQuery !== query) {
      query = nextQuery;
      rows = [];
      isEnd = false;
      generation++;
    }
    if(isLoading || isEnd) {
      emit();
      return false;
    }
    const currentGeneration = generation;
    isLoading = true;
    emit();
    try {
      const lastRow = rows[rows.length - 1];
      const result = await options.managers.appChatInvitesManager.getChatInviteImporters({
        chatId: options.payload.chatId,
        link: options.payload.chatInvite.link,
        requested: !!options.payload.chatInvite.requested,
        q: query,
        limit: 50,
        offsetDate: lastRow?.date,
        offsetUserId: lastRow?.peerId as UserId
      });
      if(disposed || currentGeneration !== generation) return false;
      rows = rows.concat(createImporterRows(
        result.importers,
        result.users,
        !!options.payload.chatInvite.requested
      ));
      isEnd = result.importers.length < 50;
      return true;
    } catch(error) {
      options.onError?.(error);
      return false;
    } finally {
      isLoading = false;
      emit();
    }
  };

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    load,
    loadMore: () => load(query),
    async toggleRequest(peerId, approved) {
      if(disposed || actionPeerId !== undefined || !rows.some((row) => peerKey(row.peerId) === peerKey(peerId))) return false;
      actionPeerId = peerId;
      emit();
      try {
        await options.managers.appChatsManager.hideChatJoinRequest(options.payload.chatId, peerId, approved);
        rows = rows.filter((row) => peerKey(row.peerId) !== peerKey(peerId));
        await options.payload.onUpdate?.({...options.payload.chatInvite, requested: Math.max(0, (options.payload.chatInvite.requested || 0) - 1)});
        return true;
      } catch(error) {
        options.onError?.(error);
        return false;
      } finally {
        actionPeerId = undefined;
        emit();
      }
    },
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}

export type InviteLinkDisplay = {
  active: boolean,
  expired: boolean,
  usageLabel: string,
  statusLabel: string
};

export function getInviteLinkDisplay(invite: ChatInvite, now = Math.floor(Date.now() / 1000)): InviteLinkDisplay {
  const active = isActiveInvite(invite, now);
  const expired = !!invite.expire_date && invite.expire_date <= now;
  const usage = invite.usage || 0;
  const usageLabel = invite.usage_limit ? `${usage}/${invite.usage_limit}` : `${usage}`;
  const statusLabel = invite.pFlags.revoked ? 'revoked' : expired ? 'expired' : active ? 'active' : 'limit-reached';
  return {active, expired, usageLabel, statusLabel};
}
