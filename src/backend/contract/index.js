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
import {sessionContract} from './session';
import {statisticsContract} from './statistics';
import {translationsContract} from './translations';
import {passportContract} from './passport';
import {aiContract} from './ai';
import {historyContract} from './history';
import {invitesContract} from './invites';
import {channelsContract} from './channels';
import {forumsContract} from './forums';
import {foldersContract} from './folders';
import {monoforumsContract} from './monoforums';
import {secretChatsContract} from './secretChats';
import {localHistoryContract} from './localHistory';
import {draftsContract} from './drafts';
import {threadsContract} from './threads';
import {contactsContract} from './contacts';
import {i18nContract} from './i18n';
import {themesContract} from './themes';
import {gifsContract} from './gifs';
import {usernamesContract} from './usernames';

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
  session: sessionContract,
  statistics: statisticsContract,
  translations: translationsContract,
  passport: passportContract,
  ai: aiContract,
  history: historyContract,
  invites: invitesContract,
  channels: channelsContract,
  forums: forumsContract,
  folders: foldersContract,
  monoforums: monoforumsContract,
  secretChats: secretChatsContract,
  localHistory: localHistoryContract,
  drafts: draftsContract,
  threads: threadsContract,
  contacts: contactsContract,
  i18n: i18nContract,
  themes: themesContract,
  gifs: gifsContract,
  usernames: usernamesContract

});

export const BACKEND_DOMAINS = Object.freeze(Object.keys(BACKEND_CONTRACT));

export const BACKEND_FEATURES = Object.freeze([
  ...new Set(BACKEND_DOMAINS.flatMap((domain) => BACKEND_CONTRACT[domain].features))
]);

export {command, defineDomainContract, METHOD_KINDS, peek, query, subscribe} from './declare';
