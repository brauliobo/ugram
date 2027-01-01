import {BACKEND_FEATURES} from '@backend/contract/index';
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
import {createTelegramE2eManager} from './calls/e2eSession';
import {createTelegramLivestreamTransport} from './calls/livestreamTransport';
import {createTelegramPrivateCallTransport} from './calls/privateCallTransport';
import {telegramAccountNumber} from './transport';
import {createPaymentsService, paymentsBindings} from './services/payments';
import {createBotsService, botsBindings} from './services/bots';
import {createBusinessService, businessBindings} from './services/business';
import {createCommunitiesService, communitiesBindings} from './services/communities';
import {createPrivacyService, privacyBindings} from './services/privacy';
import {createAccountService, accountBindings} from './services/account';
import {createSessionService, sessionBindings} from './services/session';
import {createStatisticsService, statisticsBindings} from './services/statistics';
import {createTranslationsService, translationsBindings} from './services/translations';
import {createPassportService, passportBindings} from './services/passport';
import {createAiService, aiBindings} from './services/ai';
import {createHistoryService, historyBindings} from './services/history';
import {createInvitesService, invitesBindings} from './services/invites';
import {createChannelsService, channelsBindings} from './services/channels';
import {createForumsService, forumsBindings} from './services/forums';
import {createFoldersService, foldersBindings} from './services/folders';
import {createMonoforumsService, monoforumsBindings} from './services/monoforums';
import {createSecretChatsService, secretChatsBindings} from './services/secretChats';
import {createLocalHistoryService, localHistoryBindings} from './services/localHistory';
import {createDraftsService, draftsBindings} from './services/drafts';
import {createThreadsService, threadsBindings} from './services/threads';
import {createContactsService, contactsBindings} from './services/contacts';
import {createI18nService, i18nBindings} from './services/i18n';
import {createThemesService, themesBindings} from './services/themes';
import {createGifsService, gifsBindings} from './services/gifs';
import {createUsernamesService, usernamesBindings} from './services/usernames';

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
  session: createSessionService,
  statistics: createStatisticsService,
  translations: createTranslationsService,
  passport: createPassportService,
  ai: createAiService,
  history: createHistoryService,
  invites: createInvitesService,
  channels: createChannelsService,
  forums: createForumsService,
  folders: createFoldersService,
  monoforums: createMonoforumsService,
  secretChats: createSecretChatsService,
  localHistory: createLocalHistoryService,
  drafts: createDraftsService,
  threads: createThreadsService,
  contacts: createContactsService,
  i18n: createI18nService,
  themes: createThemesService,
  gifs: createGifsService,
  usernames: createUsernamesService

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
  session: sessionBindings,
  statistics: statisticsBindings,
  translations: translationsBindings,
  passport: passportBindings,
  ai: aiBindings,
  history: historyBindings,
  invites: invitesBindings,
  channels: channelsBindings,
  forums: forumsBindings,
  folders: foldersBindings,
  monoforums: monoforumsBindings,
  secretChats: secretChatsBindings,
  localHistory: localHistoryBindings,
  drafts: draftsBindings,
  threads: threadsBindings,
  contacts: contactsBindings,
  i18n: i18nBindings,
  themes: themesBindings,
  gifs: gifsBindings,
  usernames: usernamesBindings

});

export const TELEGRAM_FEATURES = Object.freeze([...new Set([
  ...BACKEND_FEATURES,
  ...Object.keys(MODEL_FEATURES),
  'calls.debugReport',
  'calls.group.joinAs',
  'calls.group.inviteLink',
  'calls.group.recording',
  'calls.group.messages',
  'calls.group.title',
  'calls.e2e',
  'calls.livestream',
  'localHistory'
])]);

export {createTelegramAccountRef} from './accountRef';

export function createTelegramProvider() {
  const calls = new Map();
  function getCalls(context) {
    const account = telegramAccountNumber(context);
    if(!calls.has(account)) {
      calls.set(account, createCallsService(
        context,
        createTelegramPrivateCallTransport(context),
        createTelegramE2eManager(context),
        createTelegramLivestreamTransport(context)
      ));
    }
    return calls.get(account);
  }
  return {
    id: 'telegram',
    features: TELEGRAM_FEATURES,
    model: telegramModel,
    entityTypes: import.meta.env.PROD ? undefined : buildTelegramEntityTypes(),
    events: createTelegramEvents({}, getCalls),
    createEvents(context) {
      return createTelegramEvents(context, getCalls);
    },
    constants: TELEGRAM_BACKEND_CONSTANTS,
    createService(domain, context) {
      if(domain === 'auth') {
        return createAuthService(context);
      }
      if(domain === 'calls') {
        return getCalls(context);
      }
      const factory = SERVICE_FACTORIES[domain];
      if(!factory) {
        throw new Error(`Telegram provider has no service for domain "${domain}"`);
      }
      return factory(context);
    }
  };
}

export {createTelegramProvider as createProvider};
