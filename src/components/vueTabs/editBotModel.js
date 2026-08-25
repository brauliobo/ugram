import {isUsernameValid} from '@lib/richTextProcessor/validators';

export async function loadEditBotData(payload, managers) {
  const botId = payload.peerId.toUserId();
  const [bioMaxLength, user, botInfo, joinedCommunities] = await Promise.all([
    Promise.resolve(payload.bioMaxLength),
    managers.appUsersManager.getUser(botId),
    managers.appProfileManager.getBotInfo(botId),
    managers.appCommunitiesManager.getJoinedCommunities().catch(() => [])
  ]);

  return {botId, peerId: payload.peerId, bioMaxLength, user, botInfo, joinedCommunities};
}

export function isEditBotProfileChanged(draft, data) {
  return draft.firstName !== data.user.first_name || draft.about !== (data.botInfo.about || '');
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
      update({status: available ? 'available' : 'taken', canChange: available, errorType: undefined});
    } catch(error) {
      if(disposed || currentRequestId !== requestId || snapshot.value !== username) return;
      update({
        status: error?.type === 'USERNAME_PURCHASE_AVAILABLE' ? 'purchasable' : 'invalid',
        canChange: false,
        errorType: error?.type
      });
    }
  }

  return {
    setValue(value) {
      if(disposed) return;
      clearTimeout(timer);
      const currentRequestId = ++requestId;
      if(value === options.originalValue) {
        update({value, status: 'neutral', canChange: false, errorType: undefined});
        return;
      }
      if(!value) {
        update({value, status: 'neutral', canChange: true, errorType: undefined});
        return;
      }
      if(!isUsernameValid(value)) {
        update({value, status: 'invalid', canChange: false, errorType: 'USERNAME_INVALID'});
        return;
      }
      update({value, status: 'checking', canChange: false, errorType: undefined});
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
    editable: !!username.pFlags.editable,
    active: !!username.pFlags.active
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
        await options.managers.appUsernamesManager.toggleUsername({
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
        await options.managers.appUsernamesManager.reorderUsernames({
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
    linkedCommunityId: options.data.user.linked_community_id?.toChatId(),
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
          await options.managers.appCommunitiesManager.getJoinedCommunities(true);
        if(disposed) return;
        update({communities, loading: false});
        void Promise.resolve(options.managers.appProfileManager.getChatFull(communityId)).catch(() => undefined);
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
          descriptionLangArgs: [options.data.user.first_name],
          button: {langKey: 'Remove', isDanger: true}
        });
      } catch{
        return false;
      }
      update({removing: true});
      try {
        await options.managers.appCommunitiesManager.togglePeerLink({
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
      const operations = [options.managers.appProfileManager.setBotInfo(
        options.data.botId,
        saveOptions.draft.firstName,
        saveOptions.draft.about
      )];
      if(saveOptions.uploadAvatar) {
        const {file: fileFn, video: videoFn, videoStartTs} = saveOptions.uploadAvatar;
        operations.push(Promise.all([fileFn(), videoFn?.()]).then(([file, video]) => {
          return options.managers.appProfileManager.uploadProfilePhoto({
            file,
            video,
            videoStartTs,
            botId: options.data.botId
          });
        }));
      }
      if(saveOptions.usernameChanged) {
        operations.push(options.managers.appUsersManager.updateUsername(saveOptions.username));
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
