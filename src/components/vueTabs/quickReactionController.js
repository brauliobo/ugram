import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import subscribeToRootScopeEvent from '@lib/subscribeToRootScopeEvent';
import {getActiveQuickReactions, getQuickReactionValue} from '@components/vueTabs/quickReactionModel';
import backend, {BACKEND_EVENTS} from '@backend';
import {ReactionKind} from '@backend/model';

function initialSnapshot() {
  return {
    error: undefined,
    isLoading: true,
    isSaving: false,
    reactions: [],
    selectedReaction: undefined
  };
}

export function createQuickReactionController(options) {
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set();
  let committedReaction;
  let hasLoaded = false;
  let loadGeneration = 0;
  let queuedReaction;
  let savePromise;
  let snapshot = initialSnapshot();

  function publish(patch) {
    if(lifecycle.disposed)
      return;
    snapshot = {...snapshot, ...patch};
    listeners.forEach((listener) => listener(snapshot));
  }

  async function load() {
    const generation = ++loadGeneration;
    if(!hasLoaded) {
      publish({error: undefined, isLoading: true});
    } else if(snapshot.error !== undefined) {
      publish({error: undefined});
    }
    try {
      const [quickReaction, availableReactions] = await Promise.all([
        backend.reactions.getQuickReaction(),
        backend.reactions.getAvailableReactions()
      ]);
      if(lifecycle.disposed || generation !== loadGeneration)
        return false;
      hasLoaded = true;
      committedReaction = getQuickReactionValue(quickReaction);
      publish({
        error: undefined,
        isLoading: false,
        reactions: getActiveQuickReactions(availableReactions),
        selectedReaction: committedReaction
      });
      return true;
    } catch(error) {
      if(lifecycle.disposed || generation !== loadGeneration)
        return false;
      publish({error, isLoading: false});
      options.onError?.(error);
      return false;
    }
  }

  async function saveQueuedReaction() {
    publish({isSaving: true});
    while(!lifecycle.disposed && queuedReaction !== undefined) {
      const reaction = queuedReaction;
      queuedReaction = undefined;
      try {
        await backend.reactions.setDefaultReaction(
          backend.model.input.reaction({kind: ReactionKind.EMOJI, emoticon: reaction})
        );
        if(lifecycle.disposed)
          return false;
        committedReaction = reaction;
      } catch(error) {
        if(lifecycle.disposed)
          return false;
        if(snapshot.selectedReaction === reaction && queuedReaction === undefined)
          publish({selectedReaction: committedReaction});
        options.onError?.(error);
      }
    }
    publish({isSaving: false});
    return true;
  }

  function selectReaction(reaction) {
    if(lifecycle.disposed || !snapshot.reactions.some((item) => item.reaction === reaction))
      return Promise.resolve(false);
    if(reaction === snapshot.selectedReaction && queuedReaction === undefined)
      return savePromise || Promise.resolve(true);
    queuedReaction = reaction;
    publish({selectedReaction: reaction});
    if(!savePromise) {
      savePromise = saveQueuedReaction().finally(() => {
        savePromise = undefined;
      });
    }
    return savePromise;
  }

  subscribeToRootScopeEvent(BACKEND_EVENTS.QUICK_REACTION, (reaction) => {
    const value = getQuickReactionValue(reaction);
    if(value === undefined)
      return;
    committedReaction = value;
    if(queuedReaction === undefined && value !== snapshot.selectedReaction)
      publish({selectedReaction: value});
  }, lifecycle, options.eventSource);

  return {
    dispose() {
      if(lifecycle.disposed)
        return;
      loadGeneration++;
      lifecycle.dispose();
      listeners.clear();
      queuedReaction = undefined;
    },
    getSnapshot: () => snapshot,
    load,
    selectReaction,
    subscribe(listener) {
      if(lifecycle.disposed)
        return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}
