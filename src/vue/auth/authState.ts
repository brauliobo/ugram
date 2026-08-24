import type {AuthState} from '@types';
import type {CardSpec} from '@/pages/authFlow';
import Modes from '@config/modes';

export type MountAuthFlowState = Exclude<AuthState, AuthState.signedIn>;

export function authStateToCardSpec(authState: MountAuthFlowState): CardSpec {
  switch(authState._) {
    case 'authStateSignIn':
      return {name: 'signIn'};
    case 'authStateSignQr':
      return {name: 'signQR'};
    case 'authStateAuthCode':
      return {name: 'authCode', payload: authState.sentCode};
    case 'authStatePassword':
      return {name: 'password'};
    case 'authStateSignUp':
      return {name: 'signUp', payload: authState.authCode};
    case 'authStateSignImport':
      return {name: 'signImport', payload: authState.data};
    default: {
      const exhaustive: never = authState;
      throw new Error(`Unknown auth state: ${JSON.stringify(exhaustive)}`);
    }
  }
}

export function isLegacyAuthCard(card: CardSpec): boolean {
  return card.name !== 'signIn' && card.name !== 'authCode' && card.name !== 'password';
}

export function isVueAuthCard(card: CardSpec): card is Extract<CardSpec, {name: 'signIn' | 'authCode' | 'password'}> {
  return !isLegacyAuthCard(card);
}

export function getAuthTestCardSpec(initialCard: CardSpec): CardSpec {
  if(!Modes.test) return initialCard;

  switch(new URLSearchParams(location.search).get('authCard')) {
    case 'authCode':
      return {
        name: 'authCode',
        payload: {
          _: 'auth.sentCode',
          type: {_: 'auth.sentCodeTypeSms', length: 6},
          phone_code_hash: 'e2e-auth-code',
          phone_number: '+15550000000'
        }
      };
    case 'password':
      return {name: 'password'};
    default:
      return initialCard;
  }
}
