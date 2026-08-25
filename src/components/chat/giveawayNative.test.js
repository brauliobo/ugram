import {expect, it, vi} from 'vitest';

vi.mock('@helpers/date', () => ({
  formatFullSentTime: value => `date-${value}`,
  formatMonthsDuration: value => `${value}-months`
}));
vi.mock('@helpers/liteMode', () => ({default: {isAvailable: () => true}}));
vi.mock('@helpers/number/clamp', () => ({default: value => value}));
vi.mock('@lib/langPack', () => ({
  default: {countriesList: [{default_name: 'Brazil', iso2: 'BR'}]},
  i18n: (key, args = []) => {
    const element = document.createElement('span');
    element.append(key, ...args);
    return element;
  },
  join: elements => {
    const fragment = document.createDocumentFragment();
    fragment.append(...elements);
    return fragment;
  }
}));
vi.mock('@lib/richTextProcessor/wrapEmojiText', () => ({default: text => document.createTextNode(text)}));
vi.mock('@lib/rootScope', () => ({default: {managers: {appPaymentsManager: {getGiveawayInfo: vi.fn()}}}}));
vi.mock('@vendor/emoji', () => ({getCountryEmoji: () => '🇧🇷'}));
vi.mock('@components/appSelectPeers', () => ({default: {renderEntity: () => ({element: document.createElement('div')})}}));
vi.mock('@components/confirmationPopup', () => ({default: vi.fn(async() => {})}));
vi.mock('@components/wrappers/localSticker', () => ({default: vi.fn(async() => ({
  container: document.createElement('div'),
  promise: Promise.resolve()
}))}));
vi.mock('@components/wrappers/peerTitle', () => ({default: vi.fn(async() => document.createElement('span'))}));
vi.mock('@components/popups', () => ({default: {createPopup: vi.fn()}}));
vi.mock('@components/popups/giftLink', () => ({default: class {}}));
vi.mock('@components/icon', () => ({default: icon => document.createTextNode(icon)}));
vi.mock('@components/peerColors', () => ({setPeerColorToElement: vi.fn()}));

import {createGiveaway} from './giveawayNative';

it('renders giveaway prizes, participants, countries, and sticker load ownership', async() => {
  const loadPromises = [];
  const element = createGiveaway({
    giveaway: {
      _: 'messageMediaGiveaway',
      channels: [{toPeerId: () => 101}],
      countries_iso2: ['BR'],
      months: 3,
      pFlags: {only_new_subscribers: true},
      quantity: 2,
      until_date: 123
    },
    loadPromises,
    middleware: () => true
  });

  expect(element.querySelectorAll('.bubble-giveaway-row')).toHaveLength(3);
  expect(element.querySelector('.bubble-giveaway-channel')).not.toBeNull();
  expect(element.querySelector('.bubble-giveaway-country').textContent).toContain('Brazil');
  expect(loadPromises).toHaveLength(1);
  await expect(loadPromises[0]).resolves.toBeUndefined();
});
