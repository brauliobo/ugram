import {VueRegionMode} from '@/vue';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import rootScope from '@lib/rootScope';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import StarsRevenuePopup from '@components/popups/StarsRevenuePopup.vue';

function titleForPeer(managers, peerId, botId) {
  const id = botId?.toPeerId ? botId.toPeerId(false) : undefined;
  return id ? Promise.resolve(managers.appPeersManager.getPeer(id)).then((peer) => getPeerDisplayName(peer, {includeUsername: false})) : Promise.resolve(undefined);
}

export class StarsRevenueController {
  constructor(options = {}) {
    this.options = options;
    this.managers = options.managers || rootScope.managers;
    this.peerId = options.peerId || rootScope.myId;
    this.state = {
      connected: [],
      error: undefined,
      loading: true,
      loadingAffiliates: false,
      loadingMore: false,
      loadingStats: false,
      hasMore: true,
      stats: undefined,
      suggested: [],
      transactions: [],
      ton: !!options.ton
    };
    this.statsVersion = 0;
    this.transactionsVersion = 0;
    this.affiliatesVersion = 0;
    this.transactionOffset = '';
    this.popup = createVuePopup({
      className: 'popup-stars-revenue',
      closable: true,
      layoutComponent: StarsRevenuePopup,
      layoutProps: this.layoutProps(),
      managers: this.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'stars-revenue-popup'
    });
  }

  layoutProps() {
    return {
      ...this.state,
      onAds: () => this.openAds(),
      onConnect: (item) => this.connect(item),
      onCurrency: (ton) => this.loadStats(ton),
      onLoadMore: () => this.loadTransactions(true),
      onRevoke: (item) => this.revoke(item),
      onTab: (tab) => this.loadTab(tab),
      onWithdraw: (options) => this.withdraw(options)
    };
  }

  update(patch) {
    this.state = {...this.state, ...patch};
    this.popup.setLayoutProps(this.layoutProps());
  }

  async loadStats(ton = false) {
    const version = ++this.statsVersion;
    const hasExistingStats = !!this.state.stats;
    this.update({
      error: undefined,
      loading: !hasExistingStats,
      loadingMore: false,
      loadingStats: true
    });
    try {
      const stats = await this.managers.appPaymentsManager.getStarsRevenueStats({peerId: this.peerId, ton, overwrite: true});
      if(version !== this.statsVersion) return undefined;
      this.transactionOffset = '';
      ++this.transactionsVersion;
      this.update({
        hasMore: true,
        loading: false,
        loadingStats: false,
        stats,
        ton,
        transactions: []
      });
      return stats;
    }
    catch(error) {
      if(version !== this.statsVersion) return undefined;
      this.update({
        error: error?.message || String(error),
        loading: false,
        loadingStats: false
      });
      return undefined;
    }
  }

  async loadTransactions(append = false) {
    if(this.state.loadingMore)
      return;
    const version = ++this.transactionsVersion;
    const offset = append ? this.transactionOffset : '';
    const ton = this.state.ton;
    this.update({error: undefined, loadingMore: true});
    try {
      const result = await this.managers.appPaymentsManager.getStarsTransactions(offset, true, ton);
      if(version !== this.transactionsVersion) return;
      const history = result?.history || [];
      this.transactionOffset = result?.next_offset || '';
      const transactions = append ? this.state.transactions.concat(history) : history;
      this.update({hasMore: !!this.transactionOffset, loadingMore: false, transactions});
    }
    catch(error) {
      if(version !== this.transactionsVersion) return;
      this.update({error: error?.message || String(error), loadingMore: false});
    }
  }

  async loadAffiliates() {
    const version = ++this.affiliatesVersion;
    this.update({error: undefined, loadingAffiliates: true});
    try {
      const [connectedResult, suggestedResult] = await Promise.all([
        this.managers.appPaymentsManager.getConnectedStarRefBots({peerId: this.peerId}),
        this.managers.appPaymentsManager.getSuggestedStarRefBots({peerId: this.peerId})
      ]);
      if(version !== this.affiliatesVersion) return;
      const connected = await Promise.all((connectedResult?.connected_bots || []).map(async(item) => ({
        ...item,
        title: await titleForPeer(this.managers, this.peerId, item.bot_id)
      })));
      if(version !== this.affiliatesVersion) return;
      const suggested = await Promise.all((suggestedResult?.suggested_bots || []).map(async(item) => ({
        ...item,
        title: await titleForPeer(this.managers, this.peerId, item.bot_id)
      })));
      if(version !== this.affiliatesVersion) return;
      this.update({connected, loadingAffiliates: false, suggested});
    }
    catch(error) {
      if(version !== this.affiliatesVersion) return;
      this.update({error: error?.message || String(error), loadingAffiliates: false});
    }
  }

  loadTab(tab) {
    if(tab === 'transactions' && !this.state.transactions.length)
      void this.loadTransactions();
    else if(tab === 'affiliates' && !this.state.connected.length && !this.state.suggested.length)
      void this.loadAffiliates();
  }

  async openAds() {
    const url = await this.managers.appPaymentsManager.getStarsRevenueAdsAccountUrl(this.peerId);
    this.options.openUrl?.(url);
    if(!this.options.openUrl && url)
      safeWindowOpen(url);
  }

  async withdraw(options) {
    const url = await this.managers.appPaymentsManager.getStarsRevenueWithdrawalUrl({peerId: this.peerId, ...options});
    this.options.openUrl?.(url);
    if(!this.options.openUrl && url)
      safeWindowOpen(url);
  }

  async connect(item) {
    await this.managers.appPaymentsManager.connectStarRefBot(this.peerId, item.bot_id);
    await this.loadAffiliates();
  }

  async revoke(item) {
    await this.managers.appPaymentsManager.editConnectedStarRefBot({peerId: this.peerId, link: item.url, revoked: true});
    await this.loadAffiliates();
  }

  async show() {
    this.popup.show();
    await this.loadStats(!!this.options.ton);
    return this;
  }

  hide() {
    this.popup.hide();
  }

  destroy() {
    this.popup.destroy();
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  forceHide() {
    this.popup.forceHide();
  }
}

export function showStarsRevenuePopup(options = {}) {
  return new StarsRevenueController(options).show();
}
