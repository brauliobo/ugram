import {createAccountRef} from '@backend/accountRef';

export function createTelegramAccountRef(accountNumber) {
  return createAccountRef({
    providerId: 'telegram',
    accountId: accountNumber,
    all: accountNumber === undefined
  });
}
