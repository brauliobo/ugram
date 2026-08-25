import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import forEachReverse from '@helpers/array/forEachReverse';
import makeError from '@helpers/makeError';
export default class AppPaymentsManager extends AppManager {
    constructor() {
        super(...arguments);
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
            const starsStatus = isTon ? this.starsStatusTon : this.starsStatus;
            if (!starsStatus || starsStatus instanceof Promise) {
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
    getPaymentForm(invoice) {
        return this.apiManager.invokeApi('payments.getPaymentForm', {
            invoice,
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
            invoice,
            info
        });
    }
    sendPaymentForm(invoice, formId, requestedInfoId, shippingOptionId, credentials, tipAmount) {
        return this.apiManager.invokeApi('payments.sendPaymentForm', {
            form_id: formId,
            invoice,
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
                purpose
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
        return (_a = this.starsStatus) !== null && _a !== void 0 ? _a : (this.starsStatus = this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarsStatus',
            params: {
                peer: this.appPeersManager.getInputPeerById(this.rootScope.myId)
            },
            processResult: (starsStatus) => {
                return this.starsStatus = this.saveStarsStatus(starsStatus);
            }
        }));
    }
    getStarsStatusTon(overwrite) {
        var _a;
        if (overwrite) {
            this.starsStatusTon = undefined;
        }
        return (_a = this.starsStatusTon) !== null && _a !== void 0 ? _a : (this.starsStatusTon = this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarsStatus',
            params: {
                peer: this.appPeersManager.getInputPeerById(this.rootScope.myId),
                ton: true
            },
            processResult: (starsStatus) => {
                return this.starsStatusTon = this.saveStarsStatus(starsStatus);
            }
        }));
    }
    getStarsTransactions(offset = '', inbound, ton) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarsTransactions',
            params: {
                peer: this.appPeersManager.getInputPeerById(this.rootScope.myId),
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
    sendStarsForm(invoice, formId) {
        return this.apiManager.invokeApi('payments.sendStarsForm', {
            form_id: formId,
            invoice
        }).then(this.processPaymentResult);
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
