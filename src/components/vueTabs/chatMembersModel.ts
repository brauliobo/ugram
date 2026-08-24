import type AppSelectPeers from '@components/appSelectPeers';
import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import type {Middleware} from '@helpers/middleware';
import type ListenerSetter from '@helpers/listenerSetter';
import type {Chat, ChatFull} from '@layer';
import hasRights from '@appManagers/utils/chats/hasRights';
import type SidebarSlider from '@components/slider';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {AppManagers} from '@lib/managers';

export type ChatMembersManagers = {
  appChatsManager: {
    getChat: (chatId: ChatId) => MaybePromise<Chat>,
    isBroadcast: (chatId: ChatId) => MaybePromise<boolean>,
    toggleParticipantsHidden: (chatId: ChatId, enabled: boolean) => MaybePromise<unknown>
  },
  appProfileManager: {
    getChannelFull: (chatId: ChatId) => MaybePromise<ChatFull.channelFull>
  },
  getAppConfig: () => MaybePromise<Partial<MTAppConfig>>
};

export type ChatMembersTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  slider: SidebarSlider,
  middleware: Middleware,
  listenerSetter?: ListenerSetter,
  managers?: AppManagers
};

type ChatMembersChat = Exclude<Chat, Chat.chatEmpty>;

export type ChatMembersState = {
  titleKey: 'PeerInfo.Subscribers' | 'GroupMembers',
  canAddMembers: boolean,
  canHideMembers: boolean,
  participantsHidden: boolean
};

export type ChatMembersSelectorFactory = (
  options: ConstructorParameters<typeof AppSelectPeers>[0]
) => {
  selector: AppSelectPeers,
  loadPromise: PromiseLike<void>
};

export type ChatMembersContextMenuFactory = (
  options: Parameters<typeof createParticipantContextMenu>[0]
) => ReturnType<typeof createParticipantContextMenu>;

export type ChatMembersController = {
  load: () => Promise<ChatMembersState | undefined>,
  toggleParticipantsHidden: (enabled: boolean) => Promise<void>,
  dispose: () => void
};

export function getChatMembersState(
  chat: ChatMembersChat,
  isBroadcast: boolean,
  channelFull: ChatFull.channelFull | undefined,
  hiddenMembersGroupSizeMin: number
): ChatMembersState {
  const participantsCount = (chat as Chat.chat).participants_count;

  return {
    titleKey: isBroadcast ? 'PeerInfo.Subscribers' : 'GroupMembers',
    canAddMembers: hasRights(chat, 'invite_users'),
    canHideMembers: !isBroadcast &&
      participantsCount >= hiddenMembersGroupSizeMin &&
      hasRights(chat, 'just_admin'),
    participantsHidden: !!channelFull?.pFlags?.participants_hidden
  };
}

function isChatMembersChat(chat: Chat): chat is ChatMembersChat {
  if(chat._ !== 'chat' && chat._ !== 'channel') {
    return false;
  }

  return true;
}

export function createChatMembersController(options: {
  chatId: ChatId,
  managers: ChatMembersManagers
}): ChatMembersController {
  let disposed = false;

  return {
    async load() {
      if(disposed) return;

      const chat = await options.managers.appChatsManager.getChat(options.chatId);
      const isBroadcast = await options.managers.appChatsManager.isBroadcast(options.chatId);
      const channelFull = await Promise.resolve(
        options.managers.appProfileManager.getChannelFull(options.chatId)
      ).catch(() => undefined as ChatFull.channelFull);
      const appConfig = await options.managers.getAppConfig();

      if(disposed) return;
      if(!isChatMembersChat(chat)) {
        throw new Error(`Unsupported chat type for members tab: ${chat._}`);
      }

      return getChatMembersState(
        chat,
        isBroadcast,
        channelFull,
        appConfig.hidden_members_group_size_min || 0
      );
    },

    async toggleParticipantsHidden(enabled) {
      if(disposed) return;

      await options.managers.appChatsManager.toggleParticipantsHidden(options.chatId, enabled);
    },

    dispose() {
      disposed = true;
    }
  };
}
