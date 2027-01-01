import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import forEachReverse from '@helpers/array/forEachReverse';
import makeError from '@helpers/makeError';
export default class AppPaymentsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.starsRevenueStats = new Map();
        this.starsBalanceVersion = 0;
        this.starsTonBalanceVersion = 0;
        this.pendingStarsBalance = undefined;
        this.pendingStarsTonBalance = undefined;
        this.saveStarsStatus = (starsStatus) => {
            var _a;
            this.appPeersManager.saveApiPeers(starsStatus);
            (_a = starsStatus.history) === null || _a === void 0 ? void 0 : _a.forEach((transaction) => {
                const transactionPeer = transaction.peer;
                const peerId = transactionPeer && this.appPeersManager.getPeerId(transactionPeer.peer);
                if (transaction.msg_id) {
                    transaction.msg_id = this.appMessagesIdsManager.generateMessageId(transaction.msg_id, this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined);
                }
                if (transaction.extended_media) {
                    const removedIds = transaction.extended_media.map((messageMedia, idx) => {
                        const m = { media: messageMedia };
                        this.appMessagesManager.saveMessageMedia(m, 'media', { type: 'starsTransaction', peerId, mid: transaction.msg_id });
                        if (!m.media) {
                            return idx;
                        }
                    });
                    forEachReverse(removedIds, (idx, _, arr) => {
                        if (idx !== undefined) {
                            arr.splice(idx, 1);
                        }
                    });
                }
            });
            return starsStatus;
        };
        this.processPaymentResult = (result) => {
            if (result._ === 'payments.paymentResult') {
                this.apiUpdatesManager.processUpdateMessage(result.updates);
            }
            return result;
        };
        this.onUpdateStarsBalance = (update) => {
            const isTon = update.balance._ === 'starsTonAmount';
            if(isTon) {
                ++this.starsTonBalanceVersion;
                this.pendingStarsTonBalance = update.balance;
            } else {
                ++this.starsBalanceVersion;
                this.pendingStarsBalance = update.balance;
            }
            const starsStatus = isTon ? this.starsStatusTon : this.starsStatus;
            if(!starsStatus || starsStatus instanceof Promise) {
                this.rootScope.dispatchEvent('stars_balance', {
                    balance: formatStarsAmount(update.balance),
                    ton: isTon
                });
                return;
            }
            this.updateLocalStarsBalance(update.balance);
        };
    }
    after() {
        // * reset premium promo
        this.rootScope.addEventListener('premium_toggle', () => {
            this.getPremiumPromo(true);
        });
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateStarsBalance: this.onUpdateStarsBalance
        });
    }
    getInputInvoiceBySlug(slug) {
        return {
            _: 'inputInvoiceSlug',
            slug
        };
    }
    getInputInvoiceByPeerId(peerId, mid) {
        if (isEphemeralMessageId(mid)) {
            throw makeError('MESSAGE_ID_INVALID');
        }
        return {
            _: 'inputInvoiceMessage',
            peer: this.appPeersManager.getInputPeerById(peerId),
            msg_id: getServerMessageId(mid)
        };
    }
    // Resolve issuer metadata without retaining the sensitive card number.
    getBankCardData(number) {
        if (typeof number !== 'string' || !number.trim()) {
            return Promise.reject(makeError('CARD_NUMBER_INVALID'));
        }
        return this.apiManager.invokeApiSingle('payments.getBankCardData', {
            number: number.trim()
        });
    }
    toInputUser(peerId) {
        return this.appUsersManager.getUserInput(peerId.toUserId());
    }
    normalizeStorePayment(purpose) {
        if(!purpose) {
            return purpose;
        }
        if(purpose._ === 'inputStorePaymentPremiumGiftCode') {
            return Object.assign({}, purpose, {
                users: purpose.users.map((peerId) => this.toInputUser(peerId))
            });
        }
        if(purpose._ === 'inputStorePaymentStarsGift') {
            return Object.assign({}, purpose, {
                user_id: this.toInputUser(purpose.user_id)
            });
        }
        return purpose;
    }
    normalizeInvoice(invoice) {
        if(!invoice) {
            return invoice;
        }
        const next = Object.assign({}, invoice);
        if(next.purpose) {
            next.purpose = this.normalizeStorePayment(next.purpose);
        }
        if(next._ === 'inputInvoicePremiumGiftStars') {
            next.user_id = this.toInputUser(next.user_id);
        }
        return next;
    }
    getPaymentForm(invoice) {
        return this.apiManager.invokeApi('payments.getPaymentForm', {
            invoice: this.normalizeInvoice(invoice),
            theme_params: this.apiManager.getThemeParams()
        }).then((paymentForm) => {
            if (paymentForm._ !== 'payments.paymentFormStarGift') {
                this.appPeersManager.saveApiPeers(paymentForm);
                paymentForm.photo = this.appWebDocsManager.saveWebDocument(paymentForm.photo);
            }
            return paymentForm;
        });
    }
    getPaymentReceipt(peerId, mid) {
        if (isEphemeralMessageId(mid)) {
            return Promise.reject(makeError('MESSAGE_ID_INVALID'));
        }
        return this.apiManager.invokeApi('payments.getPaymentReceipt', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            msg_id: getServerMessageId(mid)
        }).then((paymentForm) => {
            this.appPeersManager.saveApiPeers(paymentForm);
            paymentForm.photo = this.appWebDocsManager.saveWebDocument(paymentForm.photo);
            return paymentForm;
        });
    }
    validateRequestedInfo(invoice, info, save) {
        return this.apiManager.invokeApi('payments.validateRequestedInfo', {
            save,
            invoice: this.normalizeInvoice(invoice),
            info
        });
    }
    sendPaymentForm(invoice, formId, requestedInfoId, shippingOptionId, credentials, tipAmount) {
        return this.apiManager.invokeApi('payments.sendPaymentForm', {
            form_id: formId,
            invoice: this.normalizeInvoice(invoice),
            requested_info_id: requestedInfoId,
            shipping_option_id: shippingOptionId,
            credentials,
            tip_amount: tipAmount || undefined
        }).then(this.processPaymentResult);
    }
    clearSavedInfo(info, credentials) {
        return this.apiManager.invokeApi('payments.clearSavedInfo', {
            info,
            credentials
        });
    }
    getSavedInfo() {
        return this.apiManager.invokeApiSingle('payments.getSavedInfo');
    }
    canPurchaseStore(purpose) {
        return this.apiManager.invokeApiSingle('payments.canPurchaseStore', {purpose: this.normalizeStorePayment(purpose)});
    }
    assignAppStoreTransaction(receipt, purpose) {
        return this.apiManager.invokeApiSingle('payments.assignAppStoreTransaction', {
            receipt,
            purpose
        }).then(this.processPaymentResult);
    }
    assignPlayMarketTransaction(receipt, purpose) {
        return this.apiManager.invokeApiSingle('payments.assignPlayMarketTransaction', {
            receipt,
            purpose
        }).then(this.processPaymentResult);
    }
    exportInvoice(invoiceMedia) {
        return this.apiManager.invokeApiSingle('payments.exportInvoice', {
            invoice_media: invoiceMedia
        });
    }
    refundStarsCharge(userId, chargeId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.refundStarsCharge',
            params: {
                user_id: this.appUsersManager.getUserInput(userId),
                charge_id: chargeId
            },
            processResult: this.processPaymentResult
        });
    }
    getPremiumGiftCodeOptions(peerId) {
        return this.apiManager.invokeApiCacheable('payments.getPremiumGiftCodeOptions', {
            boost_peer: peerId !== undefined ? this.appPeersManager.getInputPeerById(peerId) : undefined
        });
    }
    getPremiumPromo(overwrite) {
        var _a;
        if (overwrite && this.premiumPromo) {
            this.premiumPromo = undefined;
        }
        return (_a = this.premiumPromo) !== null && _a !== void 0 ? _a : (this.premiumPromo = this.apiManager.invokeApiSingleProcess({
            method: 'help.getPremiumPromo',
            params: {},
            processResult: (helpPremiumPromo) => {
                this.appPeersManager.saveApiPeers(helpPremiumPromo);
                helpPremiumPromo.videos = helpPremiumPromo.videos.map((doc) => {
                    return this.appDocsManager.saveDoc(doc, { type: 'premiumPromo' });
                });
                return this.premiumPromo = helpPremiumPromo;
            }
        }));
    }
    checkGiftCode(slug) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.checkGiftCode',
            params: { slug },
            processResult: (checkedGiftCode) => {
                this.appPeersManager.saveApiPeers(checkedGiftCode);
                checkedGiftCode.slug = slug;
                if (checkedGiftCode.giveaway_msg_id) {
                    const fromPeerId = checkedGiftCode.from_id && this.appPeersManager.getPeerId(checkedGiftCode.from_id);
                    checkedGiftCode.giveaway_msg_id = this.appMessagesIdsManager.generateMessageId(checkedGiftCode.giveaway_msg_id, !fromPeerId || fromPeerId.isUser() ? undefined : fromPeerId.toChatId());
                }
                return checkedGiftCode;
            }
        });
    }
    applyGiftCode(slug) {
        // return Promise.reject({type: 'PREMIUM_SUB_ACTIVE_UNTIL_1703345751'});
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.applyGiftCode',
            params: { slug },
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
    getGiveawayInfo(peerId, mid) {
        if (isEphemeralMessageId(mid)) {
            return Promise.reject(makeError('MESSAGE_ID_INVALID'));
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getGiveawayInfo',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                msg_id: getServerMessageId(mid)
            }
        });
    }
    launchPrepaidGiveaway(peerId, id, purpose) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.launchPrepaidGiveaway',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                giveaway_id: id,
                purpose: this.normalizeStorePayment(purpose)
            },
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
    getStarsTopupOptions() {
        return this.apiManager.invokeApi('payments.getStarsTopupOptions');
    }
    getCachedStarsStatus() {
        if (this.starsStatus instanceof Promise)
            return;
        return this.starsStatus;
    }
    getStarsStatus(overwrite) {
        var _a;
        if (overwrite) {
            this.starsStatus = undefined;
        }
        if (this.starsStatus) {
            return this.starsStatus;
        }
        const startVersion = this.starsBalanceVersion;
        return this.starsStatus = this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarsStatus',
            params: {
                peer: this.appPeersManager.getInputPeerById(this.rootScope.myId)
            },
            processResult: (starsStatus) => {
                if (this.starsBalanceVersion !== startVersion && this.pendingStarsBalance) {
                    starsStatus.balance = this.pendingStarsBalance;
                }
                return this.starsStatus = this.saveStarsStatus(starsStatus);
            }
        });
    }
    getStarsStatusTon(overwrite) {
        var _a;
        if (overwrite) {
            this.starsStatusTon = undefined;
        }
        if (this.starsStatusTon) {
            return this.starsStatusTon;
        }
        const startVersion = this.starsTonBalanceVersion;
        return this.starsStatusTon = this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarsStatus',
            params: {
                peer: this.appPeersManager.getInputPeerById(this.rootScope.myId),
                ton: true
            },
            processResult: (starsStatus) => {
                if (this.starsTonBalanceVersion !== startVersion && this.pendingStarsTonBalance) {
                    starsStatus.balance = this.pendingStarsTonBalance;
                }
                return this.starsStatusTon = this.saveStarsStatus(starsStatus);
            }
        });
    }
    getStarsTransactions(offset = '', inbound, ton, peerId = this.rootScope.myId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarsTransactions',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                offset,
                inbound,
                outbound: inbound === false,
                limit: 30,
                ton
            },
            processResult: this.saveStarsStatus
        });
    }
    getStarsSubscriptions(offset, missingBalance) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarsSubscriptions',
            params: {
                // peer: this.appPeersManager.getInputPeerById(peerId),
                peer: this.appPeersManager.getInputPeerById(this.rootScope.myId),
                offset,
                missing_balance: missingBalance
            },
            processResult: this.saveStarsStatus
        });
    }
    changeStarsSubscription(subscriptionId, canceled) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.changeStarsSubscription',
            params: {
                subscription_id: subscriptionId,
                peer: this.appPeersManager.getInputPeerById(this.rootScope.myId),
                canceled
            }
        });
    }
    fulfillStarsSubscription(subscriptionId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.fulfillStarsSubscription',
            params: {
                subscription_id: subscriptionId,
                peer: this.appPeersManager.getInputPeerById(this.rootScope.myId)
            }
        });
    }
    // Bot-role endpoint: cancel or restore a user's Stars subscription.
    botCancelStarsSubscription(userId, chargeId, restore = false) {
        return this.apiManager.invokeApiSingle('payments.botCancelStarsSubscription', {
            flags: restore ? 1 : 0,
            restore: restore ? true : undefined,
            user_id: this.appUsersManager.getUserInput(userId),
            charge_id: chargeId
        });
    }
    sendStarsForm(invoice, formId) {
        const normalizedInvoice = this.normalizeInvoice(invoice);
        return this.apiManager.invokeApi('payments.sendStarsForm', {
            form_id: formId,
            invoice: normalizedInvoice
        }).then((result) => {
            this.processPaymentResult(result);
            if (normalizedInvoice._ === 'inputInvoiceStarGiftTransfer') {
                this.appGiftsManager.onPaidStarGiftTransfer(normalizedInvoice);
            }
            return result;
        });
    }
    getStarsTransactionsByID(transactionId) {
        if (!transactionId)
            return;
        return this.apiManager.invokeApi('payments.getStarsTransactionsByID', {
            peer: this.appPeersManager.getInputPeerById(this.rootScope.myId),
            id: [{ _: 'inputStarsTransaction', pFlags: {}, id: transactionId }]
        }).then((starsStatus) => {
            var _a;
            return (_a = starsStatus.history) === null || _a === void 0 ? void 0 : _a[0];
        });
    }
    getStarsGiftOptions(userId) {
        return this.apiManager.invokeApi('payments.getStarsGiftOptions', { user_id: this.appUsersManager.getUserInput(userId) });
    }
    getStarsGiveawayOptions() {
        return this.apiManager.invokeApi('payments.getStarsGiveawayOptions');
    }
    getStarGiftWithdrawalUrl(stargift, password) {
        return this.apiManager.invokeApi('payments.getStarGiftWithdrawalUrl', {
            stargift,
            password
        });
    }
    // Revenue and affiliate calls stay here so UI code consumes one entitlement/error surface.
    getStarsRevenueStats(peerId = this.rootScope.myId, dark = false, ton = false, overwrite = false) {
        if (peerId && typeof peerId === 'object' && !peerId.isPeerId) {
            const options = peerId;
            peerId = options.peerId !== undefined ? options.peerId : this.rootScope.myId;
            dark = !!options.dark;
            ton = !!options.ton;
            overwrite = !!(options.overwrite || options.revalidate);
        }
        const key = `${peerId}:${dark ? 1 : 0}:${ton ? 1 : 0}`;
        if (!overwrite && this.starsRevenueStats.has(key)) {
            return this.starsRevenueStats.get(key);
        }
        const request = this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarsRevenueStats',
            params: {
                dark,
                ton,
                peer: this.appPeersManager.getInputPeerById(peerId)
            },
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                this.rootScope.dispatchEvent('stars_revenue_stats', { peerId, dark, ton, stats: result });
                return result;
            },
            options: { overwrite }
        });
        this.starsRevenueStats.set(key, request);
        request.then(undefined, () => {
            if (this.starsRevenueStats.get(key) === request) {
                this.starsRevenueStats.delete(key);
            }
        });
        return request;
    }
    getStarsRevenueAdsAccountUrl(peerId = this.rootScope.myId) {
        if (peerId && typeof peerId === 'object' && !peerId.isPeerId) {
            peerId = peerId.peerId !== undefined ? peerId.peerId : this.rootScope.myId;
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarsRevenueAdsAccountUrl',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId)
            },
            processResult: (result) => result.url
        });
    }
    getStarsRevenueWithdrawalUrl(options = {}) {
        if (options && options.isPeerId) {
            options = { peerId: options };
        }
        const peerId = options.peerId !== undefined ? options.peerId : this.rootScope.myId;
        const ton = !!options.ton;
        const peer = options.peer || this.appPeersManager.getInputPeerById(peerId);
        const password = options.password || { _: 'inputCheckPasswordEmpty' };
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarsRevenueWithdrawalUrl',
            params: {
                ton,
                peer,
                amount: ton ? undefined : options.amount,
                password
            },
            processResult: (result) => result.url
        });
    }
    checkStarsRevenueWithdrawalAvailability() {
        return this.getStarsRevenueWithdrawalUrl({
            peer: { _: 'inputPeerEmpty' },
            password: { _: 'inputCheckPasswordEmpty' }
        });
    }
    getInputStarRefBot(bot) {
        if (bot && bot._) {
            return bot;
        }
        return this.appUsersManager.getUserInput(bot && bot.toUserId ? bot.toUserId() : bot);
    }
    getConnectedStarRefBots(options = {}) {
        const peerId = options.peerId !== undefined ? options.peerId : this.rootScope.myId;
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getConnectedStarRefBots',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                offset_date: options.offsetDate,
                offset_link: options.offsetLink,
                limit: options.limit || 50
            },
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                return result;
            },
            options: { overwrite: !!options.overwrite }
        });
    }
    getConnectedStarRefBot(peerId, bot) {
        if (peerId && typeof peerId === 'object' && !peerId.isPeerId) {
            bot = peerId.bot;
            peerId = peerId.peerId !== undefined ? peerId.peerId : this.rootScope.myId;
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getConnectedStarRefBot',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                bot: this.getInputStarRefBot(bot)
            },
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                return result;
            }
        });
    }
    getSuggestedStarRefBots(options = {}) {
        const peerId = options.peerId !== undefined ? options.peerId : this.rootScope.myId;
        const byDate = options.orderByDate || options.sort === 'date';
        const byRevenue = options.orderByRevenue || options.sort === 'revenue';
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getSuggestedStarRefBots',
            params: {
                order_by_revenue: byRevenue,
                order_by_date: byDate,
                peer: this.appPeersManager.getInputPeerById(peerId),
                offset: options.offset || '',
                limit: options.limit || 50
            },
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                return result;
            },
            options: { overwrite: !!options.overwrite }
        });
    }
    connectStarRefBot(peerId, bot) {
        if (peerId && typeof peerId === 'object' && !peerId.isPeerId) {
            bot = peerId.bot;
            peerId = peerId.peerId !== undefined ? peerId.peerId : this.rootScope.myId;
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.connectStarRefBot',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                bot: this.getInputStarRefBot(bot)
            },
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                this.rootScope.dispatchEvent('star_ref_bots_update', { peerId, result });
                return result;
            }
        });
    }
    editConnectedStarRefBot(peerId, link, revoked) {
        if (peerId && typeof peerId === 'object' && !peerId.isPeerId) {
            const options = peerId;
            peerId = options.peerId !== undefined ? options.peerId : this.rootScope.myId;
            link = options.link;
            revoked = options.revoked;
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.editConnectedStarRefBot',
            params: {
                revoked,
                peer: this.appPeersManager.getInputPeerById(peerId),
                link
            },
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                this.rootScope.dispatchEvent('star_ref_bots_update', { peerId, result });
                return result;
            }
        });
    }
    updateLocalStarsBalance(balance, fulfilledReservedStars) {
        const ton = balance._ === 'starsTonAmount';
        const starsStatus = balance._ === 'starsTonAmount' ? this.starsStatusTon : this.starsStatus;
        starsStatus.balance = balance;
        this.rootScope.dispatchEvent('stars_balance', {
            balance: formatStarsAmount(balance),
            ton
        });
    }
}
