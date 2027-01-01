import {VueRegionMode} from '@/vue';
import {getIconContent} from '@components/icon';
import {formatFullSentTime, formatMonthsDuration} from '@helpers/date';
import isGiveawayUntilDateValid from '@helpers/giveaway/isGiveawayUntilDateValid';
import {randomLong} from '@helpers/random';
import tsNow from '@helpers/tsNow';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
import BoostsViaGiftsPopup from './BoostsViaGiftsPopup.vue';
import {createVuePopup} from './vuePopupLifecycle';
import {groupedDurationOptions} from './boostsViaGiftsModel';
import showPickUserPopup from '@components/popups/pickUser';
import showDatePickerPopup from '@components/popups/datePicker';
import PopupPayment from '@components/popups/payment';
import '@components/popups/boost.scss';
import '@components/popups/boostsViaGifts.scss';
import backend from '@backend';
import {InvoiceKind, StorePaymentKind} from '@backend/model';

export function createBoostsBadge(boosts) {
  const badge = document.createElement('span');
  badge.className = 'popup-boosts-badge';
  const icon = document.createElement('span');
  icon.className = 'tgico popup-boosts-badge-icon';
  icon.textContent = getIconContent('boost');
  badge.append(icon, String(boosts));
  return badge;
}

export function BoostsConfirmButton({button, langKey, langArgs, boosts}) {
  button.classList.add('popup-boosts-button');
  button.replaceChildren();
  const label = document.createElement('span');
  label.className = 'popup-boosts-button-text';
  label.textContent = I18n.format(langKey(), true, langArgs?.());
  const badge = createBoostsBadge(boosts());
  badge.classList.toggle('hide', !boosts());
  badge.classList.add('popup-boosts-button-badge');
  button.append(label, badge);
  return button;
}

export class BoostsViaGiftsController {
  constructor(peerId, prepaidGiveaway, onCreated) {
    this.peerId = peerId;
    this.prepaidGiveaway = prepaidGiveaway;
    this.onCreated = onCreated;
    this.subscribers = new Set();
    this.snapshot = {
      loading: true,
      peerIds: [peerId],
      specificPeerIds: [],
      stars: backend.model.gift.isPrepaidStarsGiveaway(prepaidGiveaway),
      specific: false,
      onlyNewSubscribers: false,
      additionalPrizes: false,
      additionalPrize: '',
      showPrizes: true,
      countries: undefined,
      expiration: tsNow(true) + 3 * 86400,
      subscriptionsCount: 10,
      starsOption: undefined,
      starsWinner: undefined,
      durationOption: undefined,
      premiumOptions: [],
      starsOptions: [],
      rangeValues: [],
      appConfig: {}
    };
    this.popup = createVuePopup({
      className: 'popup-boosts',
      closable: true,
      layoutComponent: BoostsViaGiftsPopup,
      layoutProps: {model: this},
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'boosts-via-gifts-popup'
    });
  }

  t(key, args) { return I18n.format(key, true, args); }
  getSnapshot() { return this.snapshot; }
  subscribe(listener) { this.subscribers.add(listener); return () => this.subscribers.delete(listener); }
  update(patch) {
    this.snapshot = {...this.snapshot, ...patch};
    for(const listener of this.subscribers) listener(this.snapshot);
  }

  async construct() {
    const [premiumOptions, appConfig, starsOptions] = await Promise.all([
      backend.payments.getPremiumGiftCodeOptions(this.peerId),
      backend.session.getAppConfig(),
      backend.payments.getStarsGiveawayOptions()
    ]);
    this.premiumGiftCodeOptions = premiumOptions;
    this.appConfig = appConfig;
    this.starsOptions = starsOptions || [];
    this.channelsLimit = appConfig.giveaway_add_peers_max ?? 10;
    this.subscribersLimit = this.channelsLimit;
    this.countriesLimit = appConfig.giveaway_countries_max ?? 10;
    if(this.prepaidGiveaway) this.snapshot.subscriptionsCount = this.prepaidGiveaway.quantity;
    this.selectStarsOption(this.starsOptions[0]);
    this.rebuild();
    this.popup.show();
  }

  rebuild() {
    const {stars, subscriptionsCount, starsOption, starsWinner} = this.snapshot;
    const count = stars ? starsWinner?.users || 0 : subscriptionsCount;
    const boosts = stars ? starsOption?.yearly_boosts || 0 : count * (this.appConfig.giveaway_boosts_per_premium ?? 1);
    const rangeValues = stars ? (starsOption?.winners || []).map((winner) => winner.users) : [1, 3, 5, 7, 10, 25, 50, 100].filter((value) => this.premiumGiftCodeOptions?.some((option) => option.users === value));
    const durationOptions = !stars && !this.prepaidGiveaway ? groupedDurationOptions(this.premiumGiftCodeOptions || [], subscriptionsCount) : [];
    const durationOption = this.snapshot.durationOption || durationOptions[0];
    this.update({
      loading: false,
      count,
      boosts,
      rangeValues,
      durationOptions,
      durationOption,
      starsOptions: this.starsOptions,
      rangeIndex: Math.max(0, rangeValues.indexOf(stars ? starsWinner?.users : subscriptionsCount)),
      title: this.t('BoostsViaGifts.Title'),
      subtitle: this.t(backend.model.gift.isPrepaidGiveaway(this.prepaidGiveaway) ? 'BoostingGetMoreBoosts' : 'BoostingGetMoreBoosts2'),
      expirationLabel: formatFullSentTime(this.snapshot.expiration).textContent,
      endCaption: this.t(stars ? 'BoostsViaGifts.Stars.EndSubtitle' : 'BoostsViaGifts.EndSubtitle', [count]),
      durationCaption: durationOption ? formatMonthsDuration(durationOption.months, true) : ''
    });
  }

  setStars(value) {
    this.update({stars: !!value, specific: false});
    this.rebuild();
  }
  selectStarsOption(option) {
    if(!option) return;
    this.update({starsOption: option, starsWinner: option.winners?.[0]});
    this.rebuild();
  }
  setStarsWinner(users) {
    const winner = this.snapshot.starsOption?.winners?.find((item) => item.users === +users);
    if(winner) this.update({starsWinner: winner});
    this.rebuild();
  }
  setSubscriptionsCount(value) {
    const count = +value;
    if(count) this.update({subscriptionsCount: count});
    this.rebuild();
  }
  setDurationOption(option) { this.update({durationOption: option}); this.rebuild(); }
  setExpiration(expiration) { this.update({expiration, expirationLabel: formatFullSentTime(expiration).textContent}); }
  setAdditionalPrizes(value) { this.update({additionalPrizes: !!value}); }
  setAdditionalPrize(value) { this.update({additionalPrize: value.slice(0, 128)}); }
  setShowPrizes(value) { this.update({showPrizes: !!value}); }
  setOnlyNewSubscribers(value) { this.update({onlyNewSubscribers: !!value}); }
  clearSpecificUsers() { this.update({specific: false, specificPeerIds: [], subscriptionsCount: 10}); this.rebuild(); }

  async chooseExpiration() {
    const now = tsNow(true);
    const minTimeDate = new Date(now * 1000);
    const minDate = new Date(minTimeDate);
    minDate.setHours(0, 0, 0, 0);
    const maxDate = new Date((now + (this.appConfig.giveaway_period_max ?? 604800)) * 1000);
    showDatePickerPopup({
      initDate: new Date(this.snapshot.expiration * 1000),
      withTime: true,
      minDate,
      minTimeDate,
      maxDate,
      btnConfirmLangKey: 'Save',
      onPick: (timestamp) => this.setExpiration(timestamp)
    });
  }

  async chooseUsers() {
    const popup = showPickUserPopup({
      peerType: ['channelParticipants'],
      peerId: this.peerId,
      onSelect: (users) => {
        const ids = users.map(({peerId}) => peerId);
        this.update({specificPeerIds: ids, subscriptionsCount: ids.length, specific: true});
        this.rebuild();
      },
      multiSelect: true,
      placeholder: 'SearchPlaceholder',
      exceptSelf: true,
      titleLangKey: 'Giveaway.Type.Specific.Modal.SelectUsers',
      initial: this.snapshot.specificPeerIds
    });
    popup.selector.setLimit(this.subscribersLimit, () => undefined);
  }

  async chooseCountries() {
    const {default: showPickCountryPopup} = await import('@components/popups/pickCountry');
    showPickCountryPopup({
      excludeVirtual: true,
      initial: this.snapshot.countries,
      limit: this.countriesLimit,
      limitReachedLangKey: 'BoostingSelectUpToWarningCountriesPlural',
      titleLangKey: 'BoostingSelectCountry',
      onSelect: (countries) => this.update({countries})
    });
  }

  async addChannel() {
    let eligiblePeerIds;
    try {
      eligiblePeerIds = new Set((await backend.stories.getChatsToSend()).map((peerId) => String(peerId)));
    } catch(error) {
      this.update({error: error.message || this.t('Error.AnError')});
      return;
    }
    const popup = showPickUserPopup({
      filterPeerTypeBy: (peer) => backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer) && backend.model.peer.isBroadcast(peer) && eligiblePeerIds.has(String(peer.id.toPeerId(true))),
      onSelect: (arr) => this.update({peerIds: [this.peerId, ...arr.map(({peerId}) => peerId).filter((id) => id !== this.peerId)]}),
      multiSelect: true,
      placeholder: 'SearchPlaceholder',
      titleLangKey: 'AddChannels',
      initial: this.snapshot.peerIds.filter((id) => id !== this.peerId),
      excludePeerIds: new Set([this.peerId])
    });
    popup.selector.setLimit(this.channelsLimit, () => undefined);
  }

  removeChannel(peerId) { this.update({peerIds: this.snapshot.peerIds.filter((id) => id !== peerId)}); }
  countryLabel() { return this.snapshot.countries?.length ? this.t('BoostingFromCountriesCount', [this.snapshot.countries.length]) : this.t('BoostingFromAllCountries'); }

  async createGiveawayStoreInput() {
    const peers = await Promise.all(this.snapshot.peerIds.map((peerId) => backend.peers.resolvePeerRef(peerId)));
    const common = {
      onlyNewSubscribers: this.snapshot.onlyNewSubscribers,
      winnersAreVisible: this.snapshot.showPrizes,
      boostPeer: peers[0],
      randomId: randomLong(),
      untilDate: this.snapshot.expiration,
      additionalPeers: peers.length > 1 ? peers.slice(1) : undefined,
      countriesIso2: this.snapshot.countries?.length ? this.snapshot.countries : undefined,
      prizeDescription: this.snapshot.additionalPrizes && this.snapshot.additionalPrize || undefined
    };
    if(this.snapshot.stars) {
      return backend.model.input.storePayment({
        kind: StorePaymentKind.STARS_GIVEAWAY,
        ...common,
        stars: this.snapshot.starsOption?.stars,
        currency: this.snapshot.starsOption?.currency,
        amount: this.snapshot.starsOption?.amount,
        users: this.snapshot.starsWinner.users
      });
    }
    return backend.model.input.storePayment({
      kind: StorePaymentKind.PREMIUM_GIVEAWAY,
      ...common,
      currency: this.snapshot.durationOption?.currency,
      amount: this.snapshot.durationOption?.amount
    });
  }

  async createSpecificStoreInput() {
    const {amount, currency} = this.snapshot.durationOption;
    const users = await Promise.all(this.snapshot.specificPeerIds.map((peerId) => backend.users.resolveUserRef(peerId.toUserId())));
    return backend.model.input.storePayment({
      kind: StorePaymentKind.PREMIUM_GIFT_CODE,
      amount,
      currency,
      boostPeer: await backend.peers.resolvePeerRef(this.peerId),
      users
    });
  }

  async submit() {
    if(this.snapshot.loading) return false;
    const now = tsNow(true);
    if(!this.snapshot.specific && !isGiveawayUntilDateValid(this.snapshot.expiration, now, this.appConfig.giveaway_period_max ?? 604800)) {
      this.update({error: this.t('BoostsViaGifts.InvalidEndDate')});
      return false;
    }
    this.update({loading: true, error: undefined});
    try {
      const purpose = await (this.snapshot.specific ? this.createSpecificStoreInput() : this.createGiveawayStoreInput());
      if(this.prepaidGiveaway) {
        const {default: confirmationPopup} = await import('@components/confirmationPopup');
        await confirmationPopup({titleLangKey: 'BoostingStartGiveawayConfirmTitle', descriptionLangKey: 'BoostingStartGiveawayConfirmText', button: {langKey: 'Start'}});
        await backend.payments.launchPrepaidGiveaway({peerId: this.peerId, id: this.prepaidGiveaway.id, purpose});
      } else {
        const inputInvoice = !this.snapshot.specific && this.snapshot.stars ?
          backend.model.input.invoice({kind: InvoiceKind.STARS, purpose}) :
          backend.model.input.invoice({kind: InvoiceKind.PREMIUM_GIFT_CODE, purpose, option: this.snapshot.durationOption});
        const popup = await PopupPayment.create({inputInvoice});
        await new Promise((resolve, reject) => popup.addEventListener('finish', (result) => result === 'cancelled' || result === 'failed' ? reject(new Error('payment cancelled')) : resolve()));
      }
      this.onCreated?.();
      this.update({loading: false});
      this.close('created');
      return true;
    } catch(error) {
      this.update({loading: false, error: error.message || this.t('Error.AnError')});
      return false;
    }
  }

  async show() { await this.construct(); return this; }
  close(result) { this.popup.dispatchEvent('finish', result); this.popup.forceHide(); }
  addEventListener(...args) { return this.popup.addEventListener(...args); }
  hide(...args) { return this.popup.hide(...args); }
  forceHide(...args) { return this.popup.forceHide(...args); }
}
