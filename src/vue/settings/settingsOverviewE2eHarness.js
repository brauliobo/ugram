import {mountVue} from '@/vue';
import SettingsOverviewActionPopup from '@components/vueTabs/SettingsOverviewActionPopup.vue';
import {createSettingsOverviewActions} from '@/vue/settings/settingsOverviewActions';
import {createSettingsOverviewController} from '@/vue/settings/settingsOverviewController';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

function createPeerId(value) {
  return {
    toString: () => String(value),
    toUserId: () => value
  };
}

export function mountSettingsOverviewE2E(options = {}) {
  const target = document.createElement('div');
  target.className = 'settings-overview-e2e-host';
  const focusTarget = document.createElement('button');
  focusTarget.dataset.testid = 'settings-overview-focus-target';
  focusTarget.textContent = 'Settings action';
  document.body.append(focusTarget, target);
  focusTarget.focus();
  const peerId = createPeerId(17);
  const events = [];
  const restoreBackend = patchE2eBackend({
    payments: {
      async getPremiumGiftOptions() {
        return [{currency: 'USD', months: 3, price: 499, priceStars: 100, raw: {id: 'premium'}, type: 'premium'}];
      },
      async getStarGiftOptions() {
        return [{raw: {id: 'rose', pFlags: {}, stars: 25, title: 'Rose'}, type: 'stargift'}];
      },
      async getPaymentForm() {
        return {_: 'payments.paymentFormStars', form_id: 'gift-form', invoice: {currency: 'XTR'}};
      },
      async getPremiumPromo() {
        return {period_options: [{amount: 499, bot_url: 'https://t.me/premium', currency: 'USD', months: 1}]};
      },
      async getStarsStatus() {
        return {balance: {amount: 42, nanos: 0}};
      },
      async getStarsStatusTon() {
        return {balance: {amount: '2500000000'}};
      },
      async getStarsTransactions(offset, inbound, ton) {
        events.push(`history:${ton ? 'ton' : 'stars'}:${offset || 'first'}`);
        return {
          history: [{amount: ton ? {amount: '1000000000'} : {amount: 3, nanos: 0}, date: 1, id: `${ton}-${offset || 'first'}`, peer: {_: ton ? 'Fragment' : 'App Store'}}],
          next_offset: offset ? '' : 'next'
        };
      },
      async sendStarsForm(invoice, formId) {
        events.push(`send:${invoice.gift_id}:${formId}`);
      }
    },
    messages: {
      async getTopMessages() {
        return {dialogs: []};
      }
    },
    peers: {
      async resolvePeerRef() {
        return {_: 'inputPeerUser'};
      },
      async isBroadcast() {
        return false;
      },
      async getPeer() {
        return {first_name: 'Casey', last_name: 'River', username: 'casey'};
      },
      async isRegularUser() {
        return true;
      }
    },
    profile: {
      async getProfile() {
        return {disallowed_gifts: {pFlags: {}}};
      }
    },
    users: {
      async getContactsPeerIds(query) {
        events.push(`search:${query}`);
        return [peerId];
      },
      async searchContacts() {
        return {my_results: [peerId], results: []};
      },
      async resolveUserRef() {
        return {_: 'inputUser', user_id: 17};
      }
    }
  });
  const controller = createSettingsOverviewController({premium: false});
  const actions = createSettingsOverviewActions(controller);
  const mounted = mountVue({
    component: SettingsOverviewActionPopup,
    props: {
      controller,
      openExternal(url) {
        events.push(`external:${url}`);
      },
      rtl: !!options.rtl,
      t: (key) => ({
        Back: 'Back',
        Close: 'Close',
        Loading: 'Loading…',
        Months: 'months',
        'Premium.Boarding.Info': 'Telegram Premium benefits',
        'Premium.Boarding.Title': 'Telegram Premium',
        Search: 'Search',
        Send: 'Send',
        SendGiftTo: 'Send gift to',
        ShowMore: 'Show more',
        StarGiftSendGift: 'Send gift',
        StarsBalance: 'Balance',
        NoResult: 'No results',
        MenuTelegramStars: 'Telegram Stars',
        MenuTelegramStarsTon: 'TON'
      })[key] || key
    },
    target
  });
  const api = {
    actions,
    destroy() {
      restoreBackend();
      mounted.unmount();
      controller.dispose();
      target.remove();
      focusTarget.remove();
      delete window.__settingsOverviewE2E;
      return controller.disposed;
    },
    getState: () => ({events: [...events], snapshot: controller.getSnapshot()})
  };
  window.__settingsOverviewE2E = api;
  return api;
}
