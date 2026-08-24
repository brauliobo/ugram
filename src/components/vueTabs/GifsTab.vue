<script setup lang="ts">
import {onBeforeUnmount, onMounted} from 'vue';
import type {BotInlineResult, User} from '@layer';
import type {MyDocument} from '@appManagers/appDocsManager';
import type Scrollable from '@components/scrollable';
import type ListenerSetter from '@helpers/listenerSetter';
import type InputSearch from '@components/inputSearch';
import {NULL_PEER_ID} from '@appManagers/constants';
import {createManagerAccess} from '@/vue/adapters';
import {
  canLoadGifsPage,
  createGifsSearchState,
  finishGifsPage,
  resetGifsSearchState,
  type GifsSearchState
} from '@components/vueTabs/gifsModel';

type GifsMasonryLike = {
  add: (document: MyDocument) => void,
  clear: () => void,
  detach?: () => void
};

type GifsManagers = {
  appUsersManager: {
    resolveUsername: (username: string) => MaybePromise<User.user>
  },
  appInlineBotsManager: {
    getInlineResults: (
      peerId: PeerId,
      botId: PeerId,
      query: string,
      nextOffset: string
    ) => MaybePromise<{
      results: BotInlineResult[],
      next_offset?: string
    }>
  }
};

type GifsNavigation = {
  ensureSidebarOpen: () => MaybePromise<void>,
  sendDocument: (document: DocId, target: HTMLElement) => MaybePromise<boolean>,
  closeSidebar: () => MaybePromise<void>,
  closeAfterSend?: boolean | (() => MaybePromise<boolean>)
};

export type GifsTabBridge = {
  container: HTMLElement,
  title: HTMLElement,
  listenerSetter: ListenerSetter,
  scrollable: Scrollable
};

const props = defineProps<{
  tab: GifsTabBridge,
  managers?: GifsManagers,
  navigation?: GifsNavigation,
  masonryFactory?: (element: HTMLElement, scrollable: Scrollable) => MaybePromise<GifsMasonryLike>
}>();

const manager = props.managers || {
  appUsersManager: createManagerAccess().get('appUsersManager'),
  appInlineBotsManager: createManagerAccess().get('appInlineBotsManager')
};
const state = createGifsSearchState();
let inputSearch: InputSearch;
let gifsDiv: HTMLDivElement;
let masonry: GifsMasonryLike;
let gifBotPeerId: PeerId;
let currentQuery = '';

function reset() {
  resetGifsSearchState(state);
  masonry?.clear();
}

async function createMasonry() {
  if(props.masonryFactory) return props.masonryFactory(gifsDiv, props.tab.scrollable);

  const [{default: GifsMasonry}] = await Promise.all([
    import('@components/gifsMasonry')
  ]);
  return new GifsMasonry(gifsDiv, 'GIFS-SEARCH', props.tab.scrollable);
}

async function search(query: string, newSearch = true) {
  if(!canLoadGifsPage(state)) return;

  state.inFlight = true;
  if(!gifBotPeerId) {
    const user = await manager.appUsersManager.resolveUsername('gif');
    if(!user || !user.id) {
      state.inFlight = false;
      return;
    }
    gifBotPeerId = user.id.toPeerId(false);
  }

  try {
    const {results, next_offset} = await manager.appInlineBotsManager.getInlineResults(
      NULL_PEER_ID,
      gifBotPeerId,
      query,
      state.nextOffset
    );
    const isCurrent = finishGifsPage(state, query, currentQuery, next_offset || '', results.length);
    if(!isCurrent || !gifsDiv) return;

    if(newSearch) gifsDiv.replaceChildren();
    results.forEach((result) => {
      if(result._ === 'botInlineMediaResult' && result.document) {
        masonry.add(result.document as MyDocument);
      }
    });
    props.tab.scrollable.onScroll();
  } catch(error) {
    state.inFlight = false;
    console.error('gifs loading error:', error);
  }
}

async function onGifsClick(event: MouseEvent) {
  const target = (event.target as HTMLElement)?.closest('.gif') as HTMLElement;
  if(!target) return;

  const fileId = target.dataset.docId;
  if(!fileId || !props.navigation) return;

  const sent = await props.navigation.sendDocument(fileId as DocId, target);
  const closeAfterSend = typeof props.navigation.closeAfterSend === 'function' ?
    await props.navigation.closeAfterSend() :
    props.navigation.closeAfterSend;
  if(sent && closeAfterSend) {
    await props.navigation.closeSidebar();
  }
}

onMounted(async() => {
  props.tab.container.id = 'search-gifs-container';
  gifsDiv = document.createElement('div');
  gifsDiv.className = 'gifs-masonry';
  gifsDiv.dataset.testid = 'gifs-results';
  gifsDiv.addEventListener('click', onGifsClick);
  props.tab.scrollable.append(gifsDiv);
  masonry = await createMasonry();
  if(!masonry) return;

  const [{default: InputSearch}] = await Promise.all([
    import('@components/inputSearch')
  ]);
  inputSearch = new InputSearch({
    placeholder: 'SearchGifsTitle',
    onChange: (value) => {
      currentQuery = value;
      reset();
      void search(value);
    }
  });
  inputSearch.input.dataset.testid = 'gifs-search';
  props.tab.title.replaceWith(inputSearch.container);

  if(props.navigation) await props.navigation.ensureSidebarOpen();
  if(!inputSearch || !masonry) return;

  void search('', true);
  props.tab.scrollable.onScrolledBottom = () => void search(inputSearch.value, false);
});

onBeforeUnmount(async() => {
  reset();
  props.tab.scrollable.onScrolledBottom = null;
  gifsDiv?.removeEventListener('click', onGifsClick);
  masonry?.detach?.();
  gifsDiv?.remove();
  inputSearch?.remove();

  const {default: animationIntersector} = await import('@components/animationIntersector');
  animationIntersector.checkAnimations(undefined, 'GIFS-SEARCH');
});
</script>

<template lang="pug">
div.gifs-tab(data-testid="gifs-tab")
</template>
