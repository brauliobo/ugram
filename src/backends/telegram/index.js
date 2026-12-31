import {MODEL_FEATURES} from '@backend/model/contract.js';
import telegramModel from './model/index.js';
import {buildTelegramEntityTypes} from './model/entityTypes.js';
import {TELEGRAM_BACKEND_CONSTANTS} from './constants';
import {createTelegramEvents} from './events';
import {createMessagesService, messagesBindings} from './services/messages';
import {authBindings, createAuthService} from './services/auth';
import {createDialogsService, dialogsBindings} from './services/dialogs';
import {createPeersService, peersBindings} from './services/peers';
import {createChatsService, chatsBindings} from './services/chats';
import {createUsersService, usersBindings} from './services/users';
import {createProfileService, profileBindings} from './services/profile';
import {createFilesService, filesBindings} from './services/files';
import {createStickersService, stickersBindings} from './services/stickers';
import {createReactionsService, reactionsBindings} from './services/reactions';
import {createPollsService, pollsBindings} from './services/polls';
import {createStoriesService, storiesBindings} from './services/stories';
import {createCallsService, callsBindings} from './services/calls';
import {createTelegramPrivateCallTransport} from './calls/privateCallTransport';
import {createPaymentsService, paymentsBindings} from './services/payments';
import {createBotsService, botsBindings} from './services/bots';
import {createBusinessService, businessBindings} from './services/business';
import {createCommunitiesService, communitiesBindings} from './services/communities';
import {createPrivacyService, privacyBindings} from './services/privacy';
import {createAccountService, accountBindings} from './services/account';
import {createSettingsService, settingsBindings} from './services/settings';
import {createSecurityService, securityBindings} from './services/security';
import {createSessionService, sessionBindings} from './services/session';
import {createStatisticsService, statisticsBindings} from './services/statistics';
import {createTranslationsService, translationsBindings} from './services/translations';
import {createAiService, aiBindings} from './services/ai';
import {createHistoryService, historyBindings} from './services/history';

const SERVICE_FACTORIES = Object.freeze({
  messages: createMessagesService,
  dialogs: createDialogsService,
  peers: createPeersService,
  chats: createChatsService,
  users: createUsersService,
  profile: createProfileService,
  files: createFilesService,
  stickers: createStickersService,
  reactions: createReactionsService,
  polls: createPollsService,
  stories: createStoriesService,
  payments: createPaymentsService,
  bots: createBotsService,
  business: createBusinessService,
  communities: createCommunitiesService,
  privacy: createPrivacyService,
  account: createAccountService,
  settings: createSettingsService,
  security: createSecurityService,
  session: createSessionService,
  statistics: createStatisticsService,
  translations: createTranslationsService,
  ai: createAiService,
  history: createHistoryService
});

export const TELEGRAM_SERVICE_BINDINGS = Object.freeze({
  auth: authBindings,
  messages: messagesBindings,
  dialogs: dialogsBindings,
  peers: peersBindings,
  chats: chatsBindings,
  users: usersBindings,
  profile: profileBindings,
  files: filesBindings,
  stickers: stickersBindings,
  reactions: reactionsBindings,
  polls: pollsBindings,
  stories: storiesBindings,
  calls: callsBindings,
  payments: paymentsBindings,
  bots: botsBindings,
  business: businessBindings,
  communities: communitiesBindings,
  privacy: privacyBindings,
  account: accountBindings,
  settings: settingsBindings,
  security: securityBindings,
  session: sessionBindings,
  statistics: statisticsBindings,
  translations: translationsBindings,
  ai: aiBindings,
  history: historyBindings
});

export const TELEGRAM_FEATURES = Object.freeze([
  ...Object.keys(MODEL_FEATURES),
  'calls.debugReport',
  'calls.group.joinAs',
  'calls.group.inviteLink',
  'calls.group.recording',
  'calls.group.messages',
  'calls.group.title',
  'calls.e2e',
  'calls.livestream',
  'localHistory',
  'telegram.specialPeers'
]);

export {createTelegramAccountRef} from './accountRef';

export function createTelegramProvider() {
  const authMachines = new Map();
  const privateCalls = createTelegramPrivateCallTransport();
  return {
    id: 'telegram',
    features: TELEGRAM_FEATURES,
    model: telegramModel,
    entityTypes: import.meta.env.PROD ? undefined : buildTelegramEntityTypes(),
    events: createTelegramEvents(),
    createEvents(context) {
      return createTelegramEvents(context);
    },
    constants: TELEGRAM_BACKEND_CONSTANTS,
    createService(domain, context) {
      if(domain === 'auth') {
        return createAuthService(context, authMachines);
      }
      if(domain === 'calls') {
        return createCallsService(context, privateCalls);
      }
      const factory = SERVICE_FACTORIES[domain];
      if(!factory) {
        throw new Error(`Telegram provider has no service for domain "${domain}"`);
      }
      return factory(context);
    }
  };
}
