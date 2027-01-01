/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import tsNow from '@helpers/tsNow';
import isMuted from '@appManagers/utils/notify/isMuted';
import { MUTE_UNTIL } from '@appManagers/constants';
import throttle from '@helpers/schedulers/throttle';
import convertInputKeyToKey from '@helpers/string/convertInputKeyToKey';
import { AppManager } from '@appManagers/manager';
import ctx from '@environment/ctx';
import assumeType from '@helpers/assumeType';
import appTabsManager from '@appManagers/appTabsManager';
import commonStateStorage from '@lib/commonStateStorage';
import {isTransportOffline} from '@/ugram/storage/offlineOutbox';
export class AppNotificationsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.peerSettings = {
            notifyPeer: {},
            notifyCommunity: {},
            notifyUsers: null,
            notifyChats: null,
            notifyBroadcasts: null,
            notifyForumTopic: {}
        };
        this.checkMuteUntil = () => {
            if (this.checkMuteUntilTimeout !== undefined) {
                clearTimeout(this.checkMuteUntilTimeout);
                this.checkMuteUntilTimeout = undefined;
            }
            const timestamp = tsNow(true);
            let closestMuteUntil = MUTE_UNTIL;
            const p = (peerNotifySettings) => {
                if (peerNotifySettings instanceof Promise) {
                    return false;
                }
                const muteUntil = peerNotifySettings.mute_until;
                if (!muteUntil) {
                    return false;
                }
                if (muteUntil <= timestamp) {
                    // ! do not delete it because peer's unique settings will be overwritten in getPeerLocalSettings with type's settings
                    peerNotifySettings.mute_until = 0;
                    return true;
                }
                else if (muteUntil < closestMuteUntil) {
                    closestMuteUntil = muteUntil;
                }
                return false;
            };
            [
                'notifyPeer',
                'notifyForumTopic'
            ].forEach((typeKey) => {
                for (const key in this.peerSettings[typeKey]) {
                    const peerNotifySettings = this.peerSettings[typeKey][key];
                    if (p(peerNotifySettings)) {
                        const [peerId, topicId] = key.split('_');
                        const peer = this.appPeersManager.getOutputPeer(peerId.toPeerId());
                        this.apiUpdatesManager.saveUpdate({
                            _: 'updateNotifySettings',
                            peer: topicId ? {
                                _: 'notifyForumTopic',
                                peer,
                                top_msg_id: +topicId
                            } : {
                                _: 'notifyPeer',
                                peer
                            },
                            notify_settings: peerNotifySettings
                        });
                    }
                }
            });
            for (const communityId in this.peerSettings.notifyCommunity) {
                const peerNotifySettings = this.peerSettings.notifyCommunity[communityId];
                if (p(peerNotifySettings)) {
                    this.apiUpdatesManager.saveUpdate({
                        _: 'updateNotifySettings',
                        peer: {
                            _: 'notifyCommunity',
                            community_id: communityId
                        },
                        notify_settings: peerNotifySettings
                    });
                }
            }
            const timeout = Math.min(1800e3, (closestMuteUntil - timestamp) * 1000);
            this.checkMuteUntilTimeout = ctx.setTimeout(this.checkMuteUntil, timeout);
        };
        this.onUpdateNotifySettings = (update) => {
            const { peer } = update;
            const isTopic = peer._ === 'notifyForumTopic';
            const isPeerType = peer._ === 'notifyPeer' || isTopic;
            const isCommunity = peer._ === 'notifyCommunity';
            const peerId = isPeerType && this.appPeersManager.getPeerId(peer.peer);
            const communityId = isCommunity ? peer.community_id : undefined;
            const key = !isPeerType && !isCommunity ? peer._ : undefined;
            const threadId = isTopic ? this.appMessagesIdsManager.generateMessageId(peer.top_msg_id, peer.peer.channel_id) : undefined;
            this.savePeerSettings({
                key,
                peerId,
                communityId,
                threadId,
                settings: update.notify_settings
            });
            if (communityId) {
                this.appCommunitiesManager.saveCommunityNotifySettings(communityId.toChatId(), update.notify_settings);
                const dialogs = this.dialogsStorage.getFolderDialogs(0)
                    .concat(this.dialogsStorage.getFolderDialogs(1));
                dialogs.forEach((dialog) => {
                    if (dialog._ === 'dialog' &&
                        String(this.getLinkedCommunityId(dialog.peerId)) === String(communityId)) {
                        this.rootScope.dispatchEvent('dialog_notify_settings', dialog);
                    }
                });
            }
            this.rootScope.dispatchEvent('notify_settings', update);
        };
    }
    after() {
        this.checkMuteUntilThrottled = throttle(this.checkMuteUntil, 1000, false);
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateNotifySettings: this.onUpdateNotifySettings
        });
        return this.appStateManager.getState().then((state) => {
            if (state.notifySettings) {
                for (const key in state.notifySettings) {
                    assumeType(key);
                    this.savePeerSettings({
                        key,
                        settings: state.notifySettings[key]
                    });
                }
            }
        });
    }
    getNotifySettings(peer) {
        let key = convertInputKeyToKey(peer._);
        let obj = this.peerSettings[key];
        let peerId;
        let communityId;
        let threadId;
        if (peer._ === 'inputNotifyPeer') {
            peerId = key = this.appPeersManager.getPeerId(peer.peer);
            obj = obj[key];
        }
        else if (peer._ === 'inputNotifyForumTopic') {
            peerId = this.appPeersManager.getPeerId(peer.peer);
            threadId = this.appMessagesIdsManager.generateMessageId(peer.top_msg_id, peer.peer.channel_id);
            key = this.getPeerKey(peerId, threadId);
            obj = obj[key];
        }
        else if (peer._ === 'inputNotifyCommunity') {
            communityId = key = peer.community.channel_id;
            obj = this.peerSettings.notifyCommunity[key];
        }
        if (obj) {
            return obj;
        }
        const container = peerId ?
            this.peerSettings[threadId ? 'notifyForumTopic' : 'notifyPeer'] :
            communityId ?
                this.peerSettings.notifyCommunity :
                this.peerSettings;
        return container[key] = this.apiManager.invokeApi('account.getNotifySettings', { peer })
            .then((settings) => {
            this.savePeerSettings({
                key,
                peerId,
                communityId,
                threadId,
                settings
            });
            return settings;
        }, (error) => {
            delete container[key];
            throw error;
        });
    }
    getNotifyPeerTypeSettings() {
        if (this.getNotifyPeerTypePromise)
            return this.getNotifyPeerTypePromise;
        const promises = [
            'inputNotifyBroadcasts',
            'inputNotifyUsers',
            'inputNotifyChats'
        ]
            .map((inputKey) => {
            return this.getNotifySettings({ _: inputKey });
        });
        return this.getNotifyPeerTypePromise = Promise.all(promises);
    }
    getNotifyExceptions({ compareSound = false, compareStories = false, peerId } = {}) {
        const params = {
            compare_sound: compareSound || undefined,
            compare_stories: compareStories || undefined,
            peer: peerId ? {
                _: 'inputNotifyPeer',
                peer: this.appPeersManager.getInputPeerById(peerId)
            } : undefined
        };
        return this.apiManager.invokeApi('account.getNotifyExceptions', params).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates);
            return updates;
        });
    }
    async resetNotifySettings() {
        const result = await this.apiManager.invokeApi('account.resetNotifySettings');
        if (result && result._ === 'boolFalse') {
            return result;
        }
        this.peerSettings = {
            notifyPeer: {},
            notifyCommunity: {},
            notifyUsers: null,
            notifyChats: null,
            notifyBroadcasts: null,
            notifyForumTopic: {}
        };
        this.getNotifyPeerTypePromise = undefined;
        this.notifyContactsSignUp = undefined;
        this.reactionsNotifySettings = undefined;
        this.rootScope.dispatchEvent('notify_settings_reset');
        return result;
    }
    generateLocalNotifySettingsUpdate(peer, settings) {
        const notifyPeer = peer._ === 'inputNotifyCommunity' ? {
            _: 'notifyCommunity',
            community_id: peer.community.channel_id
        } : Object.assign(Object.assign({}, peer), { _: convertInputKeyToKey(peer._) });
        this.apiUpdatesManager.processLocalUpdate({
            _: 'updateNotifySettings',
            peer: notifyPeer,
            notify_settings: Object.assign(Object.assign({}, settings), { _: 'peerNotifySettings' })
        });
    }
    getCachedNotifySettings(peer) {
        const key = convertInputKeyToKey(peer._);
        if(peer._ === 'inputNotifyPeer') {
            return this.peerSettings.notifyPeer[this.appPeersManager.getPeerId(peer.peer)];
        }
        if(peer._ === 'inputNotifyForumTopic') {
            const peerId = this.appPeersManager.getPeerId(peer.peer);
            const threadId = this.appMessagesIdsManager.generateMessageId(peer.top_msg_id, peer.peer.channel_id);
            return this.peerSettings.notifyForumTopic[this.getPeerKey(peerId, threadId)];
        }
        if(peer._ === 'inputNotifyCommunity') {
            return this.peerSettings.notifyCommunity[peer.community.channel_id];
        }
        return this.peerSettings[key];
    }
    clearCachedNotifySettings(peer) {
        if(peer._ === 'inputNotifyPeer') {
            delete this.peerSettings.notifyPeer[this.appPeersManager.getPeerId(peer.peer)];
        }
        else if(peer._ === 'inputNotifyForumTopic') {
            const peerId = this.appPeersManager.getPeerId(peer.peer);
            const threadId = this.appMessagesIdsManager.generateMessageId(peer.top_msg_id, peer.peer.channel_id);
            delete this.peerSettings.notifyForumTopic[this.getPeerKey(peerId, threadId)];
        }
        else if(peer._ === 'inputNotifyCommunity') {
            delete this.peerSettings.notifyCommunity[peer.community.channel_id];
        }
        else {
            this.peerSettings[convertInputKeyToKey(peer._)] = null;
        }
    }
    updateNotifySettings(peer, settings) {
        // this.savePeerSettings(peerId, settings);
        /* const inputSettings: InputPeerNotifySettings = copy(settings) as any;
        inputSettings._ = 'inputPeerNotifySettings'; */
        const prevSettings = this.getCachedNotifySettings(peer);
        this.generateLocalNotifySettingsUpdate(peer, settings);
        if(isTransportOffline(this.apiManager, this.rootScope)) {
            const outbox = this.appMessagesManager?.getOfflineOutbox?.();
            if(outbox) {
                const isTopic = peer._ === 'inputNotifyForumTopic';
                const isPeer = peer._ === 'inputNotifyPeer' || isTopic;
                const peerId = isPeer ? this.appPeersManager.getPeerId(peer.peer) : undefined;
                const threadId = isTopic ? peer.top_msg_id : undefined;
                const coalesceKey = peerId !== undefined ?
                    (threadId ? `mute:${peerId}:${threadId}` : `mute:${peerId}`) :
                    `mute:${peer._}`;
                return outbox.enqueue({
                    kind: 'mute_peer',
                    coalesceKey,
                    peerId: peerId ?? 0,
                    threadId,
                    payload: {
                        peerId,
                        threadId,
                        peer,
                        settings
                    }
                }).then(() => undefined);
            }
            return Promise.resolve();
        }
        return this.apiManager.invokeApi('account.updateNotifySettings', {
            peer,
            settings
        }).then(() => undefined, async(error) => {
            if(prevSettings && !(prevSettings instanceof Promise)) {
                this.generateLocalNotifySettingsUpdate(peer, prevSettings);
            }
            else {
                this.clearCachedNotifySettings(peer);
                const restored = await (prevSettings instanceof Promise ? prevSettings : this.getNotifySettings(peer)).catch(() => undefined);
                this.generateLocalNotifySettingsUpdate(peer, restored || { _: 'peerNotifySettings', pFlags: {} });
            }
            throw error;
        });
    }
    async replayOfflineMutePeer(item) {
        const {peerId, peer, settings} = item.payload;
        let inputNotifyPeer = peer;
        if(peerId !== undefined && (peer?._ === 'inputNotifyPeer' || peer?._ === 'inputNotifyForumTopic')) {
            inputNotifyPeer = Object.assign({}, peer, {
                peer: this.appPeersManager.getInputPeerById(peerId)
            });
        }
        await this.apiManager.invokeApi('account.updateNotifySettings', {
            peer: inputNotifyPeer,
            settings
        });
        this.generateLocalNotifySettingsUpdate(inputNotifyPeer, settings);
    }
    // public getNotifyExceptions() {
    //   apiManager.invokeApi('account.getNotifyExceptions', {compare_sound: true})
    //   .then((updates) => {
    //     apiUpdatesManager.processUpdateMessage(updates);
    //   });
    // }
    getContactSignUpNotification() {
        if (this.notifyContactsSignUp)
            return this.notifyContactsSignUp;
        return this.notifyContactsSignUp = this.apiManager.invokeApi('account.getContactSignUpNotification')
            .then((silent) => !silent);
    }
    setContactSignUpNotification(silent) {
        this.apiManager.invokeApi('account.setContactSignUpNotification', { silent })
            .then((value) => {
            this.notifyContactsSignUp = Promise.resolve(!silent);
        });
    }
    getReactionsNotifySettings() {
        if (this.reactionsNotifySettings)
            return this.reactionsNotifySettings;
        return this.reactionsNotifySettings = this.apiManager.invokeApi('account.getReactionsNotifySettings')
            .then((settings) => this.reactionsNotifySettings = settings);
    }
    // * whether a reaction to our own story from this peer should be notified about,
    // * and whether it may reveal who reacted with what
    async getStoryReactionNotifySettings(fromPeerId) {
        const settings = await this.getReactionsNotifySettings();
        const from = settings === null || settings === void 0 ? void 0 : settings.stories_notify_from;
        if (!from) {
            return;
        }
        if (from._ === 'reactionNotificationsFromContacts' &&
            !(fromPeerId.isUser() && this.appUsersManager.isContact(fromPeerId.toUserId()))) {
            return;
        }
        return { showPreview: settings.show_previews };
    }
    setReactionsNotifySettings(settings) {
        this.reactionsNotifySettings = settings;
        return this.apiManager.invokeApi('account.setReactionsNotifySettings', { settings })
            .then((result) => this.reactionsNotifySettings = result);
    }
    getPeerKey(peerId, threadId) {
        return peerId + (threadId ? '_' + threadId : '');
    }
    savePeerSettings({key, peerId, communityId, threadId, settings} = {}) {
        if(!peerId && !communityId && !key) {
            return;
        }
        let obj;
        if (peerId) {
            key = this.getPeerKey(peerId, threadId);
            obj = this.peerSettings[threadId ? 'notifyForumTopic' : 'notifyPeer'];
        }
        else if (communityId) {
            key = communityId;
            obj = this.peerSettings.notifyCommunity;
        }
        (obj || this.peerSettings)[key] = settings;
        if (!peerId && !communityId) {
            this.rootScope.dispatchEvent('notify_peer_type_settings', { key, settings });
            this.appStateManager.getState().then((state) => {
                const notifySettings = state.notifySettings;
                notifySettings[key] = settings;
                this.appStateManager.pushToState('notifySettings', notifySettings);
            });
        }
        else {
            this.checkMuteUntilThrottled();
        }
        // rootScope.broadcast('notify_settings', {peerId: peerId});
    }
    isMuted(peerNotifySettings) {
        return isMuted(peerNotifySettings);
    }
    getPeerMuted(peerId) {
        const ret = this.getNotifySettings({ _: 'inputNotifyPeer', peer: this.appPeersManager.getInputPeerById(peerId) });
        return (ret instanceof Promise ? ret : Promise.resolve(ret))
            .then((peerNotifySettings) => this.isMuted(peerNotifySettings));
    }
    getLinkedCommunityId(peerId) {
        if (peerId.isUser()) {
            return;
        }
        const chat = this.appChatsManager.getChat(peerId.toChatId());
        return (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' ? chat.linked_community_id : undefined;
    }
    getPeerLocalSettings({ peerId, respectType = true, threadId }) {
        const n = {
            _: 'peerNotifySettings'
        };
        const peerKey = this.getPeerKey(peerId, threadId);
        const notifySettings = this.peerSettings[threadId ? 'notifyForumTopic' : 'notifyPeer'][peerKey];
        // if(!notifySettings || (notifySettings instanceof Promise)) return false;
        if (notifySettings && !(notifySettings instanceof Promise)) {
            Object.assign(n, notifySettings);
        }
        if (respectType) {
            const applyFallback = (settings) => {
                if (!settings || settings instanceof Promise) {
                    return;
                }
                for (const i in settings) {
                    // @ts-ignore
                    if (n[i] === undefined) {
                        // @ts-ignore
                        n[i] = settings[i];
                    }
                }
            };
            const communityId = this.getLinkedCommunityId(peerId);
            if (communityId) {
                applyFallback(this.peerSettings.notifyCommunity[communityId]);
            }
            const inputNotify = this.appPeersManager.getInputNotifyPeerById({ peerId, ignorePeerId: true, threadId });
            const key = convertInputKeyToKey(inputNotify._);
            applyFallback(this.peerSettings[key]);
        }
        return n;
    }
    validatePeerSettings(options) {
        if (options.peerId === this.appPeersManager.peerId)
            return;
        if (options.threadId && !this.appPeersManager.isForum(options.peerId) && !this.appPeersManager.isBotforum(options.peerId))
            options.threadId = undefined;
        return options;
    }
    isPeerLocalMuted(options) {
        if (!(options = this.validatePeerSettings(options)))
            return false;
        if (options.threadId) {
            const notifySettings = this.getPeerLocalSettings(Object.assign(Object.assign({}, options), { respectType: false }));
            if (notifySettings.silent !== undefined || notifySettings.mute_until !== undefined) {
                return this.isMuted(notifySettings);
            }
            else {
                return this.isPeerLocalMuted(Object.assign(Object.assign({}, options), { threadId: undefined }));
            }
        }
        const notifySettings = this.getPeerLocalSettings(options);
        const isMuted = this.isMuted(notifySettings);
        return isMuted;
    }
    isPeerStoriesMuted(peerId) {
        const notifySettings = this.getPeerLocalSettings({ peerId });
        return !!(notifySettings === null || notifySettings === void 0 ? void 0 : notifySettings.stories_muted);
    }
    toggleStoriesMute(peerId, mute, local) {
        const notifySettings = this.getPeerLocalSettings({ peerId });
        const inputNotifyPeer = {
            _: 'inputNotifyPeer',
            peer: this.appPeersManager.getInputPeerById(peerId)
        };
        const inputPeerNotifySettings = Object.assign(Object.assign({}, notifySettings), { _: 'inputPeerNotifySettings' });
        if (mute)
            inputPeerNotifySettings.stories_muted = true;
        else
            delete inputPeerNotifySettings.stories_muted;
        if (!local)
            this.updateNotifySettings(inputNotifyPeer, inputPeerNotifySettings);
        else
            this.generateLocalNotifySettingsUpdate(inputNotifyPeer, inputPeerNotifySettings);
    }
    // * isPeerStoriesMuted reads the cache synchronously; warm it up first so a
    // * not-yet-loaded peer doesn't read as unmuted
    async getPeerStoriesMuted(peerId) {
        await Promise.all([
            this.getNotifyPeerTypeSettings(),
            this.getNotifySettings({ _: 'inputNotifyPeer', peer: this.appPeersManager.getInputPeerById(peerId) })
        ]);
        return this.isPeerStoriesMuted(peerId);
    }
    // * picks the single tab that should render a local notification for this peer,
    // * mirroring how message notifications are routed (see notifyAboutMessage)
    async getNotificationTab(peerId) {
      const settings = await commonStateStorage.get('settings', false);
      const accountNumber = this.getAccountNumber();
      let tabs = appTabsManager.getTabs();
      if(settings && settings.notifyAllAccounts === false) {
        tabs = tabs.filter((tab) => tab.state.accountNumber === accountNumber);
      }
      tabs.sort((a, b) => (a.state.idleStartTime || 0) - (b.state.idleStartTime || 0));
      let tab = tabs.find((tab) => {
        const {chatPeerIds, accountNumber: tabAccountNumber} = tab.state;
        return tabAccountNumber === accountNumber && chatPeerIds?.[chatPeerIds.length - 1] === peerId;
      });
      if(!tab) {
        tab = tabs.find((tab) => tab.state.accountNumber === accountNumber);
      }
      if(!tab && tabs.length) {
        tab = !tabs[0].state.idleStartTime ? tabs[0] : tabs[tabs.length - 1];
      }
      return tab;
    }
}
