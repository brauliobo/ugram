import {describe, expect, it, vi} from 'vitest';

import {createEmoticonsSearchNavigation, createSearchFocusController, EMOTICONS_SEARCH_ROUTE} from '@components/sidebarRight/tabs/emoticonsSearchRoutes';

describe('emoticons search routes', () => {
  it('registers and clears the native route focus owner', () => {
    const focus = vi.fn();
    const controller = createSearchFocusController();

    controller.set(focus);
    controller.focus();
    controller.clear(() => {});
    controller.focus();
    controller.clear(focus);
    controller.focus();

    expect(focus).toHaveBeenCalledTimes(2);
  });

  it('opens each route once, reuses it, and focuses it after the sidebar is visible', async() => {
    class GifsRoute {}
    class StickersRoute {}

    const history = [];
    const events = [];
    const created = new Map();
    const sidebar = {
      closeTabsUntilTab: vi.fn(async(tab) => {
        events.push(`reuse:${tab.kind}`);
        history.splice(history.indexOf(tab) + 1);
        return true;
      }),
      createTab: vi.fn((Route) => {
        const kind = Route === GifsRoute ? EMOTICONS_SEARCH_ROUTE.gifs : EMOTICONS_SEARCH_ROUTE.stickers;
        const tab = {
          kind,
          focusSearch: vi.fn(() => events.push(`focus:${kind}`)),
          open: vi.fn(async() => {
            events.push(`open:${kind}`);
            history.push(tab);
          })
        };
        created.set(Route, tab);
        return tab;
      }),
      getTab: (Route) => history.find((tab) => tab === created.get(Route)),
      toggleSidebar: vi.fn(async() => events.push('sidebar'))
    };
    const getSidebar = vi.fn(async() => sidebar);
    const navigation = createEmoticonsSearchNavigation({
      getSidebar,
      routes: {
        [EMOTICONS_SEARCH_ROUTE.gifs]: GifsRoute,
        [EMOTICONS_SEARCH_ROUTE.stickers]: StickersRoute
      }
    });

    await Promise.all([
      navigation.open(EMOTICONS_SEARCH_ROUTE.stickers),
      navigation.open(EMOTICONS_SEARCH_ROUTE.stickers)
    ]);
    await navigation.open(EMOTICONS_SEARCH_ROUTE.gifs);
    await navigation.open(EMOTICONS_SEARCH_ROUTE.stickers);

    expect(sidebar.createTab).toHaveBeenCalledTimes(2);
    expect(getSidebar).toHaveBeenCalledTimes(3);
    expect(sidebar.closeTabsUntilTab).toHaveBeenCalledOnce();
    expect(created.get(StickersRoute).focusSearch).toHaveBeenCalledTimes(2);
    expect(events).toEqual([
      'open:stickers', 'sidebar', 'focus:stickers',
      'open:gifs', 'sidebar', 'focus:gifs',
      'reuse:stickers', 'sidebar', 'focus:stickers'
    ]);
  });
});
