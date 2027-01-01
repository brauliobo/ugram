import {createManagerService} from '../transport';

export const passportBindings = Object.freeze({
  getRequest: ['appPassportManager', 'getAuthorizationForm', (params) => [{
    botId:     params.bot_id,
    scope:     params.scope,
    publicKey: params.public_key?.replaceAll('\r\n', '\n'),
    nonce:     params.nonce,
    payload:   params.payload
  }]],
  unlock: ['appPassportManager', 'unlock'],
  getLanguages: ['appPassportManager', 'getPassportConfig'],
  getValue: ['appPassportManager', 'getSecureValue'],
  getScan: ['appPassportManager', 'getScan'],
  save: ['appPassportManager', 'saveSecureValue'],
  remove: ['appPassportManager', 'deleteSecureValue'],
  authorize: ['appPassportManager', 'acceptAuthorization']
});

export function createPassportService(context) {
  return createManagerService(passportBindings, context);
}
