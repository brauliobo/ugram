import {BackendErrorKind} from '@backend/model';
import {isUsernameValid} from '@lib/richTextProcessor/validators';
import backend from '@backend';

export function getChatTypeChanges(draft, original) {
  return {
    privacy: draft.visibility !== original.visibility || draft.username !== original.username,
    joinToSend: draft.joinToSend !== original.joinToSend,
    joinRequest: draft.joinRequest !== original.joinRequest,
    noForwards: draft.noForwards !== original.noForwards
  };
}

export function hasChatTypeChanges(draft, original) {
  const changes = getChatTypeChanges(draft, original);
  return changes.privacy || changes.joinToSend || changes.joinRequest || changes.noForwards;
}

export function isJoinRequestVisible(isBroadcast, linkedChatId, visibility, joinToSend) {
  if(isBroadcast) {
    return true;
  }
  return linkedChatId ? joinToSend : visibility === 'public';
}

export function normalizeChatTypeUsername(value, head = 't.me/') {
  let normalized = String(value ?? '').trim();
  const prefixes = [`https://${head}`, `http://${head}`, head];
  for(const prefix of prefixes) {
    if(normalized.toLowerCase().startsWith(prefix.toLowerCase())) {
      normalized = normalized.slice(prefix.length);
      break;
    }
  }
  return normalized.replace(/^@+/, '');
}

export function needsLegacyGroupMigration(chat, isBroadcast, changes) {
  if(isBroadcast || !backend.model.peer.isChat(chat) || backend.model.peer.isForbidden(chat) || backend.model.peer.migratedToPeerId(chat)) {
    return false;
  }
  return !!(changes.privacy || changes.joinToSend || changes.joinRequest);
}

export function getChatUsernames(chat) {
  return (chat?.usernames || []).map((entry) => ({
    username: entry.username,
    editable: backend.model.peer.isUsernameEditable(entry),
    active: backend.model.peer.isUsernameActive(entry)
  }));
}

export function hasCollectibleUsernames(usernames) {
  return (usernames || []).some((entry) => !entry.editable);
}

export function getUsernameStatusMeta(snapshot) {
  switch(snapshot?.status) {
    case 'checking':
      return {langKey: 'CreateBot.Username.Checking', tone: 'neutral', purchasable: false};
    case 'available':
      return {langKey: 'Link.Available', tone: 'valid', purchasable: false};
    case 'taken':
      return {langKey: 'Link.Taken', tone: 'error', purchasable: false};
    case 'invalid':
      return {langKey: 'Link.Invalid', tone: 'error', purchasable: false};
    case 'purchasable':
      return {langKey: 'Link.Taken', tone: 'error', purchasable: true};
    case 'error':
      return {langKey: 'CreateBot.Username.Error', tone: 'error', purchasable: false};
    default:
      return undefined;
  }
}

export function canApplyChatType({isReady, isSaving, draft, original, usernameStatus}) {
  if(!isReady || isSaving || !hasChatTypeChanges(draft, original)) {
    return false;
  }
  if(draft.visibility === 'public' && usernameStatus && usernameStatus !== 'neutral' && usernameStatus !== 'available') {
    return false;
  }
  return true;
}

export function createChatTypeUsernameController(options) {
  let disposed = false;
  let requestId = 0;
  let timer;
  let originalValue = normalizeChatTypeUsername(options.originalValue || '');
  let snapshot = {
    value: originalValue,
    status: 'neutral',
    valid: true,
    errorKind: undefined
  };
  const listeners = new Set();

  const emit = () => {
    if(!disposed) {
      listeners.forEach((listener) => listener(snapshot));
    }
  };

  const update = (next) => {
    snapshot = {...snapshot, ...next};
    emit();
  };

  async function check(username, currentRequestId) {
    try {
      const available = await options.checkUsername(username);
      if(disposed || currentRequestId !== requestId || snapshot.value !== username) {
        return;
      }
      update({
        status: available ? 'available' : 'taken',
        valid: !!available,
        errorKind: available ? undefined : BackendErrorKind.HANDLE_TAKEN
      });
    } catch(error) {
      if(disposed || currentRequestId !== requestId || snapshot.value !== username) {
        return;
      }
      const errorKind = backend.model.error.kind(error);
      if(errorKind === BackendErrorKind.HANDLE_FOR_SALE) {
        update({status: 'purchasable', valid: false, errorKind});
      } else if(errorKind === BackendErrorKind.HANDLE_TAKEN) {
        update({status: 'taken', valid: false, errorKind});
      } else if(errorKind === BackendErrorKind.INVALID_HANDLE) {
        update({status: 'invalid', valid: false, errorKind});
      } else {
        update({status: 'error', valid: false, errorKind});
      }
    }
  }

  return {
    setOriginalValue(nextOriginal) {
      originalValue = normalizeChatTypeUsername(nextOriginal || '');
      if(snapshot.value === originalValue) {
        clearTimeout(timer);
        requestId++;
        update({status: 'neutral', valid: true, errorKind: undefined});
      }
    },
    setValue(rawValue) {
      if(disposed) {
        return;
      }
      clearTimeout(timer);
      const currentRequestId = ++requestId;
      const value = normalizeChatTypeUsername(rawValue);
      if(value === originalValue) {
        update({value, status: 'neutral', valid: true, errorKind: undefined});
        return;
      }
      if(!value) {
        update({value: '', status: 'neutral', valid: true, errorKind: undefined});
        return;
      }
      if(!isUsernameValid(value)) {
        update({value, status: 'invalid', valid: false, errorKind: BackendErrorKind.INVALID_HANDLE});
        return;
      }
      update({value, status: 'checking', valid: false, errorKind: undefined});
      timer = setTimeout(() => void check(value, currentRequestId), options.debounceMs ?? 200);
    },
    markTaken() {
      if(disposed) {
        return;
      }
      clearTimeout(timer);
      requestId++;
      update({status: 'taken', valid: false, errorKind: BackendErrorKind.HANDLE_TAKEN});
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    dispose() {
      disposed = true;
      requestId++;
      clearTimeout(timer);
      listeners.clear();
    }
  };
}

function toChatPeerId(chatId) {
  if(typeof chatId?.toPeerId === 'function') {
    return chatId.toPeerId(true);
  }
  const numeric = Number(chatId);
  return numeric < 0 ? numeric : -Math.abs(numeric);
}

function getExportedInviteLink(chatFull) {
  const invite = backend.model.peer.primaryInvite(chatFull);
  return backend.model.chatInvite.isExported(invite) ? invite.link : '';
}

export function createChatTypeController(options) {
  const {payload} = options;
  let disposed = false;
  let original = {
    visibility: 'private',
    username: '',
    joinToSend: false,
    joinRequest: false,
    noForwards: false
  };
  let state = {
    isReady: false,
    isSaving: false,
    noForwardsBusy: false,
    busyUsername: '',
    chat: undefined,
    isBroadcast: false,
    linkedChatId: undefined,
    visibility: 'private',
    username: '',
    usernames: [],
    joinToSend: false,
    joinRequest: false,
    noForwards: false,
    privateLink: '',
    usernameSnapshot: {value: '', status: 'neutral', valid: true, errorKind: undefined}
  };

  const listeners = new Set();

  const usernameController = createChatTypeUsernameController({
    originalValue: '',
    debounceMs: options.debounceMs ?? payload.usernameDebounceMs,
    checkUsername: (value) => backend.usernames.check({peerId: payload.chatId.toPeerId(true), username: value})
  });

  function buildDraft(current = state) {
    return {
      visibility: current.visibility,
      username: current.visibility === 'public' ? normalizeChatTypeUsername(current.username) : '',
      joinToSend: current.joinToSend,
      joinRequest: current.joinRequest,
      noForwards: current.noForwards
    };
  }

  function computeSnapshot() {
    const draft = buildDraft(state);
    const joinToSendVisible = !state.isBroadcast && !!state.linkedChatId;
    const joinRequestVisible = isJoinRequestVisible(
      state.isBroadcast,
      state.linkedChatId,
      state.visibility,
      state.joinToSend
    );
    const legacyGroup = !state.isBroadcast && backend.model.peer.isChat(state.chat) && !backend.model.peer.isForbidden(state.chat);
    const usernameStatusMeta = getUsernameStatusMeta(state.usernameSnapshot);
    const hasCollectibles = hasCollectibleUsernames(state.usernames);
    const canApply = canApplyChatType({
      isReady: state.isReady,
      isSaving: state.isSaving,
      draft,
      original,
      usernameStatus: state.usernameSnapshot.status
    });
    const normalizedUsername = normalizeChatTypeUsername(state.username);
    return {
      ...state,
      legacyGroup,
      joinToSendVisible,
      joinRequestVisible,
      usernameStatusMeta,
      hasCollectibles,
      canApply,
      purchaseUrl: normalizedUsername ? `https://fragment.com/username/${normalizedUsername}` : ''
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

  usernameController.subscribe((usernameSnapshot) => {
    if(disposed) {
      return;
    }
    state = {...state, usernameSnapshot};
    emit();
  });

  function applyChatFlags(nextChat) {
    const usernames = backend.model.peer.isChannel(nextChat) && !backend.model.peer.isForbidden(nextChat) ? getChatUsernames(nextChat) : [];
    return {
      chat: nextChat,
      usernames,
      joinToSend: backend.model.peer.isJoinToSend(nextChat),
      joinRequest: backend.model.peer.isJoinRequest(nextChat),
      noForwards: backend.model.peer.hasNoForwards(nextChat)
    };
  }

  async function load() {
    const currentChat = await backend.peers.get(payload.chatId.toPeerId(true));
    const broadcast = backend.model.peer.isBroadcastChannel(currentChat);
    if(disposed) {
      return;
    }
    const full = payload.chatFull;
    const editableUsername = backend.model.peer.isChannel(currentChat) && !backend.model.peer.isForbidden(currentChat) ?
      backend.model.peer.editableUsername(currentChat) || '' : '';
    const flags = applyChatFlags(currentChat);
    const hasActiveCollectible = flags.usernames.some((entry) => !entry.editable && entry.active);
    const visibility = editableUsername || hasActiveCollectible ? 'public' : 'private';
    state = {
      ...state,
      ...flags,
      isBroadcast: broadcast,
      linkedChatId: backend.model.peer.linkedDiscussionPeerId(full)?.toChatId(),
      username: editableUsername,
      visibility,
      privateLink: getExportedInviteLink(full),
      isReady: true
    };
    usernameController.setOriginalValue(editableUsername);
    usernameController.setValue(editableUsername);
    original = buildDraft(state);
    emit();
  }

  async function revokeLink() {
    if(disposed) {
      return false;
    }
    try {
      await options.confirm({
        titleLangKey: 'RevokeLink',
        descriptionLangKey: 'RevokeAlert',
        button: {langKey: 'RevokeButton', isDanger: true}
      });
    } catch{
      return false;
    }
    try {
      const nextLink = await backend.chats.getPrimaryInviteLink(payload.chatId.toPeerId(true), true);
      if(!disposed) {
        update({privateLink: nextLink});
      }
      return true;
    } catch(error) {
      options.onError?.(error);
      return false;
    }
  }

  async function toggleNoForwards(next) {
    if(disposed || state.noForwardsBusy) {
      return false;
    }
    const target = Boolean(next);
    update({noForwards: target, noForwardsBusy: true});
    try {
      await backend.profile.setNoForwards({peerId: toChatPeerId(payload.chatId), enabled: target});
      original = {...original, noForwards: target};
      return true;
    } catch(error) {
      if(!disposed) {
        update({noForwards: !target});
        options.onError?.(error);
      }
      return false;
    } finally {
      if(!disposed) {
        update({noForwardsBusy: false});
      }
    }
  }

  async function toggleCollectibleUsername(entry) {
    if(disposed || !entry || entry.editable || state.busyUsername) {
      return false;
    }
    const nextActive = !entry.active;
    try {
      await options.confirm({
        titleLangKey: entry.active ? 'UsernameDeactivateLink' : 'UsernameActivateLink',
        descriptionLangKey: entry.active ?
          'UsernameDeactivateLinkChannelMessage' :
          'UsernameActivateLinkChannelMessage',
        button: {langKey: entry.active ? 'Hide' : 'Show'}
      });
    } catch{
      return false;
    }
    update({busyUsername: entry.username});
    try {
      const peerId = toChatPeerId(payload.chatId);
      await backend.usernames.toggle({
        peerId,
        username: entry.username,
        active: nextActive
      });
      if(!disposed) {
        const usernames = state.usernames.map((item) => item.username === entry.username ?
          {...item, active: nextActive} :
          item);
        update({usernames});
      }
      return true;
    } catch(error) {
      options.onError?.(error);
      return false;
    } finally {
      if(!disposed) {
        update({busyUsername: ''});
      }
    }
  }

  async function moveCollectibleUsername(index, offset) {
    if(disposed) {
      return false;
    }
    const target = index + offset;
    if(target < 0 || target >= state.usernames.length) {
      return false;
    }
    const previous = [...state.usernames];
    const next = [...state.usernames];
    next.splice(target, 0, next.splice(index, 1)[0]);
    update({usernames: next});
    try {
      await backend.usernames.reorder({
        peerId: toChatPeerId(payload.chatId),
        order: next.filter((item) => item.active).map((item) => item.username)
      });
      return true;
    } catch(error) {
      if(!disposed) {
        update({usernames: previous});
        options.onError?.(error);
      }
      return false;
    }
  }

  async function save() {
    if(disposed || !snapshot.canApply || state.isSaving) {
      return false;
    }
    const draft = buildDraft(state);
    const currentChanges = getChatTypeChanges(draft, original);
    update({isSaving: true});
    try {
      const migratedPeerId = backend.model.peer.migratedToPeerId(state.chat);
      let targetChatId = migratedPeerId ? migratedPeerId.toChatId() : payload.chatId;
      if(needsLegacyGroupMigration(state.chat, state.isBroadcast, currentChanges)) {
        try {
          await options.confirm({
            titleLangKey: 'ChatMigration.ConfirmTitle',
            descriptionLangKey: 'ChatMigration.ConfirmText',
            button: {langKey: 'ChatMigration.ConfirmAction'}
          });
        } catch{
          return false;
        }
        targetChatId = await backend.chats.migrateToSupergroup(payload.chatId.toPeerId(true));
      }
      if(currentChanges.privacy) {
        if(draft.username) {
          if(!isUsernameValid(draft.username)) {
            usernameController.setValue(draft.username);
            return false;
          }
          if(draft.username !== original.username) {
            const available = await backend.usernames.check({peerId: targetChatId.toPeerId(true), username: draft.username});
            if(!available) {
              usernameController.markTaken();
              return false;
            }
          }
        }
        if(draft.visibility === 'private' && original.username) {
          try {
            await options.confirm({
              descriptionLangKey: state.isBroadcast ?
                'ChannelVisibility.Confirm.MakePrivate.Channel' :
                'ChannelVisibility.Confirm.MakePrivate.Group',
              descriptionLangArgs: [original.username],
              button: {langKey: 'OK'}
            });
          } catch{
            return false;
          }
        }
        if(draft.username) {
          await backend.usernames.update({peerId: targetChatId.toPeerId(true), username: draft.username});
        } else {
          await backend.channels.makePrivate(targetChatId.toPeerId(true));
        }
      }
      if(currentChanges.joinToSend) {
        await backend.invites.setJoinToSend(targetChatId.toPeerId(true), draft.joinToSend);
      }
      if(currentChanges.joinRequest) {
        await backend.invites.setJoinRequestRequired({peerId: targetChatId.toPeerId(true), enabled: draft.joinRequest});
      }
      original = draft;
      usernameController.setOriginalValue(draft.username);
      options.close?.();
      return true;
    } catch(error) {
      options.onError?.(error);
      return false;
    } finally {
      if(!disposed) {
        update({isSaving: false});
      }
    }
  }

  async function onChatUpdate(updatedChatId) {
    if(disposed || updatedChatId !== payload.chatId || !state.chat) {
      return;
    }
    try {
      const nextChat = await backend.peers.get(payload.chatId.toPeerId(true));
      if(!disposed && nextChat) {
        update(applyChatFlags(nextChat));
      }
    } catch(error) {
      options.onError?.(error);
    }
  }

  return {
    load,
    setVisibility(next) {
      if(disposed) {
        return;
      }
      update({visibility: next});
      if(next === 'public') {
        usernameController.setValue(state.username);
      }
    },
    setUsername(rawValue) {
      if(disposed) {
        return;
      }
      state = {...state, username: rawValue};
      usernameController.setValue(rawValue);
    },
    setJoinToSend(next) {
      if(!disposed) {
        update({joinToSend: Boolean(next)});
      }
    },
    setJoinRequest(next) {
      if(!disposed) {
        update({joinRequest: Boolean(next)});
      }
    },
    toggleNoForwards,
    revokeLink,
    toggleCollectibleUsername,
    moveCollectibleUsername,
    save,
    onChatUpdate,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    dispose() {
      disposed = true;
      usernameController.dispose();
      listeners.clear();
    }
  };
}
