import {defineSwrQuery} from '@stores/swr';
import backend, {BACKEND_EVENTS} from '@backend';

export const globalPrivacyStore = defineSwrQuery({
  get: () => backend.privacy.getGlobalPrivacySettings(),
  key: () => 'global',
  name: 'globalPrivacy',
  subscribe: (invalidate) => backend.events.on(BACKEND_EVENTS.GLOBAL_PRIVACY_UPDATE, () => invalidate('global'))
});

export const scheduledMessagesStore = defineSwrQuery({
  get: (peerId) => backend.messages.getScheduledMessages(peerId),
  key: (peerId) => peerId,
  name: 'scheduledMessages',
  subscribe: (invalidate) => {
    const listener = (payload) => invalidate(payload.peerId ?? payload);
    const unsubNew = backend.events.on(BACKEND_EVENTS.SCHEDULED_NEW, listener);
    const unsubDelete = backend.events.on(BACKEND_EVENTS.SCHEDULED_DELETE, listener);
    return () => {
      unsubNew();
      unsubDelete();
    };
  }
});

export const peerSettingsStore = defineSwrQuery({
  get: (peerId) => backend.profile.getPeerSettings(peerId),
  key: (peerId) => peerId,
  name: 'peerSettings',
  subscribe: (invalidate) => backend.events.on(BACKEND_EVENTS.PEER_SETTINGS, ({peerId}) => invalidate(peerId))
});

export const getGlobalPrivacyAccessor = () => globalPrivacyStore.getAccessor('global');
export const getCachedGlobalPrivacy = () => globalPrivacyStore.getCached('global');
export const getScheduledMessagesAccessor = (peerId) => scheduledMessagesStore.getAccessor(peerId);
export const getCachedScheduledMessages = (peerId) => scheduledMessagesStore.getCached(peerId);
export const getPeerSettingsAccessor = (peerId) => peerSettingsStore.getAccessor(peerId);
export const getCachedPeerSettings = (peerId) => peerSettingsStore.getCached(peerId);
