import backend from '@backend';
import {ChatReactionsKind, PeerFullKind, ReactionKind} from '@backend/model';

export const DEFAULT_MAX_REACTIONS_LIMIT = 11;

export const CHAT_REACTION_MODE_OPTIONS = [
  {value: 'chatReactionsAll', key: 'AllReactions'},
  {value: 'chatReactionsSome', key: 'SomeReactions'},
  {value: 'chatReactionsNone', key: 'NoReactions'}
];

export function clampReactionsLimit(value, max = DEFAULT_MAX_REACTIONS_LIMIT) {
  const upper = Math.max(1, Number.isFinite(Number(max)) ? Math.floor(Number(max)) : DEFAULT_MAX_REACTIONS_LIMIT);
  const parsed = Number(value);
  if(!Number.isFinite(parsed) || parsed < 1) {
    return upper;
  }
  return Math.max(1, Math.min(upper, Math.round(parsed)));
}

function makeSome(emoticons, customIds = []) {
  const reactions = [
    ...emoticons.map((emoticon) => backend.model.input.reaction({kind: ReactionKind.EMOJI, emoticon})),
    ...customIds.map((documentId) => backend.model.input.reaction({kind: ReactionKind.CUSTOM_EMOJI, documentId}))
  ];
  return backend.model.reaction.createChatReactions({
    kind: ChatReactionsKind.SOME,
    reactions
  });
}

function getEmoticons(reactions) {
  if(backend.model.reaction.chatReactionsKind(reactions) !== ChatReactionsKind.SOME) {
    return new Set();
  }
  return new Set(
    (reactions.reactions || [])
      .filter((reaction) => backend.model.reaction.isEmoji(reaction) && reaction.emoticon)
      .map((reaction) => reaction.emoticon)
  );
}

function getCustomIds(reactions) {
  if(backend.model.reaction.chatReactionsKind(reactions) !== ChatReactionsKind.SOME) {
    return [];
  }
  const seen = new Set();
  const ids = [];
  for(const reaction of reactions.reactions || []) {
    const docId = backend.model.media.customEmojiId(reaction);
    if(backend.model.reaction.isCustomEmoji(reaction) && docId !== undefined) {
      const key = String(docId);
      if(!seen.has(key)) {
        seen.add(key);
        ids.push(docId);
      }
    }
  }
  return ids;
}

function cloneReactions(reactions) {
  const kind = backend.model.reaction.chatReactionsKind(reactions);
  if(kind === ChatReactionsKind.SOME) {
    return makeSome([...getEmoticons(reactions)], getCustomIds(reactions));
  }
  if(kind === ChatReactionsKind.ALL) {
    return backend.model.reaction.createChatReactions({
      kind: ChatReactionsKind.ALL,
      allowCustom: backend.model.reaction.isAllowCustom(reactions)
    });
  }
  return backend.model.reaction.createChatReactions({kind: ChatReactionsKind.NONE});
}

function equalReactions(left, right) {
  const leftKind = backend.model.reaction.chatReactionsKind(left);
  const rightKind = backend.model.reaction.chatReactionsKind(right);
  if(leftKind !== rightKind) {
    return false;
  }
  if(leftKind === ChatReactionsKind.ALL) {
    return backend.model.reaction.isAllowCustom(left) === backend.model.reaction.isAllowCustom(right);
  }
  if(leftKind !== ChatReactionsKind.SOME) {
    return true;
  }
  const leftEmoticons = getEmoticons(left);
  const rightEmoticons = getEmoticons(right);
  if(leftEmoticons.size !== rightEmoticons.size || ![...leftEmoticons].every((e) => rightEmoticons.has(e))) {
    return false;
  }
  const leftCustom = new Set(getCustomIds(left).map(String));
  const rightCustom = new Set(getCustomIds(right).map(String));
  return leftCustom.size === rightCustom.size && [...leftCustom].every((id) => rightCustom.has(id));
}

export function getInitialChatReactions(chatFull) {
  if(!chatFull || backend.model.peer.fullKind(chatFull) === PeerFullKind.COMMUNITY) {
    return backend.model.reaction.createChatReactions({kind: ChatReactionsKind.NONE});
  }
  return backend.model.peer.chatReactions(chatFull) || backend.model.reaction.createChatReactions({kind: ChatReactionsKind.NONE});
}

export function getInitialReactionSettings(chatFull, isBroadcast) {
  const availableReactions = getInitialChatReactions(chatFull);
  const maxReactionsLimit = DEFAULT_MAX_REACTIONS_LIMIT;
  const reactionsLimit = backend.model.peer.reactionsLimit(chatFull);
  const hasLimit = typeof reactionsLimit === 'number' && reactionsLimit > 0;
  return {
    availableReactions,
    allowCustom: backend.model.reaction.chatReactionsKind(availableReactions) === ChatReactionsKind.ALL ? backend.model.reaction.isAllowCustom(availableReactions) : true,
    paidEnabled: isBroadcast ? backend.model.peer.isPaidReactionsAvailable(chatFull) : false,
    reactionsLimit: hasLimit ? clampReactionsLimit(reactionsLimit, maxReactionsLimit) : maxReactionsLimit,
    hasExplicitLimit: hasLimit,
    boostsApplied: Number(backend.model.peer.appliedBoosts(chatFull) || 0),
    maxReactionsLimit
  };
}

export function getReactionMode(reactions) {
  const kind = backend.model.reaction.chatReactionsKind(reactions);
  if(kind === ChatReactionsKind.ALL) return 'chatReactionsAll';
  if(kind === ChatReactionsKind.SOME) return 'chatReactionsSome';
  return 'chatReactionsNone';
}

export function getReactionArtworkDoc(availableReaction) {
  const assets = backend.model.reaction.assets(availableReaction);
  return assets?.staticIcon ||
    assets?.selectAnimation ||
    assets?.centerIcon ||
    undefined;
}

export function getReactionsToggleCaptionKey(mode, isBroadcast) {
  if(isBroadcast) {
    return 'EnableReactionsChannelInfo';
  }
  if(mode === 'chatReactionsAll') {
    return 'EnableAllReactionsInfo';
  }
  if(mode === 'chatReactionsNone') {
    return 'DisableReactionsInfo';
  }
  return 'EnableSomeReactionsInfo';
}

export function createChatReactionsController(initial, availableReactions, isBroadcast, saveReactions, options = {}) {
  const maxReactionsLimit = Math.max(1, options.maxReactionsLimit ?? DEFAULT_MAX_REACTIONS_LIMIT);
  const autoSaveMs = options.autoSaveMs ?? 400;
  const supportsExtendedOptions = !!(options.supportsExtendedOptions ??
    (options.initialPaidEnabled !== undefined || options.initialReactionsLimit !== undefined));
  let original = cloneReactions(initial);
  let current = cloneReactions(initial);
  let originalPaidEnabled = isBroadcast ? !!options.initialPaidEnabled : false;
  let paidEnabled = originalPaidEnabled;
  let originalReactionsLimit = options.initialReactionsLimit !== undefined ?
    clampReactionsLimit(options.initialReactionsLimit, maxReactionsLimit) :
    maxReactionsLimit;
  let reactionsLimit = originalReactionsLimit;
  let limitTouched = !!options.hasExplicitLimit;
  const boostsApplied = Number(options.boostsApplied || 0);
  let isSaving = false;
  let disposed = false;
  let saveTimer;
  const listeners = new Set();

  function hasChanges() {
    if(!equalReactions(original, current)) {
      return true;
    }
    if(isBroadcast && paidEnabled !== originalPaidEnabled) {
      return true;
    }
    if(reactionsLimit !== originalReactionsLimit) {
      return true;
    }
    return false;
  }

  function computeSnapshot() {
    const mode = getReactionMode(current);
    const customReactionIds = getCustomIds(current);
    return {
      state: current,
      mode,
      selectedEmoticons: getEmoticons(current),
      customReactionIds,
      allowCustom: mode === 'chatReactionsAll' ? backend.model.reaction.isAllowCustom(current) : customReactionIds.length > 0,
      paidEnabled,
      reactionsLimit,
      maxReactionsLimit,
      boostsApplied,
      hasChanges: hasChanges(),
      isSaving,
      toggleCaptionKey: getReactionsToggleCaptionKey(mode, isBroadcast)
    };
  }

  let snapshot = computeSnapshot();

  const emit = () => {
    if(disposed) {
      return;
    }
    snapshot = computeSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  function clearScheduledSave() {
    if(saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = undefined;
    }
  }

  function scheduleSave() {
    if(disposed || !autoSaveMs) {
      return;
    }
    clearScheduledSave();
    saveTimer = setTimeout(() => {
      saveTimer = undefined;
      void save();
    }, autoSaveMs);
  }

  async function save() {
    clearScheduledSave();
    if(disposed || !hasChanges() || isSaving) {
      return false;
    }
    isSaving = true;
    emit();
    const next = backend.model.reaction.chatReactionsKind(current) === ChatReactionsKind.SOME && !current.reactions.length ?
      backend.model.reaction.createChatReactions({kind: ChatReactionsKind.NONE}) :
      cloneReactions(current);
    const nextPaidEnabled = isBroadcast ? (backend.model.reaction.chatReactionsKind(next) === ChatReactionsKind.NONE ? false : paidEnabled) : false;
    const nextLimit = reactionsLimit;
    const shouldPassExtended = supportsExtendedOptions ||
      limitTouched ||
      (isBroadcast && nextPaidEnabled !== originalPaidEnabled) ||
      nextLimit !== originalReactionsLimit;
    const extraOptions = shouldPassExtended ? {
      ...(isBroadcast ? {paidEnabled: nextPaidEnabled} : {}),
      ...(limitTouched || nextLimit !== originalReactionsLimit ? {reactionsLimit: nextLimit} : {})
    } : undefined;
    try {
      if(extraOptions && Object.keys(extraOptions).length) {
        await saveReactions(next, extraOptions);
      } else {
        await saveReactions(next);
      }
      original = cloneReactions(next);
      current = cloneReactions(next);
      originalPaidEnabled = nextPaidEnabled;
      paidEnabled = nextPaidEnabled;
      originalReactionsLimit = nextLimit;
      reactionsLimit = nextLimit;
      options.onSaved?.(snapshot);
      return true;
    } catch(error) {
      if(options.onError) {
        options.onError(error);
        return false;
      }
      throw error;
    } finally {
      isSaving = false;
      emit();
    }
  }

  return {
    getState: () => current,
    getSelectedEmoticons: () => getEmoticons(current),
    getCustomReactionIds: () => getCustomIds(current),
    isAllowCustom: () => backend.model.reaction.chatReactionsKind(current) === ChatReactionsKind.ALL ? backend.model.reaction.isAllowCustom(current) : getCustomIds(current).length > 0,
    isPaidEnabled: () => paidEnabled,
    getReactionsLimit: () => reactionsLimit,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    setMode(mode) {
      if(disposed || isBroadcast) {
        return;
      }
      if(mode === 'chatReactionsAll') {
        const allowCustom = backend.model.reaction.chatReactionsKind(current) === ChatReactionsKind.ALL ? backend.model.reaction.isAllowCustom(current) : true;
        current = backend.model.reaction.createChatReactions({kind: ChatReactionsKind.ALL, allowCustom});
      } else if(mode === 'chatReactionsNone') {
        current = backend.model.reaction.createChatReactions({kind: ChatReactionsKind.NONE});
      } else {
        const selected = getEmoticons(current);
        const customIds = getCustomIds(current);
        if(!selected.size && !customIds.length) {
          selected.add('👍');
        }
        current = makeSome([...selected], customIds);
      }
      emit();
    },
    setAllowCustom(enabled) {
      if(disposed || backend.model.reaction.chatReactionsKind(current) !== ChatReactionsKind.ALL) {
        return;
      }
      current = backend.model.reaction.createChatReactions({kind: ChatReactionsKind.ALL, allowCustom: !!enabled});
      emit();
    },
    setBroadcastEnabled(enabled) {
      if(disposed || !isBroadcast) {
        return;
      }
      if(!enabled) {
        current = backend.model.reaction.createChatReactions({kind: ChatReactionsKind.NONE});
        paidEnabled = false;
      } else if(backend.model.reaction.chatReactionsKind(current) !== ChatReactionsKind.SOME) {
        current = makeSome((availableReactions || []).map(({reaction}) => reaction));
      }
      emit();
    },
    setPaidEnabled(enabled) {
      if(disposed || !isBroadcast) {
        return;
      }
      paidEnabled = Boolean(enabled);
      if(paidEnabled && backend.model.reaction.chatReactionsKind(current) === ChatReactionsKind.NONE) {
        current = makeSome((availableReactions || []).map(({reaction}) => reaction));
      }
      emit();
    },
    setReactionsLimit(limit) {
      if(disposed) {
        return;
      }
      limitTouched = true;
      reactionsLimit = clampReactionsLimit(limit, maxReactionsLimit);
      emit();
    },
    toggleEmoticon(emoticon, enabled) {
      if(disposed) {
        return;
      }
      const selected = getEmoticons(current);
      const customIds = getCustomIds(current);
      if(enabled) {
        selected.add(emoticon);
      } else {
        selected.delete(emoticon);
      }
      current = makeSome([...selected], customIds);
      emit();
    },
    hasChanges,
    scheduleSave,
    save,
    dispose() {
      disposed = true;
      clearScheduledSave();
      listeners.clear();
    }
  };
}
