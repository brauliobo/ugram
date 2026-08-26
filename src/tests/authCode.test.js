import {describe, expect, it} from 'vitest';
import {attachAuthCodePhone, mapAuthCodeError} from '@appManagers/utils/authCode';

describe('auth code manager boundary', () => {
  it('attaches the phone number without mutating server data', () => {
    const response = {_: 'auth.sentCode', phone_code_hash: 'hash'};
    const result = attachAuthCodePhone(response, '+15550000000');

    expect(result).toEqual({...response, phone_number: '+15550000000'});
    expect(response.phone_number).toBeUndefined();
  });

  it('keeps an explicit phone number from the server', () => {
    const response = {_: 'auth.sentCode', phone_number: '+15551111111'};

    expect(attachAuthCodePhone(response, '+15550000000')).toBe(response);
  });

  it('maps flood waits and delivery failures to stable categories', () => {
    expect(mapAuthCodeError({type: 'FLOOD_WAIT_37'})).toEqual({
      kind: 'flood',
      type: 'FLOOD_WAIT_37',
      waitTime: 37
    });
    expect(mapAuthCodeError({type: 'PHONE_NUMBER_BANNED'}).kind).toBe('phoneBanned');
    expect(mapAuthCodeError({type: 'SEND_CODE_UNAVAILABLE'}).kind).toBe('unavailable');
    expect(mapAuthCodeError({type: 'UNKNOWN_AUTH_ERROR'})).toEqual({
      kind: 'generic',
      type: 'UNKNOWN_AUTH_ERROR',
      waitTime: 0
    });
  });
});
