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
    ...emoticons.map((emoticon) => ({_: 'reactionEmoji', emoticon})),
    ...customIds.map((document_id) => ({_: 'reactionCustomEmoji', document_id}))
  ];
  return {
    _: 'chatReactionsSome',
    reactions
  };
}

function getEmoticons(reactions) {
  if(reactions?._ !== 'chatReactionsSome') {
    return new Set();
  }
  return new Set(
    (reactions.reactions || [])
      .filter((reaction) => reaction?._ === 'reactionEmoji' && reaction.emoticon)
      .map((reaction) => reaction.emoticon)
  );
}

function getCustomIds(reactions) {
  if(reactions?._ !== 'chatReactionsSome') {
    return [];
  }
  const seen = new Set();
  const ids = [];
  for(const reaction of reactions.reactions || []) {
    if(reaction?._ === 'reactionCustomEmoji' && reaction.document_id !== undefined) {
      const key = String(reaction.document_id);
      if(!seen.has(key)) {
        seen.add(key);
        ids.push(reaction.document_id);
      }
    }
  }
  return ids;
}

function cloneReactions(reactions) {
  if(reactions?._ === 'chatReactionsSome') {
    return makeSome([...getEmoticons(reactions)], getCustomIds(reactions));
  }
  if(reactions?._ === 'chatReactionsAll') {
    const allowCustom = !!reactions.pFlags?.allow_custom;
    return {
      _: 'chatReactionsAll',
      pFlags: allowCustom ? {allow_custom: true} : {}
    };
  }
  return {_: 'chatReactionsNone'};
}

function equalReactions(left, right) {
  if(left?._ !== right?._) {
    return false;
  }
  if(left._ === 'chatReactionsAll') {
    return !!left.pFlags?.allow_custom === !!right.pFlags?.allow_custom;
  }
  if(left._ !== 'chatReactionsSome') {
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
  if(!chatFull || chatFull._ === 'communityFull') {
    return {_: 'chatReactionsNone'};
  }
  return chatFull.available_reactions || {_: 'chatReactionsNone'};
}

export function getInitialReactionSettings(chatFull, isBroadcast) {
  const availableReactions = getInitialChatReactions(chatFull);
  const maxReactionsLimit = DEFAULT_MAX_REACTIONS_LIMIT;
  const hasLimit = typeof chatFull?.reactions_limit === 'number' && chatFull.reactions_limit > 0;
  return {
    availableReactions,
    allowCustom: availableReactions._ === 'chatReactionsAll' ? !!availableReactions.pFlags?.allow_custom : true,
    paidEnabled: isBroadcast ? !!chatFull?.pFlags?.paid_reactions_available : false,
    reactionsLimit: hasLimit ? clampReactionsLimit(chatFull.reactions_limit, maxReactionsLimit) : maxReactionsLimit,
    hasExplicitLimit: hasLimit,
    boostsApplied: Number(chatFull?.boosts_applied || 0),
    maxReactionsLimit
  };
}

export function getReactionMode(reactions) {
  return reactions?._ || 'chatReactionsNone';
}

export function getReactionArtworkDoc(availableReaction) {
  return availableReaction?.static_icon ||
    availableReaction?.select_animation ||
    availableReaction?.center_icon ||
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
      allowCustom: mode === 'chatReactionsAll' ? !!current.pFlags?.allow_custom : customReactionIds.length > 0,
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
    const next = current._ === 'chatReactionsSome' && !current.reactions.length ?
      {_: 'chatReactionsNone'} :
      cloneReactions(current);
    const nextPaidEnabled = isBroadcast ? (next._ === 'chatReactionsNone' ? false : paidEnabled) : false;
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
    isAllowCustom: () => current._ === 'chatReactionsAll' ? !!current.pFlags?.allow_custom : getCustomIds(current).length > 0,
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
        const allowCustom = current._ === 'chatReactionsAll' ? !!current.pFlags?.allow_custom : true;
        current = {_: 'chatReactionsAll', pFlags: allowCustom ? {allow_custom: true} : {}};
      } else if(mode === 'chatReactionsNone') {
        current = {_: 'chatReactionsNone'};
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
      if(disposed || current._ !== 'chatReactionsAll') {
        return;
      }
      current = {_: 'chatReactionsAll', pFlags: enabled ? {allow_custom: true} : {}};
      emit();
    },
    setBroadcastEnabled(enabled) {
      if(disposed || !isBroadcast) {
        return;
      }
      if(!enabled) {
        current = {_: 'chatReactionsNone'};
        paidEnabled = false;
      } else if(current._ !== 'chatReactionsSome') {
        current = makeSome((availableReactions || []).map(({reaction}) => reaction));
      }
      emit();
    },
    setPaidEnabled(enabled) {
      if(disposed || !isBroadcast) {
        return;
      }
      paidEnabled = Boolean(enabled);
      if(paidEnabled && current._ === 'chatReactionsNone') {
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
