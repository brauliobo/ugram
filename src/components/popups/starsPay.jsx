var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '.';
import { copyTextToClipboard } from '@helpers/clipboard';
import { formatFullSentTime } from '@helpers/date';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { renderImageFromUrlPromise } from '@helpers/dom/renderImageFromUrl';
import toggleDisability from '@helpers/dom/toggleDisability';
import maybe2x from '@helpers/maybe2x';
import safeAssign from '@helpers/object/safeAssign';
import appImManager from '@lib/appImManager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import I18n, { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import { replaceButtonIcon } from '@components/button';
import { putPreloader } from '@components/putPreloader';
import Table, { TablePeer } from '@components/table';
import { toastNew } from '@components/toast';
import PopupStars, { getExamplesAnchor, getStarsTransactionTitleAndMedia, StarsAmount, StarsBalance, StarsChange } from '@components/popups/stars';
import partition from '@helpers/array/partition';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import wrapTelegramUrlToAnchor from '@lib/richTextProcessor/wrapTelegramUrlToAnchor';
import cancelEvent from '@helpers/dom/cancelEvent';
import AppMediaViewer from '@components/mediaViewer';
import { NULL_PEER_ID, TON_CURRENCY } from '@appManagers/constants';
import tsNow from '@helpers/tsNow';
import classNames from '@helpers/string/classNames';
import { useChat } from '@stores/peers';
import wrapLocalSticker from '@components/wrappers/localSticker';
import liteMode from '@helpers/liteMode';
import PeerTitle from '@components/peerTitle';
import rootScope from '@lib/rootScope';
import { IconTsx } from '@components/iconTsx';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import apiManagerProxy from '@lib/apiManagerProxy';
import DEBUG from '@config/debug';
import makeError from '@helpers/makeError';
import bigInt from 'big-integer';
const TEST_FIRST_TIME = DEBUG && false;
export default class PopupStarsPay extends PopupElement {
    constructor(options) {
        super('popup-stars popup-stars-pay', {
            closable: true,
            overlayClosable: true,
            body: true,
            scrollable: true,
            footer: true,
            withConfirm: true,
            title: true,
            old: true
        });
        safeAssign(this, options);
        this.footer.classList.add('abitlarger');
        this.result = 'cancelled';
        let test = TEST_FIRST_TIME;
        const onConfirm = this.onConfirm = () => __awaiter(this, void 0, void 0, function* () {
            const { paymentForm } = this;
            if (this.isReceipt || (!paymentForm && !this.chatInvite && !this.subscription)) {
                this.hide();
                return;
            }
            const isTon = (paymentForm === null || paymentForm === void 0 ? void 0 : paymentForm.invoice.currency) === TON_CURRENCY;
            const itemPrice = paymentForm ? +paymentForm.invoice.prices[0].amount : (this.chatInvite ? +this.chatInvite.subscription_pricing.amount : +this.subscription.pricing.amount);
            const d = putPreloader(this.btnConfirm);
            const toggle = toggleDisability([this.btnConfirm], true);
            this.result = 'pending';
            let result;
            if (test) {
                test = false;
                result = Promise.reject(makeError('BALANCE_TOO_LOW'));
                // result = Promise.resolve();
            }
            else if (this.subscription) {
                result = this.managers.appPaymentsManager.changeStarsSubscription(this.subscription.id, !this.subscription.pFlags.canceled);
            }
            else {
                const balance = yield this.managers.appPaymentsManager[isTon ? 'getStarsStatusTon' : 'getStarsStatus']();
                if (bigInt(balance.balance.amount).lt(itemPrice)) {
                    result = Promise.reject(makeError('BALANCE_TOO_LOW'));
                }
                else {
                    result = this.managers.appPaymentsManager.sendStarsForm(this.inputInvoice, (paymentForm === null || paymentForm === void 0 ? void 0 : paymentForm.form_id) || this.chatInvite.subscription_form_id);
                }
            }
            try {
                yield result;
                this.result = 'paid';
                this.hide();
            }
            catch (err) {
                let shouldRetry = false;
                if (err.type === 'BALANCE_TOO_LOW') {
                    PopupElement.createPopup(PopupStars, {
                        itemPrice,
                        paymentForm: paymentForm,
                        ton: isTon,
                        onTopup: () => __awaiter(this, void 0, void 0, function* () {
                            yield this.reloadForm();
                            onConfirm();
                        }),
                        onCancel: () => {
                            this.result = 'cancelled';
                            this.hide();
                        },
                        purpose: this.purpose,
                        spendPurposePeerId: this.peerId
                    });
                }
                else if (err.type === 'FORM_EXPIRED') {
                    yield this.reloadForm();
                    shouldRetry = true;
                }
                else {
                    this.result = 'failed';
                }
                toggle();
                d.remove();
                if (shouldRetry) {
                    onConfirm();
                }
            }
        });
        attachClickEvent(this.btnConfirm, onConfirm, { listenerSetter: this.listenerSetter });
    }
    get form() {
        return this.paymentForm || this.transaction;
    }
    hide() {
        this.dispatchEvent('finish', this.result);
        return super.hide();
    }
    reloadForm() {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.paymentForm) {
                return;
            }
            this.paymentForm = (yield this.managers.appPaymentsManager.getPaymentForm(this.inputInvoice));
        });
    }
    setPaymentForm(paymentForm) {
        this.paymentForm = paymentForm;
        this.isReceipt = !!this.transaction || (paymentForm === null || paymentForm === void 0 ? void 0 : paymentForm._) === 'payments.paymentReceiptStars';
        this.isOutGift = !!this.transaction && !this.transaction.id;
        this.construct();
    }
    _construct(image, _title, avatar, link) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o;
        if (!this.isReceipt && (!this.subscription || tsNow(true) > this.subscription.until_date)) {
            this.header.append(StarsBalance());
        }
        this.footer.append(this.btnConfirm);
        this.body.after(this.footer);
        let amount;
        if (this.paymentForm) {
            const labeledPrice = this.paymentForm.invoice.prices[0];
            amount = labeledPrice.amount;
        }
        else if (this.chatInvite) {
            amount = this.chatInvite.subscription_pricing.amount;
        }
        else if (this.subscription) {
            amount = this.subscription.pricing.amount;
        }
        else {
            amount = formatStarsAmount(this.transaction.amount);
        }
        if (this.isReceipt) {
            this.btnConfirm.append(i18n('OK'));
        }
        else if (this.chatInvite) {
            this.btnConfirm.append(i18n('Stars.Subscribe.Button'));
            const terms = i18n('Stars.Subscribe.Terms');
            terms.classList.add('popup-footer-caption');
            this.btnConfirm.after(terms);
        }
        else if (this.subscription) {
            if (this.subscription.pFlags.canceled) {
                this.btnConfirm.append(i18n('Stars.Subscription.Renew'));
            }
            else {
                this.btnConfirm.className = 'btn-primary btn-secondary btn-primary-transparent danger';
                this.btnConfirm.append(i18n('Stars.Subscription.Cancel'));
            }
            if (this.subscription.until_date > tsNow(true)) {
                const chat = useChat(this.peerId.toChatId());
                if (chat.pFlags.left) {
                    const btnFulfill = document.createElement('button');
                    btnFulfill.classList.add('btn-primary', 'btn-color-primary');
                    btnFulfill.append(i18n('Stars.Subscription.Fulfill'));
                    btnFulfill.style.marginTop = '.5rem';
                    attachClickEvent(btnFulfill, () => __awaiter(this, void 0, void 0, function* () {
                        const toggle = toggleDisability([this.btnConfirm, btnFulfill], true);
                        try {
                            yield this.managers.appPaymentsManager.fulfillStarsSubscription(this.subscription.id);
                            hidePopupsWithCallback(() => {
                                appImManager.setInnerPeer({ peerId: this.peerId });
                            });
                        }
                        catch (err) {
                            console.error('fulfill error', err);
                            toggle();
                        }
                    }), { listenerSetter: this.listenerSetter });
                    this.btnConfirm.after(btnFulfill);
                }
            }
        }
        else {
            this.btnConfirm.append(i18n('Stars.ConfirmPurchaseButton', [amount]));
            replaceButtonIcon(this.btnConfirm, 'star');
        }
        const hidePopupsWithCallback = (callback, e) => {
            var _a;
            cancelEvent(e);
            this.hide();
            const starsPopups = PopupElement.getPopups(PopupStars);
            (_a = starsPopups === null || starsPopups === void 0 ? void 0 : starsPopups[0]) === null || _a === void 0 ? void 0 : _a.hide();
            this.hideWithCallback(callback);
        };
        let noStarsChange = false;
        let title, subtitle;
        if (this.transaction && this.transaction.pFlags.gift) {
            title = i18n(this.isOutGift ? 'StarsGiftSent' : 'StarsGiftReceived');
            subtitle = document.createDocumentFragment();
            const anchor = getExamplesAnchor(hidePopupsWithCallback);
            const title1 = new PeerTitle();
            title1.update({ peerId: this.peerId, wrapOptions: { middleware: this.middlewareHelper.get() } });
            subtitle.append(i18n(this.isOutGift ? 'ActionGiftStarsSubtitle' : 'ActionGiftStarsSubtitleYou', [title1.element]), ' ', anchor);
        }
        else if ((_a = this.transaction) === null || _a === void 0 ? void 0 : _a.extended_media) {
            title = i18n('StarMediaPurchase');
        }
        else if (this.paidMedia) {
            const [photos, videos] = partition(this.paidMedia.extended_media, (extendedMedia) => {
                if (extendedMedia._ === 'messageExtendedMedia') {
                    return extendedMedia.media._ !== 'messageMediaDocument';
                }
                else {
                    return extendedMedia.video_duration === undefined;
                }
            });
            const multiplePhotosLang = i18n('Stars.Unlock.Photos', [photos.length]);
            const multipleVideosLang = i18n('Stars.Unlock.Videos', [videos.length]);
            title = i18n('StarsConfirmPurchaseTitle');
            subtitle = i18n(this.peerId.isUser() ? 'Stars.Unlock.FromBot' : 'Stars.Unlock', [
                photos.length && videos.length ?
                    i18n('Stars.Unlock.Media', [multiplePhotosLang, multipleVideosLang]) :
                    (photos.length || videos.length) === 1 ? i18n(photos.length ? 'Stars.Unlock.Photo' : 'Stars.Unlock.Video') : (photos.length ? multiplePhotosLang : multipleVideosLang),
                _title,
                i18n('Stars.Unlock.Stars', [amount])
            ]);
        }
        else if (this.transaction && this.transaction.pFlags.reaction) {
            title = i18n('StarsReactionTitle');
        }
        else if ((_b = this.transaction) === null || _b === void 0 ? void 0 : _b.giveaway_post_id) {
            title = i18n(!this.transaction.id ? 'Stars' : 'StarsGiveawayPrizeReceived', [formatStarsAmount(this.transaction.amount)]);
            if (!this.transaction.id) {
                subtitle = (<span class="popup-stars-pay-boosts">
            <IconTsx icon="boost"/>
            {i18n('BoostingBoostsCountTitle', [this.boost.multiplier || 1])}
          </span>);
                noStarsChange = true;
            }
        }
        else if (this.form._ === 'payments.paymentFormStarGift') {
            title = i18n('StarsConfirmPurchaseTitle');
            subtitle = i18n(this.inputInvoice._ === 'inputInvoiceStarGiftTransfer' ? 'StarGiftConfirmTransferText' : 'StarGiftConfirmPurchaseText', [amount]);
        }
        else if (((_c = this.inputInvoice) === null || _c === void 0 ? void 0 : _c._) === 'inputInvoiceStarGiftDropOriginalDetails') {
            title = i18n('StarGiftDropOriginalDetailsTitle');
            subtitle = i18n('StarGiftDropOriginalDetailsText');
        }
        else if (this.transaction && !this.form.title) {
            title = i18n(this.transaction.subscription_period ? 'Stars.Subscription.Title' : 'Stars.TopUp');
        }
        else if (this.chatInvite) {
            title = i18n('Stars.Subscribe.Title');
            _title.style.display = 'inline';
            subtitle = i18n('Stars.Subscribe.Description', [_title, i18n('Stars.Unlock.Stars', [amount])]);
        }
        else if (this.subscription) {
            title = i18n('Stars.Subscription');
            subtitle = i18n('Stars.Subscription.Fee', [StarsAmount({ stars: amount })]);
            subtitle.classList.add('secondary');
        }
        else if ((_d = this.transaction) === null || _d === void 0 ? void 0 : _d.paid_messages) {
            title = i18n('PaidMessages.FeeForMessages', [this.transaction.paid_messages]);
            if (!this.transaction.pFlags.refund && +amount > 0) {
                subtitle = i18n('PaidMessages.YouReceiveWithCommissionNotice');
                Promise.resolve(apiManagerProxy.getAppConfig()).then((config) => {
                    const intlElement = I18n.weakMap.get(subtitle);
                    intlElement.compareAndUpdate({
                        key: 'PaidMessages.YouReceiveWithCommissionNotice',
                        args: [Math.round(config.stars_paid_message_commission_permille / 10)]
                    });
                });
            }
        }
        else {
            title = this.isReceipt ? wrapEmojiText(this.form.title) : i18n('StarsConfirmPurchaseTitle');
            subtitle = this.isReceipt ?
                wrapEmojiText(this.form.description) :
                i18n('StarsConfirmPurchaseText', [amount, wrapEmojiText(this.paymentForm.title), _title]);
        }
        const transactionId = (_f = (_e = this.transaction) === null || _e === void 0 ? void 0 : _e.id) !== null && _f !== void 0 ? _f : (_g = this.paymentForm) === null || _g === void 0 ? void 0 : _g.transaction_id;
        const onTransactionClick = () => {
            copyTextToClipboard(transactionId);
            toastNew({ langPackKey: 'StarsTransactionIDCopied' });
        };
        const messageAnchor = link && wrapTelegramUrlToAnchor(link);
        if (messageAnchor) {
            messageAnchor.textContent = link.replace('https://', '');
            messageAnchor.onclick = (e) => hidePopupsWithCallback(() => appImManager.openUrl(link), e);
        }
        const makeTablePeer = (peerId) => TablePeer({
            peerId,
            onClick: () => {
                hidePopupsWithCallback(() => {
                    appImManager.setInnerPeer({
                        peerId,
                        stack: this.message ? {
                            peerId: this.message.peerId,
                            mid: this.message.mid
                        } : undefined
                    });
                });
            }
        });
        const tablePeer = (this.isReceipt || this.subscription) && makeTablePeer(this.peerId);
        const isTon = ((_h = this.transaction) === null || _h === void 0 ? void 0 : _h.amount._) === 'starsTonAmount';
        const transactionIdSpan = transactionId && (<span onClick={onTransactionClick}>{wrapRichText(transactionId, { entities: [{ _: 'messageEntityCode', length: transactionId.length, offset: 0 }] })}</span>);
        let tableContent;
        if (this.subscription) {
            tableContent = [
                ['Stars.Subscription', tablePeer],
                ['Stars.Subscription.Subscribed', formatFullSentTime(this.subscription.until_date - this.subscription.pricing.period)],
                ['Stars.Subscription.Renews', formatFullSentTime(this.subscription.until_date)]
            ];
        }
        else if ((_j = this.transaction) === null || _j === void 0 ? void 0 : _j.giveaway_post_id) {
            messageAnchor.replaceChildren(i18n('BoostingGiveaway'));
            tableContent = [
                ['BoostingFrom', tablePeer],
                this.transaction.id && ['BoostingTo', makeTablePeer(rootScope.myId)],
                [this.transaction.id ? 'BoostingGift' : 'Giveaway.Prize', i18n('Stars', [formatStarsAmount(this.transaction.amount)])],
                ['BoostingReason', messageAnchor],
                this.transaction.id && ['StarsTransactionID', transactionIdSpan],
                ['StarsTransactionDate', formatFullSentTime(this.form.date, undefined, true)]
            ];
        }
        else if (this.transaction && this.transaction.pFlags.gift) {
            tableContent = [
                [this.isOutGift ? 'BoostingTo' : 'BoostingFrom', tablePeer]
            ];
            if (transactionIdSpan) {
                tableContent.push(['StarsTransactionID', transactionIdSpan]);
            }
            tableContent.push(['StarsTransactionDate', formatFullSentTime(this.form.date, undefined, true)]);
        }
        else if (this.isReceipt) {
            const realAmount = ((_k = this.transaction) === null || _k === void 0 ? void 0 : _k.paid_messages) &&
                !this.transaction.pFlags.refund &&
                this.transaction.starref_amount &&
                this.transaction.amount &&
                +amount > 0 &&
                (formatStarsAmount(this.transaction.starref_amount) + formatStarsAmount(this.transaction.amount));
            tableContent = [
                this.peerId ? [
                    ((_l = this.transaction) === null || _l === void 0 ? void 0 : _l.subscription_period) ? 'Stars.Subscription' : 'BoostingTo',
                    tablePeer
                ] : ['Stars.Via', _title],
                realAmount && ['PaidMessages.FullPrice', <StarsChange reverse noSign inline stars={realAmount} ton={isTon}/>],
                this.transaction && (this.transaction.extended_media || this.transaction.pFlags.reaction) && messageAnchor && [this.transaction.pFlags.reaction ? 'Message' : 'StarsTransactionMedia', messageAnchor],
                ['StarsTransactionID', transactionIdSpan],
                ['StarsTransactionDate', formatFullSentTime(this.form.date, undefined, true)]
            ];
        }
        return (<div class="popup-stars-pay-padding">
        {image}
        <div class="popup-stars-pay-images">
          <div class="popup-stars-pay-avatar" onClick={() => __awaiter(this, void 0, void 0, function* () {
                if (!this.isReceipt || !this.transaction.extended_media) {
                    return;
                }
                const extendedMedia = this.transaction.extended_media;
                const media = extendedMedia.map((messageMedia) => {
                    return messageMedia.photo ||
                        messageMedia.document;
                });
                const message = yield this.managers.appMessagesManager.generateStandaloneOutgoingMessage(this.peerId);
                message.media = {
                    _: 'messageMediaPaidMedia',
                    extended_media: extendedMedia.map((messageMedia) => {
                        return { _: 'messageExtendedMedia', media: messageMedia };
                    }),
                    stars_amount: 0
                };
                message.id = getServerMessageId(this.transaction.msg_id);
                message.mid = this.transaction.msg_id;
                const targets = media.map((media, index) => {
                    return { element: null, mid: 0, peerId: 0, index, message };
                });
                targets[0].element = avatar;
                new AppMediaViewer(true)
                    .setSearchContext({ peerId: 0, inputFilter: { _: 'inputMessagesFilterEmpty' }, useSearch: false })
                    .openMedia({
                    message,
                    target: targets[0].element,
                    fromRight: 0,
                    reverse: false,
                    prevTargets: [],
                    nextTargets: targets.slice(1)
                });
            })}>{avatar}</div>
        </div>
        <div class="popup-stars-title">{title}</div>
        {tableContent && !this.subscription && !noStarsChange && (<StarsChange stars={!this.transaction ? -+amount : amount} isRefund={!!((_o = (_m = this.transaction) === null || _m === void 0 ? void 0 : _m.pFlags) === null || _o === void 0 ? void 0 : _o.refund)} noSign={this.isOutGift} ton={isTon}/>)}
        {subtitle && <div class={classNames('popup-stars-subtitle', tableContent && !this.subscription && !this.boost && 'mt')}>{subtitle}</div>}
        {tableContent && (<>
            <Table class="popup-stars-pay-table" content={tableContent.filter(Boolean)}/>
            <div class="popup-stars-pay-tos">{i18n('Stars.TransactionTOS')}</div>
            {this.subscription && (<div class={classNames('popup-stars-pay-tos', 'popup-stars-pay-tos2', this.subscription.pFlags.canceled && 'danger')}>{i18n(this.subscription.pFlags.canceled ?
                        'Stars.Subscription.Cancelled' :
                        'Stars.Subscription.Active', [formatFullSentTime(this.subscription.until_date)])}</div>)}
          </>)}
      </div>);
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.chatInvite || ((_a = this.paymentForm) === null || _a === void 0 ? void 0 : _a._) === 'payments.paymentFormStarGift') {
                this.peerId = NULL_PEER_ID;
            }
            else if (this.paymentForm) {
                this.peerId = this.paymentForm.bot_id.toPeerId(false);
            }
            else if (this.subscription) {
                this.peerId = getPeerId(this.subscription.peer);
            }
            else if (this.transaction.peer._ === 'starsTransactionPeer') {
                this.peerId = getPeerId(this.transaction.peer.peer);
            }
            const [image, { title, media }, link] = yield Promise.all([
                (() => __awaiter(this, void 0, void 0, function* () {
                    const img = document.createElement('img');
                    img.classList.add('popup-stars-image');
                    yield renderImageFromUrlPromise(img, `assets/img/${maybe2x(this.boost ? 'stars' : 'stars_pay')}.png`);
                    return img;
                }))(),
                (() => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    const result = yield getStarsTransactionTitleAndMedia({
                        transaction: this.transaction,
                        middleware: this.middlewareHelper.get(),
                        size: 90,
                        paidMedia: this.paidMedia,
                        paidMediaPeerId: this.message ? this.message.fwdFromId || this.message.fromId : this.peerId,
                        chatInvite: this.chatInvite,
                        subscription: this.subscription,
                        photo: this.form._ === 'payments.paymentFormStarGift' ? undefined : (_a = this.form) === null || _a === void 0 ? void 0 : _a.photo
                    });
                    if (this.boost) {
                        result.media = undefined;
                        // const img = document.createElement('img');
                        // await renderImageFromUrlPromise(img, `assets/img/${maybe2x('stars')}.png`);
                        // result.media = img;
                        // img.classList.add('popup-stars-pay-star');
                    }
                    else if (this.transaction && (this.transaction.pFlags.gift || this.transaction.giveaway_post_id)) {
                        const size = 128;
                        result.media = yield wrapLocalSticker({
                            width: size,
                            height: size,
                            assetName: 'Gift3',
                            middleware: this.middlewareHelper.get(),
                            loop: false,
                            autoplay: liteMode.isAvailable('stickers_chat')
                        }).then((_a) => __awaiter(this, [_a], void 0, function* ({ container, promise }) {
                            container.classList.add('popup-stars-pay-sticker');
                            yield promise;
                            return container;
                        }));
                    }
                    else {
                        result.media.classList.add('popup-stars-pay-item');
                    }
                    return result;
                }))(),
                (() => __awaiter(this, void 0, void 0, function* () {
                    if ((!this.transaction || (!this.transaction.extended_media && !this.transaction.pFlags.reaction && !this.transaction.giveaway_post_id)) ||
                        !this.peerId ||
                        this.peerId.isUser()) {
                        return;
                    }
                    const channelId = this.peerId.toChatId();
                    const serverMsgId = getServerMessageId(this.transaction.msg_id || this.transaction.giveaway_post_id);
                    return `https://t.me/c/${channelId}/${serverMsgId}`;
                }))()
            ]);
            this.body.classList.toggle('is-receipt', this.isReceipt);
            this.appendSolid(() => this._construct(image, title, media, link));
            if (this.noShowIfStars) {
                this.onConfirm();
            }
            else {
                this.show();
            }
        });
    }
}
