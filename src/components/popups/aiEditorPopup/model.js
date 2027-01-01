import {flattenRichMessageSummary} from '@lib/richMessage';
import backend from '@backend';

const MAX_CACHED_COMPOSED_MESSAGES = 50;

const aiEditorComposeCache = new Map();

function serializeComposeArgs(args) {
  try {
    return JSON.stringify(args);
  } catch(_) {
    return undefined;
  }
}

function readCachedCompose(args) {
  const key = serializeComposeArgs(args);
  return key ? aiEditorComposeCache.get(key) : undefined;
}

function writeCachedCompose(args, result) {
  const key = serializeComposeArgs(args);
  if(!key) return;
  aiEditorComposeCache.delete(key);
  aiEditorComposeCache.set(key, result);
  if(aiEditorComposeCache.size > MAX_CACHED_COMPOSED_MESSAGES) {
    aiEditorComposeCache.delete(aiEditorComposeCache.keys().next().value);
  }
}

function clearToneComposeCache(toneId) {
  const value = toneId.toString();
  for(const key of aiEditorComposeCache.keys()) {
    try {
      if(JSON.parse(key).toneNameOrId?.toString() === value) aiEditorComposeCache.delete(key);
    } catch(_) {
      // Non-serializable requests are never inserted by this module.
    }
  }
}

function createObservable(initialSnapshot) {
  let snapshot = initialSnapshot;
  const listeners = new Set();
  return {
    getSnapshot: () => snapshot,
    set(patch) {
      snapshot = {...snapshot, ...patch};
      for(const listener of listeners) listener(snapshot);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose: () => listeners.clear()
  };
}

export function getAiToneLimits(limits) {
  return {
    examples: limits.aiToneExamples,
    instructions: limits.aiTonePromptLength,
    saved: limits.aiTonesSaved,
    title: limits.aiToneTitleLength
  };
}

export function getToneIdentity(tone) {
  if(!tone) return undefined;
  return backend.model.message.isComposeTone(tone) ? tone.id.toString() : tone.tone;
}

export function isCreatedTone(tone) {
  return backend.model.message.isComposeTone(tone);
}

export function createAiEditorModel(options, dependencies) {
  const observable = createObservable({
    activeTab: 'style',
    composeArgs: undefined,
    composeError: undefined,
    composeStatus: 'idle',
    emojify: false,
    language: dependencies.language,
    result: undefined,
    selectedTone: undefined,
    tones: options.initialTones || [],
    tonesError: undefined,
    tonesStatus: options.initialTones ? 'ready' : 'loading'
  });
  let composeGeneration = 0;
  let disposed = false;

  const refreshCompose = async(force = false) => {
    const snapshot = observable.getSnapshot();
    let args;
    if(snapshot.activeTab === 'fix') args = {text: options.text, proofRead: true};
    else if(snapshot.activeTab === 'translate') {
      args = {text: options.text, translateTo: snapshot.language, emojify: snapshot.emojify};
    } else if(snapshot.selectedTone || snapshot.emojify) {
      args = {
        text: options.text,
        toneNameOrId: getToneIdentity(snapshot.selectedTone),
        emojify: snapshot.emojify
      };
    }
    const generation = ++composeGeneration;
    if(!args) {
      observable.set({composeArgs: undefined, composeError: undefined, composeStatus: 'idle', result: undefined});
      return;
    }
    if(options.richDocument) args.richDocument = options.richDocument;
    const cached = !force && readCachedCompose(args);
    if(cached) {
      observable.set({composeArgs: args, composeError: undefined, composeStatus: 'ready', result: cached});
      return;
    }
    observable.set({composeArgs: args, composeError: undefined, composeStatus: 'loading', result: undefined});
    try {
      const response = await dependencies.compose(args);
      if(disposed || generation !== composeGeneration) return;
      if(response.ok === false) {
        observable.set({
          composeError: response.isPremiumFlood ? 'premium-flood' : 'generic',
          composeStatus: 'error',
          result: undefined
        });
        return;
      }
      const result = response.data.richDocument ?
        {...response.data, resultText: flattenRichMessageSummary(response.data.richDocument, 0)} : response.data;
      writeCachedCompose(args, result);
      observable.set({composeError: undefined, composeStatus: 'ready', result});
    } catch(_) {
      if(!disposed && generation === composeGeneration) {
        observable.set({composeError: 'generic', composeStatus: 'error', result: undefined});
      }
    }
  };

  const loadTones = async(force = false) => {
    if(options.initialTones && !force) return;
    observable.set({tonesError: undefined, tonesStatus: 'loading'});
    try {
      const tones = await dependencies.getTones(force);
      if(!disposed) observable.set({tones, tonesStatus: 'ready'});
    } catch(error) {
      if(!disposed) observable.set({tonesError: error, tonesStatus: 'error'});
    }
  };

  const setTones = (tones) => observable.set({tones});
  const updateCompose = (patch) => {
    observable.set(patch);
    return refreshCompose();
  };

  void loadTones();
  return {
    getSnapshot: observable.getSnapshot,
    subscribe: observable.subscribe,
    retryCompose: () => refreshCompose(true),
    retryTones: () => loadTones(true),
    selectTab(activeTab) {
      const snapshot = observable.getSnapshot();
      return updateCompose({
        activeTab,
        emojify: activeTab === snapshot.activeTab ? snapshot.emojify : false,
        selectedTone: activeTab === snapshot.activeTab ? snapshot.selectedTone : undefined
      });
    },
    selectTone(tone) {
      const selectedTone = observable.getSnapshot().selectedTone === tone ? undefined : tone;
      return updateCompose({selectedTone});
    },
    setLanguage(language) {
      dependencies.setLanguage?.(language);
      return updateCompose({language});
    },
    toggleEmojify() {
      return updateCompose({emojify: !observable.getSnapshot().emojify});
    },
    addTone(tone) {
      setTones([tone, ...observable.getSnapshot().tones]);
    },
    replaceTone(tone) {
      const id = getToneIdentity(tone);
      clearToneComposeCache(id);
      setTones([tone, ...observable.getSnapshot().tones.filter((item) => getToneIdentity(item) !== id)]);
      if(getToneIdentity(observable.getSnapshot().selectedTone) === id) {
        void updateCompose({selectedTone: tone});
      }
    },
    removeTone(tone) {
      const id = getToneIdentity(tone);
      setTones(observable.getSnapshot().tones.filter((item) => getToneIdentity(item) !== id));
      if(getToneIdentity(observable.getSnapshot().selectedTone) === id) {
        void updateCompose({selectedTone: undefined});
      }
    },
    dispose() {
      disposed = true;
      composeGeneration++;
      observable.dispose();
    }
  };
}

export function createToneFormModel(options) {
  const initial = options.initialValues || {};
  const observable = createObservable({
    displayAuthor: initial.displayAuthor || false,
    emojiId: initial.emojiId,
    error: false,
    instructions: initial.prompt || '',
    loading: false,
    styleName: initial.title || ''
  });
  const limits = options.limits;
  const canSubmit = () => {
    const snapshot = observable.getSnapshot();
    if(!snapshot.styleName.length || snapshot.styleName.length > limits.title) return false;
    if(!snapshot.instructions.length || snapshot.instructions.length > limits.instructions) return false;
    if(!snapshot.emojiId || snapshot.loading) return false;
    return !options.initialValues ||
      snapshot.styleName !== initial.title ||
      snapshot.instructions !== initial.prompt ||
      snapshot.emojiId !== initial.emojiId ||
      snapshot.displayAuthor !== !!initial.displayAuthor;
  };
  return {
    getSnapshot: observable.getSnapshot,
    subscribe: observable.subscribe,
    canSubmit,
    update: observable.set,
    async submit() {
      if(!canSubmit()) return false;
      const snapshot = observable.getSnapshot();
      observable.set({error: false, loading: true});
      try {
        await options.onSubmit({
          displayAuthor: snapshot.displayAuthor,
          emojiId: snapshot.emojiId,
          prompt: snapshot.instructions,
          title: snapshot.styleName
        });
        observable.set({loading: false});
        return true;
      } catch(_) {
        observable.set({error: true, loading: false});
        return false;
      }
    },
    dispose: observable.dispose
  };
}

export function createViewToneModel(options) {
  const {tone} = options;
  const initialExample = backend.model.message.composeToneDetails(tone)?.exampleEnglish;
  const observable = createObservable({
    error: false,
    example: initialExample,
    exampleNumber: initialExample ? 1 : 0,
    exampleStatus: initialExample ? 'ready' : 'loading',
    loading: false
  });
  let exampleGeneration = 0;
  let disposed = false;
  const isCreator = () => backend.model.message.isComposeToneCreator(tone);
  const canSave = () => options.isSaved || isCreator() || options.savedTones < options.limits.saved;

  const loadExample = async(number) => {
    const generation = ++exampleGeneration;
    observable.set({exampleStatus: 'loading'});
    try {
      const example = await options.fetchExample(tone, number);
      if(!disposed && generation === exampleGeneration) {
        observable.set({example, exampleStatus: 'ready'});
      }
    } catch(_) {
      if(!disposed && generation === exampleGeneration) observable.set({exampleStatus: 'error'});
    }
  };
  if(!initialExample) void loadExample(0);
  return {
    getSnapshot: observable.getSnapshot,
    subscribe: observable.subscribe,
    isCreator,
    canSave,
    async anotherExample() {
      const number = observable.getSnapshot().exampleNumber;
      if(number >= options.limits.examples) return;
      observable.set({exampleNumber: number + 1});
      await loadExample(number + 1);
    },
    retryExample() {
      return loadExample(observable.getSnapshot().exampleNumber);
    },
    async submit() {
      if(!canSave() || observable.getSnapshot().loading) return false;
      observable.set({error: false, loading: true});
      try {
        if(isCreator()) await options.deleteTone(tone);
        else await options.saveTone(tone, options.isSaved);
        observable.set({loading: false});
        return true;
      } catch(_) {
        observable.set({error: true, loading: false});
        return false;
      }
    },
    dispose() {
      disposed = true;
      exampleGeneration++;
      observable.dispose();
    }
  };
}
