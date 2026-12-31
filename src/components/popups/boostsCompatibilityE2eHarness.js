import backend from '@backend';
import {BoostsViaGiftsController} from './boostsViaGiftsController';

export async function mountBoostsCompatibilityE2E(options = {}) {
  Object.assign(backend.payments, {
    getPremiumGiftCodeOptions: async() => [
      {months: 12, users: 1, amount: 1000, currency: 'USD'},
      {months: 12, users: 10, amount: 9000, currency: 'USD'},
      {months: 3, users: 1, amount: 300, currency: 'USD'}
    ],
    getStarsGiveawayOptions: async() => [{stars: 100, amount: 100, currency: 'USD', yearly_boosts: 10, winners: [{users: 1, per_user_stars: 100, yearly_boosts: 10}, {users: 5, per_user_stars: 80, yearly_boosts: 50}]}],
    launchPrepaidGiveaway: async() => undefined
  });
  Object.assign(backend.session, {
    getAppConfig: async() => ({giveaway_add_peers_max: 3, giveaway_countries_max: 3, giveaway_period_max: 604800, giveaway_boosts_per_premium: 4})
  });
  const model = new BoostsViaGiftsController(options.peerId || -100, options.prepaidGiveaway, undefined);
  await model.show();
  window.__boostsCompatibilityE2E = {
    getState: () => ({...model.getSnapshot()}),
    close: () => model.hide()
  };
  return model;
}
