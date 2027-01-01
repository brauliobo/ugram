import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {getMiddleware} from '@helpers/middleware';
import debounce from '@helpers/schedulers/debounce';
import tsNow from '@helpers/tsNow';
import {wrapLeftDuration} from '@components/wrappers/wrapDuration';
import usePremium from '@stores/premium';
import backend from '@backend';
import {SearchFilterKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';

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
  const premium = options.premium || usePremium();
  const renderResults = options.renderResults;
  const bindResultList = options.bindResultList;
  let resultsMiddlewareHelper = getMiddleware();
  const observable = createObservableSnapshot(createInitialState(options.query || '', premium()));
  let requestVersion = 0;
  let lastMessage;
  let nextRate = 0;
  let resultHost;
  let syncedResults;
  let resetInterval;
  let disposed = false;

  const update = (next) => observable.setSnapshot({...observable.getSnapshot(), ...next});
  const stopResetInterval = () => {
    if(resetInterval !== undefined) {
      window.clearInterval(resetInterval);
      resetInterval = undefined;
    }
  };
  const updateResetLabel = () => {
    const flood = observable.getSnapshot().flood;
    const seconds = flood?.waitTill ? flood.waitTill - tsNow(true) : 0;
    if(seconds <= 0) {
      stopResetInterval();
    }
    const duration = seconds > 0 ? wrapLeftDuration(seconds) : '';
    const label = typeof duration === 'string' ? duration : duration.textContent || '';
    if(label !== observable.getSnapshot().remainingUntilReset) {
      update({remainingUntilReset: label});
    }
  };
  const syncResetInterval = () => {
    const flood = observable.getSnapshot().flood;
    if(flood?.waitTill && flood.waitTill > tsNow(true)) {
      if(resetInterval === undefined) {
        resetInterval = window.setInterval(updateResetLabel, 1000);
      }
    } else {
      stopResetInterval();
    }
  };
  const syncResults = (appendedDoms) => {
    if(!resultHost) return;
    const currentResults = observable.getSnapshot().results;
    if(appendedDoms && syncedResults && currentResults.length === syncedResults.length + appendedDoms.length) {
      if(appendedDoms.length) {
        resultHost.append(...appendedDoms);
      }
      syncedResults = currentResults;
      return;
    }
    if(syncedResults === currentResults) return;
    resultHost.replaceChildren(...currentResults);
    syncedResults = currentResults;
  };

  function resetQueryState(query) {
    ++requestVersion;
    stopResetInterval();
    resultsMiddlewareHelper.clean();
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

    const version = requestVersion;
    const query = state.query;
    const offsetId = refetch ? 0 : (backend.model.message.id(lastMessage) || 0);
    const offsetPeerId = refetch ? NULL_PEER_ID : (lastMessage?.peerId || NULL_PEER_ID);
    const requestNextRate = refetch ? 0 : nextRate;
    const previousOffset = !refetch && lastMessage ? `${lastMessage.peerId}:${backend.model.message.id(lastMessage)}:${nextRate}` : '';
    update({error: false, hasMore: refetch ? true : state.hasMore, loading: true});
    try {
      const response = await backend.messages.getHistory({
        peerId: NULL_PEER_ID,
        filter: backend.model.input.searchFilter(SearchFilterKind.EMPTY),
        beforeId: offsetId,
        offsetPeerId,
        nextRate: requestNextRate,
        limit: PAGE_SIZE,
        isPublicPosts: true,
        query,
        allowStars: allowPaid ? state.flood?.starsAmount || 0 : 0
      });
      if(disposed || version !== requestVersion || query !== observable.getSnapshot().query) return;

      const floodDetails = backend.model.message.searchPostsFloodDetails(response.flood);
      if(allowPaid && floodDetails && backend.model.message.isSearchQueryPaid(response.flood)) {
        options.notifyStarsSpent?.(paymentsWrapCurrencyAmount(
            floodDetails.starsAmount,
            backend.constants.virtualCurrency,
            false,
            false,
            true
        ));
      }

      const messages = response.messages || [];
      const nextMessage = messages.at(-1);
      const responseRate = response.nextRate || 0;
      const nextOffset = nextMessage ? `${nextMessage.peerId}:${backend.model.message.id(nextMessage)}:${responseRate}` : '';
      const hasProgress = !!messages.length && nextOffset !== previousOffset;
      const nextMiddlewareHelper = refetch ? getMiddleware() : undefined;
      const doms = hasProgress ? await renderResults({
        messages,
        query,
        middleware: (nextMiddlewareHelper || resultsMiddlewareHelper).get()
      }) : [];
      if(disposed || version !== requestVersion) {
        nextMiddlewareHelper?.destroy();
        return;
      }

      if(refetch) {
        resultsMiddlewareHelper.destroy();
        resultsMiddlewareHelper = nextMiddlewareHelper;
        lastMessage = hasProgress ? nextMessage : undefined;
        nextRate = hasProgress ? responseRate : 0;
        update({
          error: false,
          flood: floodDetails || observable.getSnapshot().flood,
          hasMore: hasProgress && messages.length >= PAGE_SIZE,
          loading: false,
          placeholder: false,
          results: doms
        });
        syncResults();
      } else {
        lastMessage = hasProgress ? nextMessage : lastMessage;
        nextRate = hasProgress ? responseRate : nextRate;
        update({
          error: false,
          flood: floodDetails || observable.getSnapshot().flood,
          hasMore: hasProgress && messages.length >= PAGE_SIZE,
          loading: false,
          placeholder: false,
          results: [...observable.getSnapshot().results, ...doms]
        });
        syncResults(doms);
      }
      updateResetLabel();
      syncResetInterval();
    }
    catch(error) {
      if(disposed || version !== requestVersion) return;
      const match = (error.type || '').match(/^FLOOD_WAIT_(\d+)_OR_STARS_(\d+)$/);
      if(match) {
        if(refetch) {
          resultsMiddlewareHelper.clean();
          lastMessage = undefined;
          nextRate = 0;
        }
        update({
          flood: {
            remains: 0,
            totalDaily: state.flood?.totalDaily || 0,
            waitTill: tsNow(true) + Number(match[1]),
            starsAmount: Number(match[2])
          },
          loading: false,
          ...(refetch ? {placeholder: true, results: []} : {})
        });
        if(refetch) syncResults();
        updateResetLabel();
        syncResetInterval();
        return;
      }
      if(refetch) {
        resultsMiddlewareHelper.clean();
        lastMessage = undefined;
        nextRate = 0;
      }
      update({
        error: true,
        loading: false,
        placeholder: false,
        ...(refetch ? {results: []} : {})
      });
      if(refetch) syncResults();
    }
  }

  async function checkFlood(query) {
    const version = requestVersion;
    update({loading: true});
    try {
      const rawFlood = await backend.messages.checkGlobalPostSearchQuota(query);
      if(disposed || version !== requestVersion || query !== observable.getSnapshot().query) return;
      const flood = backend.model.message.searchPostsFloodDetails(rawFlood);
      if(!backend.model.message.isSearchQueryPaid(rawFlood)) {
        update({canShowButtonAfterEmpty: true, flood});
        updateResetLabel();
        syncResetInterval();
        await loadMore(true);
        return;
      }
      resultsMiddlewareHelper.clean();
      lastMessage = undefined;
      nextRate = 0;
      update({canShowButtonAfterEmpty: true, flood, loading: false, placeholder: true, results: []});
      syncResults();
      updateResetLabel();
      syncResetInterval();
    }
    catch(error) {
      if(!disposed && version === requestVersion) {
        resultsMiddlewareHelper.clean();
        lastMessage = undefined;
        nextRate = 0;
        update({error: true, loading: false, placeholder: false, results: []});
        syncResults();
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
        if(syncedResults !== observable.getSnapshot().results) {
          syncResults();
        }
        return;
      }
      resultHost = host;
      syncedResults = undefined;
      bindResultList(host);
      syncResults();
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      ++requestVersion;
      applyQuery.clearTimeout();
      stopResetInterval();
      unsubscribePremium();
      resultsMiddlewareHelper.destroy();
      resultHost = undefined;
      syncedResults = undefined;
    },
    getSnapshot: observable.getSnapshot,
    loadMore,
    openPremium: options.openPremium,
    searchPaid: () => loadMore(true, true),
    searchFree: () => loadMore(true),
    setQuery(query) {
      const normalized = query.trim();
      applyQuery.clearTimeout();
      if(!normalized) {
        resetQueryState('');
        return;
      }
      ++requestVersion;
      update({
        canShowButtonAfterEmpty: false,
        error: false,
        hasMore: true,
        query: normalized
      });
      void applyQuery(normalized);
    },
    subscribe: observable.subscribe
  };
}
