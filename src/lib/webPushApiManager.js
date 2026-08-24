/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { MOUNT_CLASS_TO } from '@config/debug';
import { logger } from '@lib/logger';
import I18n from '@lib/langPack';
import { IS_MOBILE } from '@environment/userAgent';
import copy from '@helpers/object/copy';
import singleInstance from '@lib/singleInstance';
import EventListenerBase from '@helpers/eventListenerBase';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import AccountController from '@lib/accounts/accountController';
import App from '@config/app';
import apiManagerProxy from '@lib/apiManagerProxy';
import appNavigationController from '@components/appNavigationController';
import Modes from '@config/modes';
const PING_PUSH_INTERVAL = 10000;
export class WebPushApiManager extends EventListenerBase {
    constructor() {
        super(false);
        this.isAvailable = true;
        this.localNotificationsAvailable = true;
        this.settings = {};
        this.isFirefox = navigator.userAgent.toLowerCase().indexOf('firefox') > -1;
        this.userVisibleOnly = this.isFirefox ? false : true;
        this.log = logger('PUSH-API');
        this.subscribe = () => {
            if (!this.isAvailable) {
                return;
            }
            this.log('subscribing');
            return navigator.serviceWorker.ready.then((reg) => {
                return reg.pushManager.subscribe({
                    userVisibleOnly: this.userVisibleOnly,
                    applicationServerKey: App.pushServerKey
                }).then((subscription) => {
                    this.log('subscribed');
                    return this.makeTokenData(subscription);
                }).catch((e) => {
                    if (Notification.permission === 'denied') {
                        this.log('permission for Notifications was denied');
                    }
                    else {
                        this.log('unable to subscribe to push.', e);
                        if (!this.userVisibleOnly) {
                            this.userVisibleOnly = true;
                            return new Promise((resolve) => setTimeout(resolve, 0)).then(this.subscribe);
                        }
                    }
                });
            });
        };
        this.isAliveNotify = () => __awaiter(this, void 0, void 0, function* () {
            if (!this.isAvailable || singleInstance.deactivatedReason) {
                return;
            }
            this.settings.baseUrl = (location.href || '').replace(/#.*$/, '');
            const lang = {};
            const ACTIONS_LANG_MAP = {
                push_action_mute1d: IS_MOBILE ? 'PushNotification.Action.Mute1d.Mobile' : 'PushNotification.Action.Mute1d',
                push_action_settings: IS_MOBILE ? 'PushNotification.Action.Settings.Mobile' : 'PushNotification.Action.Settings',
                push_message_nopreview: 'PushNotification.Message.NoPreview',
                push_message_error: 'PushNotification.Message.Refreshing'
            };
            for (const action in ACTIONS_LANG_MAP) {
                lang[action] = I18n.format(ACTIONS_LANG_MAP[action], true);
            }
            const accounts = {};
            const [userIds, keysIdsBase64] = yield Promise.all([
                AccountController.getUserIds(),
                apiManagerProxy.pushSingleManager.getKeysIdsBase64()
            ]);
            userIds.forEach((userId, accountNumber) => {
                accounts[(accountNumber + 1)] = userId;
            });
            const payload = {
                localNotifications: this.localNotificationsAvailable,
                lang: lang,
                settings: this.settings,
                accounts,
                keysIdsBase64
            };
            this.serviceMessagePort.invokeVoid('pushPing', payload);
            this.isAliveTO = setTimeout(this.isAliveNotify, PING_PUSH_INTERVAL);
        });
        if (!('PushManager' in window) ||
            !('Notification' in window) ||
            !('serviceWorker' in navigator) ||
            Modes.noServiceWorker) {
            this.log.warn('push messaging is not supported.');
            this.isAvailable = false;
            this.localNotificationsAvailable = false;
        }
        if (this.isAvailable && Notification.permission === 'denied') {
            this.log.warn('the user has blocked notifications.');
        }
    }
    start() {
        this.setUpServiceWorkerChannel();
    }
    setLocalNotificationsDisabled() {
        this.localNotificationsAvailable = false;
    }
    getSubscription() {
        if (!this.isAvailable) {
            return;
        }
        return navigator.serviceWorker.ready.then((reg) => {
            return reg.pushManager.getSubscription().then((subscription) => {
                return this.makeTokenData(subscription);
            }).catch((err) => {
                this.log.error('error during getSubscription()', err);
            });
        });
    }
    unsubscribe() {
        if (!this.isAvailable) {
            return;
        }
        this.log('unsubscribing');
        return navigator.serviceWorker.ready.then((reg) => {
            return reg.pushManager.getSubscription().then((subscription) => {
                if (!subscription) {
                    this.log('no subscription to unsubscribe from');
                    return;
                }
                subscription.unsubscribe().then(() => {
                    this.log('unsubscribed');
                }).catch((e) => {
                    this.log.error('unsubscription error: ', e);
                });
            }).catch((e) => {
                this.log.error('error thrown while unsubscribing from ' +
                    'push messaging.', e);
            });
        });
    }
    setSettings(newSettings) {
        this.settings = copy(newSettings);
        clearTimeout(this.isAliveTO);
        this.isAliveNotify();
    }
    hidePushNotifications() {
        if (!this.isAvailable) {
            return;
        }
        this.serviceMessagePort.invokeVoid('notificationsClear', undefined);
    }
    setUpServiceWorkerChannel() {
        if (!this.isAvailable) {
            return;
        }
        this.serviceMessagePort.addEventListener('pushClick', (payload) => {
            if (singleInstance.deactivatedReason) {
                appNavigationController.reload();
                return;
            }
            this.dispatchEvent('push_notification_click', payload);
        });
        navigator.serviceWorker.ready.then(this.isAliveNotify);
    }
    makeTokenData(subscription) {
        if (!subscription) {
            return;
        }
        const subscriptionObj = subscription.toJSON();
        if (!subscriptionObj ||
            !subscriptionObj.endpoint ||
            !subscriptionObj.keys ||
            !subscriptionObj.keys.p256dh ||
            !subscriptionObj.keys.auth) {
            this.log.warn('invalid push subscription', subscriptionObj);
            this.isAvailable = false;
            throw new Error('invalid push subscription');
        }
        subscriptionObj.vapid = true;
        return {
            tokenType: 10,
            tokenValue: JSON.stringify(subscriptionObj)
        };
    }
    ignorePushByMid(peerId, mid) {
        if (!this.isAvailable) {
            return;
        }
        this.serviceMessagePort.invokeVoid('shownNotification', peerId + '_' + getServerMessageId(mid));
    }
}
const webPushApiManager = new WebPushApiManager();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.webPushApiManager = webPushApiManager);
export default webPushApiManager;
