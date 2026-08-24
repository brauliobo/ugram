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

export function isLegacyAuthCard(_card: CardSpec): boolean {
  return false;
}

export function isVueAuthCard(card: CardSpec): card is CardSpec {
  return !isLegacyAuthCard(card);
}

export function getAuthTestCardSpec(initialCard: CardSpec): CardSpec {
  if(!Modes.test) return initialCard;

  switch(new URLSearchParams(location.search).get('authCard')) {
    case 'signIn':
      return {name: 'signIn'};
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
    case 'signUp':
      return {
        name: 'signUp',
        payload: {
          phone_number: '+15550000000',
          phone_code_hash: 'e2e-auth-code'
        }
      };
    case 'emailRecover':
      return {name: 'emailRecover', payload: {email_pattern: 'e***@example.com'}};
    case 'signQR':
      return {name: 'signQR'};
    case 'signImport':
      return {
        name: 'signImport',
        payload: {
          token: 'e2e-web-token',
          userId: 1,
          dcId: 2,
          isTest: true,
          tgAddr: ''
        }
      };
    default:
      return initialCard;
  }
}
