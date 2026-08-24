import type {AuthSentCode} from '@layer';
import type {AuthState} from '@types';

export type CardName =
  | 'signIn'
  | 'authCode'
  | 'password'
  | 'signUp'
  | 'emailRecover'
  | 'signQR'
  | 'signImport';

export type CardPayloadMap = {
  signIn: void;
  authCode: AuthSentCode.authSentCode & {phone_number?: string};
  password: void;
  signUp: {phone_number: string, phone_code_hash: string};
  emailRecover: {email_pattern: string};
  signQR: void;
  signImport: AuthState.signImport['data'];
};

export type CardSpec = {
  [K in CardName]: CardPayloadMap[K] extends void
    ? {name: K}
    : {name: K, payload: CardPayloadMap[K]};
}[CardName];

export type AuthNavigationListener = (spec: CardSpec) => void;

let activeCard: CardSpec | null = null;
const authNavigationListeners = new Set<AuthNavigationListener>();

export function getCurrentAuthCard(): CardSpec | null {
  return activeCard;
}

export function subscribeAuthNavigation(listener: AuthNavigationListener): () => void {
  authNavigationListeners.add(listener);
  return () => authNavigationListeners.delete(listener);
}

export function navigateAuth(spec: CardSpec): void {
  activeCard = spec;
  authNavigationListeners.forEach((listener) => listener(spec));
}

if(import.meta.hot) import.meta.hot.accept();
