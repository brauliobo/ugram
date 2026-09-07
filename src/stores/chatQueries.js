import {defineSwrQuery} from '@stores/swr';
import rootScope from '@lib/rootScope';

export const globalPrivacyStore = defineSwrQuery({
  get: () => rootScope.managers.appPrivacyManager.getGlobalPrivacySettings(),
  key: () => 'global',
  name: 'globalPrivacy',
  subscribe: (invalidate) => rootScope.addEventListener('global_privacy_update', () => invalidate('global'))
});

export const scheduledMessagesStore = defineSwrQuery({
  get: (peerId) => rootScope.managers.appMessagesManager.getScheduledMessages(peerId),
  key: (peerId) => peerId,
  name: 'scheduledMessages',
  subscribe: (invalidate) => {
    const listener = (payload) => invalidate(payload.peerId ?? payload);
    rootScope.addEventListener('scheduled_new', listener);
    rootScope.addEventListener('scheduled_delete', listener);
    return () => {
      rootScope.removeEventListener('scheduled_new', listener);
      rootScope.removeEventListener('scheduled_delete', listener);
    };
  }
});

export const peerSettingsStore = defineSwrQuery({
  get: (peerId) => rootScope.managers.appProfileManager.getPeerSettings(peerId),
  key: (peerId) => peerId,
  name: 'peerSettings',
  subscribe: (invalidate) => {
    const listener = ({peerId}) => invalidate(peerId);
    rootScope.addEventListener('peer_settings', listener);
    return () => rootScope.removeEventListener('peer_settings', listener);
  }
});

export const getGlobalPrivacyAccessor = () => globalPrivacyStore.getAccessor('global');
export const getCachedGlobalPrivacy = () => globalPrivacyStore.getCached('global');
export const getScheduledMessagesAccessor = (peerId) => scheduledMessagesStore.getAccessor(peerId);
export const getCachedScheduledMessages = (peerId) => scheduledMessagesStore.getCached(peerId);
export const getPeerSettingsAccessor = (peerId) => peerSettingsStore.getAccessor(peerId);
export const getCachedPeerSettings = (peerId) => peerSettingsStore.getCached(peerId);
