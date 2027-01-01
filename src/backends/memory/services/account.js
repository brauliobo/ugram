import {BACKEND_EVENTS} from '@backend/contract/events';
import {buildService} from './helpers';
import {memoryNotificationModel, memoryPeerModel} from '../model/core';

export function createMemoryAccountService(store, events, context) {
  const notifySettings = new Map();

  return buildService('account', context, {
    updateNotifySettings: (target, settings = {}) => {
      const key = memoryNotificationModel.notifyPeerInputKey(target);
      const next = memoryNotificationModel.toPeerNotifySettings(settings);
      const peerId = target?.peer !== undefined ? memoryPeerModel.peerId(target.peer) : undefined;
      notifySettings.set(peerId ? `${key}:${peerId}` : key, next);
      if(peerId && store.dialogs.has(peerId)) {
        const muted = memoryNotificationModel.isMuted(next);
        const dialog = store.ensureDialog(peerId, {notifyMuted: muted});
        events.dispatch(BACKEND_EVENTS.DIALOG_NOTIFY_SETTINGS, dialog);
      }
      events.dispatch(BACKEND_EVENTS.NOTIFY_SETTINGS, Object.freeze({peer: target, notifySettings: next}));
    }
  });
}
