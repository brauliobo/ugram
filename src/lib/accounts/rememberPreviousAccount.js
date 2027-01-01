import sessionStorage from '@lib/sessionStorage';

export function rememberPreviousAccount(accountNumber) {
  return sessionStorage.set({previous_account: accountNumber});
}
