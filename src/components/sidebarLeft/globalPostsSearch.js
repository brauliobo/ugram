import {mountVueRegion, VueRegionMode} from '@/vue';
import GlobalPostsSearch from '@components/sidebarLeft/GlobalPostsSearch.vue';
import {createGlobalPostsSearchController} from '@components/sidebarLeft/globalPostsSearchController';
import PopupPremium from '@components/popups/premium';
import {toastNew} from '@components/toast';
import appDialogsManager from '@lib/appDialogsManager';

async function renderHistoryResult(options) {
  return Promise.all(options.messages.map(async(message) => {
    const loadPromises = [];
    const {dom} = appDialogsManager.addDialogAndSetLastMessage({
      peerId: message.peerId,
      container: false,
      avatarSize: 'bigger',
      message,
      query: options.query,
      wrapOptions: {middleware: options.middleware},
      loadPromises,
      autonomous: true
    });
    await Promise.all(loadPromises);
    return dom.containerEl;
  }));
}

export function wrapGlobalPostsSearch(options) {
  const dom = document.createElement('div');
  dom.className = 'global-posts-search-vue-host';
  const controller = createGlobalPostsSearchController({
    bindResultList: (list) => appDialogsManager.setListClickListener({list, autonomous: true}),
    notifyStarsSpent: (amount) => toastNew({
      langPackKey: 'PostsSearch.StarsSpent',
      langPackArguments: [amount]
    }),
    openPremium: () => PopupPremium.show(),
    query: options.query,
    renderResults: renderHistoryResult
  });
  const handle = mountVueRegion({
    component: GlobalPostsSearch,
    mode: VueRegionMode.PURE_VAPOR,
    props: {controller},
    target: dom
  });
  options.middleware.onDestroy(() => {
    controller.dispose();
    handle.unmount();
  });
  return {
    dom,
    loadMore: controller.loadMore,
    setQuery: controller.setQuery
  };
}
