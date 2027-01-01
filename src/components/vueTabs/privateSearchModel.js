import {formatSystemDateTime} from '@helpers/date';
import backend from '@backend';
import {MediaKind, SearchFilterKind} from '@backend/model';

export const PRIVATE_SEARCH_DEBOUNCE_MS = 220;
export const PRIVATE_SEARCH_PAGE_SIZE = 20;

export function getPrivateSearchQuery(payload) {
  return payload.query || '';
}

export function getPrivateSearchThreadId(payload) {
  return payload.threadId || 0;
}

export function getPrivateSearchResultId(row) {
  return `private-search-result-${row.id.replace(/[^a-z0-9_-]/gi, '-')}`;
}

export function getPrivateSearchMessagePreview(message) {
  if(backend.model.message.isRegular(message) && backend.model.message.text(message)?.trim())
    return backend.model.message.text(message).trim();
  const mediaKind = message?.media ? backend.model.media.kind(message.media) : undefined;
  if(mediaKind === MediaKind.PHOTO)
    return 'Photo';
  if(mediaKind === MediaKind.DOCUMENT) {
    const filename = backend.model.media.fileName(message.media.document);
    return filename || 'File';
  }
  if(mediaKind === MediaKind.POLL)
    return message.media.poll?.question?.text || 'Poll';
  if(mediaKind === MediaKind.CONTACT)
    return 'Contact';
  if(mediaKind === MediaKind.GEO || mediaKind === MediaKind.GEO_LIVE || mediaKind === MediaKind.VENUE)
    return 'Location';
  if(backend.model.message.isService(message))
    return backend.model.message.serviceActionLabel(message);
  return 'Message';
}

export function formatPrivateSearchTimestamp(timestamp, now = new Date(), locale) {
  const date = new Date(timestamp * 1000);
  const sameDay = date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const options = sameDay ?
    {hour: '2-digit', minute: '2-digit'} :
    date.getFullYear() === now.getFullYear() ?
      {month: 'short', day: 'numeric'} :
      {year: 'numeric', month: 'short', day: 'numeric'};
  return formatSystemDateTime(date, options, {locale});
}

function createResultRow(message, options) {
  const sender = backend.model.message.senderPeerIdOrName(message);
  const savedThreadId = backend.model.message.savedPeerId(message);
  return {
    id: `${message.peerId || options.peerId}:${backend.model.message.id(message)}`,
    date: backend.model.message.date(message) || 0,
    fromName: sender.fromName,
    message,
    mid: backend.model.message.id(message),
    openPeerId: message.peerId || options.peerId,
    preview: getPrivateSearchMessagePreview(message),
    senderPeerId: sender.peerId || message.peerId || options.peerId,
    threadId: options.fromSavedDialog ? savedThreadId || options.threadId : options.threadId
  };
}

async function getResultMessages(result, options) {
  if(result.messages)
    return result.messages.filter(Boolean);
  if(!result.history?.length || !options.resolveMessage)
    return [];
  const messages = await Promise.all(result.history.map((mid) => options.resolveMessage(options.peerId, mid)));
  return messages.filter(Boolean);
}

export function createPrivateSearchController(options) {
  let disposed = false;
  let requestVersion = 0;
  let debounceTimer;
  let snapshot = {
    count: 0,
    done: false,
    error: undefined,
    loading: false,
    loadingMore: false,
    query: getPrivateSearchQuery(options),
    results: [],
    settledQuery: ''
  };
  const listeners = new Set();

  function publish(patch) {
    if(disposed)
      return;
    snapshot = {...snapshot, ...patch};
    listeners.forEach((listener) => listener(snapshot));
  }

  function clearPending() {
    clearTimeout(debounceTimer);
    debounceTimer = undefined;
    requestVersion++;
  }

  async function search(append = false) {
    const query = snapshot.query.trim();
    if(disposed || !query || snapshot.loading || snapshot.loadingMore || (append && snapshot.done))
      return;
    const version = ++requestVersion;
    publish({
      error: undefined,
      loading: !append,
      loadingMore: append
    });
    try {
      const result = await backend.messages.getHistory({
        peerId: options.peerId,
        query,
        filter: backend.model.input.searchFilter(SearchFilterKind.EMPTY),
        beforeId: append ? snapshot.results.at(-1)?.mid || 0 : 0,
        limit: options.pageSize || PRIVATE_SEARCH_PAGE_SIZE,
        threadId: options.threadId || 0
      });
      if(disposed || version !== requestVersion || query !== snapshot.query.trim())
        return;
      const messages = await getResultMessages(result, options);
      if(disposed || version !== requestVersion)
        return;
      const incoming = messages.map((message) => createResultRow(message, options));
      const seen = new Set(append ? snapshot.results.map((row) => row.id) : []);
      const unique = incoming.filter((row) => !seen.has(row.id) && seen.add(row.id));
      const results = append ? snapshot.results.concat(unique) : unique;
      const count = result.count ?? results.length;
      publish({
        count,
        done: results.length >= count || messages.length < (options.pageSize || PRIVATE_SEARCH_PAGE_SIZE),
        error: undefined,
        loading: false,
        loadingMore: false,
        results,
        settledQuery: query
      });
    } catch(error) {
      if(disposed || version !== requestVersion)
        return;
      publish({error, loading: false, loadingMore: false});
      options.onError?.(error);
    }
  }

  function setQuery(value, settings = {}) {
    if(disposed)
      return;
    clearPending();
    const query = value;
    const trimmed = query.trim();
    if(!trimmed) {
      publish({
        count: 0,
        done: false,
        error: undefined,
        loading: false,
        loadingMore: false,
        query,
        results: [],
        settledQuery: ''
      });
      return;
    }
    publish({done: false, error: undefined, loading: false, loadingMore: false, query});
    if(settings.immediate) {
      void search();
      return;
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = undefined;
      void search();
    }, options.debounceMs ?? PRIVATE_SEARCH_DEBOUNCE_MS);
  }

  return {
    dispose() {
      disposed = true;
      clearPending();
      listeners.clear();
    },
    getSnapshot: () => snapshot,
    loadMore: () => search(true),
    retry: () => search(!!snapshot.results.length && snapshot.settledQuery === snapshot.query.trim()),
    setQuery,
    start() {
      if(snapshot.query.trim())
        setQuery(snapshot.query, {immediate: true});
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    }
  };
}
