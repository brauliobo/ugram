import {mountVueRegion, VueRegionMode} from '@/vue';
import EmoticonsDropdownShell from '@components/emoticonsDropdown/EmoticonsDropdown.vue';
import EmoticonsDropdownController from '@components/emoticonsDropdown/emoticonsDropdownController';
import {createEmoticonsSearchNavigation, EMOTICONS_SEARCH_ROUTE} from '@components/sidebarRight/tabs/emoticonsSearchRoutes';

class GifsSearchRoute {}
class StickersSearchRoute {}

export function mountEmoticonsDropdownE2E() {
  const host = document.createElement('div');
  host.className = 'emoticons-dropdown-e2e-host';
  host.style.cssText = 'position:fixed;inset:0;z-index:1000;pointer-events:auto;--chat-input-height:3rem;';
  document.body.append(host);

  const composer = document.createElement('input');
  composer.dataset.testid = 'emoticons-composer';
  composer.value = 'hello🙂';
  host.append(composer);

  const mountHost = document.createElement('div');
  mountHost.dataset.vueMountOwner = 'emoticons-dropdown-e2e';
  host.append(mountHost);

  const calls = [];
  const routeHistory = [];
  const routeInstances = new Map();
  const routeCreated = {gifs: 0, stickers: 0};
  const routeFocused = {gifs: 0, stickers: 0};
  const sidebar = {
    closeTabsUntilTab: async(tab) => routeHistory.splice(routeHistory.indexOf(tab) + 1),
    createTab(Route) {
      const kind = Route === StickersSearchRoute ? EMOTICONS_SEARCH_ROUTE.stickers : EMOTICONS_SEARCH_ROUTE.gifs;
      routeCreated[kind]++;
      const tab = {
        kind,
        focusSearch: () => routeFocused[kind]++,
        open: async() => routeHistory.push(tab)
      };
      routeInstances.set(Route, tab);
      return tab;
    },
    getTab: (Route) => routeHistory.find((tab) => tab === routeInstances.get(Route)),
    toggleSidebar: async() => {}
  };
  const searchNavigation = createEmoticonsSearchNavigation({
    getSidebar: async() => sidebar,
    routes: {
      [EMOTICONS_SEARCH_ROUTE.gifs]: GifsSearchRoute,
      [EMOTICONS_SEARCH_ROUTE.stickers]: StickersSearchRoute
    }
  });
  const controller = new EmoticonsDropdownController();
  const mount = mountVueRegion({
    component: EmoticonsDropdownShell,
    mode: VueRegionMode.PURE_VAPOR,
    target: mountHost,
    props: {controller}
  });
  const elements = controller.getElements();
  const panels = ['emoji', 'stickers', 'gifs'].map((name) => {
    const panel = document.createElement('div');
    panel.dataset.testid = `emoticons-panel-${name}`;
    panel.textContent = name;
    panel.style.cssText = 'height:100%;overflow:auto;';
    elements.container.append(panel);
    return panel;
  });
  const cleanups = [];

  function listen(element, type, listener) {
    element.addEventListener(type, listener);
    cleanups.push(() => element.removeEventListener(type, listener));
  }

  function createSearch(panel, name, items) {
    const search = document.createElement('input');
    search.type = 'search';
    search.dataset.testid = `emoticons-inline-search-${name}`;
    search.setAttribute('aria-label', `Search ${name}`);
    const groups = document.createElement('div');
    groups.setAttribute('role', 'toolbar');
    groups.setAttribute('aria-label', `${name} groups`);
    for(const group of ['all', 'animals']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.testid = `emoticons-group-${name}-${group}`;
      button.textContent = group;
      listen(button, 'click', () => {
        search.value = '';
        items.forEach((item) => item.hidden = group !== 'all' && item.dataset.group !== group);
        calls.push(`group:${name}:${group}`);
        if(group === 'all') search.focus();
      });
      groups.append(button);
    }
    listen(search, 'input', () => {
      const query = search.value.trim().toLowerCase();
      items.forEach((item) => item.hidden = !!query && !item.dataset.search.includes(query));
      calls.push(`query:${name}:${query}`);
    });
    panel.prepend(search, groups);
  }

  const emojiRecent = document.createElement('section');
  emojiRecent.dataset.category = 'recent';
  emojiRecent.setAttribute('aria-label', 'Recent emoji');
  const emojiAnimals = document.createElement('section');
  emojiAnimals.dataset.category = 'animals';
  emojiAnimals.setAttribute('aria-label', 'Animals emoji');
  const createEmoji = (emoji, search, group) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'super-emoji super-emoji-regular';
    button.dataset.emoji = emoji;
    button.dataset.group = group;
    button.dataset.search = search;
    button.setAttribute('aria-label', search);
    button.textContent = emoji;
    listen(button, 'click', () => {
      calls.push(`send:emoji:${emoji}`);
      composer.value += emoji;
      emojiRecent.prepend(button);
    });
    return button;
  };
  const smile = createEmoji('🙂', 'smile', 'all');
  const cat = createEmoji('🐱', 'cat animal', 'animals');
  emojiRecent.append(smile);
  emojiAnimals.append(cat);
  panels[0].append(emojiRecent, emojiAnimals);
  createSearch(panels[0], 'emoji', [smile, cat]);

  const stickerItems = [
    {id: 'sticker-cat', label: 'cat animal', group: 'animals'},
    {id: 'sticker-party', label: 'party', group: 'all'}
  ].map(({id, label, group}) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'super-sticker';
    button.dataset.docId = id;
    button.dataset.group = group;
    button.dataset.search = label;
    button.setAttribute('aria-label', label);
    button.textContent = label;
    listen(button, 'click', () => calls.push(`send:sticker:${id}`));
    panels[1].append(button);
    return button;
  });
  createSearch(panels[1], 'stickers', stickerItems);

  const gifItems = ['gif-cat', 'gif-party'].map((id) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gif-item';
    button.dataset.docId = id;
    button.dataset.group = id.endsWith('cat') ? 'animals' : 'all';
    button.dataset.search = id.replace('gif-', '');
    button.setAttribute('aria-label', id);
    button.textContent = id;
    listen(button, 'click', () => calls.push(`send:gif:${id}`));
    panels[2].append(button);
    return button;
  });
  createSearch(panels[2], 'gifs', gifItems);
  let savedFocus;

  controller.setCallbacks({
    onClose: () => {
      calls.push('close');
      elements.element.classList.remove('active');
      host.dataset.overlayActive = 'false';
    },
    onClosed: () => {
      calls.push('closed');
      elements.element.style.display = 'none';
      savedFocus = undefined;
    },
    onDelete: () => {
      calls.push('delete');
      composer.value = [...composer.value].slice(0, -1).join('');
    },
    onDenied: (action) => calls.push(`denied:${action}`),
    onOpen: () => {
      calls.push('open');
      savedFocus = document.activeElement;
      elements.element.style.display = '';
      elements.element.classList.add('active');
      host.dataset.overlayActive = 'true';
    },
    onOpened: () => calls.push('opened'),
    onReselect: (id) => {
      calls.push(`reselect:${id}`);
      panels[id].scrollTop = 0;
    },
    onSearch: (id) => {
      calls.push(`search:${id}`);
      const kind = id === 1 ? EMOTICONS_SEARCH_ROUTE.stickers : EMOTICONS_SEARCH_ROUTE.gifs;
      void searchNavigation.open(kind);
    },
    onSelect: (id) => {
      calls.push(`select:${id}`);
      panels.forEach((panel, index) => panel.classList.toggle('active', index === id));
    }
  });
  controller.configureTabs({emojiTabId: 0, gifsTabId: 2, stickersTabId: 1, tabsCount: 3});
  controller.setRights({send_gifs: true, send_stickers: true});
  controller.requestTab(0, false);
  elements.element.style.display = '';
  elements.element.classList.add('active');

  const state = {
    calls,
    close: () => {
      controller.beginClose();
      controller.finishClose();
    },
    destroy: () => {
      document.documentElement.classList.remove('is-rtl');
      document.documentElement.removeAttribute('dir');
      for(const cleanup of cleanups.splice(0)) cleanup();
      window.__emoticonsDropdownLastCleanup = cleanups.length;
      mount.unmount();
      host.remove();
      delete window.__emoticonsDropdownE2E;
    },
    deny: (action) => controller.setRights({[action]: false}),
    get activeSearchRoute() {
      return routeHistory.at(-1)?.kind;
    },
    routeCreated,
    routeFocused,
    get cleanupCount() {
      return cleanups.length;
    },
    get activeTabId() {
      return controller.getSnapshot().activeTabId;
    },
    get savedFocusTestId() {
      return savedFocus?.dataset.testid;
    },
    open: async() => {
      await controller.beginOpen();
      controller.afterOpenLayout();
      controller.finishOpen();
    },
    setPanelScroll: (id, value) => panels[id].scrollTop = value,
    setRtl: (rtl) => {
      document.documentElement.classList.toggle('is-rtl', rtl);
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    }
  };
  window.__emoticonsDropdownE2E = state;
  return state;
}
