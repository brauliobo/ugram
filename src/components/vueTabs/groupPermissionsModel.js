import deepEqual from '@helpers/object/deepEqual';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import {
  createRestrictionPermissionFields,
  takeOutBannedRights
} from '@components/vueTabs/userPermissionsModel';
import backend from '@backend';
import {DEFAULT_SESSION_LIMITS} from '@backend/constants';
import {ChatRight, ParticipantsFilterKind} from '@backend/model';

const SLOW_MODE_VALUES = [0, 5, 10, 30, 60, 300, 900, 3600];
const BOOSTER_VALUES = [1, 2, 3, 4, 5];
const EXCEPTIONS_PAGE_SIZE = 50;

const EXCEPTION_TEXTS = {
  [ChatRight.SEND_TEXT]: 'UserRestrictionsNoSend',
  [ChatRight.SEND_MEDIA]: 'UserRestrictionsNoSendMedia',
  [ChatRight.SEND_PHOTOS]: 'UserRestrictionsNoSendPhotos',
  [ChatRight.SEND_VIDEOS]: 'UserRestrictionsNoSendVideos',
  [ChatRight.SEND_STICKERS]: 'UserRestrictionsNoSendStickers',
  [ChatRight.SEND_AUDIOS]: 'UserRestrictionsNoSendMusic',
  [ChatRight.SEND_DOCUMENTS]: 'UserRestrictionsNoSendDocs',
  [ChatRight.SEND_VOICES]: 'UserRestrictionsNoSendVoice',
  [ChatRight.SEND_ROUND_VIDEOS]: 'UserRestrictionsNoSendRound',
  [ChatRight.EMBED_LINKS]: 'UserRestrictionsNoEmbedLinks',
  [ChatRight.SEND_POLLS]: 'UserRestrictionsNoSendPolls',
  [ChatRight.INVITE_USERS]: 'UserRestrictionsNoInviteUsers',
  [ChatRight.PIN_MESSAGES]: 'UserRestrictionsNoPinMessages',
  [ChatRight.MANAGE_TOPICS]: 'UserRestrictionsNoChangeInfo',
  [ChatRight.CHANGE_INFO]: 'UserRestrictionsNoChangeInfo'
};

const emptySnapshot = (chatId) => ({
  chatId,
  isChannel: false,
  isLoading: true,
  isReady: false,
  isSaving: false,
  hasChanges: false,
  fields: [],
  slowModeSeconds: 0,
  paidMessageStars: 0,
  boostersUnrestrict: undefined,
  exceptions: [],
  exceptionCount: 0,
  exceptionsLoading: false,
  exceptionsComplete: true,
  showBoosters: false,
  showConversion: false,
  limits: DEFAULT_SESSION_LIMITS,
  error: undefined,
  exceptionsError: undefined
});

function cloneSnapshot(snapshot) {
  return {
    ...snapshot,
    fields: snapshot.fields.map((field) => ({...field})),
    exceptions: snapshot.exceptions.map((exception) => ({
      ...exception,
      restrictionKeys: [...exception.restrictionKeys]
    }))
  };
}

function isExceptionParticipant(participant) {
  return backend.model.participant.isBannedRecord(participant) && !backend.model.participant.isViewMessagesBanned(participant);
}

function setPermissionField(fields, key, checked) {
  const field = fields.find((item) => item.key === key);
  if(!field || field.disabled) return false;

  if(field.isParent) {
    fields.forEach((item) => {
      if(item.parentKey === key && !item.disabled) item.checked = checked;
    });
  } else {
    field.checked = checked;
  }

  const parentKey = field.isParent ? field.key : field.parentKey;
  if(parentKey) {
    const parent = fields.find((item) => item.key === parentKey);
    if(parent) {
      parent.checked = fields
      .filter((item) => item.parentKey === parentKey)
      .every((item) => item.checked);
    }
  }

  if(key === ChatRight.SEND_TEXT && !checked) {
    const embedLinks = fields.find((item) => item.key === ChatRight.EMBED_LINKS);
    if(embedLinks && !embedLinks.disabled) embedLinks.checked = false;
  } else if(key === ChatRight.EMBED_LINKS && checked) {
    const sendPlain = fields.find((item) => item.key === ChatRight.SEND_TEXT);
    if(sendPlain && !sendPlain.disabled) sendPlain.checked = true;
  }

  return true;
}

function createFields(chat) {
  return createRestrictionPermissionFields({
    chat,
    rights: backend.model.peer.defaultBannedRights(chat),
    forChat: true
  }).map((field) => ({
    ...field,
    exceptionText: EXCEPTION_TEXTS[field.key]
  }));
}

function mergeExceptions(current, rows) {
  const exceptions = [...current];
  rows.forEach((row) => {
    const index = exceptions.findIndex((item) => item.peerId === row.peerId);
    if(index === -1) exceptions.push(row);
    else exceptions[index] = row;
  });
  return exceptions;
}

export {BOOSTER_VALUES, SLOW_MODE_VALUES};

export function createGroupPermissionsController(options) {
  const listeners = new Set();
  const participants = new Map();
  let snapshot = emptySnapshot(options.chatId);
  let initial;
  let originalRights;
  let currentChatId = options.chatId;
  let exceptionsOffset = 0;
  let disposed = false;
  let started = false;
  let loadingPromise;

  const isAlive = () => !disposed && (!options.isAlive || options.isAlive());
  const emit = () => {
    const next = cloneSnapshot(snapshot);
    listeners.forEach((listener) => listener(next));
  };
  const update = (next) => {
    snapshot = {...snapshot, ...next};
    emit();
  };
  const currentDraft = () => ({
    rights: takeOutBannedRights(
      snapshot.fields,
      backend.model.participant.bannedUntil(originalRights) || 0,
      originalRights
    ),
    slowModeSeconds: snapshot.slowModeSeconds,
    paidMessageStars: snapshot.paidMessageStars,
    boostersUnrestrict: snapshot.boostersUnrestrict
  });
  const updateChanges = () => {
    const current = currentDraft();
    update({
      hasChanges: !deepEqual(current.rights, initial.rights) ||
        current.slowModeSeconds !== initial.slowModeSeconds ||
        current.paidMessageStars !== initial.paidMessageStars ||
        current.boostersUnrestrict !== initial.boostersUnrestrict,
      showBoosters: snapshot.isChannel && !!current.slowModeSeconds,
      error: undefined
    });
  };
  const restrictionKeys = (participant) => {
    const bannedRights = backend.model.participant.bannedRights(participant);
    return snapshot.fields.flatMap((field) => {
      const flag = field.flags[0];
      return flag && field.exceptionText && backend.model.peer.hasRightsFlag(bannedRights, flag) &&
        !backend.model.peer.hasRightsFlag(originalRights, flag) ? [field.exceptionText] : [];
    });
  };
  const buildException = async(participant, users = new Map()) => {
    const peerId = backend.model.peer.peerId(participant.peer);
    const restrictedByPeerId = backend.model.participant.removedByPeerId(participant);
    const userId = peerId.toUserId();
    const restrictedById = restrictedByPeerId?.toUserId();
    const [user, restrictedBy] = await Promise.all([
      users.get(userId) || backend.peers.get(peerId),
      restrictedById ? users.get(restrictedById) || backend.peers.get(restrictedByPeerId) : undefined
    ]);
    return {
      peerId,
      title: getPeerDisplayName(user, {fallback: String(peerId)}),
      restrictedByTitle: getPeerDisplayName(restrictedBy, {fallback: restrictedByPeerId ? String(restrictedByPeerId) : ''}),
      restrictionKeys: restrictionKeys(participant)
    };
  };
  const loadMoreExceptions = () => {
    if(!snapshot.isChannel || snapshot.exceptionsLoading || snapshot.exceptionsComplete || disposed) {
      return loadingPromise || Promise.resolve(false);
    }
    update({exceptionsLoading: true, exceptionsError: undefined});
    loadingPromise = Promise.resolve(backend.profile.getChannelParticipants({
      id: currentChatId,
      filter: backend.model.input.participantsFilter(ParticipantsFilterKind.BANNED, ''),
      limit: EXCEPTIONS_PAGE_SIZE,
      offset: exceptionsOffset
    })).then(async(result) => {
      if(!isAlive()) return false;
      const users = new Map(result.users.map((user) => [user.id, user]));
      const loaded = result.participants.filter(isExceptionParticipant);
      loaded.forEach((participant) => participants.set(backend.model.peer.peerId(participant.peer), participant));
      const rows = await Promise.all(loaded.map((participant) => buildException(participant, users)));
      if(!isAlive()) return false;
      exceptionsOffset += result.participants.length;
      update({
        exceptions: mergeExceptions(snapshot.exceptions, rows),
        exceptionCount: result.count,
        exceptionsLoading: false,
        exceptionsComplete: result.participants.length < EXCEPTIONS_PAGE_SIZE || exceptionsOffset >= result.count
      });
      return true;
    }).catch((error) => {
      if(isAlive()) update({exceptionsLoading: false, exceptionsError: error});
      return false;
    }).finally(() => {
      loadingPromise = undefined;
    });
    return loadingPromise;
  };
  const handleMigration = (from, to) => {
    if(from !== currentChatId || !isAlive()) return;
    currentChatId = to;
    participants.clear();
    exceptionsOffset = 0;
    update({
      chatId: to,
      isChannel: true,
      exceptions: [],
      exceptionCount: 0,
      exceptionsComplete: false,
      exceptionsError: undefined
    });
    void loadMoreExceptions();
  };
  const handleParticipant = async(updateEvent) => {
    const details = backend.model.participant.updateDetails(updateEvent);
    if(details?.chatPeerId !== currentChatId.toPeerId(true) || !isAlive()) return;
    const previousParticipant = details.previous;
    const participant = details.next;
    const peerId = details.userPeerId;
    const hadException = isExceptionParticipant(previousParticipant);
    const hasException = isExceptionParticipant(participant);
    let exceptions = snapshot.exceptions.filter((item) => item.peerId !== peerId);
    if(hasException) {
      participants.set(peerId, participant);
      const exception = await buildException(participant);
      if(!isAlive()) return;
      exceptions = [exception, ...exceptions];
    } else {
      participants.delete(peerId);
    }
    update({
      exceptions,
      exceptionCount: Math.max(0, snapshot.exceptionCount + Number(hasException) - Number(hadException))
    });
  };
  const load = async() => {
    const wasReady = snapshot.isReady;
    update({isLoading: !wasReady, error: undefined});
    try {
      const [chat, chatFull, limits] = await Promise.all([
        backend.peers.get(currentChatId.toPeerId(true)),
        backend.profile.getFull({peerId: currentChatId.toPeerId(true)}),
        backend.session.getLimits()
      ]);
      if(!isAlive()) return;
      const isChannel = backend.model.peer.isChannel(chat) && !backend.model.peer.isForbidden(chat);
      const slowModeSeconds = isChannel ? backend.model.peer.slowModeSeconds(chatFull) || 0 : 0;
      const paidMessageStars = isChannel ? +(backend.model.peer.paidMessagesStars(chat) || 0) : 0;
      const boostersUnrestrict = isChannel ? backend.model.peer.boostsToUnrestrict(chatFull) : undefined;
      const participantsCount = backend.model.peer.reportedParticipantsCount(chatFull) || backend.model.peer.reportedParticipantsCount(chat) || 0;
      originalRights = backend.model.peer.defaultBannedRights(chat);
      snapshot = {
        ...snapshot,
        isChannel,
        isLoading: false,
        isReady: true,
        fields: createFields(chat),
        slowModeSeconds,
        paidMessageStars,
        boostersUnrestrict,
        showBoosters: isChannel && !!slowModeSeconds,
        showConversion: isChannel && backend.model.peer.isCreator(chat) && backend.model.peer.isMegagroup(chat) &&
          !backend.model.peer.isBroadcastGroup(chat) && participantsCount >= limits.supergroupSize - 1000,
        limits
      };
      initial = currentDraft();
      emit();
      if(isChannel) {
        snapshot.exceptionsComplete = false;
        emit();
        await loadMoreExceptions();
      }
    } catch(error) {
      if(isAlive()) update({isLoading: false, isReady: wasReady, error});
    }
  };

  return {
    async start() {
      if(started || disposed) return;
      started = true;
      options.events?.subscribeToMigration(handleMigration);
      options.events?.subscribeToParticipant((event) => void handleParticipant(event));
      await load();
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(cloneSnapshot(snapshot));
      return () => listeners.delete(listener);
    },
    getSnapshot: () => cloneSnapshot(snapshot),
    retry: load,
    loadMoreExceptions,
    setField(key, checked) {
      if(setPermissionField(snapshot.fields, key, checked)) updateChanges();
    },
    setPaidMessageStars(stars) {
      snapshot.paidMessageStars = Math.max(0, stars);
      updateChanges();
    },
    setSlowModeSeconds(seconds) {
      snapshot.slowModeSeconds = seconds;
      if(!seconds) snapshot.boostersUnrestrict = undefined;
      updateChanges();
    },
    setBoostersEnabled(enabled) {
      snapshot.boostersUnrestrict = enabled ? snapshot.boostersUnrestrict || BOOSTER_VALUES[0] : undefined;
      updateChanges();
    },
    setBoostersUnrestrict(boosts) {
      snapshot.boostersUnrestrict = boosts;
      updateChanges();
    },
    async openException(peerId) {
      let participant = participants.get(peerId);
      if(!participant) {
        try {
          participant = await backend.profile.getParticipant(currentChatId, peerId);
        } catch(_) {
          return false;
        }
      }
      if(!isAlive()) return false;
      options.actions.openPermissions(currentChatId, participant);
      return true;
    },
    async save() {
      if(!snapshot.isReady || snapshot.isSaving || !snapshot.hasChanges) return false;
      update({isSaving: true, error: undefined});
      try {
        const current = currentDraft();
        if(!deepEqual(current.rights, initial.rights)) {
          await backend.chats.editDefaultPermissions(currentChatId.toPeerId(true), current.rights);
        }
        if(current.paidMessageStars !== initial.paidMessageStars) {
          await backend.payments.setChannelMessagePrice({peerId: currentChatId.toPeerId(true), stars: current.paidMessageStars});
        }
        if(current.slowModeSeconds !== initial.slowModeSeconds) {
          await options.actions.limit(() => backend.chats.setSlowMode(
            currentChatId.toPeerId(true),
            current.slowModeSeconds
          ));
        }
        if(current.boostersUnrestrict !== initial.boostersUnrestrict) {
          await backend.chats.setBoostsToUnblock(
            currentChatId.toPeerId(true),
            current.boostersUnrestrict
          );
        }
        initial = current;
        update({isSaving: false, hasChanges: false});
        options.close();
        return true;
      } catch(error) {
        update({isSaving: false, error});
        throw error;
      }
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      listeners.clear();
      participants.clear();
    }
  };
}
