import {LOCAL_STATE_INIT} from '@/backends/shared/localState';
import {AuthStateKind} from '@backend/model';
import {AuthStepKind} from '@backend/contract/auth';
import {createMemoryHistorySource} from './historySource';
import {BACKEND_EVENTS} from '@backend/contract/events';
import {createMemoryEvents} from './events';
import memoryModel from './model/index';
import {MEMORY_ENTITY_TYPE_CHECKS} from './model/entityTypes';
import {createMemoryStore} from './store';
import {createMemoryAuthService} from './services/auth';
import {createMemoryAccountService} from './services/account';
import {createMemorySessionService} from './services/session';
import {createMemoryUsersService} from './services/users';
import {createMemoryPeersService} from './services/peers';
import {createMemoryChatsService} from './services/chats';
import {createMemoryDialogsService} from './services/dialogs';
import {createMemoryMessagesService} from './services/messages';
import {createMemoryProfileService} from './services/profile';
import {createMemoryFilesService} from './services/files';
import {
  MEMORY_ENTITY_TYPES,
  deepFreeze,
  makeMemoryChat,
  makeMemoryDialog,
  makeMemoryDocument,
  makeMemoryFormatRun,
  makeMemoryFullPeer,
  makeMemoryMediaEnvelope,
  makeMemoryMessage,
  makeMemoryNotifyTarget,
  makeMemoryParticipant,
  makeMemoryPeerRef,
  makeMemoryPeerSettings,
  makeMemoryPhoto,
  makeMemoryServiceMessage,
  makeMemoryUser
} from './entities';

export const MEMORY_FEATURES = Object.freeze(['core', 'chats.groups', 'users.presence', 'dialogs.pin', 'dialogs.unreadMark']);

const CORE_SERVICE_FACTORIES = Object.freeze({
  account: createMemoryAccountService,
  session: createMemorySessionService,
  users: createMemoryUsersService,
  peers: createMemoryPeersService,
  chats: createMemoryChatsService,
  dialogs: createMemoryDialogsService,
  messages: createMemoryMessagesService,
  profile: createMemoryProfileService,
  files: createMemoryFilesService
});

export function createMemoryProvider(options = {}) {
  const events = createMemoryEvents();
  const store = createMemoryStore(options, events);
  const authService = createMemoryAuthService(store, options.auth);

  function receiveMessage(msgSpec) {
    const msg = msgSpec.entityType ? deepFreeze(msgSpec) : makeMemoryMessage({
      id: msgSpec.id ?? store.allocateMessageId(),
      ...msgSpec
    });
    return store.appendMessage(msg);
  }

  function receiveTyping(peerId, userId, actionKind = 'typing') {
    const typings = deepFreeze([{userId, action: {entityType: MEMORY_ENTITY_TYPES.TYPING_ACTION, actionKind}}]);
    store.typingsByPeer.set(peerId, typings);
    events.dispatch(BACKEND_EVENTS.PEER_TYPINGS, {peerId, typings});
    return typings;
  }

  return {
    id: options.id ?? 'memory',
    features: MEMORY_FEATURES,
    async start(host) {
      const step = await authService.getStep();
      const kind = step.kind === AuthStepKind.AUTHENTICATED ? AuthStateKind.SIGNED_IN : AuthStateKind.SIGN_IN;
      return host.startLocal({
        history: createMemoryHistorySource(store),
        state: {...LOCAL_STATE_INIT, authState: memoryModel.auth.createState(kind), settings: memoryModel.localSettings.defaults()},
        downloads: {setQueue: (id) => store.downloadQueueId = id}
      });
    },
    supports: (feature) => MEMORY_FEATURES.includes(feature),
    model: memoryModel,
    entityTypes: MEMORY_ENTITY_TYPE_CHECKS,
    events,
    constants: Object.freeze({}),
    createService(domain, context) {
      if(domain === 'auth') {
        return authService;
      }
      const factory = CORE_SERVICE_FACTORIES[domain];
      if(!factory) {
        throw new Error(`Memory provider does not support domain "${domain}"`);
      }
      return factory(store, events, context);
    },
    // Test / fixture helpers (never part of the UI backend contract)
    store,
    receiveMessage,
    receiveEdit: store.editMessage,
    receiveDelete: store.deleteMessages,
    receiveTyping
  };
}

export {createMemoryHistorySource} from './historySource';
export {
  MEMORY_ENTITY_TYPES,
  deepFreeze,
  makeMemoryChat,
  makeMemoryDialog,
  makeMemoryDocument,
  makeMemoryFormatRun,
  makeMemoryFullPeer,
  makeMemoryMediaEnvelope,
  makeMemoryMessage,
  makeMemoryNotifyTarget,
  makeMemoryParticipant,
  makeMemoryPeerRef,
  makeMemoryPeerSettings,
  makeMemoryPhoto,
  makeMemoryServiceMessage,
  makeMemoryUser
};
