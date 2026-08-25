import { AppManager } from '@appManagers/manager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { DEFAULT_AUTHORIZATION_AUTOCONFIRM_PERIOD, normalizeAuthorizationAutoconfirmPeriod } from '@appManagers/utils/authorizationAutoconfirmPeriod';
import ctx from '@environment/ctx';
import isSameUserId from '@helpers/isSameUserId';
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
