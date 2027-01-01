import { AppManager } from '@appManagers/manager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { DEFAULT_AUTHORIZATION_AUTOCONFIRM_PERIOD, normalizeAuthorizationAutoconfirmPeriod } from '@appManagers/utils/authorizationAutoconfirmPeriod';
import ctx from '@environment/ctx';
import isSameUserId from '@helpers/isSameUserId';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import {randomLong} from '@helpers/random';
const MAX_TIMEOUT = 0x7fffffff;
export function applyBotConnectionReviewUpdate(reviews, update) {
    const withoutBot = reviews.filter((review) => !isSameUserId(review.botId, update.bot_id));
    if (update.pFlags.confirmed) {
        return withoutBot;
    }
    return [{
            botId: update.bot_id,
            date: update.date,
            device: update.device,
            location: update.location
        }, ...withoutBot];
}
export function filterExpiredBotConnectionReviews(reviews, now, autoconfirmPeriod = DEFAULT_AUTHORIZATION_AUTOCONFIRM_PERIOD) {
    return reviews.filter((review) => !review.date || review.date + autoconfirmPeriod > now);
}
export function normalizeBusinessBotUsername(query) {
    var _a;
    return (_a = query.trim()
        .replace(/^(?:https?:\/\/)?(?:www\.)?(?:t|telegram)\.me\//i, '')
        .replace(/^@/, '')
        .split(/[/?#]/)[0]
        .match(/^[a-z\d_]+$/i)) === null || _a === void 0 ? void 0 : _a[0];
}
export function toInputBusinessBotRecipients(recipients, getUserInput) {
    var _a, _b;
    return {
        _: 'inputBusinessBotRecipients',
        pFlags: Object.assign({}, recipients === null || recipients === void 0 ? void 0 : recipients.pFlags),
        users: (_a = recipients === null || recipients === void 0 ? void 0 : recipients.users) === null || _a === void 0 ? void 0 : _a.map((userId) => getUserInput(userId)),
        exclude_users: (_b = recipients === null || recipients === void 0 ? void 0 : recipients.exclude_users) === null || _b === void 0 ? void 0 : _b.map((userId) => getUserInput(userId))
    };
}
export function revokeBusinessBotRecipientAccess(recipients, userId) {
    const withoutUser = (userIds = []) => userIds.filter((id) => !isSameUserId(id, userId));
    const withUser = (userIds = []) => [...withoutUser(userIds), userId];
    const users = recipients.pFlags.exclude_selected ?
        withUser(recipients.users) :
        withoutUser(recipients.users);
    const excludeUsers = recipients.pFlags.exclude_selected ?
        withoutUser(recipients.exclude_users) :
        withUser(recipients.exclude_users);
    return Object.assign(Object.assign({}, recipients), { pFlags: Object.assign({}, recipients.pFlags), users: users.length ? users : undefined, exclude_users: excludeUsers.length ? excludeUsers : undefined });
}
export function toInputBusinessRecipients(recipients, getUserInput) {
    if (!recipients) {
        return {
            _: 'inputBusinessRecipients',
            pFlags: {}
        };
    }
    if (recipients._ === 'inputBusinessRecipients') {
        return recipients;
    }
    const pFlags = Object.assign({}, recipients.pFlags);
    for (const name of ['existing_chats', 'new_chats', 'contacts', 'non_contacts', 'exclude_selected']) {
        if (pFlags[name] === undefined) {
            const camelName = name.replace(/_([a-z])/g, (_match, letter) => letter.toUpperCase());
            if (recipients[name] !== undefined) pFlags[name] = recipients[name];
            else if (recipients[camelName] !== undefined) pFlags[name] = recipients[camelName];
        }
    }
    const users = recipients.users?.map((userId) => getUserInput(userId));
    return {
        _: 'inputBusinessRecipients',
        pFlags,
        users
    };
}
function toBusinessRecipients({pFlags}, userIds) {
  return {
    _: 'businessRecipients',
    pFlags: Object.fromEntries(Object.entries(pFlags).filter(([, value]) => value)),
    users: userIds?.slice()
  };
}
export function toInputBusinessWorkHours(hours) {
    if (!hours) return undefined;
    if (hours._ === 'businessWorkHours') return hours;
    const timezoneId = hours.timezoneId ?? hours.timezone_id ?? '';
    const weeklyOpen = hours.weeklyOpen ?? hours.weekly_open ?? [];
    return {
        _: 'businessWorkHours',
        pFlags: { open_now: !!(hours.openNow ?? hours.open_now) },
        timezone_id: timezoneId,
        weekly_open: weeklyOpen.map((period) => ({
            _: 'businessWeeklyOpen',
            start_minute: period.startMinute ?? period.start_minute,
            end_minute: period.endMinute ?? period.end_minute
        }))
    };
}
export function toInputBusinessLocation(location) {
    if (!location) return undefined;
    const coordinates = location.coordinates ?? location.geoPoint;
    const serverGeoPoint = location.geo_point;
    const geoPoint = coordinates ? {
        _: 'inputGeoPoint',
        lat: coordinates.latitude ?? coordinates.lat,
        long: coordinates.longitude ?? coordinates.long
    } : serverGeoPoint && serverGeoPoint._ !== 'geoPointEmpty' ? {
        _: 'inputGeoPoint',
        lat: serverGeoPoint.lat,
        long: serverGeoPoint.long
    } : undefined;
    return {
        address: location.address ?? '',
        geo_point: geoPoint
    };
}
export function toInputBusinessAwaySchedule(schedule) {
    if (!schedule) return {_:'businessAwayMessageScheduleAlways'};
    if (schedule._?.startsWith('businessAwayMessageSchedule')) return schedule;
    if (schedule.type === 'outsideWorkingHours' || schedule.type === 'outside_work_hours') {
        return {_:'businessAwayMessageScheduleOutsideWorkHours'};
    }
    if (schedule.type === 'custom') {
        return {
            _:'businessAwayMessageScheduleCustom',
            start_date: schedule.startDate ?? schedule.start_date,
            end_date: schedule.endDate ?? schedule.end_date
        };
    }
    return {_:'businessAwayMessageScheduleAlways'};
}
export function toInputBusinessIntro(intro, getDocument = getDocumentInput) {
    if (!intro) return undefined;
    if (intro._ === 'inputBusinessIntro') return intro;
    const sticker = intro.sticker ? (intro.sticker._ === 'inputDocument' ? intro.sticker : getDocument(intro.sticker)) : undefined;
    return {
        _: 'inputBusinessIntro',
        pFlags: {sticker: !!sticker},
        title: intro.title ?? '',
        description: intro.description ?? '',
        sticker
    };
}
function apiResultSucceeded(result) {
    return result?._ !== 'boolFalse';
}
export default class AppBusinessManager extends AppManager {
    constructor() {
        super(...arguments);
        this.connectedBotRequestId = 0;
        this.connectedBotMutationQueue = Promise.resolve();
        this.pendingConnectedBotPeerRevokes = new Map();
        this.pendingConnectedBotPeerRevokeId = 0;
        this.botConnectionReviews = [];
        this.botConnectionReviewExpirationSchedule = 0;
        this.botConnectionReviewsLoaded = false;
        this.authorizationAutoconfirmPeriod = DEFAULT_AUTHORIZATION_AUTOCONFIRM_PERIOD;
        this.authorizationAutoconfirmPeriodVersion = 0;
    }
    after() {
        this.rootScope.addEventListener('app_config', (appConfig) => {
            ++this.authorizationAutoconfirmPeriodVersion;
            this.setAuthorizationAutoconfirmPeriod(appConfig.authorization_autoconfirm_period, this.botConnectionReviewsLoaded);
        });
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateNewBotConnection: (update) => {
                this.loadBotConnectionReviews().then(() => {
                    this.setBotConnectionReviews(applyBotConnectionReviewUpdate(this.botConnectionReviews, update));
                    this.connectedBotPromise = undefined;
                    this.refreshConnectedBot();
                });
            }
        });
        return this.loadBotConnectionReviews();
    }
    saveBusinessIntro(userId, intro) {
        if (!intro) {
            return;
        }
        intro.sticker = this.appDocsManager.saveDoc(intro.sticker, { type: 'userFull', userId });
        return intro;
    }
    getBusinessChatLinks(overwrite = false) {
        if (!overwrite && this.businessChatLinks) return Promise.resolve(this.businessChatLinks);
        if (!overwrite && this.businessChatLinksPromise) return this.businessChatLinksPromise;
        const promise = this.apiManager.invokeApiSingleProcess({
            method: 'account.getBusinessChatLinks',
            params: {},
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                this.businessChatLinks = result.links || [];
                this.rootScope.dispatchEvent('business_chat_links_update', this.businessChatLinks);
                return result;
            },
            options: {overwrite}
        }).finally(() => {
            if (this.businessChatLinksPromise === promise) this.businessChatLinksPromise = undefined;
        });
        this.businessChatLinksPromise = promise;
        return promise;
    }
    createBusinessChatLink({message = '', entities, title} = {}) {
        const input = {
            _: 'inputBusinessChatLink',
            pFlags: {entities: !!entities?.length, title: title !== undefined},
            message,
            entities,
            title
        };
        return this.apiManager.invokeApiSingle('account.createBusinessChatLink', {link: input}).then((link) => {
            this.businessChatLinks = [...(this.businessChatLinks || []).filter((item) => item.link !== link.link), link];
            this.rootScope.dispatchEvent('business_chat_links_update', this.businessChatLinks);
            return link;
        });
    }
    editBusinessChatLink(slug, {message = '', entities, title} = {}) {
        const input = {
            _: 'inputBusinessChatLink',
            pFlags: {entities: !!entities?.length, title: title !== undefined},
            message,
            entities,
            title
        };
        return this.apiManager.invokeApiSingle('account.editBusinessChatLink', {slug, link: input}).then((link) => {
            this.businessChatLinks = [...(this.businessChatLinks || []).filter((item) => item.link !== slug && item.link !== link.link), link];
            this.rootScope.dispatchEvent('business_chat_links_update', this.businessChatLinks);
            return link;
        });
    }
    deleteBusinessChatLink(slug) {
        return this.apiManager.invokeApiSingle('account.deleteBusinessChatLink', {slug}).then((result) => {
            if (apiResultSucceeded(result)) {
                this.businessChatLinks = (this.businessChatLinks || []).filter((link) => link.link !== slug);
                this.rootScope.dispatchEvent('business_chat_links_update', this.businessChatLinks);
            }
            return result;
        });
    }
    updateBusinessWorkHours(hours) {
        const businessWorkHours = toInputBusinessWorkHours(hours);
        const params = {
            flags: businessWorkHours ? 1 : 0,
            business_work_hours: businessWorkHours
        };
        return this.apiManager.invokeApiSingle('account.updateBusinessWorkHours', params).then((result) => {
            if (apiResultSucceeded(result)) {
                this.updateCachedBusinessField('business_work_hours', businessWorkHours);
            }
            return result;
        });
    }
    updateBusinessLocation(location) {
        const businessLocation = toInputBusinessLocation(location);
        const flags = (businessLocation?.address !== undefined ? 1 : 0) | (businessLocation?.geo_point ? 2 : 0);
        return this.apiManager.invokeApiSingle('account.updateBusinessLocation', {
            flags,
            address: businessLocation?.address,
            geo_point: businessLocation?.geo_point
        }).then((result) => {
            if (apiResultSucceeded(result)) {
                const point = businessLocation?.geo_point;
                this.updateCachedBusinessField('business_location', businessLocation && {
                    _: 'businessLocation',
                    address: businessLocation.address,
                    geo_point: point && {_: 'geoPoint', lat: point.lat, long: point.long, access_hash: '0'}
                });
            }
            return result;
        });
    }
    updateBusinessGreetingMessage(message) {
        const input = message ? {
            _: 'inputBusinessGreetingMessage',
            shortcut_id: message.shortcutId ?? message.shortcut_id,
            recipients: toInputBusinessRecipients(message.recipients, (userId) => this.appUsersManager.getUserInput(userId)),
            no_activity_days: message.noActivityDays ?? message.no_activity_days ?? 0
        } : undefined;
        return this.apiManager.invokeApiSingle('account.updateBusinessGreetingMessage', {
            flags: input ? 1 : 0,
            message: input
        }).then((result) => {
            if (apiResultSucceeded(result)) {
                this.updateCachedBusinessField('business_greeting_message', input && {
                    _: 'businessGreetingMessage',
                    shortcut_id: input.shortcut_id,
                    recipients: toBusinessRecipients(input.recipients, message.recipients?.users),
                    no_activity_days: input.no_activity_days
                });
            }
            return result;
        });
    }
    updateBusinessAwayMessage(message) {
        const input = message ? {
            _: 'inputBusinessAwayMessage',
            pFlags: {offline_only: !!(message.offlineOnly ?? message.offline_only)},
            shortcut_id: message.shortcutId ?? message.shortcut_id,
            schedule: toInputBusinessAwaySchedule(message.schedule),
            recipients: toInputBusinessRecipients(message.recipients, (userId) => this.appUsersManager.getUserInput(userId))
        } : undefined;
        return this.apiManager.invokeApiSingle('account.updateBusinessAwayMessage', {
            flags: input ? 1 : 0,
            message: input
        }).then((result) => {
            if (apiResultSucceeded(result)) {
                this.updateCachedBusinessField('business_away_message', input && {
                    _: 'businessAwayMessage',
                    pFlags: input.pFlags.offline_only ? {offline_only: true} : {},
                    shortcut_id: input.shortcut_id,
                    schedule: input.schedule,
                    recipients: toBusinessRecipients(input.recipients, message.recipients?.users)
                });
            }
            return result;
        });
    }
    updateBusinessIntro(intro) {
        const input = toInputBusinessIntro(intro);
        return this.apiManager.invokeApiSingle('account.updateBusinessIntro', {
            flags: input ? 1 : 0,
            intro: input
        }).then((result) => {
            if (apiResultSucceeded(result)) this.updateCachedBusinessField('business_intro', intro);
            return result;
        });
    }
    updateCachedBusinessField(field, value) {
        const myId = this.rootScope.myId;
        if (!myId?.isUser?.()) return;
        this.appProfileManager.modifyCachedFullUser(myId.toUserId(), (fullUser) => {
            fullUser[field] = value;
        });
        this.rootScope.dispatchEvent('business_settings_update', {field, value});
    }
    getQuickReplies({hash = 0, overwrite = false} = {}) {
        if (!overwrite && this.quickRepliesResult && hash === this.quickRepliesHash) {
            return Promise.resolve(this.quickRepliesResult);
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getQuickReplies',
            params: {hash},
            processResult: (result) => {
                if (result?._ === 'messages.quickRepliesNotModified') {
                    return this.quickRepliesResult;
                }
                if (result?.chats || result?.users) this.appPeersManager.saveApiPeers(result);
                if (Array.isArray(result?.messages)) this.appMessagesManager.saveMessages(result.messages);
                this.quickRepliesResult = result;
                this.quickRepliesHash = hash;
                this.rootScope.dispatchEvent('quick_replies_update', result.quick_replies);
                return result;
            },
            options: {overwrite}
        });
    }
    checkQuickReplyShortcut(shortcut) {
        return this.apiManager.invokeApiSingle('messages.checkQuickReplyShortcut', {shortcut});
    }
    editQuickReplyShortcut(shortcutId, shortcut) {
        return this.apiManager.invokeApiSingle('messages.editQuickReplyShortcut', {shortcut_id: shortcutId, shortcut}).then((result) => {
            if (apiResultSucceeded(result)) this.invalidateQuickReplies();
            return result;
        });
    }
    deleteQuickReplyShortcut(shortcutId) {
        return this.apiManager.invokeApiSingle('messages.deleteQuickReplyShortcut', {shortcut_id: shortcutId}).then((result) => {
            if (apiResultSucceeded(result)) this.invalidateQuickReplies();
            return result;
        });
    }
    reorderQuickReplies(order) {
        return this.apiManager.invokeApiSingle('messages.reorderQuickReplies', {order}).then((result) => {
            if (apiResultSucceeded(result)) {
                const byId = new Map((this.quickRepliesResult?.quick_replies || []).map((reply) => [reply.shortcut_id, reply]));
                const reordered = order.map((id) => byId.get(id)).filter(Boolean);
                if (this.quickRepliesResult) {
                    this.quickRepliesResult = {...this.quickRepliesResult, quick_replies: reordered};
                }
                this.rootScope.dispatchEvent('quick_replies_update', reordered);
            }
            return result;
        });
    }
    getQuickReplyMessages({shortcutId, ids, hash = 0} = {}) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getQuickReplyMessages',
            params: {flags: ids?.length ? 1 : 0, shortcut_id: shortcutId, id: ids, hash},
            processResult: (result) => {
                if (result?.chats || result?.users) this.appPeersManager.saveApiPeers(result);
                if (Array.isArray(result?.messages)) this.appMessagesManager.saveMessages(result.messages);
                return result;
            }
        });
    }
    sendQuickReplyMessages({peerId, shortcutId, ids = [], randomIds = []}) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.sendQuickReplyMessages',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                shortcut_id: shortcutId,
                id: ids,
                random_id: randomIds
            },
            processResult: (result) => {
                this.apiUpdatesManager.processUpdateMessage(result);
                return result;
            }
        });
    }
    async sendQuickReplyShortcut(peerId, shortcutId) {
        const response = await this.getQuickReplyMessages({shortcutId});
        let ids = Array.isArray(response?.messages) ?
            response.messages
            .map((message) => message?.id)
            .filter((id) => typeof id === 'number')
            .sort((a, b) => a - b) :
            [];
        if(!ids.length) {
            const cached = (this.quickRepliesResult?.quick_replies || []).find((reply) => reply.shortcut_id === shortcutId);
            if(cached?.top_message) {
                ids = [cached.top_message];
            }
        }
        const randomIds = ids.map(() => randomLong());
        return this.sendQuickReplyMessages({peerId, shortcutId, ids, randomIds});
    }
    createQuickReplyMessage({shortcut, shortcutId, message = '', entities} = {}) {
        const quickReplyShortcut = shortcutId !== undefined ?
            {_: 'inputQuickReplyShortcutId', shortcut_id: shortcutId} :
            {_: 'inputQuickReplyShortcut', shortcut};
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.sendMessage',
            params: {
                peer: {_: 'inputPeerSelf'},
                message,
                entities: entities?.length ? entities : undefined,
                random_id: randomLong(),
                quick_reply_shortcut: quickReplyShortcut
            },
            processResult: (result) => {
                this.apiUpdatesManager.processUpdateMessage(result);
                this.invalidateQuickReplies();
                return result;
            }
        });
    }
    deleteQuickReplyMessages(shortcutId, ids) {
        return this.apiManager.invokeApiSingle('messages.deleteQuickReplyMessages', {
            shortcut_id: shortcutId,
            id: ids
        }).then((result) => {
            if (apiResultSucceeded(result)) this.invalidateQuickReplies();
            return result;
        });
    }
    invalidateQuickReplies() {
        this.quickRepliesResult = undefined;
        this.quickRepliesHash = undefined;
        this.rootScope.dispatchEvent('quick_replies_invalidated');
    }
    resolveBusinessChatLink(slug) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'account.resolveBusinessChatLink',
            params: { slug },
            processResult: (resolved) => {
                this.appPeersManager.saveApiPeers(resolved);
                const peerId = getPeerId(resolved.peer);
                const { message, entities } = resolved;
                const out = {
                    peerId,
                    message,
                    entities
                };
                // this.appMessagesManager.wrapMessageEntities(out);
                return out;
            }
        });
    }
    getConnectedBot(overwrite) {
        if (this.connectedBotPromise && !overwrite) {
            return this.connectedBotPromise;
        }
        const previousRequestId = this.connectedBotRequestId;
        const previousPendingRequestId = this.connectedBotRequestPendingId;
        const requestId = this.connectedBotRequestId = previousRequestId + 1;
        this.connectedBotRequestPendingId = requestId;
        const confirmedPeerRevokeIds = this.getConfirmedConnectedBotPeerRevokeIds();
        let promise;
        try {
            promise = this.requestConnectedBot(overwrite);
        }
        catch (err) {
            if (this.connectedBotRequestId === requestId) {
                this.connectedBotRequestId = previousRequestId;
                this.connectedBotRequestPendingId = previousPendingRequestId;
            }
            throw err;
        }
        const handledPromise = promise.then((result) => {
            if (requestId !== this.connectedBotRequestId) {
                return this.connectedBotRequestOutcome;
            }
            this.connectedBotRequestPendingId = undefined;
            this.clearConnectedBotPeerRevokes(confirmedPeerRevokeIds);
            return this.commitConnectedBotResult(result);
        }, (err) => {
            if (requestId !== this.connectedBotRequestId) {
                return this.connectedBotRequestOutcome;
            }
            if (this.connectedBotRequestPendingId === requestId) {
                this.connectedBotRequestPendingId = undefined;
            }
            if (this.connectedBotPromise === handledPromise) {
                this.connectedBotPromise = this.connectedBotBase || this.connectedBot ?
                    Promise.resolve(this.connectedBot) :
                    undefined;
            }
            throw err;
        });
        this.connectedBotRequestOutcome = handledPromise;
        this.connectedBotPromise = handledPromise;
        return this.connectedBotPromise;
    }
    getBotConnectionReviews() {
        return this.loadBotConnectionReviews().then(() => this.botConnectionReviews);
    }
    async confirmBotConnection(botId) {
        const connectedBot = await this.getConnectedBot(true);
        if (!connectedBot || !isSameUserId(connectedBot.bot_id, botId)) {
            this.recomputeConnectedBot(true);
            return false;
        }
        const result = await this.apiManager.invokeApiSingle('account.confirmBotConnection', {
            bot_id: this.appUsersManager.getUserInput(botId)
        });
        if (result) {
            this.removeBotConnectionReview(botId);
        }
        return result;
    }
    // Bot-only endpoint: resolve a business connection from its callback id.
    getBotBusinessConnection(connectionId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'account.getBotBusinessConnection',
            params: {connection_id: connectionId},
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
                return updates;
            }
        });
    }
    async rejectBotConnection(botId) {
        const connectedBot = await this.getConnectedBot(true);
        if (!connectedBot || !isSameUserId(connectedBot.bot_id, botId)) {
            this.recomputeConnectedBot(true);
            return false;
        }
        await this.updateConnectedBot({ previousBotId: botId });
        return true;
    }
    async searchBusinessBots(query) {
        var _a;
        const username = normalizeBusinessBotUsername(query);
        if (!username) {
            return { userIds: [] };
        }
        const user = await this.appUsersManager.resolveUsername(username);
        if ((user === null || user === void 0 ? void 0 : user._) !== 'user') {
            return { userIds: [] };
        }
        return this.isBusinessBot(user) ?
            { userIds: [user.id] } :
            { userIds: [], unsupportedUserId: ((_a = user.pFlags) === null || _a === void 0 ? void 0 : _a.bot) ? user.id : undefined };
    }
    updateConnectedBot(options) {
        return this.enqueueConnectedBotMutation(() => this.updateConnectedBotInternal(options));
    }
    async updateConnectedBotInternal(options) {
        const { botId, previousBotId } = options;
        const deleteBot = !botId;
        const targetBotId = botId || previousBotId;
        if (!targetBotId) {
            return;
        }
        if (!(await this.hasConnectedBotPrincipal(previousBotId))) {
            this.recomputeConnectedBot(true);
            throw new Error('CONNECTED_BOT_CHANGED');
        }
        const recipients = toInputBusinessBotRecipients(deleteBot ? undefined : options.recipients, (userId) => this.appUsersManager.getUserInput(userId));
        await this.apiManager.invokeApiSingleProcess({
            method: 'account.updateConnectedBot',
            params: {
                deleted: deleteBot || undefined,
                rights: deleteBot ? undefined : options.rights,
                bot: this.appUsersManager.getUserInput(targetBotId),
                recipients
            },
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
        this.clearConfirmedConnectedBotPeerRevokes();
        let connectedBot;
        let hasCanonicalConnectedBot = true;
        try {
            connectedBot = await this.getConnectedBot(true);
        }
        catch (_a) {
            hasCanonicalConnectedBot = false;
            const cachedConnectedBot = this.connectedBotBase || this.connectedBot;
            const keepCachedMetadata = !deleteBot && cachedConnectedBot &&
                isSameUserId(cachedConnectedBot.bot_id, targetBotId);
            connectedBot = deleteBot ? undefined : Object.assign(Object.assign({}, (keepCachedMetadata ? cachedConnectedBot : {})), { _: 'connectedBot', bot_id: targetBotId, recipients: options.recipients || (keepCachedMetadata ? cachedConnectedBot.recipients : {
                    _: 'businessBotRecipients',
                    pFlags: {}
                }), rights: options.rights || (keepCachedMetadata ? cachedConnectedBot.rights : {
                    _: 'businessBotRights',
                    pFlags: {}
                }) });
            connectedBot = this.commitConnectedBotBase(connectedBot);
        }
        connectedBot = this.connectedBot;
        this.rootScope.dispatchEvent('chat_automation_update', connectedBot);
        const targetStillConnected = connectedBot && isSameUserId(connectedBot.bot_id, targetBotId);
        if (deleteBot && (!hasCanonicalConnectedBot || !targetStillConnected)) {
            this.removeBotConnectionReview(targetBotId);
        }
        else if (!deleteBot &&
            previousBotId &&
            !isSameUserId(previousBotId, botId) &&
            (!hasCanonicalConnectedBot || !isSameUserId(connectedBot === null || connectedBot === void 0 ? void 0 : connectedBot.bot_id, previousBotId))) {
            this.removeBotConnectionReview(previousBotId);
        }
        if (!hasCanonicalConnectedBot) {
            this.refreshConnectedBot();
        }
    }
    toggleConnectedBotPaused(peerId, paused, expectedBotId) {
        return this.enqueueConnectedBotMutation(() => (this.toggleConnectedBotPausedInternal(peerId, paused, expectedBotId)));
    }
    async toggleConnectedBotPausedInternal(peerId, paused, expectedBotId) {
        if (!(await this.hasConnectedBotPrincipal(expectedBotId))) {
            this.recomputeConnectedBot(true);
            throw new Error('CONNECTED_BOT_CHANGED');
        }
        const result = await this.apiManager.invokeApiSingle('account.toggleConnectedBotPaused', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            paused
        });
        if (!result)
            throw new Error('ACCOUNT_TOGGLE_CONNECTED_BOT_PAUSED_FAILED');
        const modifiedCachedSettings = this.appProfileManager.modifyCachedPeerSettings(peerId, (settings) => {
            if (paused) {
                settings.pFlags.business_bot_paused = true;
                delete settings.pFlags.business_bot_can_reply;
            }
            else {
                delete settings.pFlags.business_bot_paused;
                settings.pFlags.business_bot_can_reply = true;
            }
        });
        if (!modifiedCachedSettings) {
            Promise.resolve(this.appProfileManager.refreshPeerSettings(peerId)).catch(() => { });
        }
        return result;
    }
    disablePeerConnectedBot(peerId, expectedBotId) {
        let peerRevokeId;
        if (peerId.isUser()) {
            if (!this.connectedBotBase && this.connectedBot) {
                this.connectedBotBase = this.connectedBot;
            }
            peerRevokeId = ++this.pendingConnectedBotPeerRevokeId;
            this.pendingConnectedBotPeerRevokes.set(peerRevokeId, {
                botId: expectedBotId,
                userId: peerId.toUserId(),
                confirmed: false
            });
            this.recomputeConnectedBot(true);
        }
        return this.enqueueConnectedBotMutation(() => (this.disablePeerConnectedBotInternal(peerId, expectedBotId, peerRevokeId)));
    }
    async disablePeerConnectedBotInternal(peerId, expectedBotId, peerRevokeId) {
        let hasExpectedPrincipal;
        try {
            hasExpectedPrincipal = await this.hasConnectedBotPrincipal(expectedBotId);
        }
        catch (err) {
            if (peerRevokeId)
                this.pendingConnectedBotPeerRevokes.delete(peerRevokeId);
            this.recomputeConnectedBot(true);
            throw err;
        }
        if (!hasExpectedPrincipal) {
            if (peerRevokeId)
                this.pendingConnectedBotPeerRevokes.delete(peerRevokeId);
            this.recomputeConnectedBot(true);
            return true;
        }
        if (peerRevokeId)
            this.recomputeConnectedBot(true);
        let result = false;
        let requestError;
        try {
            result = await this.apiManager.invokeApiSingle('account.disablePeerConnectedBot', {
                peer: this.appPeersManager.getInputPeerById(peerId)
            });
            if (!result) {
                throw new Error('ACCOUNT_DISABLE_PEER_CONNECTED_BOT_FAILED');
            }
        }
        catch (err) {
            requestError = err;
        }
        if (requestError) {
            if (peerRevokeId)
                this.pendingConnectedBotPeerRevokes.delete(peerRevokeId);
            this.recomputeConnectedBot(true);
        }
        else {
            const peerRevoke = peerRevokeId && this.pendingConnectedBotPeerRevokes.get(peerRevokeId);
            if (peerRevoke)
                peerRevoke.confirmed = true;
            this.appProfileManager.modifyCachedPeerSettings(peerId, (settings) => {
                delete settings.pFlags.business_bot_paused;
                delete settings.pFlags.business_bot_can_reply;
                delete settings.business_bot_id;
                delete settings.business_bot_manage_url;
            });
        }
        await this.reconcileConnectedBot();
        if (requestError)
            throw requestError;
        return result;
    }
    requestConnectedBot(overwrite) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'account.getConnectedBots',
            params: {},
            processResult: (result) => result,
            options: { overwrite }
        });
    }
    commitConnectedBotResult(result) {
        this.appPeersManager.saveApiPeers(result);
        return this.commitConnectedBotBase(result.connected_bots[0]);
    }
    commitConnectedBotBase(connectedBot, dispatch = false) {
        this.connectedBotBase = connectedBot;
        return this.recomputeConnectedBot(dispatch);
    }
    recomputeConnectedBot(dispatch = false) {
        this.connectedBot = this.applyPendingConnectedBotPeerRevokes(this.connectedBotBase);
        if (this.connectedBotRequestPendingId === undefined) {
            this.connectedBotPromise = Promise.resolve(this.connectedBot);
        }
        if (dispatch) {
            this.rootScope.dispatchEvent('chat_automation_update', this.connectedBot);
        }
        return this.connectedBot;
    }
    applyPendingConnectedBotPeerRevokes(connectedBot) {
        if (!connectedBot)
            return connectedBot;
        let recipients = connectedBot.recipients;
        this.pendingConnectedBotPeerRevokes.forEach((peerRevoke) => {
            if (isSameUserId(connectedBot.bot_id, peerRevoke.botId)) {
                recipients = revokeBusinessBotRecipientAccess(recipients, peerRevoke.userId);
            }
        });
        return recipients === connectedBot.recipients ? connectedBot : Object.assign(Object.assign({}, connectedBot), { recipients });
    }
    clearConfirmedConnectedBotPeerRevokes() {
        this.pendingConnectedBotPeerRevokes.forEach((peerRevoke, id) => {
            if (peerRevoke.confirmed)
                this.pendingConnectedBotPeerRevokes.delete(id);
        });
    }
    getConfirmedConnectedBotPeerRevokeIds() {
        const ids = [];
        this.pendingConnectedBotPeerRevokes.forEach((peerRevoke, id) => {
            if (peerRevoke.confirmed)
                ids.push(id);
        });
        return ids;
    }
    clearConnectedBotPeerRevokes(ids) {
        ids.forEach((id) => this.pendingConnectedBotPeerRevokes.delete(id));
    }
    async hasConnectedBotPrincipal(expectedBotId) {
        await this.getConnectedBot(true);
        return expectedBotId ?
            !!this.connectedBot && isSameUserId(this.connectedBot.bot_id, expectedBotId) :
            !this.connectedBot;
    }
    async reconcileConnectedBot() {
        try {
            await this.getConnectedBot(true);
            this.recomputeConnectedBot(true);
        }
        catch (_a) {
            this.retryConnectedBotReconciliation();
        }
    }
    retryConnectedBotReconciliation() {
        this.getConnectedBot(true).then(() => {
            this.recomputeConnectedBot(true);
        }).catch(() => { });
    }
    enqueueConnectedBotMutation(mutation) {
        const result = this.connectedBotMutationQueue.then(mutation, mutation);
        this.connectedBotMutationQueue = result.then(() => { }, () => { });
        return result;
    }
    isBusinessBot(user) {
        var _a;
        return (user === null || user === void 0 ? void 0 : user._) === 'user' && !!((_a = user.pFlags) === null || _a === void 0 ? void 0 : _a.bot_business);
    }
    loadBotConnectionReviews() {
        var _a;
        const periodVersion = this.authorizationAutoconfirmPeriodVersion;
        return (_a = this.botConnectionReviewsPromise) !== null && _a !== void 0 ? _a : (this.botConnectionReviewsPromise = this.appStateManager.getState().then((state) => {
            var _a;
            if (periodVersion === this.authorizationAutoconfirmPeriodVersion) {
                this.setAuthorizationAutoconfirmPeriod((_a = state.appConfig) === null || _a === void 0 ? void 0 : _a.authorization_autoconfirm_period, false);
            }
            const reviews = state.botConnectionReviews || [];
            const filteredReviews = this.filterExpiredBotConnectionReviews(reviews);
            this.botConnectionReviewsLoaded = true;
            this.setBotConnectionReviews(filteredReviews, filteredReviews.length !== reviews.length);
            if (filteredReviews.length) {
                this.refreshConnectedBot();
            }
        }));
    }
    setAuthorizationAutoconfirmPeriod(period, updateReviews = true) {
        const normalizedPeriod = normalizeAuthorizationAutoconfirmPeriod(period);
        if (this.authorizationAutoconfirmPeriod === normalizedPeriod)
            return;
        this.authorizationAutoconfirmPeriod = normalizedPeriod;
        if (updateReviews) {
            const reviews = this.filterExpiredBotConnectionReviews(this.botConnectionReviews);
            if (reviews.length !== this.botConnectionReviews.length) {
                this.setBotConnectionReviews(reviews);
            }
            else {
                this.scheduleBotConnectionReviewsExpiration();
            }
        }
    }
    filterExpiredBotConnectionReviews(reviews) {
        return filterExpiredBotConnectionReviews(reviews, (Date.now() / 1000 | 0) + this.timeManager.getServerTimeOffset(), this.authorizationAutoconfirmPeriod);
    }
    setBotConnectionReviews(reviews, persist = true) {
        this.botConnectionReviews = reviews;
        if (persist) {
            this.appStateManager.pushToState('botConnectionReviews', reviews);
        }
        this.rootScope.dispatchEvent('bot_connection_reviews_update', reviews);
        this.scheduleBotConnectionReviewsExpiration();
    }
    removeBotConnectionReview(botId) {
        const reviews = this.botConnectionReviews.filter((review) => !isSameUserId(review.botId, botId));
        if (reviews.length !== this.botConnectionReviews.length) {
            this.setBotConnectionReviews(reviews);
        }
    }
    scheduleBotConnectionReviewsExpiration() {
        const schedule = ++this.botConnectionReviewExpirationSchedule;
        if (this.botConnectionReviewExpirationTimeout !== undefined) {
            ctx.clearTimeout(this.botConnectionReviewExpirationTimeout);
            this.botConnectionReviewExpirationTimeout = undefined;
        }
        const datedReviews = this.botConnectionReviews.filter((review) => review.date);
        if (!datedReviews.length)
            return;
        const now = (Date.now() / 1000 | 0) + this.timeManager.getServerTimeOffset();
        const expiresAt = Math.min(...datedReviews.map((review) => {
            return review.date + this.authorizationAutoconfirmPeriod;
        }));
        const timeout = Math.min(Math.max(0, (expiresAt - now) * 1000), MAX_TIMEOUT);
        this.botConnectionReviewExpirationTimeout = ctx.setTimeout(() => {
            if (schedule !== this.botConnectionReviewExpirationSchedule)
                return;
            this.botConnectionReviewExpirationTimeout = undefined;
            const reviews = this.filterExpiredBotConnectionReviews(this.botConnectionReviews);
            if (reviews.length !== this.botConnectionReviews.length) {
                this.setBotConnectionReviews(reviews);
            }
            else {
                this.scheduleBotConnectionReviewsExpiration();
            }
        }, timeout);
    }
    refreshConnectedBot() {
        this.getConnectedBot(true).then((connectedBot) => {
            this.rootScope.dispatchEvent('chat_automation_update', connectedBot);
        }).catch(() => { });
    }
}
