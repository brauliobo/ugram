import {formatNanoton} from '@helpers/paymentsWrapCurrencyAmount';
import {getStarsTransactionTitleKey} from '@helpers/starsTransactionTitleKey';
import I18n from '@lib/langPack';
import backend from '@backend';
import {InvoiceKind, PaymentFormKind} from '@backend/model';

const EMPTY_STATE = Object.freeze({
  busy: false,
  error: undefined,
  giftOptions: [],
  history: [],
  historyOffset: '',
  loading: false,
  loadingMore: false,
  premiumOptions: [],
  premiumActive: false,
  premiumPlans: [],
  recipients: [],
  selectedGift: undefined,
  selectedRecipient: undefined,
  ton: false,
  view: undefined,
  walletBalance: ''
});

function getPeerName(peer) {
  return [backend.model.peer.firstName(peer), backend.model.peer.lastName(peer)].filter(Boolean).join(' ') || peer?.title || peer?.username || '';
}

function getErrorMessage(error) {
  return error?.message || error?.type || String(error || 'Unknown error');
}

function getGiftId(gift) {
  return gift.type === 'premium' ? `premium-${gift.months}` : `star-${gift.raw.id}`;
}

function getGiftTitle(gift) {
  if(gift.type === 'premium') return `${gift.months} months Premium`;
  return gift.raw.title || gift.raw.slug || `Gift ${gift.raw.id}`;
}

function presentGift(gift) {
  const raw = gift.raw || {};
  const stars = gift.type === 'premium' ? gift.priceStars : raw.stars;
  return {
    available: gift.type === 'premium' ? undefined : backend.model.gift.details(gift.raw)?.availability?.remains,
    id: getGiftId(gift),
    raw: gift,
    stars,
    title: getGiftTitle(gift)
  };
}

function presentTransaction(transaction, ton) {
  const amount = transaction.stars?.amount ?? transaction.stars ?? transaction.amount?.amount ?? transaction.amount ?? 0;
  const peer = transaction.peer;
  return {
    amount: ton ? formatNanoton(String(amount)) : String(backend.model.payment.formatStarsAmount(amount)),
    id: transaction.id || `${transaction.date}-${amount}`,
    incoming: Number(amount) >= 0,
    title: transaction.title || peer?.title || I18n.format(getStarsTransactionTitleKey(transaction), true)
  };
}

export function createSettingsOverviewController(options = {}) {
  const listeners = new Set();
  let disposed = false;
  let requestVersion = 0;
  let state = {...EMPTY_STATE, premiumActive: !!options.premium};

  const publish = (patch) => {
    if(disposed) return;
    state = {...state, ...patch};
    [...listeners].forEach((listener) => listener(state));
  };

  const beginRequest = (patch = {}) => {
    const version = ++requestVersion;
    publish({...patch, error: undefined, loading: true});
    return version;
  };

  const isCurrent = (version) => !disposed && version === requestVersion;

  const fail = (version, error) => {
    if(!isCurrent(version)) return;
    publish({busy: false, error: getErrorMessage(error), loading: false, loadingMore: false});
  };

  const openPremium = async() => {
    const version = beginRequest({premiumPlans: [], view: 'premium'});
    try {
      const promo = await backend.payments.getPremiumPromo();
      if(!isCurrent(version)) return;
      if(backend.supports('account.premiumEvents')) void backend.account.recordPremiumView([]);
      publish({
        loading: false,
        premiumPlans: backend.model.payment.premiumPromoDetails(promo).periodOptions.map((plan) => ({
          amount: plan.amount,
          botUrl: plan.botUrl,
          currency: plan.currency,
          months: plan.months
        }))
      });
    }
    catch(error) {
      fail(version, error);
    }
  };

  const loadWalletPage = async(version, offset = '') => {
    const result = await backend.payments.getStarsTransactions({offset, ton: state.ton});
    if(!isCurrent(version)) return;
    const {items, nextOffset} = backend.model.payment.starsTransactionsPage(result);
    publish({
      history: offset ? [...state.history, ...items.map((item) => presentTransaction(item, state.ton))] :
        items.map((item) => presentTransaction(item, state.ton)),
      historyOffset: nextOffset,
      loading: false,
      loadingMore: false
    });
  };

  const openWallet = async(ton) => {
    const version = beginRequest({history: [], historyOffset: '', loadingMore: false, ton, view: 'wallet', walletBalance: ''});
    try {
      const status = await (ton ? backend.payments.getStarsStatusTon(true) : backend.payments.getStarsStatus(true));
      if(!isCurrent(version)) return;
      publish({walletBalance: ton ? formatNanoton(String(status.balance.amount)) : String(backend.model.payment.formatStarsAmount(status.balance))});
      await loadWalletPage(version);
    }
    catch(error) {
      fail(version, error);
    }
  };

  const loadMoreHistory = async() => {
    if(state.loading || state.loadingMore || !state.historyOffset) return;
    const version = ++requestVersion;
    publish({error: undefined, loadingMore: true});
    try {
      await loadWalletPage(version, state.historyOffset);
    }
    catch(error) {
      fail(version, error);
    }
  };

  const searchRecipients = async(query = '') => {
    const version = beginRequest();
    try {
      const [contactPeerIds, discovered] = await Promise.all([
        backend.contacts.listIds({query, includeSaved: false, sortBy: 'name', limit: 50}),
        query ? backend.contacts.search(query, 50).then((result) => {
          const {myResults, results} = backend.model.peer.contactSearchResults(result);
          return [...myResults, ...results];
        }) :
          backend.dialogs.list({folderId: 0, limit: 50}).then((result) => result?.dialogs?.map((dialog) => dialog.peerId) || [])
      ]);
      const unique = new Map([...contactPeerIds, ...discovered].map((peerId) => [String(peerId), peerId]));
      const peers = (await Promise.all([...unique.values()].map(async(peerId) => {
        const peer = await backend.peers.get(peerId);
        if(!backend.model.peer.isRegularUser(peer) && !backend.model.peer.isBroadcastChannel(peer)) return;
        return {peer, peerId};
      }))).filter(Boolean);
      if(!isCurrent(version)) return;
      publish({
        loading: false,
        recipients: peers.map(({peer, peerId}) => ({
          id: String(peerId),
          name: getPeerName(peer),
          peerId,
          username: peer.username ? `@${peer.username}` : ''
        }))
      });
    }
    catch(error) {
      fail(version, error);
    }
  };

  const openGiftRecipients = async() => {
    publish({
      error: undefined,
      giftOptions: [],
      premiumOptions: [],
      recipients: [],
      selectedGift: undefined,
      selectedRecipient: undefined,
      view: 'gift-recipients'
    });
    await searchRecipients();
  };

  const selectRecipient = async(recipient) => {
    const version = beginRequest({selectedRecipient: recipient, view: 'gift-options'});
    try {
      const isUser = backend.model.peer.isRegularUser(await backend.peers.get(recipient.peerId));
      const [premiumOptions, giftOptions, profile] = await Promise.all([
        isUser ? backend.payments.getPremiumGiftOptions() : [],
        backend.payments.getStarGiftOptions(),
        isUser ? backend.profile.getFull({peerId: recipient.peerId}).catch(() => undefined) : undefined
      ]);
      if(!isCurrent(version)) return;
      const disallowed = backend.model.peer.disallowedGifts(profile);
      const allowedPremium = backend.model.privacy.isGiftDisallowed(profile, 'disallow_premium_gifts') ? [] : premiumOptions;
      const allowedGifts = giftOptions.filter((gift) => backend.model.gift.sendPolicy(gift, disallowed).allowed);
      publish({
        giftOptions: allowedGifts.map(presentGift),
        loading: false,
        premiumOptions: allowedPremium.map(presentGift)
      });
    }
    catch(error) {
      fail(version, error);
    }
  };

  const selectGift = (gift) => publish({error: undefined, selectedGift: gift, view: 'gift-confirm'});

  const sendGift = async() => {
    if(state.busy || !state.selectedGift || !state.selectedRecipient) return;
    publish({busy: true, error: undefined});
    const recipient = state.selectedRecipient;
    const gift = state.selectedGift.raw;
    try {
      let invoice;
      if(gift.type === 'premium') {
        if(!gift.priceStars) throw new Error('This Premium gift requires an external payment method');
        invoice = backend.model.input.invoice({
          kind: InvoiceKind.PREMIUM_GIFT_STARS,
          message: undefined,
          months: gift.months,
          peerId: recipient.peerId
        });
      }
      else {
        invoice = backend.model.input.invoice({
          kind: InvoiceKind.STAR_GIFT,
          giftId: gift.raw.id,
          message: undefined,
          peerId: recipient.peerId
        });
      }
      const paymentForm = await backend.payments.getPaymentForm(invoice);
      if(paymentForm.invoice?.currency !== backend.constants.virtualCurrency && backend.model.payment.formKind(paymentForm) !== PaymentFormKind.STAR_GIFT) {
        throw new Error('This gift requires an external payment method');
      }
      await backend.payments.sendStarsForm(invoice, backend.model.payment.formDetails(paymentForm).formId);
      if(disposed) return;
      publish({busy: false, view: undefined});
    }
    catch(error) {
      publish({busy: false, error: getErrorMessage(error)});
    }
  };

  const close = () => {
    if(state.busy) return false;
    requestVersion++;
    publish({...EMPTY_STATE, premiumActive: state.premiumActive});
    return true;
  };

  const back = () => {
    if(state.busy) return false;
    if(state.view === 'gift-confirm') {
      publish({error: undefined, selectedGift: undefined, view: 'gift-options'});
      return true;
    }
    if(state.view === 'gift-options') {
      publish({error: undefined, selectedRecipient: undefined, view: 'gift-recipients'});
      return true;
    }
    return close();
  };

  return {
    back,
    close,
    dispose() {
      if(disposed) return;
      disposed = true;
      requestVersion++;
      listeners.clear();
    },
    get disposed() {
      return disposed;
    },
    getSnapshot: () => state,
    loadMoreHistory,
    openGiftRecipients,
    openPremium,
    openWallet,
    searchRecipients,
    selectGift,
    selectRecipient,
    setPremium(premium) {
      publish({premiumActive: !!premium});
    },
    sendGift,
    subscribe(listener) {
      if(disposed) return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}
