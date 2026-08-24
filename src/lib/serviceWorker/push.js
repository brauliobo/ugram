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
import { getCommonDatabaseState } from '@config/databases/state';
import { NOTIFICATION_BADGE_PATH, NOTIFICATION_ICON_PATH } from '@config/notifications';
import { IS_FIREFOX } from '@environment/userAgent';
import deepEqual from '@helpers/object/deepEqual';
import IDBStorage from '@lib/files/idb';
import { log, serviceMessagePort } from '@lib/serviceWorker/index.service';
import { CURRENT_ACCOUNT_QUERY_PARAM } from '@lib/accounts/constants';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import EncryptionKeyStore from '@lib/passcode/keyStore';
import pause from '@helpers/schedulers/pause';
import { getWindowClients } from '@helpers/context';
const ctx = self;
const defaultBaseUrl = location.protocol + '//' + location.hostname + location.pathname.split('/').slice(0, -1).join('/') + '/';
let localNotificationsAvailable = true;
class SomethingGetter {
    constructor(db, storeName, defaults) {
        this.defaults = defaults;
        this.cache = {};
        this.storage = new IDBStorage(db, storeName);
    }
    getDefault(key) {
        const callback = this.defaults[key];
        return typeof (callback) === 'function' ? callback() : callback;
    }
    get(key) {
        if (this.cache.hasOwnProperty(key)) {
            return this.cache[key];
        }
        const promise = this.storage.get(key);
        return promise.then((value) => value, () => undefined).then((value) => {
            if (this.cache.hasOwnProperty(key)) {
                return this.cache[key];
            }
            value !== null && value !== void 0 ? value : (value = this.getDefault(key));
            return this.cache[key] = value;
        });
    }
    getCached(key) {
        const value = this.get(key);
        if (value instanceof Promise) {
            throw 'no property';
        }
        return value;
    }
    set(key, value) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const cached = (_a = this.cache[key]) !== null && _a !== void 0 ? _a : this.defaults[key];
            if (deepEqual(cached, value)) {
                return;
            }
            this.cache[key] = value;
            try {
                this.storage.save(key, value);
            }
            catch (err) {
            }
        });
    }
}
const defaults = {
    push_mute_until: 0,
    push_lang: {
        push_message_nopreview: 'You have a new message',
        push_message_error: 'Telegram is syncing in the background...',
        push_action_mute1d: 'Mute for 24H',
        push_action_settings: 'Settings'
    },
    push_settings: {},
    push_accounts: {},
    push_keys_ids_base64: []
};
const getter = new SomethingGetter(getCommonDatabaseState(), 'session', defaults);
// fill cache
for (const i in defaults) {
    getter.get(i);
}
function handlePushNotificationObject(obj) {
    return __awaiter(this, void 0, void 0, function* () {
        const copy = JSON.parse(JSON.stringify(obj));
        log('push', copy);
        let fix = false, _lang;
        try {
            // * this should never happen, but just in case
            if (obj.mute === '1') {
                throw `supress push notification because obj.mute is 1`;
            }
            const [muteUntil, settings, lang, windowClients] = yield Promise.all([
                getter.get('push_mute_until'),
                getter.get('push_settings'),
                getter.get('push_lang'),
                getWindowClients()
            ]);
            _lang = lang;
            const nowTime = Date.now();
            if (userInvisibleIsSupported() &&
                muteUntil &&
                nowTime < muteUntil) {
                throw `supress push notification because mute for ${Math.ceil((muteUntil - nowTime) / 60000)} min`;
            }
            const hasActiveWindow = windowClients.length && localNotificationsAvailable;
            if (hasActiveWindow) {
                // fix = !windowClients.some((windowClient) => windowClient.focused);
                fix = false;
                throw 'supress push notification because some instance is alive';
            }
            const notificationPromise = fireNotification(obj, settings, lang);
            yield notificationPromise.catch((err) => {
                log.error('push notification error', err, copy);
                throw err;
            });
        }
        catch (err) {
            log(err);
            if (!fix) {
                return;
            }
            const tag = 'fix';
            const notificationPromise = ctx.registration.showNotification('Telegram Web', {
                body: _lang.push_message_error,
                icon: NOTIFICATION_ICON_PATH,
                tag,
                badge: NOTIFICATION_BADGE_PATH,
                silent: true
            });
            notificationPromise.then(() => {
                setTimeout(() => {
                    closeAllNotifications(tag);
                }, 2000);
            });
            return notificationPromise;
        }
    });
}
ctx.handlePushNotificationObject = handlePushNotificationObject;
function onPushEvent(event) {
    var _a;
    const obj = event.data.json();
    if (!('p' in obj)) {
        event.waitUntil(handlePushNotificationObject(obj));
        return;
    }
    const emptyNotification = {
        loc_key: '',
        loc_args: [],
        custom: {
            msg_id: ''
        },
        random_id: 0,
        description: '',
        title: '',
        mute: '0',
        user_id: 0,
        accountNumber: 1
    };
    log('encrypted push', obj);
    const { p } = obj;
    if (!p) {
        log('no p');
        event.waitUntil(handlePushNotificationObject(emptyNotification));
        return;
    }
    const keysIdsBase64 = getter.getCached('push_keys_ids_base64');
    const keyIndex = (_a = keysIdsBase64 === null || keysIdsBase64 === void 0 ? void 0 : keysIdsBase64.findIndex((key) => p.startsWith(key))) !== null && _a !== void 0 ? _a : -1;
    if (keyIndex === -1) {
        log('no key');
        event.waitUntil(handlePushNotificationObject(emptyNotification));
        return;
    }
    const keyIdBase64 = keysIdsBase64[keyIndex];
    emptyNotification.accountNumber = keyIndex + 1;
    emptyNotification.p = p;
    emptyNotification.keyIdBase64 = keyIdBase64;
    event.waitUntil(serviceMessagePort.invoke('decryptPush', { p, keyIdBase64 }, undefined, undefined, undefined, 1000)
        .catch((err) => {
        log.error('decryptPush error', err);
        return emptyNotification;
    })
        .then(handlePushNotificationObject));
}
function isPasscodeLocked() {
    return __awaiter(this, void 0, void 0, function* () {
        return Promise.race([
            pause(1000).then(() => undefined),
            Promise.all([
                DeferredIsUsingPasscode.isUsingPasscode(),
                EncryptionKeyStore.get()
            ]).then(([isUsingPasscode, encryptionKey]) => {
                return isUsingPasscode && !encryptionKey;
            })
        ]);
    });
}
function onNotificationClick(event) {
    const notification = event.notification;
    log('on notification click', notification);
    notification.close();
    const action = event.action;
    if (action === 'mute1d' && userInvisibleIsSupported()) {
        log('[SW] mute for 1d');
        getter.set('push_mute_until', Date.now() + 86400e3);
        return;
    }
    const data = notification.data;
    if (!data) {
        return;
    }
    const promise = Promise.all([
        ctx.clients.matchAll({ type: 'window' }),
        getter.get('push_settings'),
        getter.get('push_accounts'),
        isPasscodeLocked()
    ]).then(([clientList, settings, accounts, isLocked]) => {
        data.action = action;
        for (const _accountNumber in accounts) { // * find correct account number for this notification
            const accountNumber = +_accountNumber;
            if (accounts[accountNumber] === data.user_id) {
                data.accountNumber = accountNumber;
                break;
            }
        }
        pendingNotification = data;
        for (let i = 0; i < clientList.length; ++i) {
            const client = clientList[i];
            if (!('focus' in client)) {
                continue;
            }
            // * verify account number
            const url = new URL(client.url);
            if ((+url.searchParams.get(CURRENT_ACCOUNT_QUERY_PARAM) || 1) !== data.accountNumber) {
                continue;
            }
            client.focus();
            if (isLocked) { // * wait until app is unlocked
                return;
            }
            serviceMessagePort.invokeVoid('pushClick', pendingNotification, client);
            pendingNotification = undefined;
            return;
        }
        if (ctx.clients.openWindow) {
            const url = new URL(settings.baseUrl || defaultBaseUrl);
            if (data.accountNumber && data.accountNumber > 1) { // * set account number
                url.searchParams.set(CURRENT_ACCOUNT_QUERY_PARAM, data.accountNumber + '');
            }
            return ctx.clients.openWindow(url);
        }
    }).catch((error) => {
        log.error('Clients.matchAll error', error);
    });
    event.waitUntil(promise);
}
const notifications = new Set();
let pendingNotification;
function pushToNotifications(notification) {
    if (!notifications.has(notification)) {
        notifications.add(notification);
        // @ts-ignore
        notification.onclose = onCloseNotification;
    }
}
function onCloseNotification(event) {
    removeFromNotifications(event.notification);
}
function removeFromNotifications(notification) {
    notifications.delete(notification);
}
export function closeAllNotifications(tag) {
    for (const notification of notifications) {
        try {
            if (tag && notification.tag !== tag) {
                continue;
            }
            notification.close();
            notifications.delete(notification);
        }
        catch (e) { }
    }
    let promise;
    if ('getNotifications' in ctx.registration) {
        promise = ctx.registration.getNotifications({ tag }).then((notifications) => {
            for (let i = 0, len = notifications.length; i < len; ++i) {
                try {
                    notifications[i].close();
                }
                catch (e) { }
            }
        }).catch((error) => {
            log.error('Offline register SW error', error);
        });
    }
    else {
        promise = Promise.resolve();
    }
    return promise;
}
function userInvisibleIsSupported() {
    return IS_FIREFOX;
}
export function fillPushObject(obj) {
    let peerId;
    if (obj.custom) {
        if (obj.custom.channel_id) {
            peerId = '' + -obj.custom.channel_id;
        }
        else if (obj.custom.chat_id) {
            peerId = '' + -obj.custom.chat_id;
        }
        else {
            peerId = obj.custom.from_id || '';
        }
    }
    obj.custom.peerId = '' + peerId;
    return obj;
}
function fireNotification(obj, settings, lang) {
    obj = fillPushObject(obj);
    const peerId = obj.custom.peerId;
    let title = obj.title || 'Telegram';
    let body = obj.description || '';
    let tag = 'peer' + peerId;
    const messageKey = peerId + '_' + obj.custom.msg_id;
    if (ignoreMessages.has(messageKey)) {
        const error = 'ignoring push';
        log.warn(error, obj);
        ignoreMessages.delete(messageKey);
        throw error;
    }
    if ((settings === null || settings === void 0 ? void 0 : settings.nopreview) || !obj.loc_key) {
        title = 'Telegram';
        body = lang.push_message_nopreview;
        tag = 'unknown_peer';
    }
    const actions = [
        userInvisibleIsSupported() && {
            action: 'mute1d',
            title: lang.push_action_mute1d
        } /* , {
        action: 'push_settings',
        title: lang.push_action_settings || 'Settings'
      } */
    ];
    const notificationOptions = {
        body,
        icon: NOTIFICATION_ICON_PATH,
        tag,
        data: obj,
        actions: actions.filter(Boolean),
        badge: NOTIFICATION_BADGE_PATH,
        silent: obj.custom.silent === '1'
    };
    log('show notify', title, body, obj, notificationOptions);
    const notificationPromise = ctx.registration.showNotification(title, notificationOptions);
    return notificationPromise.catch((error) => {
        log.error('show notification promise error', error);
        throw error;
    });
}
export function canSaveAccounts() {
    return __awaiter(this, void 0, void 0, function* () {
        const [isUsingPasscode /* , encryptionKey */] = yield Promise.all([
            DeferredIsUsingPasscode.isUsingPasscode() /* ,
            EncryptionKeyStore.get() */
        ]);
        // * if no passcode or app is unlocked
        return !isUsingPasscode /*  || !!encryptionKey */;
    });
}
export function onPing(payload, source) {
    return __awaiter(this, void 0, void 0, function* () {
        localNotificationsAvailable = payload.localNotifications;
        if (pendingNotification && source) {
            serviceMessagePort.invokeVoid('pushClick', pendingNotification, source);
            pendingNotification = undefined;
        }
        if (payload.lang) {
            getter.set('push_lang', payload.lang);
        }
        if (payload.settings) {
            getter.set('push_settings', payload.settings);
        }
        const canSave = yield canSaveAccounts();
        getter.set('push_accounts', (canSave && payload.accounts) || defaults.push_accounts);
        getter.set('push_keys_ids_base64', payload.keysIdsBase64 || defaults.push_keys_ids_base64);
    });
}
export function resetPushAccounts() {
    getter.set('push_accounts', defaults.push_accounts);
}
const ignoreMessages = new Map();
export function onShownNotification(payload) {
    ignoreMessages.set(payload, Date.now());
}
setInterval(() => {
    const time = Date.now();
    ignoreMessages.forEach((_time, key) => {
        if ((time - _time) > 30e3) {
            ignoreMessages.delete(key);
        }
    });
}, 30 * 60e3);
ctx.addEventListener('notificationclick', onNotificationClick);
ctx.addEventListener('notificationclose', onCloseNotification);
ctx.addEventListener('push', onPushEvent);
