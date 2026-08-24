import type {ChatFull} from '@layer';
import type SidebarSlider from '@components/slider';
import type ListenerSetter from '@helpers/listenerSetter';
import type {Middleware} from '@helpers/middleware';
import type Scrollable from '@components/scrollable';
import type {AppManagers} from '@lib/managers';
import type {UiManagers} from '@/vue/adapters/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';

export type ChatTypePayload = {
  chatId: ChatId,
  chatFull: ChatFull.chatFull | ChatFull.channelFull
};

export type ChatTypeManagers = {
  appChatsManager: Pick<UiManagers['appChatsManager'], 'isBroadcast' | 'getChat' | 'migrateChat' | 'makeChannelPrivate' | 'updateUsername' | 'toggleJoinToSend' | 'toggleJoinRequest' | 'checkUsername'>,
  appProfileManager: Pick<UiManagers['appProfileManager'], 'getChatInviteLink' | 'getCachedFullChat' | 'toggleNoForwards'>,
  appUsersManager: Pick<UiManagers['appUsersManager'], 'getUser'>
};

export type ChatTypeTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  scrollable: Scrollable,
  listenerSetter: ListenerSetter,
  middleware: Middleware,
  slider: SidebarSlider,
  managers: AppManagers
};

export type ChatTypeVisibility = 'private' | 'public';

export type ChatTypeDraft = {
  visibility: ChatTypeVisibility,
  username: string,
  joinToSend: boolean,
  joinRequest: boolean,
  noForwards: boolean
};

export type ChatTypeOriginal = ChatTypeDraft;

export function getChatTypeChanges(draft: ChatTypeDraft, original: ChatTypeOriginal) {
  return {
    privacy: draft.visibility !== original.visibility || draft.username !== original.username,
    joinToSend: draft.joinToSend !== original.joinToSend,
    joinRequest: draft.joinRequest !== original.joinRequest,
    noForwards: draft.noForwards !== original.noForwards
  };
}

export function hasChatTypeChanges(draft: ChatTypeDraft, original: ChatTypeOriginal) {
  const changes = getChatTypeChanges(draft, original);
  return changes.privacy || changes.joinToSend || changes.joinRequest || changes.noForwards;
}

export function isJoinRequestVisible(
  isBroadcast: boolean,
  linkedChatId: ChatId | undefined,
  visibility: ChatTypeVisibility,
  joinToSend: boolean
) {
  if(isBroadcast) return true;
  return linkedChatId ? joinToSend : visibility === 'public';
}

export function normalizeChatTypeUsername(value: string, head = 't.me/') {
  return value.startsWith(head) ? value.slice(head.length) : value;
}
