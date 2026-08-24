import type {Chat, ChatFull} from '@layer';
import hasRights from '@appManagers/utils/chats/hasRights';
import type SidebarSlider from '@components/slider';
import type {UiManagers} from '@/vue/adapters/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';

export type EditChatPayload = {
  chatId: ChatId
};

export type EditChatData = {
  chat: Chat.chat | Chat.channel,
  chatFull: ChatFull.chatFull | ChatFull.channelFull,
  chatId: ChatId
};

export type EditChatManagers = {
  appChatsManager: Pick<UiManagers['appChatsManager'],
    'getChat' |
    'editTitle' |
    'editAbout' |
    'isBroadcast' |
    'toggleForum' |
    'toggleAutotranslation' |
    'toggleSignatures' |
    'togglePreHistoryHidden'
  >,
  appProfileManager: Pick<UiManagers['appProfileManager'], 'getChatFull'>
};

export type EditChatTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  header: HTMLElement,
  slider: SidebarSlider,
  managers: import('@lib/managers').AppManagers
};

export type EditChatNavigation = {
  openInviteLinks?: (chatId: ChatId) => MaybePromise<void>,
  openChatType?: (chatId: ChatId, chatFull: EditChatData['chatFull']) => MaybePromise<void>,
  openAdministrators?: (chatId: ChatId) => MaybePromise<void>,
  openMembers?: (chatId: ChatId) => MaybePromise<void>,
  openRemovedUsers?: (chatId: ChatId) => MaybePromise<void>,
  openRequests?: (chatId: ChatId) => MaybePromise<void>,
  openReactions?: (chatId: ChatId) => MaybePromise<void>
};

export type EditChatSnapshot = {
  status: 'loading' | 'ready' | 'error',
  isLoading: boolean,
  isSaving: boolean,
  chatId: ChatId,
  chat?: Chat.chat | Chat.channel,
  chatFull?: ChatFull.chatFull | ChatFull.channelFull,
  title: string,
  about: string,
  isBroadcast: boolean,
  isChannel: boolean,
  isForum: boolean,
  canChangeInfo: boolean,
  canChangeType: boolean,
  canManageInviteLinks: boolean,
  canDeleteChat: boolean,
  canInviteUsers: boolean,
  isAdmin: boolean,
  showTopics: boolean,
  topics: boolean,
  autotranslation: boolean,
  signatures: boolean,
  signatureProfiles: boolean,
  chatHistory: boolean,
  error?: unknown
};

export type EditChatController = {
  getSnapshot: () => EditChatSnapshot,
  subscribe: (listener: (snapshot: EditChatSnapshot) => void) => () => void,
  load: () => Promise<boolean>,
  setTitle: (title: string) => void,
  setAbout: (about: string) => void,
  save: () => Promise<boolean>,
  toggleTopics: (enabled: boolean) => Promise<boolean>,
  toggleAutotranslation: (enabled: boolean) => Promise<boolean>,
  toggleSignatures: (enabled: boolean, profiles: boolean) => Promise<boolean>,
  toggleChatHistory: (enabled: boolean) => Promise<boolean>,
  dispose: () => void
};

function isChannel(chat: Chat.chat | Chat.channel) {
  return chat._ === 'channel';
}

function channelFullHiddenPrehistory(chatFull?: ChatFull.chatFull | ChatFull.channelFull) {
  return chatFull?._ === 'channelFull' && !!chatFull.pFlags.hidden_prehistory;
}

export function canSaveEditChat(snapshot: Pick<EditChatSnapshot, 'title' | 'about' | 'chat' | 'chatFull' | 'isSaving'>) {
  if(!snapshot.chat || !snapshot.chatFull || snapshot.isSaving || !snapshot.title.trim()) return false;
  return snapshot.title !== snapshot.chat.title || snapshot.about !== (snapshot.chatFull.about || '');
}

export function createEditChatController(options: {
  payload: EditChatPayload,
  managers: EditChatManagers,
  onError?: (error: unknown) => void
}): EditChatController {
  const listeners = new Set<(snapshot: EditChatSnapshot) => void>();
  let disposed = false;
  let isLoading = false;
  let isSaving = false;
  let status: EditChatSnapshot['status'] = 'loading';
  let chat: Chat.chat | Chat.channel | undefined;
  let chatFull: ChatFull.chatFull | ChatFull.channelFull | undefined;
  let title = '';
  let about = '';
  let isBroadcastValue = false;
  let topics = false;
  let autotranslation = false;
  let signatures = false;
  let signatureProfiles = false;
  let chatHistory = false;
  let error: unknown;

  const getSnapshot = (): EditChatSnapshot => {
    const currentChat = chat;
    const channel = currentChat?._ === 'channel' ? currentChat : undefined;
    const isAdmin = !!currentChat && hasRights(currentChat, 'just_admin');
    const canChangeInfo = !!currentChat && hasRights(currentChat, 'change_info');
    const canChangeType = !!currentChat && hasRights(currentChat, 'change_type');
    const canManageInviteLinks = !!currentChat && hasRights(currentChat, 'invite_links');
    const canDeleteChat = !!currentChat && hasRights(currentChat, 'delete_chat');
    const canInviteUsers = !!currentChat && hasRights(currentChat, 'invite_users');
    const isForum = !!channel?.pFlags.forum;
    const showTopics = !!currentChat &&
      hasRights(currentChat, 'toggle_forum') &&
      !isBroadcastValue &&
      (isForum || ((channel?.participants_count || 0) > 0));

    return {
      status,
      isLoading,
      isSaving,
      chatId: options.payload.chatId,
      chat: currentChat,
      chatFull,
      title,
      about,
      isBroadcast: isBroadcastValue,
      isChannel: !!channel,
      isForum,
      canChangeInfo,
      canChangeType,
      canManageInviteLinks,
      canDeleteChat,
      canInviteUsers,
      isAdmin,
      showTopics,
      topics,
      autotranslation,
      signatures,
      signatureProfiles,
      chatHistory,
      error
    };
  };

  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const updateFlags = () => {
    const channel = chat?._ === 'channel' ? chat : undefined;
    topics = !!channel?.pFlags.forum;
    autotranslation = !!channel?.pFlags.autotranslation;
    signatures = !!channel?.pFlags.signatures;
    signatureProfiles = signatures && !!channel?.pFlags.signature_profiles;
    chatHistory = !!channel && !channelFullHiddenPrehistory(chatFull);
  };

  const runToggle = async(action: () => Promise<unknown>, revert: () => void) => {
    try {
      await action();
      emit();
      return true;
    } catch(error) {
      revert();
      options.onError?.(error);
      emit();
      return false;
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
      status = 'loading';
      emit();
      try {
        const [loadedChat, loadedFull, broadcast] = await Promise.all([
          options.managers.appChatsManager.getChat(options.payload.chatId),
          options.managers.appProfileManager.getChatFull(options.payload.chatId, true),
          options.managers.appChatsManager.isBroadcast(options.payload.chatId)
        ]);
        if(disposed) return false;
        chat = loadedChat as Chat.chat | Chat.channel;
        chatFull = loadedFull as ChatFull.chatFull | ChatFull.channelFull;
        isBroadcastValue = broadcast;
        title = chat.title;
        about = chatFull.about || '';
        updateFlags();
        isLoading = false;
        status = 'ready';
        emit();
        return true;
      } catch(nextError) {
        error = nextError;
        isLoading = false;
        status = 'error';
        options.onError?.(nextError);
        emit();
        return false;
      }
    },
    setTitle(value) {
      title = value;
      emit();
    },
    setAbout(value) {
      about = value;
      emit();
    },
    async save() {
      const snapshot = getSnapshot();
      if(!canSaveEditChat(snapshot)) return false;
      isSaving = true;
      emit();
      try {
        const saves: Promise<unknown>[] = [];
        if(title !== snapshot.chat!.title) saves.push(Promise.resolve(options.managers.appChatsManager.editTitle(options.payload.chatId, title)));
        if(about !== (snapshot.chatFull!.about || '')) saves.push(Promise.resolve(options.managers.appChatsManager.editAbout(options.payload.chatId, about)));
        await Promise.all(saves);
        isSaving = false;
        emit();
        return true;
      } catch(nextError) {
        isSaving = false;
        options.onError?.(nextError);
        emit();
        return false;
      }
    },
    async toggleTopics(enabled) {
      const previous = topics;
      topics = enabled;
      emit();
      return runToggle(
        () => Promise.resolve(options.managers.appChatsManager.toggleForum(options.payload.chatId, enabled)),
        () => topics = previous
      );
    },
    async toggleAutotranslation(enabled) {
      const previous = autotranslation;
      autotranslation = enabled;
      emit();
      return runToggle(
        () => Promise.resolve(options.managers.appChatsManager.toggleAutotranslation(options.payload.chatId, enabled)),
        () => autotranslation = previous
      );
    },
    async toggleSignatures(enabled, profiles) {
      const previous = [signatures, signatureProfiles];
      signatures = enabled;
      signatureProfiles = profiles;
      emit();
      return runToggle(
        () => Promise.resolve(options.managers.appChatsManager.toggleSignatures(options.payload.chatId, enabled, profiles)),
        () => {
          signatures = previous[0];
          signatureProfiles = previous[1];
        }
      );
    },
    async toggleChatHistory(enabled) {
      const previous = chatHistory;
      chatHistory = enabled;
      emit();
      return runToggle(
        () => Promise.resolve(options.managers.appChatsManager.togglePreHistoryHidden(options.payload.chatId, !enabled)),
        () => chatHistory = previous
      );
    },
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
