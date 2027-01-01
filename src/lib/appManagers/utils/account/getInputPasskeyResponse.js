import base64ToBytes from '@helpers/string/base64ToBytes';

const decodeBase64Url = (value) => new TextDecoder().decode(base64ToBytes(value));

export default function getInputPasskey(credential) {
  const json = credential.toJSON();
  const {response} = json;
  const clientData = decodeBase64Url(response.clientDataJSON);
  if('attestationObject' in response) {
    return {
      _: 'inputPasskeyResponseRegister',
      client_data: {_: 'dataJSON', data: clientData},
      attestation_data: base64ToBytes(response.attestationObject)
    };
  }
  return {
    _: 'inputPasskeyResponseLogin',
    client_data: {_: 'dataJSON', data: clientData},
    authenticator_data: base64ToBytes(response.authenticatorData),
    signature: base64ToBytes(response.signature),
    user_handle: response.userHandle ? decodeBase64Url(response.userHandle) : ''
  };
}

export function getInputPasskeyCredential(credential) {
  const response = getInputPasskey(credential);
  const json = credential.toJSON();
  return {
    _: 'inputPasskeyCredentialPublicKey',
    id: json.id,
    raw_id: json.rawId,
    response
  };
}
