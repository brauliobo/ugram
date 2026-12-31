import Modes from '@config/modes';
import backend from '@backend';
import {AuthStateKind, SentCodeDeliveryKind} from '@backend/model';

export function authStateToCardSpec(authState) {
  switch(backend.model.auth.stateKind(authState)) {
    case AuthStateKind.SIGN_IN:
      return {name: 'signIn'};
    case AuthStateKind.SIGN_QR:
      return {name: 'signQR'};
    case AuthStateKind.AUTH_CODE:
      return {name: 'authCode', payload: authState.sentCode};
    case AuthStateKind.PASSWORD:
      return {name: 'password'};
    case AuthStateKind.SIGN_UP:
      return {name: 'signUp', payload: authState.authCode};
    case AuthStateKind.SIGN_IMPORT:
      return {name: 'signImport', payload: authState.data};
    default: {
      const exhaustive = authState;
      throw new Error(`Unknown auth state: ${JSON.stringify(exhaustive)}`);
    }
  }
}

export function isLegacyAuthCard(_card) {
  return false;
}

export function isVueAuthCard(card) {
  return !isLegacyAuthCard(card);
}

export function getAuthTestCardSpec(initialCard) {
  if(!Modes.test) return initialCard;
  const params = new URLSearchParams(location.search);
  switch(params.get('authCard')) {
    case 'signIn':
      return {name: 'signIn'};
    case 'authCode':
      if(params.get('authCodeType') === 'email') {
        return {
          name: 'authCode',
          payload: backend.model.auth.createSentCode({
            typeKind: SentCodeDeliveryKind.EMAIL_CODE,
            typeFields: {
              length: 6,
              email_pattern: 'e***@example.com',
              reset_pending_date: params.get('resend') === 'ready' ? 0 : Math.floor(Date.now() / 1000) + 120
            },
            phoneCodeHash: 'e2e-auth-code',
            phoneNumber: '+15550000000'
          })
        };
      }
      return {
        name: 'authCode',
        payload: backend.model.auth.createSentCode({
          typeKind: SentCodeDeliveryKind.SMS,
          typeFields: {length: 6},
          phoneCodeHash: 'e2e-auth-code',
          phoneNumber: '+15550000000'
        })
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
