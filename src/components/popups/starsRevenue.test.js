import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';

const createVuePopup = vi.hoisted(() => vi.fn(() => ({
  destroy: vi.fn(),
  hide: vi.fn(),
  setLayoutProps: vi.fn(),
  show: vi.fn()
})));

vi.mock('@components/popups/vuePopupLifecycle', () => ({createVuePopup}));
vi.mock('@lib/rootScope', () => ({default: {
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  myId: 1
}}));
vi.mock('@/vue/adapters', () => ({createI18nAdapter: vi.fn(() => ({dispose: vi.fn()}))}));

import {StarsRevenueController} from '@components/popups/starsRevenue';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createManagers() {
  return ((__m) => { mockBackend({payments: {...__m.appPaymentsManager, ...(__m.appPaymentsManager?.getInputInvoiceByPeerId ? {resolveInvoiceByPeer: __m.appPaymentsManager.getInputInvoiceByPeerId} : {}), ...(__m.appPaymentsManager?.getInputInvoiceBySlug ? {resolveInvoiceBySlug: __m.appPaymentsManager.getInputInvoiceBySlug} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
    appPaymentsManager: {
      connectStarRefBot: vi.fn(async() => ({})),
      editConnectedStarRefBot: vi.fn(async() => ({})),
      getConnectedStarRefBots: vi.fn(async() => ({connected_bots: [{bot_id: 20, url: 'https://t.me/$ref'}]})),
      getStarsRevenueAdsAccountUrl: vi.fn(async() => 'https://ads.example'),
      getStarsRevenueStats: vi.fn(async() => ({status: {available_balance: {amount: 12}, current_balance: {amount: 20}, overall_revenue: {amount: 40}}})),
      getStarsRevenueWithdrawalUrl: vi.fn(async() => 'https://fragment.example'),
      getStarsTransactions: vi.fn(async() => ({history: [{id: 1, amount: {amount: 3}}], next_offset: ''})),
      getSuggestedStarRefBots: vi.fn(async() => ({suggested_bots: [{bot_id: 21}]}))
    },
    appPeersManager: {
      getPeer: vi.fn(async() => ({_: 'user', first_name: 'Bot'}))
    }
  });
}

describe('StarsRevenueController', () => {
  it('loads stats, transactions, affiliate lists, and withdrawal links through managers', async() => {
    const managers = createManagers();
    const openUrl = vi.fn();
    const controller = new StarsRevenueController({managers, openUrl, peerId: (10).toPeerId(false)});
    await controller.show();
    expect(managers.appPaymentsManager.getStarsRevenueStats).toHaveBeenCalledWith({peerId: (10).toPeerId(false), ton: false, overwrite: true});

    await controller.loadTransactions();
    expect(managers.appPaymentsManager.getStarsTransactions).toHaveBeenCalledWith('', true, false);
    await controller.loadAffiliates();
    expect(managers.appPaymentsManager.getConnectedStarRefBots).toHaveBeenCalledWith({peerId: (10).toPeerId(false)});
    expect(managers.appPaymentsManager.getSuggestedStarRefBots).toHaveBeenCalledWith({peerId: (10).toPeerId(false)});

    await controller.withdraw({ton: false, amount: 5});
    expect(managers.appPaymentsManager.getStarsRevenueWithdrawalUrl).toHaveBeenCalledWith({peerId: (10).toPeerId(false), ton: false, amount: 5});
    expect(openUrl).toHaveBeenCalledWith('https://fragment.example');
    controller.destroy();
  });

  it('connects and revokes affiliate bots, then refreshes the list', async() => {
    const managers = createManagers();
    const controller = new StarsRevenueController({managers, peerId: (10).toPeerId(false)});
    await controller.connect({bot_id: 21});
    expect(managers.appPaymentsManager.connectStarRefBot).toHaveBeenCalledWith((10).toPeerId(false), 21);
    await controller.revoke({url: 'https://t.me/$ref'});
    expect(managers.appPaymentsManager.editConnectedStarRefBot).toHaveBeenCalledWith({peerId: (10).toPeerId(false), link: 'https://t.me/$ref', revoked: true});
    controller.destroy();
  });
});
