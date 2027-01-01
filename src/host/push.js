import {requireHostProxy, subscribeTargetEvent} from '@/host/runtime';

export const push = Object.freeze({
  getKeyIds() {
    return requireHostProxy('push.getKeyIds').pushSingleManager.getKeysIdsBase64();
  },
  isAvailable() {
    return requireHostProxy('push.isAvailable').browserPush.isAvailable;
  },
  getSubscription() {
    return requireHostProxy('push.getSubscription').browserPush.getSubscription();
  },
  subscribe() {
    return requireHostProxy('push.subscribe').browserPush.subscribe();
  },
  unsubscribe() {
    return requireHostProxy('push.unsubscribe').browserPush.unsubscribe();
  },
  setSettings(settings) {
    requireHostProxy('push.setSettings').browserPush.setSettings(settings);
  },
  hideNotifications() {
    requireHostProxy('push.hideNotifications').browserPush.hidePushNotifications();
  },
  onNotificationClick(listener) {
    return subscribeTargetEvent(requireHostProxy('push.onNotificationClick').browserPush, 'push_notification_click', listener);
  },
  ignoreMessage(peerId, mid) {
    requireHostProxy('push.ignoreMessage').browserPush.ignorePushByMid(peerId, mid);
  },
  start() {
    requireHostProxy('push.start').browserPush.start();
  },
  setLocalNotificationsDisabled() {
    requireHostProxy('push.setLocalNotificationsDisabled').browserPush.setLocalNotificationsDisabled();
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
