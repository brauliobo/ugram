import {VueRegionMode} from '@/vue';
import PopupPayment from '@components/popups/payment';
import showPickUserPopup from '@components/popups/pickUser';
import Icon from '@components/icon';
import appImManager from '@lib/appImManager';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {createVuePopup} from './vuePopupLifecycle';
import StarsPopup from './StarsPopup.vue';
import './stars.scss';
import backend from '@backend';
import {InvoiceKind, StorePaymentKind, TransactionPeerKind} from '@backend/model';

function createStarElement() {
  return Icon('star', 'stars-star-icon');
}

export function StarsStrokeStar() {
  return createStarElement();
}

export function StarsStar() {
  return createStarElement();
}

export function StarsStackedStars({stars, size = 18} = {}) {
  const container = document.createElement('span');
  container.className = 'stars-stacked';
  container.style.setProperty('--size', `${size}px`);
  const count = stars >= 2500 ? 6 : stars >= 1000 ? 5 : stars >= 500 ? 4 : stars >= 250 ? 3 : stars >= 50 ? 2 : 1;
  for(let i = 0; i < count; i++) {
    const star = createStarElement();
    star.style.marginInlineStart = i ? `${-Math.min(i, 1) * (size + (size === 18 ? 4 : 6))}px` : '';
    container.append(star);
  }
  return container;
}

export function StarsBalance() {
  const element = document.createElement('div');
  element.className = 'stars-balance';
  const title = document.createElement('div');
  title.className = 'stars-balance-title';
  title.append(i18n('StarsBalance'));
  const subtitle = document.createElement('div');
  subtitle.className = 'stars-balance-subtitle';
  subtitle.append(createStarElement(), String(rootScope.stars || 0));
  element.append(title, subtitle);
  return element;
}

export function StarsAmount({stars} = {}) {
  const element = document.createElement('span');
  element.className = 'popup-stars-pay-amount popup-stars-pay-amount-plain';
  element.append(createStarElement(), String(stars));
  return element;
}

export function StarsChange({stars, ton, isRefund, noSign} = {}) {
  const element = document.createElement('span');
  element.className = `popup-stars-pay-amount ${+stars > 0 ? 'green' : 'danger'}`;
  element.append(`${+stars > 0 && !noSign ? '+' : ''}${stars}`, ton ? ' TON' : createStarElement());
  if(isRefund) element.append(' ', i18n('StarsRefunded'));
  return element;
}

export function getStarsTransactionTitle(transaction) {
  if(transaction?.subscription_period) return i18n('Stars.Subscription.Title');
  if(backend.model.payment.isTransactionGift(transaction)) return i18n('StarsGiftReceived');
  const map = {
    [TransactionPeerKind.FRAGMENT]: 'Stars.Via.Fragment',
    [TransactionPeerKind.PREMIUM_BOT]: 'Stars.Via.Bot',
    [TransactionPeerKind.APP_STORE]: 'Stars.Via.App',
    [TransactionPeerKind.PLAY_MARKET]: 'Stars.Via.App'
  };
  const key = map[backend.model.payment.transactionPeerKind(transaction?.peer)] || 'Stars.Via.Unsupported';
  return i18n(key);
}

export function getExamplesAnchor(hide) {
  const anchor = document.createElement('a');
  anchor.href = '#';
  anchor.textContent = i18n('GiftStarsSubtitleLinkName').textContent;
  anchor.addEventListener('click', (event) => {
    event.preventDefault();
    void backend.bots.getPopularAppBots().then(({userIds}) => showPickUserPopup({
      onSelect: ([obj]) => hide?.(() => appImManager.setInnerPeer(obj)),
      peerType: ['custom'],
      getMoreCustom: () => ({
        result: userIds.map((userId) => userId.toPeerId(false)),
        isEnd: true
      }),
      titleLangKey: 'SearchAppsExamples'
    }));
  });
  return anchor;
}

export async function getStarsTransactionTitleAndMedia({transaction, photo} = {}) {
  const title = transaction ? getStarsTransactionTitle(transaction) : i18n('TelegramStars');
  const media = document.createElement('div');
  media.className = 'popup-stars-transaction-media';
  if(photo) media.append(photo);
  else media.append(createStarElement());
  return {title, media};
}

export function prefetchStars() {
  return Promise.resolve();
}

// Revenue stays lazy because the regular balance popup does not need affiliate/statistics code.
export function showStarsRevenuePopup(options = {}) {
  return import('@components/popups/starsRevenue').then(({showStarsRevenuePopup: show}) => show(options));
}

export default class PopupStars {
  constructor(options = {}) {
    Object.assign(this, options);
    this.options = options;
    this.toppedUp = false;
    this.popup = createVuePopup({
      className: 'popup-stars',
      closable: true,
      layoutComponent: StarsPopup,
      layoutProps: {
        ...options,
        loading: true,
        onTopUp: (option) => this.topUp(option)
      },
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'stars-popup'
    });
    this.popup.show();
    void this.load();
  }

  async load() {
    try {
      const options = this.giftPeerId ?
        await backend.payments.getStarsGiftOptions(this.giftPeerId.toUserId()) :
        await backend.payments.getStarsTopupOptions();
      const status = await backend.payments.getStarsStatus();
      this.popup.setLayoutProps({
        ...this.options,
        balance: status.balance?.amount || status.balance || 0,
        loading: false,
        onTopUp: (option) => this.topUp(option),
        options
      });
    } catch(error) {
      this.popup.setError(error);
    }
  }

  async topUp(option) {
    const userId = this.giftPeerId?.toUserId();
    const purpose = userId ? backend.model.input.storePayment({
      kind: StorePaymentKind.STARS_GIFT,
      amount: option.amount,
      currency: option.currency,
      stars: option.stars,
      user: await backend.users.resolveUserRef(userId)
    }) : backend.model.input.storePayment({
      kind: StorePaymentKind.STARS_TOPUP,
      amount: option.amount,
      currency: option.currency,
      stars: option.stars
    });
    const inputInvoice = backend.model.input.invoice({kind: InvoiceKind.STARS, purpose});
    const paymentForm = await backend.payments.getPaymentForm(inputInvoice);
    const popup = await PopupPayment.create({inputInvoice, paymentForm});
    popup.addEventListener('finish', (result) => {
      if(result === 'paid') {
        this.toppedUp = true;
        this.onTopup?.(+option.amount);
        this.hide();
      }
    });
    return popup;
  }

  hide() {
    if(!this.toppedUp) this.onCancel?.();
    this.popup.hide();
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchEvent(...args) {
    return this.popup.dispatchEvent(...args);
  }

  forceHide() {
    this.popup.forceHide();
  }

  destroy() {
    this.popup.destroy();
  }
}
