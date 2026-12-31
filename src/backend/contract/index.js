import {messagesContract} from './messages';
import {authContract} from './auth';
import {dialogsContract} from './dialogs';
import {peersContract} from './peers';
import {chatsContract} from './chats';
import {usersContract} from './users';
import {profileContract} from './profile';
import {filesContract} from './files';
import {stickersContract} from './stickers';
import {reactionsContract} from './reactions';
import {pollsContract} from './polls';
import {storiesContract} from './stories';
import {callsContract} from './calls';
import {paymentsContract} from './payments';
import {botsContract} from './bots';
import {businessContract} from './business';
import {communitiesContract} from './communities';
import {privacyContract} from './privacy';
import {accountContract} from './account';
import {settingsContract} from './settings';
import {securityContract} from './security';
import {sessionContract} from './session';
import {statisticsContract} from './statistics';
import {translationsContract} from './translations';
import {aiContract} from './ai';
import {historyContract} from './history';

export const BACKEND_CONTRACT = Object.freeze({
  auth: authContract,
  messages: messagesContract,
  dialogs: dialogsContract,
  peers: peersContract,
  chats: chatsContract,
  users: usersContract,
  profile: profileContract,
  files: filesContract,
  stickers: stickersContract,
  reactions: reactionsContract,
  polls: pollsContract,
  stories: storiesContract,
  calls: callsContract,
  payments: paymentsContract,
  bots: botsContract,
  business: businessContract,
  communities: communitiesContract,
  privacy: privacyContract,
  account: accountContract,
  settings: settingsContract,
  security: securityContract,
  session: sessionContract,
  statistics: statisticsContract,
  translations: translationsContract,
  ai: aiContract,
  history: historyContract
});

export const BACKEND_DOMAINS = Object.freeze(Object.keys(BACKEND_CONTRACT));

export const BACKEND_FEATURES = Object.freeze([
  ...new Set(BACKEND_DOMAINS.flatMap((domain) => BACKEND_CONTRACT[domain].features))
]);

export {command, defineDomainContract, METHOD_KINDS, peek, query, subscribe} from './declare';
