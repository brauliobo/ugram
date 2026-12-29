import {GENERAL_TOPIC_ID, TOPIC_COLORS} from '@appManagers/constants';
import {STICKERS_LOCAL_IDS} from '@appManagers/utils/stickers/constants';
import getAbbreviation from '@lib/richTextProcessor/getAbbreviation';

export function formatTopicColorHex(color) {
  const numeric = Number.isFinite(Number(color)) ? Number(color) : TOPIC_COLORS[0];
  return '#' + (numeric >>> 0).toString(16).padStart(6, '0');
}

export const TOPIC_COLOR_OPTIONS = TOPIC_COLORS.map((value) => ({
  value,
  hex: formatTopicColorHex(value)
}));

export function normalizeTopicIconEmojiId(iconEmojiId) {
  if(iconEmojiId === undefined || iconEmojiId === null || iconEmojiId === '' || iconEmojiId === 0 || iconEmojiId === '0') {
    return undefined;
  }
  return iconEmojiId;
}

export function getTopicAbbreviation(title) {
  return getAbbreviation(String(title || ''), true).text || 'A';
}

function resolveHiddenFlag(draft) {
  return draft.showInTopics === undefined ? undefined : !draft.showInTopics;
}

export function validateEditTopicDraft(draft, original) {
  const titleValid = !!draft.title.trim() && [...draft.title].length <= 70;
  const nextHidden = resolveHiddenFlag(draft);
  const originalHidden = !!original?.pFlags?.hidden;
  const nextIconId = normalizeTopicIconEmojiId(draft.iconEmojiId);
  const originalIconId = normalizeTopicIconEmojiId(original?.icon_emoji_id);
  const iconChanged = String(nextIconId ?? '') !== String(originalIconId ?? '');
  const changed = !original ||
    draft.title !== original.title ||
    draft.iconColor !== original.icon_color ||
    iconChanged ||
    (nextHidden !== undefined && nextHidden !== originalHidden);
  return {titleValid, changed, canSave: titleValid && changed};
}

export async function loadDefaultTopicIcons(stickersManager) {
  if(!stickersManager?.getStickerSet) {
    return [];
  }
  try {
    const stickerSet = await stickersManager.getStickerSet({
      _: STICKERS_LOCAL_IDS.DEFAULT_TOPIC_ICONS
    });
    return Array.isArray(stickerSet?.documents) ? stickerSet.documents : [];
  } catch{
    return [];
  }
}

export function createEditTopicController(options) {
  const isGeneral = options.payload.threadId === GENERAL_TOPIC_ID;
  const isEditing = !!options.payload.threadId;
  let disposed = false;
  let saving = false;
  let state = {
    title: '',
    iconColor: TOPIC_COLORS[0],
    iconEmojiId: undefined,
    showInTopics: true,
    original: undefined,
    isGeneral,
    isEditing,
    isLoading: isEditing,
    isSaving: false,
    iconsLoading: !isGeneral,
    defaultIcons: [],
    selectedIconDoc: undefined
  };
  const listeners = new Set();

  function getDraft(current = state) {
    return {
      title: current.title,
      iconColor: current.iconColor,
      iconEmojiId: current.iconEmojiId,
      showInTopics: current.isGeneral ? current.showInTopics : undefined
    };
  }

  function findIconDoc(iconEmojiId, docs, fallbackDoc) {
    const normalized = normalizeTopicIconEmojiId(iconEmojiId);
    if(!normalized) {
      return undefined;
    }
    const target = String(normalized);
    const match = (docs || []).find((doc) => String(doc?.id) === target);
    if(match) {
      return match;
    }
    return fallbackDoc && String(fallbackDoc.id) === target ? fallbackDoc : undefined;
  }

  function computeSnapshot() {
    const validation = validateEditTopicDraft(getDraft(state), state.original);
    return {
      ...state,
      validation,
      iconHex: formatTopicColorHex(state.iconColor),
      abbreviation: getTopicAbbreviation(state.title),
      colorOptions: TOPIC_COLOR_OPTIONS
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

  const update = (patch) => {
    state = {...state, ...patch};
    emit();
  };

  async function resolveCustomIconDoc(iconEmojiId) {
    const normalized = normalizeTopicIconEmojiId(iconEmojiId);
    if(!normalized) {
      return undefined;
    }
    const inDefault = findIconDoc(normalized, state.defaultIcons, state.selectedIconDoc);
    if(inDefault) {
      return inDefault;
    }
    const emojiManager = options.managers?.emojiManager || options.managers?.appEmojiManager;
    if(!emojiManager?.getCustomEmojiDocument) {
      return undefined;
    }
    try {
      return await emojiManager.getCustomEmojiDocument(normalized);
    } catch{
      return undefined;
    }
  }

  async function loadIcons() {
    if(isGeneral) {
      update({iconsLoading: false, defaultIcons: []});
      return [];
    }
    const stickersManager = options.managers?.stickersManager || options.managers?.appStickersManager;
    update({iconsLoading: true});
    const docs = await loadDefaultTopicIcons(stickersManager);
    if(disposed) {
      return [];
    }
    const selectedIconDoc = findIconDoc(state.iconEmojiId, docs, state.selectedIconDoc);
    update({
      defaultIcons: docs,
      selectedIconDoc,
      iconsLoading: false
    });
    if(state.iconEmojiId && !selectedIconDoc) {
      const resolved = await resolveCustomIconDoc(state.iconEmojiId);
      if(!disposed && resolved && String(state.iconEmojiId) === String(resolved.id)) {
        update({selectedIconDoc: resolved});
      }
    }
    return docs;
  }

  async function loadTopic() {
    if(!isEditing) {
      update({isLoading: false});
      return undefined;
    }
    try {
      const topic = await options.managers.dialogsStorage.getForumTopic(
        options.payload.peerId,
        options.payload.threadId
      );
      if(disposed) {
        return undefined;
      }
      if(!topic) {
        update({isLoading: false});
        return undefined;
      }
      const normalizedIcon = normalizeTopicIconEmojiId(topic.icon_emoji_id);
      const selectedIconDoc = findIconDoc(normalizedIcon, state.defaultIcons, state.selectedIconDoc);
      update({
        original: topic,
        title: topic.title || '',
        iconColor: topic.icon_color ?? TOPIC_COLORS[0],
        iconEmojiId: normalizedIcon,
        selectedIconDoc,
        showInTopics: !topic.pFlags?.hidden,
        isLoading: false
      });
      if(normalizedIcon && !selectedIconDoc) {
        const resolved = await resolveCustomIconDoc(normalizedIcon);
        if(!disposed && resolved && String(state.iconEmojiId) === String(resolved.id)) {
          update({selectedIconDoc: resolved});
        }
      }
      return topic;
    } catch(error) {
      if(!disposed) {
        update({isLoading: false});
        options.onError?.(error);
      }
      return undefined;
    }
  }

  return {
    isSaving: () => saving,
    getDraft: () => getDraft(state),
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    async load() {
      await Promise.all([loadTopic(), loadIcons()]);
    },
    setTitle(value) {
      if(!disposed) {
        update({title: String(value ?? '')});
      }
    },
    setIconColor(color) {
      if(disposed || state.isGeneral) {
        return;
      }
      const nextColor = state.isEditing ? state.iconColor : color;
      update({
        iconColor: nextColor,
        iconEmojiId: undefined,
        selectedIconDoc: undefined
      });
    },
    cycleColor() {
      if(disposed || state.isEditing || state.isGeneral || state.iconEmojiId) {
        return;
      }
      const index = TOPIC_COLORS.indexOf(state.iconColor);
      update({iconColor: TOPIC_COLORS[(index + 1) % TOPIC_COLORS.length]});
    },
    selectIconEmoji(docOrId) {
      if(disposed || state.isGeneral) {
        return;
      }
      if(docOrId && typeof docOrId === 'object') {
        const normalized = normalizeTopicIconEmojiId(docOrId.id);
        update({
          iconEmojiId: normalized,
          selectedIconDoc: normalized ? docOrId : undefined
        });
        return;
      }
      const normalized = normalizeTopicIconEmojiId(docOrId);
      update({
        iconEmojiId: normalized,
        selectedIconDoc: findIconDoc(normalized, state.defaultIcons, state.selectedIconDoc)
      });
    },
    setShowInTopics(next) {
      if(!disposed) {
        update({showInTopics: Boolean(next)});
      }
    },
    async save(draftOverride, originalOverride) {
      const draft = draftOverride ?? getDraft(state);
      const original = arguments.length >= 2 ? originalOverride : state.original;
      if(disposed || saving || !validateEditTopicDraft(draft, original).canSave) {
        return false;
      }
      saving = true;
      update({isSaving: true});
      const normalizedIconId = normalizeTopicIconEmojiId(draft.iconEmojiId);
      try {
        if(options.payload.threadId) {
          await options.managers.messagesManager.editForumTopic({
            peerId: options.payload.peerId,
            topicId: options.payload.threadId,
            title: draft.title,
            iconEmojiId: normalizedIconId ?? 0,
            hidden: resolveHiddenFlag(draft)
          });
          options.close?.();
        } else {
          const threadId = await options.managers.messagesManager.createForumTopic({
            peerId: options.payload.peerId,
            iconColor: draft.iconColor,
            iconEmojiId: normalizedIconId,
            title: draft.title
          });
          options.close?.();
          await options.navigation?.openTopic(options.payload.peerId, threadId);
        }
        return true;
      } catch(error) {
        options.onError?.(error);
        return false;
      } finally {
        saving = false;
        if(!disposed) {
          update({isSaving: false});
        }
      }
    },
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
