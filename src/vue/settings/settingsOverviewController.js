import {STARS_CURRENCY} from '@appManagers/constants';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import getStarGiftSendPolicy from '@appManagers/utils/gifts/getStarGiftSendPolicy';
import {formatNanoton} from '@helpers/paymentsWrapCurrencyAmount';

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
  return [peer?.first_name, peer?.last_name].filter(Boolean).join(' ') || peer?.title || peer?.username || '';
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
    available: raw.availability_remains,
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
    amount: ton ? formatNanoton(String(amount)) : String(formatStarsAmount(amount)),
    id: transaction.id || `${transaction.date}-${amount}`,
    incoming: Number(amount) >= 0,
    title: transaction.title || peer?.title || peer?._ || 'Telegram'
  };
}

export function createSettingsOverviewController(options) {
  const giftsManager = options.managers.appGiftsManager;
  const messagesManager = options.managers.appMessagesManager;
  const paymentsManager = options.managers.appPaymentsManager;
  const peersManager = options.managers.appPeersManager;
  const profileManager = options.managers.appProfileManager;
  const usersManager = options.managers.appUsersManager;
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
      const promo = await paymentsManager.getPremiumPromo();
      if(!isCurrent(version)) return;
      publish({
        loading: false,
        premiumPlans: (promo.period_options || []).map((plan) => ({
          amount: plan.amount,
          botUrl: plan.bot_url,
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
    const result = await paymentsManager.getStarsTransactions(offset, undefined, state.ton);
    if(!isCurrent(version)) return;
    publish({
      history: offset ? [...state.history, ...(result.history || []).map((item) => presentTransaction(item, state.ton))] :
        (result.history || []).map((item) => presentTransaction(item, state.ton)),
      historyOffset: result.next_offset || '',
      loading: false,
      loadingMore: false
    });
  };

  const openWallet = async(ton) => {
    const version = beginRequest({history: [], historyOffset: '', loadingMore: false, ton, view: 'wallet', walletBalance: ''});
    try {
      const status = await paymentsManager[ton ? 'getStarsStatusTon' : 'getStarsStatus'](true);
      if(!isCurrent(version)) return;
      publish({walletBalance: ton ? formatNanoton(String(status.balance.amount)) : String(formatStarsAmount(status.balance))});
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
        usersManager.getContactsPeerIds(query, false, 'name', 50),
        query ? usersManager.searchContacts(query, 50).then((result) => [...result.my_results, ...result.results]) :
          messagesManager.getTopMessages({folderId: 0, limit: 50}).then((result) => result?.dialogs?.map((dialog) => dialog.peerId) || [])
      ]);
      const unique = new Map([...contactPeerIds, ...discovered].map((peerId) => [String(peerId), peerId]));
      const peers = (await Promise.all([...unique.values()].map(async(peerId) => {
        const allowed = await Promise.all([peersManager.isRegularUser(peerId), peersManager.isBroadcast(peerId)]);
        if(!allowed.some(Boolean)) return;
        return {peer: await peersManager.getPeer(peerId), peerId};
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
      const isUser = await peersManager.isRegularUser(recipient.peerId);
      const [premiumOptions, giftOptions, profile] = await Promise.all([
        isUser ? giftsManager.getPremiumGiftOptions() : [],
        giftsManager.getStarGiftOptions(),
        isUser ? profileManager.getProfile(recipient.peerId.toUserId()).catch(() => undefined) : undefined
      ]);
      if(!isCurrent(version)) return;
      const disallowed = profile?.disallowed_gifts?.pFlags;
      const allowedPremium = disallowed?.disallow_premium_gifts ? [] : premiumOptions;
      const allowedGifts = giftOptions.filter((gift) => getStarGiftSendPolicy(gift, disallowed).allowed);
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
        invoice = {
          _: 'inputInvoicePremiumGiftStars',
          message: undefined,
          months: gift.months,
          user_id: await usersManager.getUserInput(recipient.peerId.toUserId())
        };
      }
      else {
        invoice = {
          _: 'inputInvoiceStarGift',
          gift_id: gift.raw.id,
          message: undefined,
          peer: await peersManager.getInputPeerById(recipient.peerId),
          pFlags: {}
        };
      }
      const paymentForm = await paymentsManager.getPaymentForm(invoice);
      if(paymentForm.invoice?.currency !== STARS_CURRENCY && paymentForm._ !== 'payments.paymentFormStarGift') {
        throw new Error('This gift requires an external payment method');
      }
      await paymentsManager.sendStarsForm(invoice, paymentForm.form_id);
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
