import {BackendErrorKind} from '@backend/model';
import {isUsernameValid} from '@lib/richTextProcessor/validators';
import backend from '@backend';

export async function loadEditBotData(payload) {
  const botId = payload.peerId.toUserId();
  const [bioMaxLength, user, botInfo, joinedCommunities, full, availability] = await Promise.all([
    Promise.resolve(payload.bioMaxLength),
    backend.peers.get(payload.peerId),
    backend.bots.getInfo(botId),
    backend.communities.getJoinedCommunities().catch(() => []),
    backend.profile.getFull({peerId: payload.peerId}),
    backend.supports('payments.stars') && backend.session.getAvailability()
  ]);

  const verifier = backend.model.peer.botProfile(backend.model.peer.botInfos(full)[0])?.verifier;
  return {affiliateSetup: availability?.affiliateSetup, botId, peerId: payload.peerId, bioMaxLength, user, botInfo, joinedCommunities, verifier};
}

export function isEditBotProfileChanged(draft, data) {
  return draft.firstName !== backend.model.peer.firstName(data.user) || draft.about !== (data.botInfo.about || '');
}

export function isEditBotDirty(draft, data, usernameChanged, hasAvatarPreview) {
  return isEditBotProfileChanged(draft, data) || usernameChanged || hasAvatarPreview;
}

export function createEditBotUsernameController(options) {
  let disposed = false;
  let requestId = 0;
  let timer;
  let snapshot = {value: options.originalValue, status: 'neutral', canChange: false};
  const listeners = new Set();
  const emit = () => {
    if(!disposed) listeners.forEach((listener) => listener(snapshot));
  };
  const update = (next) => {
    snapshot = {...snapshot, ...next};
    emit();
  };

  async function check(username, currentRequestId) {
    try {
      const available = await options.checkUsername(username);
      if(disposed || currentRequestId !== requestId || snapshot.value !== username) return;
      update({status: available ? 'available' : 'taken', canChange: available, errorKind: undefined});
    } catch(error) {
      if(disposed || currentRequestId !== requestId || snapshot.value !== username) return;
      const errorKind = backend.model.error.kind(error);
      update({
        status: errorKind === BackendErrorKind.HANDLE_FOR_SALE ? 'purchasable' : 'invalid',
        canChange: false,
        errorKind
      });
    }
  }

  return {
    setValue(value) {
      if(disposed) return;
      clearTimeout(timer);
      const currentRequestId = ++requestId;
      if(value === options.originalValue) {
        update({value, status: 'neutral', canChange: false, errorKind: undefined});
        return;
      }
      if(!value) {
        update({value, status: 'neutral', canChange: true, errorKind: undefined});
        return;
      }
      if(!isUsernameValid(value)) {
        update({value, status: 'invalid', canChange: false, errorKind: BackendErrorKind.INVALID_HANDLE});
        return;
      }
      update({value, status: 'checking', canChange: false, errorKind: undefined});
      timer = setTimeout(() => void check(value, currentRequestId), options.debounceMs ?? 150);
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

export function getEditBotUsernames(user) {
  return (user.usernames || []).map((username) => ({
    username: username.username,
    editable: backend.model.peer.isUsernameEditable(username),
    active: backend.model.peer.isUsernameActive(username)
  }));
}

export function createEditBotUsernamesController(options) {
  let disposed = false;
  return {
    async toggle(username) {
      if(disposed || username.editable) return false;
      const active = !username.active;
      try {
        await options.confirm({
          titleLangKey: username.active ? 'UsernameDeactivateLink' : 'UsernameActivateLink',
          descriptionLangKey: username.active ? 'UsernameDeactivateLinkBotMessage' : 'UsernameActivateLinkBotMessage',
          button: {langKey: username.active ? 'Hide' : 'Show'}
        });
      } catch{
        return false;
      }
      try {
        await backend.usernames.toggle({
          peerId: options.peerId,
          username: username.username,
          active
        });
        return true;
      } catch(error) {
        options.onError(error);
        return false;
      }
    },
    async reorder(usernames) {
      if(disposed) return false;
      try {
        await backend.usernames.reorder({
          peerId: options.peerId,
          order: usernames.filter((username) => username.active).map((username) => username.username)
        });
        return true;
      } catch(error) {
        options.onError(error);
        return false;
      }
    },
    dispose() {
      disposed = true;
    }
  };
}

export function createEditBotCommunityController(options) {
  let disposed = false;
  let snapshot = {
    communities: options.data.joinedCommunities,
    linkedCommunityId: backend.model.peer.linkedCommunityId(options.data.user),
    loading: false,
    removing: false
  };
  const listeners = new Set();
  const emit = () => {
    if(!disposed) listeners.forEach((listener) => listener(snapshot));
  };
  const update = (next) => {
    snapshot = {...snapshot, ...next};
    emit();
  };

  return {
    async load() {
      const communityId = snapshot.linkedCommunityId;
      if(disposed || !communityId) return;
      update({loading: true});
      const hasCommunity = snapshot.communities.some((community) => community.id.toChatId() === communityId);
      try {
        const communities = hasCommunity ? snapshot.communities :
          await backend.communities.getJoinedCommunities(true);
        if(disposed) return;
        update({communities, loading: false});
        void Promise.resolve(backend.profile.getFull({peerId: communityId.toPeerId(true)})).catch(() => undefined);
      } catch(error) {
        if(!disposed) update({loading: false, error});
      }
    },
    async remove() {
      const communityId = snapshot.linkedCommunityId;
      if(disposed || !communityId || snapshot.removing) return false;
      try {
        await options.confirm({
          titleLangKey: 'Community.RemoveBot',
          descriptionLangKey: 'Community.RemoveConfirm',
          descriptionLangArgs: [backend.model.peer.firstName(options.data.user)],
          button: {langKey: 'Remove', isDanger: true}
        });
      } catch{
        return false;
      }
      update({removing: true});
      try {
        await backend.communities.togglePeerLink({
          communityId,
          peerId: options.data.peerId,
          action: 'deleted'
        });
        if(disposed) return false;
        update({linkedCommunityId: undefined, removing: false});
        options.notify('Community.BotRemoved');
        return true;
      } catch(error) {
        if(!disposed) {
          update({removing: false});
          options.onError(error);
        }
        return false;
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}

export function createEditBotController(options) {
  let saving = false;
  let disposed = false;
  return {
    isSaving: () => saving,
    async save(saveOptions) {
      if(disposed || saving || !isEditBotDirty(
        saveOptions.draft,
        options.data,
        saveOptions.usernameChanged,
        !!saveOptions.uploadAvatar
      )) return false;
      saving = true;
      const operations = [backend.bots.setInfo({
        botPeerId: options.data.botId,
        name: saveOptions.draft.firstName,
        about: saveOptions.draft.about
      })];
      if(saveOptions.uploadAvatar) {
        const {file: fileFn, video: videoFn, videoStartTs} = saveOptions.uploadAvatar;
        operations.push(Promise.all([fileFn(), videoFn?.()]).then(([file, video]) => {
          return backend.profile.uploadPhoto({
            file,
            video,
            videoStartTs,
            botId: options.data.botId
          });
        }));
      }
      if(saveOptions.usernameChanged) {
        operations.push(backend.usernames.update({username: saveOptions.username}));
      }
      try {
        await Promise.all(operations);
        if(!disposed) options.close();
        return true;
      } catch(error) {
        if(!disposed) options.onError?.(error);
        return false;
      } finally {
        saving = false;
      }
    },
    dispose() {
      disposed = true;
    }
  };
}
