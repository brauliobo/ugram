import {afterEach, describe, expect, it, vi} from 'vitest';
import {mockBackend} from '@/tests/helpers/mockBackend';

const {createPopupMock, FakeAppBoostsTab} = vi.hoisted(() => {
  class FakeAppBoostsTab {
    constructor(peerId) {
      this.peerId = peerId;
    }
  }
  return {
    createPopupMock: vi.fn(),
    FakeAppBoostsTab
  };
});

vi.mock('@components/popups', () => ({
  default: {
    createPopup: createPopupMock
  }
}));

vi.mock('@components/popups/boost', () => ({
  default: class FakePopupBoost {}
}));

vi.mock('@components/sidebarRight/tabs/boosts', () => ({
  default: FakeAppBoostsTab
}));

import openBoosts from '@components/openBoosts';
import PopupBoost from '@components/popups/boost';

afterEach(() => {
  createPopupMock.mockReset();
  vi.restoreAllMocks();
});

describe('openBoosts', () => {
  it('opens the Boosts tab and reveals the sidebar for statistics viewers', async() => {
    mockBackend({
      profile: {
        canViewStatistics: vi.fn(async() => true)
      }
    });

    const openMock = vi.fn();
    const toggleSidebar = vi.fn();
    const slider = {
      getHistory: vi.fn(() => []),
      createTab: vi.fn(() => ({open: openMock})),
      toggleSidebar
    };

    await openBoosts({peerId: -100123, slider, reason: 'stickers'});

    expect(slider.createTab).toHaveBeenCalledWith(FakeAppBoostsTab);
    expect(openMock).toHaveBeenCalledWith(-100123);
    expect(toggleSidebar).toHaveBeenCalledWith(true);
    expect(createPopupMock).not.toHaveBeenCalled();

    // Repeated tap with the same Boosts tab already on top does not stack another copy.
    slider.createTab.mockClear();
    openMock.mockClear();
    slider.getHistory.mockReturnValue([new FakeAppBoostsTab(-100123)]);

    await openBoosts({peerId: -100123, slider, reason: 'stickers'});

    expect(slider.createTab).not.toHaveBeenCalled();
    expect(openMock).not.toHaveBeenCalled();
    expect(toggleSidebar).toHaveBeenCalledTimes(2);
  });

  it('opens PopupBoost with peerId and reason for non-statistics viewers', async() => {
    mockBackend({
      profile: {
        canViewStatistics: vi.fn(async() => false)
      }
    });

    const slider = {
      getHistory: vi.fn(() => []),
      createTab: vi.fn(),
      toggleSidebar: vi.fn()
    };

    await openBoosts({peerId: -100456, slider, reason: 'level_gate'});

    expect(createPopupMock).toHaveBeenCalledWith(PopupBoost, -100456, 'level_gate');
    expect(slider.createTab).not.toHaveBeenCalled();
    expect(slider.toggleSidebar).not.toHaveBeenCalled();
  });
});
