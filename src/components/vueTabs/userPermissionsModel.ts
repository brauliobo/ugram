import type {ChannelParticipant, Chat, ChatAdminRights, ChatBannedRights, ChatFull, ChatParticipant, User} from '@layer';
import type {ChatRights} from '@appManagers/appChatsManager';
import combineParticipantBannedRights from '@appManagers/utils/chats/combineParticipantBannedRights';
import canEditAdmin from '@appManagers/utils/chats/canEditAdmin';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import hasRights from '@appManagers/utils/chats/hasRights';
import {isParticipantAdmin, isParticipantCreator} from '@lib/appManagers/utils/chats/isParticipantAdmin';
import {CHAT_LEGACY_ADMIN_RIGHTS} from '@lib/appManagers/utils/chats/constants';
import {BANNED_RIGHTS_UNTIL_FOREVER} from '@lib/appManagers/constants';
import type {Middleware} from '@helpers/middleware';
import type ListenerSetter from '@helpers/listenerSetter';
import deepEqual from '@helpers/object/deepEqual';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import limitBotAdminRights from '@appManagers/utils/bots/limitBotAdminRights';
import rootScope from '@lib/rootScope';
import type {AppManagers} from '@lib/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type SidebarSlider from '@components/slider';
import type {LangPackKey} from '@lib/langPack';

export type UserPermissionsChatPayload = {
  participant: ChannelParticipant | ChatParticipant,
  chatId: ChatId,
  userId: UserId,
  editingAdmin?: boolean,
  initialAdminRights?: ChatAdminRights,
  existingAdminRights?: ChatAdminRights,
  addingBot?: {
    startParam?: string,
    sendStartAfterAdmin?: boolean,
    existingAdmin?: boolean
  }
};

export type UserPermissionsCommunityPayload = {
  communityId: ChatId,
  participantId: PeerId,
  participant?: ChannelParticipant,
  editingAdmin: true,
  onUpdated?: (participant?: ChannelParticipant) => MaybePromise<void>
};

export type UserPermissionsPayload =
  | UserPermissionsChatPayload
  | UserPermissionsCommunityPayload;

export type UserPermissionsTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  slider: SidebarSlider,
  middleware: Middleware,
  listenerSetter?: ListenerSetter,
  managers: AppManagers
};

type ChatPermissionsManager = {
  getChat: (chatId: ChatId) => MaybePromise<Chat>,
  isChannel: (chatId: ChatId) => MaybePromise<boolean>,
  editAdmin: (
    chatId: ChatId,
    participant: PeerId | ChannelParticipant | ChatParticipant,
    rights: ChatAdminRights,
    rank?: string,
    returnParticipant?: true
  ) => MaybePromise<ChatId | ChannelParticipant>,
  editBanned: (
    chatId: ChatId,
    participant: PeerId | ChannelParticipant | ChatParticipant,
    rights: ChatBannedRights
  ) => MaybePromise<unknown>,
  clearChannelParticipantBannedRights: (
    chatId: ChatId,
    participant: PeerId | ChannelParticipant
  ) => MaybePromise<unknown>,
  kickFromChat: (
    chatId: ChatId,
    participant: PeerId | ChannelParticipant | ChatParticipant
  ) => MaybePromise<unknown>,
  toggleJoinRequest: (
    chatId: ChatId,
    enabled: boolean,
    options?: {guardBotId?: BotId, clearGuardBot?: boolean}
  ) => MaybePromise<unknown>
};

export type UserPermissionsManagers = {
  appChatsManager: ChatPermissionsManager,
  appCommunitiesManager: {
    reloadCommunity: (communityId: ChatId) => MaybePromise<unknown>
  },
  appUsersManager: {
    getUser: (userId: UserId) => MaybePromise<User.user>
  },
  appPeersManager: {
    isAnyGroup: (peerId: PeerId) => MaybePromise<boolean>
  },
  appProfileManager: {
    getChannelFull: (chatId: ChatId) => MaybePromise<ChatFull.channelFull>
  },
  appMessagesManager: {
    addBotToChat: (botId: BotId, chatId: ChatId, startParam?: string) => MaybePromise<unknown>,
    startBot: (botId: BotId, chatId?: ChatId, startParam?: string) => MaybePromise<unknown>
  }
};

export type UserPermissionField = {
  key: string,
  flags: ChatRights[],
  text: LangPackKey,
  checked: boolean,
  disabled: boolean,
  restrictionText?: LangPackKey,
  parentKey?: string,
  isParent?: boolean
};

export type UserPermissionsConfirmKind =
  | 'add-bot'
  | 'community-promote'
  | 'community-dismiss'
  | 'guard-enable'
  | 'guard-replace'
  | 'remove-from-chat';

export type UserPermissionsActions = {
  confirm?: (kind: UserPermissionsConfirmKind) => Promise<void>,
  limit?: <T>(callback: () => Promise<T>) => Promise<T>,
  onPeerOpen?: (peerId: PeerId) => void,
  setInnerPeer?: (peerId: PeerId) => void,
  onError?: (error: unknown) => void
};

export type UserPermissionsSnapshot = {
  kind: 'chat' | 'community',
  isAdminMode: boolean,
  isLoading: boolean,
  isReady: boolean,
  error?: unknown,
  user?: User.user,
  chat?: Chat.chat | Chat.channel,
  community?: Chat.community,
  fields: UserPermissionField[],
  canEdit: boolean,
  canDismiss: boolean,
  canClearException: boolean,
  isAdmin: boolean,
  isCreator: boolean,
  rank: string,
  rankEnabled: boolean,
  rankLabel: LangPackKey,
  duration: number,
  restrictedBy?: {
    peerId: PeerId,
    date: number
  },
  showAddAsAdmin: boolean,
  addAsAdmin: boolean,
  showGuardBot: boolean,
  guardBotEnabled: boolean,
  guardBotId?: BotId,
  hasChanges: boolean,
  isSaving: boolean
};

type PermissionFieldDefinition = {
  key: string,
  flags: ChatRights[],
  text: LangPackKey,
  checked?: boolean,
  restrictionText?: LangPackKey,
  parentKey?: string,
  isParent?: boolean
};

type PermissionChat = Chat.chat | Chat.channel | Chat.community;

type PermissionFieldOptions = {
  chat: PermissionChat,
  participant?: ChannelParticipant | ChatParticipant,
  rights?: ChatAdminRights | ChatBannedRights,
  canEdit?: boolean,
  canGrant?: (right: ChatRights) => boolean,
  applyPermissionRules?: boolean,
  fields?: PermissionFieldDefinition[],
  preserveUnhandledRights?: boolean
};

const isChannel = (chat: Chat): chat is Chat.channel => chat._ === 'channel';

const isChat = (chat: Chat): chat is Chat.chat => chat._ === 'chat';

function getFlagValue(
  rights: ChatAdminRights | ChatBannedRights | undefined,
  flag: string
) {
  return !!(rights?.pFlags as Record<string, boolean> | undefined)?.[flag];
}

function getPermissionField(
  definition: PermissionFieldDefinition,
  options: PermissionFieldOptions
): UserPermissionField {
  const mainFlag = definition.flags[0];
  const checked = definition.checked ?? (
    definition.isParent ? false : options.canGrant ?
      getFlagValue(options.rights, mainFlag) :
      hasRights(options.chat, mainFlag, options.rights)
  );
  let restrictionText = definition.restrictionText;

  if(!restrictionText) {
    if(!options.canEdit) {
      restrictionText = 'EditAdminCantEdit';
    } else if(options.applyPermissionRules !== false && (options.canGrant ?
      !options.canGrant(mainFlag) :
      ((isParticipantCreator(options.participant) && mainFlag !== 'anonymous') ||
        !hasRights(options.chat, mainFlag, options.rights)))) {
      restrictionText = 'EditCantEditPermissions';
    }
  }

  return {
    key: definition.key,
    flags: definition.flags,
    text: definition.text,
    checked,
    disabled: !!restrictionText,
    restrictionText,
    parentKey: definition.parentKey,
    isParent: definition.isParent
  };
}

function getAdminPermissionDefinitions(chat: Chat.chat | Chat.channel): PermissionFieldDefinition[] {
  const broadcast = isChannel(chat) && !!chat.pFlags.broadcast;
  const forum = isChannel(chat) && !!chat.pFlags.forum;
  const definitions: PermissionFieldDefinition[] = [{
    key: 'change_info',
    flags: ['change_info'],
    text: broadcast ? 'EditAdminChangeChannelInfo' : 'EditAdminChangeGroupInfo'
  }];

  if(broadcast) {
    definitions.push({
      key: 'post_messages_nested',
      flags: [],
      text: 'AdminRights.ManageMessages',
      isParent: true
    }, {
      key: 'post_messages',
      flags: ['post_messages'],
      text: 'EditAdminPostMessages',
      parentKey: 'post_messages_nested'
    }, {
      key: 'edit_messages',
      flags: ['edit_messages'],
      text: 'EditAdminEditMessages',
      parentKey: 'post_messages_nested'
    }, {
      key: 'delete_messages',
      flags: ['delete_messages'],
      text: 'EditAdminDeleteMessages',
      parentKey: 'post_messages_nested'
    }, {
      key: 'post_stories_nested',
      flags: [],
      text: 'AdminRights.ManageStories',
      isParent: true
    }, {
      key: 'post_stories',
      flags: ['post_stories'],
      text: 'AdminRights.PostStories',
      parentKey: 'post_stories_nested'
    }, {
      key: 'edit_stories',
      flags: ['edit_stories'],
      text: 'AdminRights.EditStories',
      parentKey: 'post_stories_nested'
    }, {
      key: 'delete_stories',
      flags: ['delete_stories'],
      text: 'AdminRights.DeleteStories',
      parentKey: 'post_stories_nested'
    });
  } else {
    definitions.push({
      key: 'delete_messages',
      flags: ['delete_messages'],
      text: 'EditAdminGroupDeleteMessages'
    }, {
      key: 'ban_users',
      flags: ['ban_users'],
      text: 'EditAdminBanUsers'
    }, {
      key: 'invite_users',
      flags: ['invite_users'],
      text: 'EditAdminAddUsersViaLink'
    }, {
      key: 'pin_messages',
      flags: ['pin_messages'],
      text: 'EditAdminPinMessages'
    });
  }

  if(forum) {
    definitions.push({
      key: 'manage_topics',
      flags: ['manage_topics'],
      text: 'ManageTopicsPermission'
    });
  }

  definitions.push({
    key: 'manage_call',
    flags: ['manage_call'],
    text: broadcast ? 'StartVoipChatPermission' : 'Channel.EditAdmin.ManageCalls'
  });

  if(broadcast) {
    definitions.push({
      key: 'invite_subscribers',
      flags: ['invite_users'],
      text: 'Channel.EditAdmin.PermissionInviteSubscribers'
    }, {
      key: 'manage_direct_messages',
      flags: ['manage_direct_messages'],
      text: 'Channel.EditAdmin.ManageDirectMessages'
    });
  } else {
    definitions.push({
      key: 'anonymous',
      flags: ['anonymous'],
      text: 'EditAdminSendAnonymously',
      checked: false
    });
  }

  definitions.push({
    key: 'add_admins',
    flags: ['add_admins'],
    text: 'EditAdminAddAdmins'
  });

  return definitions;
}

export function createAdminPermissionFields(options: PermissionFieldOptions) {
  const definitions = options.fields || getAdminPermissionDefinitions(options.chat as Chat.chat | Chat.channel);
  const fields = definitions.map((definition) => getPermissionField(definition, options));

  if(!options.fields) {
    const anonymous = fields.find((field) => field.key === 'anonymous');
    if(anonymous && !options.rights) {
      anonymous.checked = false;
    }

    const addAdmins = fields.find((field) => field.key === 'add_admins');
    if(addAdmins && !options.rights) {
      addAdmins.checked = isParticipantCreator(options.participant);
    }
  }

  fields.forEach((field) => {
    if(!field.isParent) return;
    const children = fields.filter((child) => child.parentKey === field.key);
    field.checked = children.length > 0 && children.every((child) => child.checked);
    field.disabled = children.every((child) => child.disabled);
    field.restrictionText = children.find((child) => child.restrictionText)?.restrictionText;
  });

  return fields;
}

export function getChatRestrictionRights(
  chat: Chat.chat | Chat.channel,
  participant?: ChannelParticipant | ChatParticipant
) {
  const participantRights = participant?._ === 'channelParticipantBanned' ?
    combineParticipantBannedRights(chat as Chat.channel, participant.banned_rights) :
    undefined;
  return participantRights || chat.default_banned_rights;
}

export function createRestrictionPermissionFields(options: {
  chat: Chat.chat | Chat.channel,
  rights?: ChatBannedRights,
  participant?: ChannelParticipant | ChatParticipant,
  forChat?: boolean
}) {
  const mediaFields: PermissionFieldDefinition[] = [{
    key: 'send_photos',
    flags: ['send_photos'],
    text: 'UserRestrictionsSendPhotos',
    parentKey: 'send_media'
  }, {
    key: 'send_videos',
    flags: ['send_videos'],
    text: 'UserRestrictionsSendVideos',
    parentKey: 'send_media'
  }, {
    key: 'send_stickers',
    flags: ['send_stickers', 'send_gifs'],
    text: 'UserRestrictionsSendStickers',
    parentKey: 'send_media'
  }, {
    key: 'send_audios',
    flags: ['send_audios'],
    text: 'UserRestrictionsSendMusic',
    parentKey: 'send_media'
  }, {
    key: 'send_docs',
    flags: ['send_docs'],
    text: 'UserRestrictionsSendFiles',
    parentKey: 'send_media'
  }, {
    key: 'send_voices',
    flags: ['send_voices'],
    text: 'UserRestrictionsSendVoices',
    parentKey: 'send_media'
  }, {
    key: 'send_roundvideos',
    flags: ['send_roundvideos'],
    text: 'UserRestrictionsSendRound',
    parentKey: 'send_media'
  }, {
    key: 'embed_links',
    flags: ['embed_links'],
    text: 'UserRestrictionsEmbedLinks',
    parentKey: 'send_media'
  }, {
    key: 'send_polls',
    flags: ['send_polls'],
    text: 'UserRestrictionsSendPolls',
    parentKey: 'send_media'
  }];
  const definitions: PermissionFieldDefinition[] = [{
    key: 'send_plain',
    flags: ['send_plain'],
    text: 'UserRestrictionsSend'
  }, {
    key: 'send_media',
    flags: [],
    text: 'UserRestrictionsSendMedia',
    isParent: true
  }, ...mediaFields, {
    key: 'invite_users',
    flags: ['invite_users'],
    text: 'UserRestrictionsInviteUsers'
  }, {
    key: 'pin_messages',
    flags: ['pin_messages'],
    text: 'UserRestrictionsPinMessages'
  }];

  if(isChannel(options.chat) && options.chat.pFlags.forum) {
    definitions.push({
      key: 'manage_topics',
      flags: ['manage_topics'],
      text: 'CreateTopicsPermission'
    });
  }

  definitions.push({
    key: 'change_info',
    flags: ['change_info'],
    text: 'UserRestrictionsChangeInfo'
  });

  const hasPublicUsername = isChannel(options.chat) && !!getPeerActiveUsernames(options.chat)[0];
  const fields = definitions.map((definition) => {
    const field = getPermissionField({
      ...definition,
      checked: definition.isParent ? false : hasRights(options.chat, definition.flags[0], options.rights)
    }, {
      chat: options.chat,
      participant: options.participant,
      rights: options.rights,
      canEdit: true,
      applyPermissionRules: false
    });
    const mainFlag = definition.flags[0];
    if(
      !options.forChat &&
      !!options.chat.default_banned_rights?.pFlags[mainFlag as keyof ChatBannedRights['pFlags']]
    ) {
      field.restrictionText = 'UserRestrictionsDisabled';
      field.disabled = true;
    } else if(
      hasPublicUsername &&
      (definition.flags.includes('pin_messages') || definition.flags.includes('change_info'))
    ) {
      field.restrictionText = options.participant ?
        'UserRestrictionsDisabled' :
        'EditCantEditPermissionsPublic';
      field.disabled = true;
    }

    return field;
  });

  fields.forEach((field) => {
    if(!field.isParent) return;
    const children = fields.filter((child) => child.parentKey === field.key);
    field.checked = children.length > 0 && children.every((child) => child.checked);
    field.disabled = children.every((child) => child.disabled);
  });

  return fields;
}

function cloneFlags(rights: ChatAdminRights | ChatBannedRights | undefined) {
  return rights ? {...rights.pFlags} : {};
}

export function takeOutAdminRights(
  fields: UserPermissionField[],
  options: {
    chat: PermissionChat,
    originalRights?: ChatAdminRights,
    preserveUnhandledRights?: boolean
  }
) {
  let rights: ChatAdminRights = {
    _: 'chatAdminRights',
    pFlags: options.preserveUnhandledRights ? cloneFlags(options.originalRights) : {}
  };
  const visibleFlags = new Set<ChatRights>();

  fields.forEach((field) => {
    field.flags.forEach((flag) => {
      visibleFlags.add(flag);
      delete rights.pFlags[flag as keyof ChatAdminRights['pFlags']];
    });
    if(field.isParent || !field.checked) return;
    field.flags.forEach((flag) => {
      (rights.pFlags as Record<string, true>)[flag] = true;
    });
  });

  if(
    options.originalRights?.pFlags.manage_linked_peers &&
    !visibleFlags.has('manage_linked_peers')
  ) {
    rights.pFlags.manage_linked_peers = true;
  }

  if(isChat(options.chat) && deepEqual(rights, CHAT_LEGACY_ADMIN_RIGHTS)) {
    rights = {
      _: 'chatAdminRights',
      pFlags: {...CHAT_LEGACY_ADMIN_RIGHTS.pFlags}
    };
  }

  rights.pFlags.other = true;
  return rights;
}

export function takeOutBannedRights(
  fields: UserPermissionField[],
  untilDate: number,
  originalRights?: ChatBannedRights
) {
  const rights: ChatBannedRights = {
    _: 'chatBannedRights',
    until_date: untilDate,
    pFlags: {}
  };
  const ignoredFlags = new Set<ChatRights>(['send_media']);
  const visibleFlags = new Set<ChatRights>();

  fields.forEach((field) => {
    field.flags.forEach((flag) => visibleFlags.add(flag));
    if(field.isParent || field.checked) return;
    field.flags.forEach((flag) => {
      if(ignoredFlags.has(flag)) return;
      (rights.pFlags as Record<string, true>)[flag] = true;
    });
  });

  if(originalRights?.pFlags.manage_linked_peers && !visibleFlags.has('manage_linked_peers')) {
    rights.pFlags.manage_linked_peers = true;
  }

  return rights;
}

type UserPermissionsDraft = {
  rights: ChatAdminRights | ChatBannedRights,
  rank: string,
  duration: number,
  addAsAdmin: boolean,
  guardBotEnabled: boolean
};

export type UserPermissionsController = {
  start: () => Promise<void>,
  subscribe: (listener: (snapshot: UserPermissionsSnapshot) => void) => () => void,
  getSnapshot: () => UserPermissionsSnapshot,
  setField: (key: string, checked: boolean) => void,
  setDuration: (duration: number) => void,
  setRank: (rank: string) => void,
  setAddAsAdmin: (enabled: boolean) => void,
  setGuardBotEnabled: (enabled: boolean) => void,
  save: () => Promise<boolean>,
  dismiss: () => Promise<boolean>,
  clearException: () => Promise<boolean>,
  removeFromChat: () => Promise<boolean>,
  dispose: () => void
};

const defaultSnapshot = (kind: 'chat' | 'community'): UserPermissionsSnapshot => ({
  kind,
  isAdminMode: false,
  isLoading: true,
  isReady: false,
  fields: [],
  canEdit: false,
  canDismiss: false,
  canClearException: false,
  isAdmin: false,
  isCreator: false,
  rank: '',
  rankEnabled: false,
  rankLabel: 'ChatAdmin',
  duration: BANNED_RIGHTS_UNTIL_FOREVER,
  showAddAsAdmin: false,
  addAsAdmin: true,
  showGuardBot: false,
  guardBotEnabled: false,
  hasChanges: false,
  isSaving: false
});

function isChannelParticipant(value: unknown): value is ChannelParticipant {
  return !!value && typeof value === 'object' &&
    String((value as ChannelParticipant)._).startsWith('channelParticipant');
}

export function createUserPermissionsController(options: {
  tab: UserPermissionsTabBridge,
  payload: UserPermissionsPayload,
  managers: UserPermissionsManagers,
  actions?: UserPermissionsActions,
  myId?: PeerId
}): UserPermissionsController {
  const listeners = new Set<(snapshot: UserPermissionsSnapshot) => void>();
  const actions = options.actions || {};
  const myId = options.myId || rootScope.myId;
  const kind = 'communityId' in options.payload ? 'community' : 'chat';
  const snapshot = defaultSnapshot(kind);
  let initialDraft: UserPermissionsDraft | undefined;
  let newAdmin = false;
  let started = false;
  let disposed = false;
  let chat: Chat.chat | Chat.channel | Chat.community;
  let community: Chat.community;
  let originalRights: ChatAdminRights | undefined;
  let originalBannedRights: ChatBannedRights | undefined;
  let participant: ChannelParticipant | ChatParticipant | undefined;
  let isGroup = false;

  const emit = () => {
    listeners.forEach((listener) => listener({...snapshot, fields: snapshot.fields.map((field) => ({...field}))}));
  };

  const currentDraft = (): UserPermissionsDraft => ({
    rights: snapshot.isAdminMode ?
      takeOutAdminRights(snapshot.fields, {
        chat: chat as Chat.chat | Chat.channel,
        originalRights,
        preserveUnhandledRights: kind === 'community'
      }) :
      takeOutBannedRights(snapshot.fields, snapshot.duration, originalBannedRights),
    rank: snapshot.rank,
    duration: snapshot.duration,
    addAsAdmin: snapshot.addAsAdmin,
    guardBotEnabled: snapshot.guardBotEnabled
  });

  const updateDirty = () => {
    snapshot.hasChanges = newAdmin || !!initialDraft && !deepEqual(currentDraft(), initialDraft);
  };

  const emitChange = () => {
    updateDirty();
    emit();
  };

  const isThisBot = (guardBotId: BotId | undefined) => {
    return !!guardBotId && !!options.payload &&
      String(guardBotId) === String((options.payload as UserPermissionsChatPayload).userId);
  };

  const getCurrentGuardBotId = async() => {
    if(!('chatId' in options.payload)) return undefined;
    const full = await options.managers.appProfileManager.getChannelFull(options.payload.chatId);
    return full?.guard_bot_id as BotId | undefined;
  };

  const confirmGuardChange = async() => {
    if(
      !snapshot.showGuardBot ||
      !snapshot.addAsAdmin ||
      !snapshot.guardBotEnabled
    ) return;

    const guardBotId = await getCurrentGuardBotId();
    if(isThisBot(guardBotId)) return;
    await actions.confirm?.(guardBotId ? 'guard-replace' : 'guard-enable');
  };

  const applyGuardChange = async() => {
    if(!snapshot.showGuardBot || !snapshot.addAsAdmin) return;

    const guardBotId = await getCurrentGuardBotId();
    const isCurrent = isThisBot(guardBotId);
    if(snapshot.guardBotEnabled === isCurrent) return;

    try {
      const payload = options.payload as UserPermissionsChatPayload;
      if(snapshot.guardBotEnabled) {
        await options.managers.appChatsManager.toggleJoinRequest(
          payload.chatId,
          true,
          {guardBotId: payload.userId as BotId}
        );
      } else {
        await options.managers.appChatsManager.toggleJoinRequest(
          payload.chatId,
          !!(chat as Chat.channel).pFlags.join_request,
          {clearGuardBot: true}
        );
      }
    } catch(error) {
      actions.onError?.(error);
      throw error;
    }
  };

  const saveAdmin = async() => {
    if(kind === 'community') {
      const payload = options.payload as UserPermissionsCommunityPayload;
      if(!snapshot.canEdit) return;
      if(!participant || participant._ !== 'channelParticipantAdmin') {
        await actions.confirm?.('community-promote');
      }

      const rights = takeOutAdminRights(snapshot.fields, {
        chat: community,
        originalRights,
        preserveUnhandledRights: true
      });
      const result = await options.managers.appChatsManager.editAdmin(
        payload.communityId,
        participant || payload.participantId,
        rights,
        participant?._ === 'channelParticipantAdmin' ? participant.rank || '' : '',
        true
      );
      const updatedParticipant = isChannelParticipant(result) ? result : isChannelParticipant(participant) ? participant : {
        _: 'channelParticipantAdmin',
        pFlags: {can_edit: true},
        user_id: payload.participantId.toUserId(),
        promoted_by: myId.toUserId(),
        date: Math.floor(Date.now() / 1000),
        admin_rights: rights
      } as ChannelParticipant;
      await payload.onUpdated?.(updatedParticipant);
      return;
    }

    const payload = options.payload as UserPermissionsChatPayload;
    if(!snapshot.canEdit) return;

    await confirmGuardChange();
    let rights = takeOutAdminRights(snapshot.fields, {
      chat: chat as Chat.chat | Chat.channel,
      originalRights,
      preserveUnhandledRights: false
    });

    if(payload.addingBot && !snapshot.addAsAdmin) {
      await options.managers.appMessagesManager.addBotToChat(
        payload.userId as BotId,
        payload.chatId,
        payload.addingBot.startParam
      );
      actions.setInnerPeer?.(payload.chatId.toPeerId(true));
      return;
    }

    if(payload.addingBot) {
      rights = limitBotAdminRights(chat as Chat.chat | Chat.channel, rights);
      if(!payload.addingBot.existingAdmin) {
        await actions.confirm?.('add-bot');
      }
    }

    const result = await options.managers.appChatsManager.editAdmin(
      payload.chatId,
      participant as ChannelParticipant | ChatParticipant,
      rights,
      snapshot.rank
    );
    const targetChatId = typeof result === 'number' ? result : payload.chatId;

    await applyGuardChange();

    if(payload.addingBot?.sendStartAfterAdmin && payload.addingBot.startParam) {
      await options.managers.appMessagesManager.startBot(
        payload.userId as BotId,
        targetChatId,
        payload.addingBot.startParam
      );
    }

    if(payload.addingBot) {
      actions.setInnerPeer?.(targetChatId.toPeerId(true));
    }
  };

  const saveRestriction = async() => {
    const payload = options.payload as UserPermissionsChatPayload;
    await options.managers.appChatsManager.editBanned(
      payload.chatId,
      participant as ChannelParticipant | ChatParticipant,
      takeOutBannedRights(snapshot.fields, snapshot.duration, originalBannedRights)
    );
  };

  const runSave = async(callback: () => Promise<void>, force = false) => {
    if(disposed || snapshot.isSaving || !snapshot.isReady || (!force && !snapshot.hasChanges)) return false;
    snapshot.isSaving = true;
    emit();
    try {
      await (actions.limit ? actions.limit(callback) : callback());
      if(!disposed) options.tab.close();
      return true;
    } catch(error) {
      actions.onError?.(error);
      throw error;
    } finally {
      snapshot.isSaving = false;
      emitChange();
    }
  };

  const startChat = async() => {
    const payload = options.payload as UserPermissionsChatPayload;
    const [loadedChat, isChannelValue, group, user] = await Promise.all([
      options.managers.appChatsManager.getChat(payload.chatId),
      options.managers.appChatsManager.isChannel(payload.chatId),
      options.managers.appPeersManager.isAnyGroup(payload.chatId.toPeerId(true)),
      options.managers.appUsersManager.getUser(payload.userId)
    ]);
    if(disposed) return;

    chat = loadedChat as Chat.chat | Chat.channel;
    isGroup = group;
    participant = payload.participant;
    snapshot.user = user;
    snapshot.chat = chat;
    snapshot.isAdminMode = !!payload.editingAdmin;
    snapshot.canEdit = snapshot.isAdminMode ? canEditAdmin(chat, participant as ChannelParticipant, myId) : true;
    snapshot.isCreator = isParticipantCreator(participant);
    snapshot.isAdmin = isParticipantAdmin(participant);
    newAdmin = snapshot.isAdminMode && !snapshot.isAdmin;

    if(!snapshot.isAdminMode) {
      originalBannedRights = getChatRestrictionRights(chat, participant);
      snapshot.fields = createRestrictionPermissionFields({
        chat,
        rights: originalBannedRights,
        participant,
        forChat: false
      });
      snapshot.duration = originalBannedRights?.until_date || BANNED_RIGHTS_UNTIL_FOREVER;
      const bannedParticipant = participant?._ === 'channelParticipantBanned' ? participant : undefined;
      snapshot.canClearException = !!bannedParticipant;
      if(bannedParticipant?.kicked_by) {
        snapshot.restrictedBy = {
          peerId: bannedParticipant.kicked_by.toPeerId(false),
          date: bannedParticipant.date
        };
      }
      initialDraft = currentDraft();
    } else {
      originalRights = payload.initialAdminRights || (
        participant?._ === 'channelParticipantAdmin' || participant?._ === 'channelParticipantCreator' ?
          participant.admin_rights : undefined
      );
      snapshot.fields = createAdminPermissionFields({
        chat,
        participant,
        rights: originalRights,
        canEdit: snapshot.canEdit
      });
      snapshot.canDismiss = !snapshot.isCreator && snapshot.canEdit && snapshot.isAdmin &&
        getParticipantPeerId(participant) !== myId;
      snapshot.rankEnabled = isGroup && snapshot.canEdit;
      snapshot.rankLabel = snapshot.isCreator ? 'Chat.OwnerBadge' : 'ChatAdmin';
      snapshot.rank = (participant as ChannelParticipant.channelParticipantAdmin | ChatParticipant.chatParticipant)?.rank || '';
      snapshot.showAddAsAdmin = !!(
        payload.addingBot &&
        !isChannelValue &&
        !payload.addingBot.existingAdmin
      );
      snapshot.addAsAdmin = true;
      initialDraft = snapshot.isAdmin ? currentDraft() : undefined;

      if(
        isChannelValue &&
        user.pFlags.bot_guard &&
        snapshot.canEdit &&
        payload.userId !== myId
      ) {
        const guardBotId = await getCurrentGuardBotId();
        snapshot.guardBotId = guardBotId;
        snapshot.showGuardBot = true;
        snapshot.guardBotEnabled = isThisBot(guardBotId);
        if(snapshot.isAdmin) initialDraft = currentDraft();
      }
    }

    snapshot.isReady = true;
    snapshot.isLoading = false;
    emitChange();
  };

  const startCommunity = async() => {
    const payload = options.payload as UserPermissionsCommunityPayload;
    let loadedCommunity = await options.managers.appChatsManager.getChat(payload.communityId);
    if(disposed) return;
    if(loadedCommunity?._ !== 'community') {
      await options.managers.appCommunitiesManager.reloadCommunity(payload.communityId);
      loadedCommunity = await options.managers.appChatsManager.getChat(payload.communityId);
    }
    if(disposed) return;
    if(loadedCommunity?._ !== 'community' || !payload.participantId.isUser()) {
      options.tab.close();
      return;
    }

    community = loadedCommunity;
    const userId = payload.participantId.toUserId();
    const user = await options.managers.appUsersManager.getUser(userId);
    if(disposed) return;

    chat = community;
    participant = payload.participant;
    originalRights = (
      participant?._ === 'channelParticipantAdmin' ||
      participant?._ === 'channelParticipantCreator'
    ) ? participant.admin_rights : undefined;
    const existingAdmin = participant?._ === 'channelParticipantAdmin' ? participant : undefined;
    const isSelf = (
      participant?._ === 'channelParticipantAdmin' &&
      !!participant.pFlags.self
    ) || payload.participantId === myId;
    const currentUserCanAct = !community.pFlags.left;
    const currentUserIsCreator = currentUserCanAct && !!community.pFlags.creator;
    const currentRights = currentUserCanAct ? community.admin_rights : undefined;
    const canGrant = (permission: ChatRights) => {
      return currentUserIsCreator || !!(currentRights?.pFlags as Record<string, boolean>)[permission];
    };
    const canEditParticipant = !isParticipantCreator(participant) &&
      !isSelf &&
      canGrant('add_admins') &&
      (
        !participant ||
        !existingAdmin ||
        currentUserIsCreator ||
        !!existingAdmin.pFlags.can_edit ||
        existingAdmin.promoted_by.toPeerId(false) === myId
      );

    const communityFields: PermissionFieldDefinition[] = [{
      key: 'change_info',
      flags: ['change_info'],
      text: 'Community.AdminEditInfo',
      checked: originalRights ? getFlagValue(originalRights, 'change_info') : canGrant('change_info')
    }, {
      key: 'manage_linked_peers',
      flags: ['manage_linked_peers'],
      text: 'Community.AdminEditChats',
      checked: originalRights ? getFlagValue(originalRights, 'manage_linked_peers') : canGrant('manage_linked_peers')
    }, {
      key: 'ban_users',
      flags: ['ban_users'],
      text: 'Community.AdminBanMembers',
      checked: originalRights ? getFlagValue(originalRights, 'ban_users') : canGrant('ban_users')
    }, {
      key: 'add_admins',
      flags: ['add_admins'],
      text: 'Community.AdminAddAdmins',
      checked: originalRights ? getFlagValue(originalRights, 'add_admins') : false
    }];

    snapshot.kind = 'community';
    snapshot.isAdminMode = true;
    snapshot.user = user;
    snapshot.community = community;
    snapshot.canEdit = canEditParticipant;
    snapshot.canDismiss = !!existingAdmin && canEditParticipant;
    snapshot.isAdmin = !!participant && isParticipantAdmin(participant);
    snapshot.isCreator = isParticipantCreator(participant);
    snapshot.fields = createAdminPermissionFields({
      chat: community,
      participant,
      rights: originalRights,
      canEdit: canEditParticipant,
      canGrant,
      fields: communityFields,
      preserveUnhandledRights: true
    });
    snapshot.rank = existingAdmin?.rank || '';
    newAdmin = !originalRights;
    initialDraft = snapshot.isAdmin ? currentDraft() : undefined;
    snapshot.isReady = true;
    snapshot.isLoading = false;
    emitChange();
  };

  return {
    start: async() => {
      if(started || disposed) return;
      started = true;
      try {
        if(kind === 'community') await startCommunity();
        else await startChat();
      } catch(error) {
        if(disposed) return;
        snapshot.error = error;
        snapshot.isLoading = false;
        actions.onError?.(error);
        emit();
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      listener({...snapshot, fields: snapshot.fields.map((field) => ({...field}))});
      return () => listeners.delete(listener);
    },

    getSnapshot: () => ({...snapshot, fields: snapshot.fields.map((field) => ({...field}))}),

    setField(key, checked) {
      const field = snapshot.fields.find((item) => item.key === key);
      if(!field || field.disabled) return;

      if(field.isParent) {
        snapshot.fields.forEach((item) => {
          if(item.parentKey === key && !item.disabled) item.checked = checked;
        });
        field.checked = snapshot.fields
        .filter((item) => item.parentKey === key)
        .every((item) => item.checked);
      } else {
        field.checked = checked;
        if(field.parentKey) {
          const parent = snapshot.fields.find((item) => item.key === field.parentKey);
          if(parent) {
            parent.checked = snapshot.fields
            .filter((item) => item.parentKey === field.parentKey)
            .every((item) => item.checked);
          }
        }
      }

      emitChange();
    },

    setDuration(duration) {
      snapshot.duration = duration;
      emitChange();
    },

    setRank(rank) {
      if(!snapshot.rankEnabled) return;
      snapshot.rank = rank;
      emitChange();
    },

    setAddAsAdmin(enabled) {
      if(!snapshot.showAddAsAdmin) return;
      snapshot.addAsAdmin = enabled;
      emitChange();
    },

    setGuardBotEnabled(enabled) {
      if(!snapshot.showGuardBot) return;
      snapshot.guardBotEnabled = enabled;
      emitChange();
    },

    save: () => runSave(() => snapshot.isAdminMode ? saveAdmin() : saveRestriction()),

    dismiss: () => runSave(async() => {
      if(!snapshot.canDismiss) return;
      if(kind === 'community') {
        const payload = options.payload as UserPermissionsCommunityPayload;
        await actions.confirm?.('community-dismiss');
        const result = await options.managers.appChatsManager.editAdmin(
          payload.communityId,
          participant || payload.participantId,
          {_: 'chatAdminRights', pFlags: {}},
          '',
          true
        );
        await payload.onUpdated?.(isChannelParticipant(result) ? result : {
          _: 'channelParticipant',
          user_id: payload.participantId.toUserId(),
          date: Math.floor(Date.now() / 1000)
        } as ChannelParticipant);
      } else {
        const payload = options.payload as UserPermissionsChatPayload;
        await options.managers.appChatsManager.editAdmin(
          payload.chatId,
          participant as ChannelParticipant | ChatParticipant,
          {_: 'chatAdminRights', pFlags: {}},
          ''
        );
      }
    }, true),

    clearException: () => runSave(async() => {
      if(kind !== 'chat' || !participant?._ || participant._ !== 'channelParticipantBanned') return;
      const payload = options.payload as UserPermissionsChatPayload;
      await options.managers.appChatsManager.clearChannelParticipantBannedRights(
        payload.chatId,
        participant
      );
    }, true),

    removeFromChat: () => runSave(async() => {
      if(kind !== 'chat') return;
      const payload = options.payload as UserPermissionsChatPayload;
      await actions.confirm?.('remove-from-chat');
      await options.managers.appChatsManager.kickFromChat(
        payload.chatId,
        participant as ChannelParticipant | ChatParticipant
      );
    }, true),

    dispose() {
      disposed = true;
      listeners.clear();
      options.tab.setConfirmationGuard(undefined);
    }
  };
}
