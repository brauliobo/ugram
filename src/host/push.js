import {requireHostProxy, subscribeTargetEvent} from '@/host/runtime';

export const push = Object.freeze({
  getKeyIds() {
    return requireHostProxy('push.getKeyIds').pushSingleManager.getKeysIdsBase64();
  },
  decrypt(payload, keyIdBase64) {
    return requireHostProxy('push.decrypt').pushSingleManager.decryptPush(payload, keyIdBase64);
  },
  fillObject(notificationData) {
    return requireHostProxy('push.fillObject').serviceMessagePort.invoke('fillPushObject', notificationData);
  },
  isRegistered() {
    return requireHostProxy('push.isRegistered').pushSingleManager.isRegistered();
  },
  onNotificationBuild(listener) {
    return subscribeTargetEvent(requireHostProxy('push.onNotificationBuild'), 'notificationBuild', listener);
  },
  registerDevice(tokenData) {
    return requireHostProxy('push.registerDevice').pushSingleManager.registerDevice(tokenData);
  },
  unregisterDevice(tokenData) {
    return requireHostProxy('push.unregisterDevice').pushSingleManager.unregisterDevice(tokenData);
  }
});

export default push;
