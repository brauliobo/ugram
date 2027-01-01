import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })));
  vi.stubGlobal('Worker', class Worker {
    addEventListener() {}
    removeEventListener() {}
    postMessage() {}
    terminate() {}
  });
  vi.stubGlobal('SharedWorker', class SharedWorker {
    constructor() {
      this.port = {
        addEventListener() {},
        removeEventListener() {},
        postMessage() {},
        start() {}
      };
    }
    addEventListener() {}
  });
  vi.stubGlobal('ResizeObserver', class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal('IntersectionObserver', class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  });
});

const wrapStickerSpy = vi.fn(({doc, div}) => {
  structuredClone(doc);
  if(div) {
    const img = document.createElement('span');
    img.className = 'mock-gift-sticker';
    img.dataset.docId = String(doc?.id ?? '');
    div.replaceChildren(img);
  }
  return Promise.resolve();
});

const loadAnimationAsAssetSpy = vi.fn(async({container}, name) => {
  if(container) {
    const canvas = document.createElement('span');
    canvas.className = 'mock-gift-lottie';
    canvas.dataset.asset = name;
    container.replaceChildren(canvas);
  }
  return {remove: vi.fn()};
});

vi.mock('@components/wrappers/sticker', () => ({
  default: (...args) => wrapStickerSpy(...args)
}));

vi.mock('@lib/lottie/lottieLoader', () => ({
  default: {
    loadAnimationAsAsset: (...args) => loadAnimationAsAssetSpy(...args)
  }
}));

vi.mock('@stores/stars', () => ({
  default: (isTon) => {
    const accessor = () => isTon ? 2_500_000_000 : 1250;
    accessor.subscribe = () => () => {};
    return accessor;
  }
}));

vi.mock('@stores/appState', async(importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useAppConfig: () => ({
      stars_stargift_resale_amount_min: 100,
      stars_stargift_resale_amount_max: 100000,
      ton_stargift_resale_amount_min: 1_000_000_000,
      ton_stargift_resale_amount_max: 100_000_000_000,
      ton_usd_rate: 5,
      stars_usd_sell_rate_x1000: 1300,
      stars_stargift_resale_commission_permille: 850,
      ton_stargift_resale_commission_permille: 900
    })
  };
});

vi.mock('@components/wrappers/peerTitle', () => ({
  default: vi.fn(async({peerId}) => `Peer ${peerId}`)
}));

vi.mock('@components/popups/stars', () => ({
  default: class MockPopupStars {}
}));

vi.mock('@components/popups/payment', () => ({
  default: {
    create: vi.fn(async() => ({addEventListener: vi.fn()}))
  }
}));

const LANG_STRINGS = {
  Back: 'Back',
  BoostsViaGifts: 'Boosts',
  'BoostsViaGifts.Title': 'Boosts via Gifts',
  'BoostsViaGifts.Duration': 'Duration',
  'BoostsViaGifts.Channels': 'Channels',
  'BoostsViaGifts.Users': 'Users',
  'BoostsViaGifts.Quantity': 'Quantity',
  'BoostsViaGifts.End': 'End',
  'BoostsViaGifts.Start': 'Start',
  'BoostsViaGifts.AdditionalPrizes': 'Additional Prizes',
  'BoostsViaGifts.ShowWinners': 'Show Winners',
  BoostingPremium: 'Premium',
  BoostingStars: 'Stars',
  BoostingGiftLink: 'Gift Link',
  BoostingUsedGiftLink: 'Used Gift Link',
  BoostingLinkAllowsAnyone: 'Anyone can use this link',
  BoostingFrom: 'From',
  BoostingTo: 'To',
  BoostingGift: 'Gift',
  BoostingDate: 'Date',
  BoostingNoRecipient: 'No recipient',
  BoostingTelegramPremiumFor: 'Telegram Premium for %s',
  BoostingUsedLinkDate: 'Used on %s',
  BoostingUseLink: 'Use Link',
  Cancel: 'Cancel',
  Close: 'Close',
  Confirm: 'Confirm',
  ConfirmPayment: 'Confirm Payment',
  GiftPremium: 'Gift Premium',
  GiftTelegramPremiumDescription: 'Give %s Telegram Premium.',
  Loading: 'Loading',
  Months: '%d months',
  BoldMonths: '%d months',
  Years: '%d year',
  BoldYears: '%d year',
  OK: 'OK',
  PayWithStars: 'Pay with %s %s',
  PremiumOr: 'or',
  PremiumStickersShort: 'Premium',
  Recipient: 'Recipient',
  SendStarGiftSubtitle: 'Give %s gifts that can be kept on the profile or converted to Stars.',
  SendStarGiftSubtitleSelf: 'Buy yourself a gift to add to your profile.',
  StarGift: 'Gift',
  StarGiftBackdrop: 'Backdrop',
  StarGiftCategoryAll: 'All Gifts',
  StarGiftCategoryCollectibles: 'Collectibles',
  StarGiftChoose: 'Choose Gifts',
  StarGiftHideMyName: 'Hide My Name',
  StarGiftInitialPrice: 'Initial Price',
  StarGiftInitialSale: 'Initial Sale',
  StarGiftLastPrice: 'Last Price',
  StarGiftLastSale: 'Last Sale',
  StarGiftLimitedBadge: 'limited',
  StarGiftMakeUnique: 'Make Unique for %s %s',
  StarGiftMessagePlaceholder: 'Enter Message (Optional)',
  StarGiftModel: 'Model',
  'StarGiftOffer.AcceptOfferButton': 'Sell for %s',
  'StarGiftOffer.AcceptOfferText': 'Sell %s to %s for %s (%s)',
  'StarGiftOffer.CreateOfferSubmit': 'Offer %s',
  'StarGiftOffer.CreateOfferTitle': 'Offer to Buy',
  'StarGiftOffer.CreateOfferStars': 'Offer Stars',
  'StarGiftOffer.CreateOfferTON': 'Offer Grams',
  'StarGiftOffer.CreateOfferPlacholderStars': 'Stars to offer',
  'StarGiftOffer.CreateOfferPlaceholderTON': 'Grams to offer',
  'StarGiftOffer.CreateOfferSubtitleStars': 'Offer Stars for %s',
  'StarGiftOffer.CreateOfferSubtitleTON': 'Offer Grams for %s',
  'StarGiftOffer.OfferDuration': 'Duration',
  'StarGiftOffer.OfferDurationDescriptionStars': 'Duration for %s',
  'StarGiftOffer.OfferDurationDescriptionTON': 'Duration for %s',
  StarGiftResaleBadge: 'resale',
  StarGiftResaleBuyConfirm: 'Buy for %s',
  StarGiftResaleBuyText: 'Buy %s for %s',
  StarGiftResaleBuyTextWithRecipient: 'Buy %s for %s for %s',
  StarGiftResalePayInStars: 'Pay in Stars',
  StarGiftResalePayInTon: 'Pay in TON',
  StarGiftSend: 'Send a Gift for %s',
  StarGiftSendGift: 'Send a Gift',
  StarGiftSendGiftSelf: 'Buy a Gift',
  StarGiftSoldOutBadge: 'sold out',
  StarGiftTitle: 'Gift',
  StarGiftTransferFull: 'Transfer',
  StarGiftTransferFullFor: 'Transfer for %s',
  StarGiftValue: 'Value',
  StarGiftValueAboutLastTelegram: 'Estimated value of %s',
  Stars: '%d Stars',
  StarsCount: '%d Stars',
  Hours: '%d hours',
  'ScheduleController.at': 'at',
  'Date.Today': 'Today',
  GetMoreStars: 'Get More Stars'
};

function interpolate(template, args = []) {
  let index = 0;
  return String(template).replace(/%(?:\d+\$)?[sd]/g, () => {
    const arg = args[index++];
    return arg === undefined ? '' : String(arg);
  });
}

vi.mock('@lib/langPack', () => {
  const format = (key, _plain, args) => {
    const tpl = LANG_STRINGS[key] ?? key;
    return args?.length ? interpolate(tpl, args) : tpl;
  };
  const i18n = (key, args) => {
    const span = document.createElement('span');
    span.className = 'i18n';
    span.textContent = format(key, true, args);
    return span;
  };
  const I18n = {
    format,
    getIsRTL: () => false,
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {},
    weakMap: new WeakMap(),
    IntlElement: class IntlElement {
      constructor({key, args} = {}) {
        this.element = document.createElement('span');
        this.element.textContent = key ? format(key, true, args) : '';
      }
      compareAndUpdate() {}
    },
    IntlDateElement: class IntlDateElement {
      constructor({date} = {}) {
        this.element = document.createElement('span');
        this.element.textContent = date ? new Date(date).toISOString().slice(0, 16) : '';
      }
      update() {}
    }
  };
  return {default: I18n, I18n, i18n, join: (arr) => arr};
});

import {mountVueRegion, VueRegionMode} from '@/vue';
import {createI18nAdapter, toPlainText} from '@/vue/adapters';
import rootScope from '@lib/rootScope';
import {STARS_CURRENCY, TON_CURRENCY} from '@appManagers/constants';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';
import SendGiftPopup from '@components/popups/SendGiftPopup.vue';
import ChooseGiftPopup from '@components/popups/ChooseGiftPopup.vue';
import CreateStarGiftOfferPopup from '@components/popups/CreateStarGiftOfferPopup.vue';
import BuyResaleGiftPopup from '@components/popups/BuyResaleGiftPopup.vue';
import TransferStarGiftPopup from '@components/popups/TransferStarGiftPopup.vue';
import StarGiftValuePopup from '@components/popups/StarGiftValuePopup.vue';
import StarGiftInfoPopup from '@components/popups/StarGiftInfoPopup.vue';
import GiftLinkPopup from '@components/popups/GiftLinkPopup.vue';
import BoostsViaGiftsPopup from '@components/popups/BoostsViaGiftsPopup.vue';

const OBJECT_LEAK_RE = /\[object [A-Za-z]+\]/;
const RAW_PLACEHOLDER_RE = /%(?:\d+\$)?[sd]/;

function makeRendererFactory() {
  const renderedDocs = [];
  return {
    renderedDocs,
    factory: () => ({
      renderSticker(doc, el) {
        structuredClone(doc);
        renderedDocs.push(doc.id);
        const stub = document.createElement('span');
        stub.className = 'mock-grid-sticker';
        stub.dataset.docId = String(doc.id);
        el.replaceChildren(stub);
      },
      observeAnimated() {},
      destroy() {}
    })
  };
}

function makeGiftOption(id, {title, stars = 25, upgradeStars, availabilityTotal, availabilityRemains, isResale = false} = {}) {
  return {
    type: 'stargift',
    isResale,
    sticker: {_: 'document', id: `sticker-${id}`, mime_type: 'application/x-tgsticker', attributes: []},
    raw: {
      _: 'starGift',
      id,
      title,
      stars,
      upgrade_stars: upgradeStars,
      availability_total: availabilityTotal,
      availability_remains: availabilityRemains,
      resell_min_stars: isResale ? stars : undefined,
      pFlags: {}
    }
  };
}

describe('Send a Gift popup & plain-text DOM coercion audit', () => {
  const mounted = [];
  let host;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    rootScope.managers = {
      apiManager: {
        getAppConfig: vi.fn(async() => ({ton_usd_rate: 5}))
      },
      appEmojiManager: {
        getCustomEmojiDocument: vi.fn(async() => undefined)
      },
      appAvatarsManager: {
        loadAvatar: vi.fn(async() => undefined)
      }
    };
    wrapStickerSpy.mockClear();
    loadAnimationAsAssetSpy.mockClear();
  });

  afterEach(() => {
    while(mounted.length) {
      mounted.pop().unmount();
    }
    host.remove();
  });

  function mountPopup(component, popupProps, controllerOverrides = {}) {
    const target = document.createElement('div');
    host.append(target);
    const controller = {
      hide: vi.fn(),
      requestClose: vi.fn(),
      setError: vi.fn(),
      openTelegramResale: vi.fn(),
      applyGiftCode: vi.fn(),
      shareGiftLink: vi.fn(),
      ...controllerOverrides
    };
    const handle = mountVueRegion({
      component,
      props: {controller, popupProps},
      target,
      mode: VueRegionMode.PURE_VAPOR
    });
    mounted.push(handle);
    return {target, controller};
  }

  it('unwraps DOM nodes safely in toPlainText, createI18nAdapter, and formatCurrencyPlain', () => {
    const span = document.createElement('span');
    span.textContent = '50 Stars';
    const fragment = document.createDocumentFragment();
    fragment.append('Today', ' at ', '12:00');

    expect(toPlainText(span)).toBe('50 Stars');
    expect(toPlainText(fragment)).toBe('Today at 12:00');
    expect(toPlainText(null)).toBe('');

    const adapter = createI18nAdapter();
    expect(adapter.t('StarGiftSend', [span])).toBe('Send a Gift for 50 Stars');
    expect(adapter.t('BoostingUsedLinkDate', [fragment])).toBe('Used on Today at 12:00');

    const starsText = formatCurrencyPlain(50, STARS_CURRENCY);
    const tonText = formatCurrencyPlain('1500000000', TON_CURRENCY);
    const usdText = formatCurrencyPlain(1299, 'USD');
    expect(typeof starsText).toBe('string');
    expect(typeof tonText).toBe('string');
    expect(typeof usdText).toBe('string');
    expect(starsText).toContain('50');
    expect(tonText).toContain('1.5');
    expect(usdText).toContain('12.99');
    expect(starsText).not.toMatch(OBJECT_LEAK_RE);
    expect(tonText).not.toMatch(OBJECT_LEAK_RE);
  });

  it('renders SendGiftPopup with real gift stickers, formatted Star/Premium prices, single header, and zero object leaks', async() => {
    const {factory, renderedDocs} = makeRendererFactory();
    const onSubmit = vi.fn(async() => {});
    const giftOptions = [
      makeGiftOption(101, {stars: 15}),
      makeGiftOption(102, {title: 'Heart Locket', stars: 50, upgradeStars: 25, availabilityTotal: 1000, availabilityRemains: 42}),
      makeGiftOption(103, {title: 'Plush Pepe', stars: 500, availabilityTotal: 500, availabilityRemains: 0})
    ];
    const premiumOptions = [
      {months: 3, price: 1199, currency: 'USD', priceStars: 1000, discountPercent: 0},
      {months: 12, price: 2999, currency: 'USD', priceStars: 2500, discountPercent: 35}
    ];

    const {target} = mountPopup(SendGiftPopup, {
      peerId: 42,
      myId: 1,
      peerName: 'Alice',
      loading: false,
      giftOptions,
      premiumOptions,
      rendererFactory: factory,
      onSubmit
    });

    await nextTick();
    await Promise.resolve();

    const text = target.textContent || '';
    expect(text).not.toMatch(OBJECT_LEAK_RE);
    expect(text).not.toMatch(RAW_PLACEHOLDER_RE);
    expect(text).toContain('Give Alice gifts');
    expect(text).toContain('3 months');
    expect(text).toContain('1 year');
    expect(text).toContain('11.99');
    expect(text).toContain('29.99');
    expect(text).toContain('15');
    expect(text).toContain('50');
    expect(text).toContain('sold out');
    expect(renderedDocs).toEqual(['sticker-101', 'sticker-102', 'sticker-103']);
    expect(loadAnimationAsAssetSpy).toHaveBeenCalledWith(expect.any(Object), 'Gift3');
    expect(loadAnimationAsAssetSpy).toHaveBeenCalledWith(expect.any(Object), 'Gift12');

    // Category filter tab switches to collectibles only
    target.querySelector('[data-testid="send-gift-tab-collectibles"]').click();
    await nextTick();
    expect(target.querySelectorAll('[data-testid="stargift-grid-item"]').length).toBe(1);

    // Click gift to enter confirmation step
    target.querySelector('[data-testid="stargift-grid-item"]').click();
    await nextTick();
    await Promise.resolve();

    const form = target.querySelector('[data-testid="send-gift-confirm-form"]');
    expect(form).not.toBeNull();
    expect(wrapStickerSpy).toHaveBeenCalledTimes(1);
    const formText = form.textContent || '';
    expect(formText).toContain('Heart Locket');
    expect(formText).toContain('Make Unique for ★ 25');
    expect(formText).toContain('Send a Gift for 75 Stars');
    expect(formText).not.toMatch(OBJECT_LEAK_RE);
    expect(formText).not.toMatch(RAW_PLACEHOLDER_RE);

    // Submit form
    form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    await nextTick();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      withUpgrade: true,
      anonymous: false,
      payWithStars: false
    }));
  });

  it('does not duplicate the Send a Gift title when there are no Premium options', async() => {
    const {factory} = makeRendererFactory();
    const {target} = mountPopup(SendGiftPopup, {
      peerId: 1,
      myId: 1,
      peerName: 'Me',
      loading: false,
      giftOptions: [makeGiftOption(201, {stars: 25})],
      premiumOptions: [],
      rendererFactory: factory,
      onSubmit: vi.fn()
    });

    await nextTick();
    const headings = Array.from(target.querySelectorAll('h2, h3')).map((el) => el.textContent?.trim());
    expect(headings).toEqual(['Buy a Gift']);
    expect(target.textContent).not.toMatch(OBJECT_LEAK_RE);
  });

  it('renders ChooseGiftPopup with StarGiftsGrid stickers instead of letter-circle stubs', async() => {
    const {factory, renderedDocs} = makeRendererFactory();
    const gift = makeGiftOption(301, {title: 'Plush Pepe', stars: 100});
    const onToggle = vi.fn();
    const {target} = mountPopup(ChooseGiftPopup, {
      items: [gift],
      loading: false,
      selected: [gift],
      deselected: [],
      rendererFactory: factory,
      onToggle,
      onCancel: vi.fn(),
      onConfirm: vi.fn()
    });

    await nextTick();
    expect(renderedDocs).toEqual(['sticker-301']);
    expect(target.querySelector('[data-testid="stargifts-grid"]')).not.toBeNull();
    expect(target.textContent).not.toMatch(OBJECT_LEAK_RE);
    expect(target.textContent).not.toContain('PL');
  });

  it('renders all audited gift & payment popups with zero [object HTMLSpanElement] or [object DocumentFragment] leaks', async() => {
    const uniqueGift = {
      type: 'stargift',
      sticker: {_: 'document', id: 'unique-1', mime_type: 'application/x-tgsticker', attributes: []},
      collectibleAttributes: {
        model: {name: 'Gold', document: {_: 'document', id: 'unique-1', mime_type: 'application/x-tgsticker', attributes: []}},
        backdrop: {name: 'Midnight', center_color: 0x112233, edge_color: 0x223344, pattern_color: 0x334455, text_color: 0xffffff}
      },
      resellPriceStars: 500,
      resellPriceTon: '2000000000',
      saved: {transfer_stars: 25, date: 1730000000, pFlags: {}},
      raw: {
        _: 'starGiftUnique',
        id: 500,
        num: 42,
        title: 'Plush Pepe',
        slug: 'PlushPepe-42',
        offer_min_stars: 100,
        value_amount: 4500,
        value_currency: 'USD',
        pFlags: {}
      }
    };

    const cases = [
      [CreateStarGiftOfferPopup, {gift: uniqueGift, peerTitle: 'Bob'}],
      [BuyResaleGiftPopup, {gift: uniqueGift, recipientId: 1}],
      [TransferStarGiftPopup, {gift: uniqueGift, recipient: 2}],
      [StarGiftValuePopup, {
        gift: uniqueGift,
        value: {
          value: 4500,
          currency: 'USD',
          initial_sale_date: 1720000000,
          initial_sale_stars: 500,
          initial_sale_price: 1000,
          last_sale_date: 1730000000,
          last_sale_price: 4500,
          pFlags: {}
        }
      }],
      [StarGiftInfoPopup, {
        gift: uniqueGift,
        title: 'Plush Pepe #42',
        value: {value: 4500, currency: 'USD'},
        onShare: vi.fn(),
        onValue: vi.fn(),
        onUpgrade: vi.fn(),
        onWear: vi.fn(),
        onHide: vi.fn(),
        onAuction: vi.fn(),
        onCraft: vi.fn()
      }],
      [GiftLinkPopup, {
        slug: 'abc123',
        loading: false,
        checkedGiftCode: {
          days: 90,
          date: 1730000000,
          used_date: 1731000000
        }
      }],
      [BoostsViaGiftsPopup, {
        model: {
          peerId: -100,
          channelsLimit: 10,
          countryLabel: () => 'All Countries',
          subscribe: () => () => {},
          getSnapshot: () => ({
            loading: false,
            stars: false,
            title: 'Boosts via Gifts',
            subtitle: 'Subtitle',
            count: 5,
            boosts: 20,
            rangeIndex: 0,
            rangeValues: [5, 10],
            starsOptions: [{stars: 500, amount: 999, currency: 'USD'}],
            durationOptions: [{months: 3, amount: 1199, currency: 'USD'}, {months: 12, amount: 2999, currency: 'USD'}],
            durationOption: {months: 3, amount: 1199, currency: 'USD'},
            peerIds: [-100],
            onlyNewSubscribers: false,
            specific: false,
            specificPeerIds: [],
            additionalPrizes: false,
            additionalPrize: '',
            showPrizes: true,
            expirationLabel: 'Tomorrow'
          })
        }
      }]
    ];

    for(const [Component, popupProps] of cases) {
      const {target} = mountPopup(Component, popupProps);
      await nextTick();
      await Promise.resolve();
      const text = target.textContent || '';
      expect(text).not.toMatch(OBJECT_LEAK_RE);
      expect(text).not.toMatch(RAW_PLACEHOLDER_RE);
    }
  });
});
