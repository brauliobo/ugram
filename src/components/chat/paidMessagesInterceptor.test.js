import {beforeEach, describe, expect, it, vi} from 'vitest';

const stars = vi.hoisted(() => {
  const balance = vi.fn(() => 42);
  return {
    balance,
    setReservedStars: vi.fn(),
    useStars: vi.fn(() => balance)
  };
});

vi.mock('@stores/stars', () => ({
  default: stars.useStars,
  setReservedStars: stars.setReservedStars
}));
vi.mock('@appManagers/constants', () => ({SEND_PAID_WITH_STARS_DELAY: 5000}));
vi.mock('@components/chat/pendingUndoableMessage', () => ({default: vi.fn()}));
vi.mock('@components/chat/undoablePaidTooltip.js', () => ({
  default: vi.fn(),
  paidMessagesLangKeys: {}
}));
vi.mock('@components/confirmationPopup', () => ({default: vi.fn()}));
vi.mock('@components/popups', () => ({default: {createPopup: vi.fn()}}));
vi.mock('@components/popups/stars', () => ({default: class PopupStars {}}));
vi.mock('@components/wrappers/peerTitle', () => ({default: vi.fn()}));
vi.mock('@config/debug', () => ({MOUNT_CLASS_TO: {}}));
vi.mock('@helpers/noop', () => ({default: vi.fn()}));
vi.mock('@lib/langPack', () => ({i18n: vi.fn()}));
vi.mock('@lib/rootScope', () => ({default: {managers: {}}}));
vi.mock('@stores/appState', () => ({useAppState: vi.fn()}));

describe('paid messages stars balance', () => {
  beforeEach(() => {
    stars.balance.mockClear();
    stars.setReservedStars.mockClear();
    stars.useStars.mockClear();
    vi.resetModules();
  });

  it('does not activate the manager-backed stars store during import evaluation', async() => {
    const {default: PaidMessagesInterceptor} = await import('./paidMessagesInterceptor');

    expect(stars.useStars).not.toHaveBeenCalled();
    expect(PaidMessagesInterceptor.starsBalance).toBe(42);
    expect(stars.useStars).toHaveBeenCalledOnce();
    expect(PaidMessagesInterceptor.starsBalance).toBe(42);
    expect(stars.useStars).toHaveBeenCalledOnce();
  });
});
