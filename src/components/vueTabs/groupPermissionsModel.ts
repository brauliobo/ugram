import type {ChannelParticipant, Chat, ChatBannedRights, ChatFull, ChatParticipant} from '@layer';
import type {ChatRights} from '@appManagers/appChatsManager';
import type ListenerSetter from '@helpers/listenerSetter';
import type {Middleware} from '@helpers/middleware';
import type SidebarSlider from '@components/slider';
import type Scrollable from '@components/scrollable';
import type {AppManagers} from '@lib/managers';
import type {LangPackKey} from '@lib/langPack';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import deepEqual from '@helpers/object/deepEqual';

export type GroupPermissionsPayload = {
  chatId: ChatId
};

export type GroupPermissionsTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  scrollable: Scrollable,
  middleware: Middleware,
  listenerSetter: ListenerSetter,
  slider: SidebarSlider,
  managers: AppManagers
};

type GroupPermissionsAppConfig = Awaited<ReturnType<AppManagers['apiManager']['getConfig']>>;

export type GroupPermissionsManagers = {
  appChatsManager: Pick<AppManagers['appChatsManager'],
    'getChat' |
    'isChannel' |
    'editChatDefaultBannedRights' |
    'updateChannelPaidMessagesPrice' |
    'toggleSlowMode' |
    'setBoostsToUnblockRestrictions'
  >,
  appProfileManager: Pick<AppManagers['appProfileManager'],
    'getChatFull' |
    'getParticipant' |
    'getChannelParticipants'
  >,
  getAppConfig: () => MaybePromise<GroupPermissionsAppConfig>
};

export type GroupPermissionsField = {
  flags: ChatRights[],
  exceptionText: LangPackKey
};

export type GroupPermissionsPermissionsBridge = {
  fields: GroupPermissionsField[],
  takeOut: () => ChatBannedRights,
  dispose: () => void
};

export type GroupPermissionsRangeBridge = {
  getValue: () => number | undefined,
  setEnabled: (enabled: boolean) => void,
  dispose: () => void
};

export type GroupPermissionsExceptionsBridge = {
  setChatId: (chatId: ChatId) => void,
  dispose: () => void
};

export type GroupPermissionsBridgeHosts = {
  permissions: HTMLElement,
  slowMode: HTMLElement,
  boosters: HTMLElement,
  exceptionsAdd: HTMLElement,
  exceptionsList: HTMLElement
};

export type GroupPermissionsBridges = {
  createPermissions: (options: {
    chatId: ChatId,
    appendTo: HTMLElement,
    onChange: () => void
  }) => GroupPermissionsPermissionsBridge,
  createRange: (options: {
    appendTo: HTMLElement,
    initialValue: number | undefined,
    values: number[],
    allowDisable?: boolean,
    onValue: (value: number | undefined) => void
  }) => GroupPermissionsRangeBridge,
  createExceptions: (options: {
    chatId: ChatId,
    addTo: HTMLElement,
    listTo: HTMLElement,
    fields: () => GroupPermissionsField[],
    onCountChange: (count: number) => void,
    onOpen: (peerId: PeerId) => void
  }) => GroupPermissionsExceptionsBridge,
  subscribeToMigration: (listener: (from: ChatId, to: ChatId) => void) => () => void,
  handleChannelsTooMuch: (callback: () => Promise<unknown>) => Promise<unknown>,
  convertToGigagroup: (chatId: ChatId) => void
};

export type GroupPermissionsSnapshot = {
  chatId: ChatId,
  isChannel: boolean,
  isReady: boolean,
  isSaving: boolean,
  hasChanges: boolean,
  slowModeSeconds: number,
  paidMessageStars: number,
  boostersUnrestrict?: number,
  exceptionCount: number,
  showBoosters: boolean,
  showConversion: boolean,
  error?: unknown
};

export type GroupPermissionsController = {
  start: (hosts: GroupPermissionsBridgeHosts) => Promise<void>,
  subscribe: (listener: (snapshot: GroupPermissionsSnapshot) => void) => () => void,
  getSnapshot: () => GroupPermissionsSnapshot,
  setPaidMessageStars: (stars: number) => void,
  setBoostersEnabled: (enabled: boolean) => void,
  save: () => Promise<boolean>,
  confirmOnClose: () => Promise<void>,
  dispose: () => void
};

type InitialValues = {
  rights?: ChatBannedRights,
  slowModeSeconds: number,
  paidMessageStars: number,
  boostersUnrestrict?: number
};

const EMPTY_SNAPSHOT = (chatId: ChatId): GroupPermissionsSnapshot => ({
  chatId,
  isChannel: false,
  isReady: false,
  isSaving: false,
  hasChanges: false,
  slowModeSeconds: 0,
  paidMessageStars: 0,
  exceptionCount: 0,
  showBoosters: false,
  showConversion: false
});

export function createGroupPermissionsController(options: {
  tab: GroupPermissionsTabBridge,
  payload: GroupPermissionsPayload,
  managers: GroupPermissionsManagers,
  bridges: GroupPermissionsBridges,
  openPermissions: (chatId: ChatId, participant: ChannelParticipant | ChatParticipant) => void,
  close: () => boolean
}): GroupPermissionsController {
  const listeners = new Set<(snapshot: GroupPermissionsSnapshot) => void>();
  let snapshot = EMPTY_SNAPSHOT(options.payload.chatId);
  let initial: InitialValues = {slowModeSeconds: 0, paidMessageStars: 0};
  let currentChatId = options.payload.chatId;
  let permissions: GroupPermissionsPermissionsBridge;
  let slowMode: GroupPermissionsRangeBridge;
  let boosters: GroupPermissionsRangeBridge;
  let exceptions: GroupPermissionsExceptionsBridge;
  let migrationUnsubscribe: (() => void) | undefined;
  let disposed = false;
  let started = false;

  const emit = () => {
    listeners.forEach((listener) => listener(snapshot));
  };

  const setSnapshot = (next: Partial<GroupPermissionsSnapshot>) => {
    snapshot = {...snapshot, ...next};
    emit();
  };

  const getCurrent = (): InitialValues => ({
    rights: permissions?.takeOut(),
    slowModeSeconds: slowMode?.getValue() || 0,
    paidMessageStars: snapshot.paidMessageStars,
    boostersUnrestrict: boosters?.getValue()
  });

  const updateChanges = () => {
    const current = getCurrent();
    setSnapshot({
      hasChanges: !deepEqual(current.rights, initial.rights) ||
        current.slowModeSeconds !== initial.slowModeSeconds ||
        current.paidMessageStars !== initial.paidMessageStars ||
        current.boostersUnrestrict !== initial.boostersUnrestrict,
      showBoosters: snapshot.isChannel && !!current.slowModeSeconds
    });
  };

  const isAlive = () => !disposed && options.tab.middleware();

  const start = async(hosts: GroupPermissionsBridgeHosts) => {
    if(started || disposed) return;
    started = true;

    try {
      const [chat, chatFull, config] = await Promise.all([
        options.managers.appChatsManager.getChat(currentChatId),
        options.managers.appProfileManager.getChatFull(currentChatId),
        options.managers.getAppConfig()
      ]) as [Chat.chat | Chat.channel, ChatFull, GroupPermissionsAppConfig];
      if(!isAlive()) return;

      const isChannel = chat._ === 'channel';
      const full = chatFull as ChatFull.channelFull;
      const initialSlowMode = isChannel ? full.slowmode_seconds || 0 : 0;
      const initialPaidStars = isChannel ? +chat.send_paid_messages_stars || 0 : 0;
      const initialBoosters = isChannel ? full.boosts_unrestrict : undefined;
      const channel = chat as Chat.channel;
      const participantsCount = full.participants_count || channel.participants_count || 0;
      const showConversion = isChannel && !!channel.pFlags.creator && !!channel.pFlags.megagroup &&
        !channel.pFlags.gigagroup && participantsCount >= (+config.megagroup_size_max || 0) - 1000;

      permissions = options.bridges.createPermissions({
        chatId: currentChatId,
        appendTo: hosts.permissions,
        onChange: updateChanges
      });
      slowMode = options.bridges.createRange({
        appendTo: hosts.slowMode,
        initialValue: initialSlowMode,
        values: [0, 5, 10, 30, 60, 300, 900, 3600],
        onValue: (value) => {
          setSnapshot({slowModeSeconds: value || 0});
          updateChanges();
        }
      });

      if(isChannel) {
        boosters = options.bridges.createRange({
          appendTo: hosts.boosters,
          initialValue: initialBoosters,
          values: [1, 2, 3, 4, 5],
          allowDisable: true,
          onValue: (value) => {
            setSnapshot({boostersUnrestrict: value});
            updateChanges();
          }
        });
      }

      exceptions = options.bridges.createExceptions({
        chatId: currentChatId,
        addTo: hosts.exceptionsAdd,
        listTo: hosts.exceptionsList,
        fields: () => permissions.fields,
        onCountChange: (count) => setSnapshot({exceptionCount: count}),
        onOpen: (peerId) => {
          void options.managers.appProfileManager.getParticipant(currentChatId, peerId)
            .then((participant) => options.openPermissions(currentChatId, participant))
            .catch(() => {});
        }
      });

      initial = {
        rights: permissions.takeOut(),
        slowModeSeconds: initialSlowMode,
        paidMessageStars: initialPaidStars,
        boostersUnrestrict: initialBoosters
      };
      setSnapshot({
        isChannel,
        isReady: true,
        slowModeSeconds: initialSlowMode,
        paidMessageStars: initialPaidStars,
        boostersUnrestrict: initialBoosters,
        showBoosters: isChannel && !!initialSlowMode,
        showConversion
      });

      migrationUnsubscribe = options.bridges.subscribeToMigration((from, to) => {
        if(currentChatId !== from || !isAlive()) return;
        currentChatId = to;
        exceptions?.setChatId(to);
        setSnapshot({chatId: to});
      });
    } catch(error) {
      if(!disposed) setSnapshot({error});
    }
  };

  const save = async() => {
    if(!snapshot.isReady || snapshot.isSaving || !snapshot.hasChanges) return false;
    setSnapshot({isSaving: true});
    try {
      const current = getCurrent();
      if(!deepEqual(current.rights, initial.rights)) {
        await options.managers.appChatsManager.editChatDefaultBannedRights(currentChatId, current.rights!);
      }
      if(current.paidMessageStars !== initial.paidMessageStars) {
        await options.managers.appChatsManager.updateChannelPaidMessagesPrice(currentChatId, current.paidMessageStars);
      }
      if(current.slowModeSeconds !== initial.slowModeSeconds) {
        await options.bridges.handleChannelsTooMuch(() => options.managers.appChatsManager.toggleSlowMode(
          currentChatId,
          current.slowModeSeconds
        ));
      }
      if(current.boostersUnrestrict !== initial.boostersUnrestrict) {
        await options.managers.appChatsManager.setBoostsToUnblockRestrictions(
          currentChatId,
          current.boostersUnrestrict
        );
      }
      initial = current;
      setSnapshot({isSaving: false, hasChanges: false});
      options.close();
      return true;
    } catch(error) {
      setSnapshot({isSaving: false, error});
      throw error;
    }
  };

  return {
    start,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    setPaidMessageStars(stars) {
      setSnapshot({paidMessageStars: Math.max(0, stars)});
      updateChanges();
    },
    setBoostersEnabled(enabled) {
      boosters?.setEnabled(enabled);
      setSnapshot({boostersUnrestrict: boosters?.getValue()});
      updateChanges();
    },
    save,
    async confirmOnClose() {
      if(!snapshot.hasChanges || snapshot.isSaving) return;
      await save();
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      migrationUnsubscribe?.();
      permissions?.dispose();
      slowMode?.dispose();
      boosters?.dispose();
      exceptions?.dispose();
      listeners.clear();
    }
  };
}
