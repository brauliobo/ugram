import {createManagerService} from '../transport';

export const usernamesBindings = Object.freeze({
  check: ['appUsernamesManager', 'checkUsername'],
  getCollectibleInfo: [
    'appUsernamesManager',
    'getCollectibleInfo',
    undefined,
    (info) => ({
      purchaseDate: info.purchase_date,
      cryptoAmount: info.crypto_amount,
      cryptoCurrency: info.crypto_currency,
      amount: info.amount,
      currency: info.currency,
      url: info.url
    })
  ],
  reorder: ['appUsernamesManager', 'reorderUsernames'],
  resolve: ['appUsernamesManager', 'resolveUsername'],
  toggle: ['appUsernamesManager', 'toggleUsername'],
  update: ['appUsernamesManager', 'updateUsername']
});

export function createUsernamesService(context) {
  return createManagerService(usernamesBindings, context);
}
