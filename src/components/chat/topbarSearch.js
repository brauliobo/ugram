import InputSearch from '@components/inputSearch';
import ButtonIcon from '@components/buttonIcon';
import showDatePickerPopup from '@components/popups/datePicker';
import appDialogsManager from '@lib/appDialogsManager';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import Row from '@components/row';
import {avatarNew} from '@components/avatarNew';
import Scrollable from '@components/scrollable2';
import attachListNavigation from '@helpers/dom/attachListNavigation';
import appImManager from '@lib/appImManager';
import appNavigationController from '@components/appNavigationController';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import cancelEvent from '@helpers/dom/cancelEvent';
import {i18n} from '@lib/langPack';
import {getMiddleware} from '@helpers/middleware';
import {ChatType} from './chatType';
import {isAppOffline, subscribeConnectivity} from '@/ugram/storage/localHistorySyncer';
import backend from '@backend';
import {ParticipantsFilterKind, SearchFilterKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';
import host from '@/host';

const SEARCH_TYPES = ['this', 'my', 'public'];
const MAX_HEIGHT = 271;
const MIN_HEIGHT = 43;

function createTypeButton(type, state, onChange) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'topbar-search-left-search-type';
  button.textContent = i18n(`Search.Types.${type === 'this' ? 'ThisChat' : type === 'my' ? 'MyMessages' : 'PublicPosts'}`).textContent;
  button.addEventListener('click', () => onChange(state.searchType === type ? undefined : type));
  return button;
}

async function renderHistoryResult({peerId, threadId, fromSavedDialog, messages, query, searchType, middleware}) {
  const promises = messages.map(async(message) => {
    const fromPeerId = backend.model.message.senderPeerId(message);
    const loadPromises = [];
    const {dom} = appDialogsManager.addDialogAndSetLastMessage({
      peerId: fromSavedDialog ? backend.session.peekMyId() : (fromPeerId || peerId),
      container: false,
      avatarSize: 'abitbigger',
      meAsSaved: searchType === 'my',
      message,
      query,
      wrapOptions: {middleware},
      loadPromises,
      threadId: fromSavedDialog ? (backend.model.message.savedPeerId(message) || backend.session.peekMyId()) : undefined,
      autonomous: true
    });
    await Promise.all(loadPromises);
    return dom.containerEl;
  });
  return Promise.all(promises);
}

export function createSearchController(props, inputSearch, results) {
  const api = {};
  let disposed = false;
  let loading = false;
  let requestVersion = 0;
  let lastMessage;
  let nextRate;
  let offset = 0;
  let mode = 'messages';
  let activeMiddlewareHelper;
  let pendingMiddlewareHelper;
  const initialFilterPeerId = props.filterPeerId?.();
  const state = {
    query: '',
    count: undefined,
    totalCount: undefined,
    selectedIndex: -1,
    messages: [],
    senders: [],
    searchType: undefined,
    inputFilter: backend.model.input.searchFilter(SearchFilterKind.EMPTY),
    minDate: undefined,
    maxDate: undefined,
    localHitCount: 0,
    filterPeerId: initialFilterPeerId,
    reaction: props.reaction?.(),
    selectingSender: false,
    filteringSender: false
  };

  const destroyPendingRequest = () => {
    pendingMiddlewareHelper?.destroy();
    pendingMiddlewareHelper = undefined;
  };

  const destroyActiveRequest = () => {
    activeMiddlewareHelper?.destroy();
    activeMiddlewareHelper = undefined;
  };

  const destroyRequests = () => {
    destroyPendingRequest();
    destroyActiveRequest();
  };

  const updateContext = () => {
    const query = state.query;
    const searchType = state.searchType;
    appImManager.chat.setMessageId({
      query: searchType && query || undefined,
      isPublicHashtag: Boolean(query && searchType === 'public') || undefined,
      isCacheableSearch: !!searchType || undefined,
      inputFilter: query && searchType ? backend.model.input.searchFilter(SearchFilterKind.EMPTY) : undefined,
      type: query && searchType ? ChatType.Search : props.chatType,
      hashtagType: searchType
    });
  };

  const selectElement = (element, value, index, resultMode) => {
    if(resultMode === 'senders') {
      state.filterPeerId = value.peerId;
      state.selectingSender = false;
      state.filteringSender = false;
      props.onFilterPeerChange?.(value.peerId);
      state.setQuery('');
      return;
    }
    const message = value;
    const previous = results.querySelector('.active');
    previous?.classList.remove('active');
    element.classList.add('active');
    state.selectedIndex = index;
    props.chat.bubbles.container.classList.remove('search-results-active');
    if(!props.keepFocusOnSelect) {
      blurActiveElement();
    }
    props.onStateChange?.(state);
    appImManager.chat.setMessageId({
      lastMsgId: backend.model.message.id(message),
      lastMsgPeerId: message.peerId,
      highlight: state.query.trim() ? {type: 'search', query: state.query.trim()} : undefined
    });
    if(state.loadMore && index >= state.messages.length - 6) {
      void api.loadMore();
    }
  };

  const prepareResult = (element, value, index, resultMode) => {
    element.classList.add('topbar-search-result');
    element.dataset.searchIndex = String(index);
    element.addEventListener('click', () => {
      selectElement(element, value, index, resultMode);
    });
    return element;
  };

  const commitFirstPage = (requestMiddlewareHelper, elements) => {
    const previousActive = activeMiddlewareHelper;
    activeMiddlewareHelper = requestMiddlewareHelper;
    if(pendingMiddlewareHelper === requestMiddlewareHelper) {
      pendingMiddlewareHelper = undefined;
    }
    results.replaceChildren(...elements);
    previousActive?.destroy();
  };

  const loadParticipants = async(version, requestMiddlewareHelper, isFirstPage) => {
    const requestOffset = isFirstPage ? 0 : offset;
    const middleware = requestMiddlewareHelper.get();
    const peerId = props.peerId;
    const q = state.query.trim();
    let result;
    try {
      result = await backend.chats.getParticipants({
        peerId,
        filter: q ?
          backend.model.input.participantsFilter(ParticipantsFilterKind.SEARCH, q) :
          backend.model.input.participantsFilter(ParticipantsFilterKind.RECENT),
        limit: 30,
        offset: requestOffset,
        forMessagesSearch: true
      });
    } catch(_err) {
      result = null;
    }
    if(disposed || version !== requestVersion || !middleware()) {
      if(isFirstPage) requestMiddlewareHelper.destroy();
      return;
    }
    let peerIds = (result?.participants || []).map((p) => backend.model.participant.peerId(p)).filter(Boolean);
    if(!peerIds.length && isFirstPage) {
      // Fallback for hidden-members groups or offline mode: derive recent senders from local DB
      const localRes = await backend.messages.searchLocalMessages({
        peerId,
        threadId: props.threadId,
        limit: 200
      }).catch(() => null);
      if(disposed || version !== requestVersion || !middleware()) {
        requestMiddlewareHelper.destroy();
        return;
      }
      const lowerQ = q.toLowerCase();
      const seenPeers = new Set();
      for(const msg of (localRes?.messages || [])) {
        const senderId = backend.model.message.senderPeerId(msg);
        if(!senderId || seenPeers.has(senderId)) continue;
        const peer = backend.peers.peek(senderId);
        if(lowerQ && peer) {
          const hay = [backend.model.peer.title(peer), ...backend.model.peer.activeUsernames(peer)].filter(Boolean).join(' ').toLowerCase();
          if(!hay.includes(lowerQ)) continue;
        }
        seenPeers.add(senderId);
        peerIds.push(senderId);
        if(peerIds.length >= 30) break;
      }
    }
    const rendered = await Promise.all(peerIds.map(async(senderPeerId) => {
      const title = await wrapPeerTitle({peerId: senderPeerId});
      const peer = backend.peers.peek(senderPeerId);
      const username = backend.model.peer.activeUsernames(peer)[0];
      const row = new Row({title: true, clickable: true});
      const bold = document.createElement('b');
      bold.append(title);
      row.title.append(bold, username ? document.createTextNode(` @${username}`) : '');
      row.container.classList.add('topbar-search-left-sender');
      const avatar = avatarNew({peerId: senderPeerId, size: 40, middleware});
      row.createMedia('40').append(avatar.node);
      await avatar.readyThumbPromise;
      return {element: row.container, peerId: senderPeerId};
    }));
    if(disposed || version !== requestVersion || !middleware()) {
      if(isFirstPage) requestMiddlewareHelper.destroy();
      return;
    }
    mode = 'senders';
    const baseIndex = isFirstPage ? 0 : state.senders.length;
    const elements = rendered.map((item, index) => prepareResult(item.element, {peerId: item.peerId}, baseIndex + index, 'senders'));
    if(isFirstPage) {
      state.messages = [];
      state.senders = rendered.map((item) => item.peerId);
      lastMessage = undefined;
      nextRate = undefined;
      offset = rendered.length;
      commitFirstPage(requestMiddlewareHelper, elements);
    } else {
      state.senders.push(...rendered.map((item) => item.peerId));
      offset = requestOffset + rendered.length;
      results.append(...elements);
    }
    state.count = state.senders.length;
    state.totalCount = result?.count ?? state.count;
    if(isFirstPage) {
      state.selectedIndex = -1;
    }
    if(!result?.participants?.length || !rendered.length || offset >= state.totalCount) {
      state.loadMore = undefined;
    } else if(isFirstPage) {
      state.loadMore = () => loadParticipants(version, activeMiddlewareHelper, false);
    }
    props.onStateChange?.(state);
  };

  const loadMessages = async(version, requestMiddlewareHelper, isFirstPage) => {
    const middleware = requestMiddlewareHelper.get();
    const fromSavedDialog = props.peerId === backend.session.peekMyId() && props.threadId;
    const isScopedThisChat = state.searchType === 'this' || !state.searchType;
    const effectiveFilter = state.inputFilter || backend.model.input.searchFilter(SearchFilterKind.EMPTY);
    const requestHistoryOptions = {
      peerId: isScopedThisChat ? props.peerId : NULL_PEER_ID,
      threadId: isScopedThisChat ? props.threadId : undefined,
      monoforumThreadId: props.chat.monoforumThreadId,
      query: state.query,
      inputFilter: effectiveFilter,
      minDate: state.minDate || undefined,
      maxDate: state.maxDate || undefined,
      offsetId: isFirstPage ? 0 : (backend.model.message.id(lastMessage) || 0),
      offsetPeerId: isFirstPage ? NULL_PEER_ID : (lastMessage?.peerId || NULL_PEER_ID),
      limit: 30,
      fromPeerId: state.filterPeerId,
      savedReaction: state.reaction ? [state.reaction] : undefined,
      nextRate: isFirstPage ? undefined : nextRate,
      isPublicHashtag: state.searchType === 'public',
      isCacheableSearch: !!state.searchType,
      hashtagType: state.searchType
    };

    const runLocalSearch = () => backend.messages.searchLocalMessages({
      peerId: requestHistoryOptions.peerId,
      threadId: requestHistoryOptions.threadId,
      fromPeerId: requestHistoryOptions.fromPeerId,
      inputFilter: requestHistoryOptions.inputFilter,
      savedReaction: requestHistoryOptions.savedReaction,
      query: requestHistoryOptions.query,
      minDate: requestHistoryOptions.minDate,
      maxDate: requestHistoryOptions.maxDate,
      offsetId: requestHistoryOptions.offsetId,
      limit: requestHistoryOptions.limit
    }).catch(() => ({messages: [], count: 0, isEnd: {top: true}}));

    let result;
    let localResult;
    const offline = isAppOffline();
    if(offline) {
      result = await runLocalSearch();
      localResult = result;
    } else {
      const key = backend.model.message.historyStorageKey({type: backend.model.message.historyStorageType(requestHistoryOptions), ...requestHistoryOptions});
      host.history.toggleKeySubscription(key, true);
      const shouldRunLocal = isFirstPage && (isScopedThisChat || Boolean(requestHistoryOptions.query?.trim()));
      const localPromise = shouldRunLocal ? runLocalSearch() : Promise.resolve(null);
      try {
        const {inputFilter, offsetId, ...query} = requestHistoryOptions;
        result = await backend.messages.getHistory({...query, filter: inputFilter, beforeId: offsetId});
      } catch(_err) {
        result = null;
      } finally {
        host.history.toggleKeySubscription(key, false);
      }
      localResult = await localPromise;
      if(!result) {
        result = localResult || {messages: [], count: 0, isEnd: {top: true}};
      }
    }

    if(disposed || version !== requestVersion || !middleware()) {
      if(isFirstPage) requestMiddlewareHelper.destroy();
      return;
    }
    let messages = result.messages;
    const nextPageRate = result.nextRate;
    if(!messages) messages = (result.history || []).map((mid) => backend.messages.peek(props.peerId, mid)).filter(Boolean);
    messages = messages.filter(Boolean);

    let localAdded = 0;
    if(!offline && isFirstPage && localResult?.messages?.length) {
      const seen = new Set(messages.map((m) => `${m.peerId ?? props.peerId}_${backend.model.message.id(m)}`));
      const extra = [];
      for(const localMsg of localResult.messages) {
        const k = `${localMsg.peerId ?? props.peerId}_${backend.model.message.id(localMsg)}`;
        if(!seen.has(k)) {
          seen.add(k);
          extra.push(localMsg);
        }
      }
      if(extra.length) {
        localAdded = extra.length;
        messages = [...messages, ...extra].sort((a, b) => ((backend.model.message.date(b) || 0) - (backend.model.message.date(a) || 0)) || (Number(backend.model.message.id(b) ?? 0) - Number(backend.model.message.id(a) ?? 0)));
      }
    }

    const rendered = await renderHistoryResult({
      ...requestHistoryOptions,
      fromSavedDialog,
      messages,
      middleware
    });
    if(disposed || version !== requestVersion || !middleware()) {
      if(isFirstPage) requestMiddlewareHelper.destroy();
      return;
    }
    mode = 'messages';
    const baseIndex = isFirstPage ? 0 : state.messages.length;
    const elements = rendered.map((element, index) => prepareResult(element, messages[index], baseIndex + index, 'messages'));
    nextRate = nextPageRate;
    if(isFirstPage) {
      state.senders = [];
      state.messages = messages.slice();
      state.localHitCount = offline ? (localResult?.count || messages.length) : localAdded;
      offset = 0;
      commitFirstPage(requestMiddlewareHelper, elements);
    } else {
      state.messages.push(...messages);
      results.append(...elements);
    }
    state.count = state.messages.length;
    state.totalCount = Math.max(result.count ?? state.count, state.count);
    if(isFirstPage) {
      state.selectedIndex = -1;
    }
    lastMessage = messages.at(-1);
    if(result.isEnd?.top || !messages.length) {
      state.loadMore = undefined;
    } else if(isFirstPage) {
      state.loadMore = () => loadMessages(version, activeMiddlewareHelper, false);
    }
    props.onStateChange?.(state);
  };

  const runLoad = async(version, loader) => {
    loading = true;
    try {
      await loader();
    } finally {
      if(version === requestVersion) {
        loading = false;
        if(!disposed) {
          api.inputSearch?.toggleLoading(false);
        }
      }
    }
  };

  const loadMore = async() => {
    if(disposed || loading || !state.loadMore) return;
    const version = requestVersion;
    await runLoad(version, state.loadMore);
  };
  state.loadMore = undefined;

  const reset = async() => {
    const version = ++requestVersion;
    destroyPendingRequest();
    const query = state.query.trim();
    const hasMediaFilter = !backend.model.message.isEmptySearchFilter(state.inputFilter);
    const hasDateFilter = Boolean(state.minDate || state.maxDate);
    const hasFilter = Boolean(state.filterPeerId || state.reaction || hasMediaFilter || hasDateFilter);
    const shouldLoadParticipants = Boolean(state.selectingSender);
    if(!shouldLoadParticipants && !hasFilter && (!query || query === '#')) {
      loading = false;
      lastMessage = undefined;
      nextRate = undefined;
      offset = 0;
      state.messages = [];
      state.senders = [];
      state.count = undefined;
      state.totalCount = undefined;
      state.selectedIndex = -1;
      state.localHitCount = 0;
      state.loadMore = undefined;
      results.replaceChildren();
      destroyActiveRequest();
      api.inputSearch?.toggleLoading(false);
      props.onStateChange?.(state);
      return;
    }
    const nextMiddlewareHelper = pendingMiddlewareHelper = getMiddleware();
    const firstPageLoader = shouldLoadParticipants ?
      () => loadParticipants(version, nextMiddlewareHelper, true) :
      () => loadMessages(version, nextMiddlewareHelper, true);
    state.loadMore = firstPageLoader;
    api.inputSearch?.toggleLoading(true);
    await runLoad(version, firstPageLoader);
  };
  const selectByIndex = (index) => {
    if(mode !== 'messages' || !state.messages.length) {
      return false;
    }
    const clamped = Math.max(0, Math.min(state.messages.length - 1, index));
    const element = results.children[clamped];
    if(!element) {
      return false;
    }
    element.scrollIntoView({block: 'nearest'});
    selectElement(element, state.messages[clamped], clamped, 'messages');
    return true;
  };
  state.setQuery = (query) => {
    state.query = query;
    props.onValueChange?.(query);
    const hashtag = query.startsWith('#');
    if(!hashtag && state.searchType) {
      state.searchType = undefined;
      updateContext();
    }
    void api.reset();
  };
  state.setFilter = (peerId) => {
    state.filterPeerId = peerId;
    state.selectingSender = false;
    state.filteringSender = false;
    props.onFilterPeerChange?.(peerId);
    void api.reset();
  };
  state.startSelectingSender = () => {
    state.selectingSender = true;
    state.filteringSender = true;
    void api.reset();
  };
  state.setInputFilter = (filterKind) => {
    state.inputFilter = backend.model.input.searchFilter(filterKind || SearchFilterKind.EMPTY);
    props.onStateChange?.(state);
    void api.reset();
  };
  state.setDateRange = (minDateSeconds, maxDateSeconds) => {
    state.minDate = minDateSeconds || undefined;
    state.maxDate = maxDateSeconds || undefined;
    props.onStateChange?.(state);
    void api.reset();
  };
  state.setSearchType = (type) => {
    state.searchType = type;
    props.onSearchTypeChange?.();
    updateContext();
    void api.reset();
  };
  state.loadMore = undefined;
  Object.assign(api, {state, loadMore, reset, selectByIndex, inputSearch, destroy: () => {
    disposed = true;
    requestVersion++;
    loading = false;
    destroyRequests();
  }});
  return api;
}

export default function TopbarSearch(props) {
  const state = {
    isFocused: false,
    showingMobileResults: false,
    searchType: undefined,
    filterPeerId: props.filterPeerId?.(),
    filteringSender: !!props.filterPeerId?.()
  };
  const container = document.createElement('div');
  container.className = 'topbar-search-container';
  const left = document.createElement('div');
  left.className = 'topbar-search-left-container';
  const background = document.createElement('div');
  background.className = 'topbar-search-left-background';
  left.append(background);
  const results = document.createElement('div');
  results.className = 'topbar-search-left-chatlist chatlist';
  const controller = createSearchController(props, null, results, null);
  const inputSearch = new InputSearch({
    placeholder: 'Search',
    noBorder: true,
    alwaysShowClear: true,
    arrowBack: window.innerWidth <= 600,
    onChange: (value) => controller.state.setQuery(value),
    onFocusChange: (focused) => {
      state.isFocused = focused;
      updateActive();
    },
    onClear: (event, wasEmpty) => {
      if(state.filterPeerId || state.filteringSender) {
        event && cancelEvent(event);
        if(wasEmpty) {
          state.filterPeerId = undefined;
          state.filteringSender = false;
          controller.state.filterPeerId = undefined;
          controller.state.filteringSender = false;
          controller.state.setQuery('');
        }
        return;
      }
      if(wasEmpty && window.innerWidth > 600) props.onClose?.();
    },
    onBack: () => props.onClose?.(),
    verifyDebounce: (value) => value === '#' || !!value.trim()
  });
  controller.inputSearch = inputSearch;
  inputSearch.container.classList.add('topbar-search-input-container');
  inputSearch.input.classList.add('topbar-search-input');
  left.append(inputSearch.container);
  const offlineBadge = document.createElement('div');
  offlineBadge.className = 'ugram-offline-search-badge';
  offlineBadge.hidden = true;
  offlineBadge.setAttribute('role', 'status');
  offlineBadge.dataset.testid = 'topbar-search-offline-badge';
  const offlineDot = document.createElement('span');
  offlineDot.className = 'ugram-offline-status-dot';
  offlineDot.setAttribute('aria-hidden', 'true');
  offlineBadge.append(offlineDot, i18n('Ugram.Offline.SearchingLocalHistory'));
  const updateOfflineBadge = () => {
    const show = isAppOffline() && Boolean(controller.state.query.trim());
    offlineBadge.hidden = !show;
  };
  left.append(offlineBadge);
  const resultScroll = Scrollable({
    class: 'topbar-search-left-results topbar-search-left-collapsable',
    onScrolledBottom: () => controller.loadMore()
  });
  controller.results = resultScroll;
  resultScroll.append(results);
  left.append(resultScroll);
  const right = document.createElement('div');
  right.className = 'topbar-search-right-container';
  if(props.canFilterSender) {
    const filter = ButtonIcon('newprivate topbar-search-right-filter-button');
    filter.addEventListener('click', (event) => {
      cancelEvent(event);
      state.filteringSender = true;
      inputSearch.value = '';
      controller.state.query = '';
      controller.state.startSelectingSender();
      placeCaretAtEnd(inputSearch.input, true);
    });
    right.append(filter);
  }
  if(props.onDatePick) {
    const date = ButtonIcon('calendar topbar-search-right-filter-button');
    date.addEventListener('click', () => showDatePickerPopup({initDate: new Date(), onPick: props.onDatePick}));
    right.append(date);
  }
  const typeBar = document.createElement('div');
  typeBar.className = 'topbar-search-left-reactions-container topbar-search-left-collapsable';
  const typeScroll = Scrollable({axis: 'x', class: 'topbar-search-left-reactions-scrollable'});
  const typeContent = document.createElement('div');
  typeContent.className = 'topbar-search-left-search-types';
  SEARCH_TYPES.forEach((type) => {
    const button = createTypeButton(type, controller.state, (next) => controller.state.setSearchType(next));
    typeContent.append(button);
  });
  typeScroll.append(typeContent);
  typeBar.append(typeScroll);
  left.append(typeBar);
  container.append(left, right);

  function updateActive() {
    const mobile = window.innerWidth <= 600;
    const active = mobile || state.isFocused || !!controller.state.count;
    left.classList.toggle('is-focused', active);
    typeBar.classList.toggle('is-visible', controller.state.query.startsWith('#'));
    const height = controller.state.count === undefined ? 0 : Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, 16 + controller.state.count * (controller.state.filteringSender ? 48 : 56)));
    resultScroll.style.height = height ? `${height}px` : '';
    props.onActive?.(active, false, mobile);
  }
  const navigationItem = {
    type: 'topbar-search',
    onPop: () => {
      if(state.isFocused && inputSearch.value) {
        blurActiveElement();
        return false;
      }
      props.onClose?.();
    }
  };
  appNavigationController.pushItem(navigationItem);
  const detachNavigation = attachListNavigation({
    list: results,
    type: 'y',
    activeClassName: 'menu-open',
    cancelMouseDown: true,
    onSelect: (target) => target?.click()
  });
  const onResize = () => inputSearch.setArrowBack(window.innerWidth <= 600);
  window.addEventListener('resize', onResize);
  const unsubscribeConnectivity = subscribeConnectivity(({transitionedOnline}) => {
    updateOfflineBadge();
    if(transitionedOnline && controller.state.query.trim()) {
      void controller.reset();
    }
  });
  let destroyed = false;
  controller.destroy = ((destroy) => () => {
    if(destroyed) {
      return;
    }
    destroyed = true;
    destroy();
    unsubscribeConnectivity?.();
    detachNavigation?.detach?.();
    appNavigationController.removeItem(navigationItem);
    window.removeEventListener('resize', onResize);
    inputSearch.remove();
    container.remove();
    props.onActive?.(false, false, false);
  })(controller.destroy);
  const originalReset = controller.reset;
  controller.reset = async() => {
    updateOfflineBadge();
    await originalReset();
    if(!destroyed) {
      updateActive();
    }
  };
  controller.state.query = props.query?.() || '';
  controller.state.filterPeerId = props.filterPeerId?.();
  controller.state.selectingSender = false;
  controller.state.filteringSender = false;
  controller.state.setQuery(controller.state.query);
  updateOfflineBadge();
  queueMicrotask(() => {
    if(!destroyed) {
      placeCaretAtEnd(inputSearch.input, true);
    }
  });
  container.destroy = controller.destroy;
  return container;
}
