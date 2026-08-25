import {NULL_PEER_ID, STARS_CURRENCY} from '@appManagers/constants';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {getMiddleware} from '@helpers/middleware';
import debounce from '@helpers/schedulers/debounce';
import tsNow from '@helpers/tsNow';
import {wrapLeftDuration} from '@components/wrappers/wrapDuration';
import rootScope from '@lib/rootScope';
import usePremium from '@stores/premium';

const PAGE_SIZE = 30;
const QUERY_DEBOUNCE_MS = 300;

function createInitialState(query, isPremium) {
  return {
    canShowButtonAfterEmpty: false,
    error: false,
    flood: null,
    hasMore: true,
    isPremium,
    loading: false,
    placeholder: true,
    query,
    remainingUntilReset: '',
    results: []
  };
}

export function createGlobalPostsSearchController(options = {}) {
  const managers = options.managers || rootScope.managers;
  const premium = options.premium || usePremium();
  const renderResults = options.renderResults;
  const bindResultList = options.bindResultList;
  const middlewareHelper = getMiddleware();
  const observable = createObservableSnapshot(createInitialState(options.query || '', premium()));
  let requestVersion = 0;
  let lastMessage;
  let nextRate = 0;
  let resultHost;
  let disposed = false;

  const update = (next) => observable.setSnapshot({...observable.getSnapshot(), ...next});
  const updateResetLabel = () => {
    const flood = observable.getSnapshot().flood;
    const seconds = flood?.wait_till ? flood.wait_till - tsNow(true) : 0;
    const duration = seconds > 0 ? wrapLeftDuration(seconds) : '';
    const label = typeof duration === 'string' ? duration : duration.textContent || '';
    update({remainingUntilReset: label});
  };
  const resetInterval = window.setInterval(updateResetLabel, 1000);
  const syncResults = () => {
    if(resultHost) resultHost.replaceChildren(...observable.getSnapshot().results);
  };

  function resetQueryState(query) {
    ++requestVersion;
    middlewareHelper.clean();
    lastMessage = undefined;
    nextRate = 0;
    update({
      canShowButtonAfterEmpty: false,
      error: false,
      flood: null,
      hasMore: true,
      loading: false,
      placeholder: true,
      query,
      remainingUntilReset: '',
      results: []
    });
    syncResults();
  }

  async function loadMore(refetch = false, allowPaid = false) {
    const state = observable.getSnapshot();
    if(disposed || !state.query || (state.loading && !refetch) || (!state.hasMore && !refetch)) {
      return;
    }
    if(refetch) {
      middlewareHelper.clean();
      lastMessage = undefined;
      nextRate = 0;
      update({error: false, hasMore: true, placeholder: true, results: []});
      syncResults();
    }

    const version = requestVersion;
    const query = state.query;
    const previousOffset = lastMessage ? `${lastMessage.peerId}:${lastMessage.mid}:${nextRate}` : '';
    update({loading: true});
    try {
      const response = await managers.appMessagesManager.getHistory({
        peerId: NULL_PEER_ID,
        inputFilter: {_: 'inputMessagesFilterEmpty'},
        offsetId: lastMessage?.mid || 0,
        offsetPeerId: lastMessage?.peerId || NULL_PEER_ID,
        nextRate,
        limit: PAGE_SIZE,
        isPublicPosts: true,
        query,
        allowStars: allowPaid ? state.flood?.stars_amount || 0 : 0
      });
      if(disposed || version !== requestVersion || query !== observable.getSnapshot().query) return;

      if(allowPaid && response.flood && !response.flood.pFlags.query_is_free) {
        options.notifyStarsSpent?.(paymentsWrapCurrencyAmount(
            response.flood.stars_amount,
            STARS_CURRENCY,
            false,
            false,
            true
        ));
      }

      const messages = response.messages || [];
      const nextMessage = messages.at(-1);
      const responseRate = response.nextRate || 0;
      const nextOffset = nextMessage ? `${nextMessage.peerId}:${nextMessage.mid}:${responseRate}` : '';
      const hasProgress = !!messages.length && nextOffset !== previousOffset;
      const doms = hasProgress ? await renderResults({
        messages,
        query,
        middleware: middlewareHelper.get()
      }) : [];
      if(disposed || version !== requestVersion) return;

      lastMessage = hasProgress ? nextMessage : lastMessage;
      nextRate = hasProgress ? responseRate : nextRate;
      update({
        error: false,
        flood: response.flood || observable.getSnapshot().flood,
        hasMore: hasProgress && messages.length >= PAGE_SIZE,
        loading: false,
        placeholder: false,
        results: [...observable.getSnapshot().results, ...doms]
      });
      syncResults();
    }
    catch(error) {
      if(disposed || version !== requestVersion) return;
      const match = (error.type || '').match(/^FLOOD_WAIT_(\d+)_OR_STARS_(\d+)$/);
      if(match) {
        update({
          flood: {
            _: 'searchPostsFlood',
            pFlags: {},
            remains: 0,
            total_daily: state.flood?.total_daily || 0,
            wait_till: tsNow(true) + Number(match[1]),
            stars_amount: Number(match[2])
          },
          loading: false
        });
        updateResetLabel();
        return;
      }
      update({error: true, loading: false, placeholder: false});
    }
  }

  async function checkFlood(query) {
    const version = requestVersion;
    update({loading: true});
    try {
      const flood = await managers.appMessagesManager.checkSearchPostsFlood(query);
      if(disposed || version !== requestVersion || query !== observable.getSnapshot().query) return;
      update({canShowButtonAfterEmpty: true, flood, loading: false});
      updateResetLabel();
      if(flood.pFlags.query_is_free) {
        await loadMore(true);
      }
    }
    catch(error) {
      if(!disposed && version === requestVersion) {
        update({error: true, loading: false, placeholder: false});
      }
    }
  }

  const applyQuery = debounce((query) => {
    if(!query || disposed) return;
    void checkFlood(query);
  }, QUERY_DEBOUNCE_MS, false, true);
  const unsubscribePremium = premium.subscribe((isPremium) => update({isPremium}));
  if(options.query) {
    void applyQuery(options.query);
  }

  return {
    attachResultHost(host) {
      if(resultHost === host) {
        syncResults();
        return;
      }
      resultHost = host;
      bindResultList(host);
      syncResults();
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      ++requestVersion;
      applyQuery.clearTimeout();
      window.clearInterval(resetInterval);
      unsubscribePremium();
      middlewareHelper.destroy();
      resultHost = undefined;
    },
    getSnapshot: observable.getSnapshot,
    loadMore,
    openPremium: options.openPremium,
    searchPaid: () => loadMore(true, true),
    searchFree: () => loadMore(true),
    setQuery(query) {
      const normalized = query.trim();
      applyQuery.clearTimeout();
      resetQueryState(normalized);
      if(normalized) void applyQuery(normalized);
    },
    subscribe: observable.subscribe
  };
}
