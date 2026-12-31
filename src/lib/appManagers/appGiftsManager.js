import bigInt from 'big-integer';
import { STARS_CURRENCY } from '@appManagers/constants';
import { AppManager } from '@appManagers/manager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {nanotonToJsNumber} from '@helpers/number/nanoton';
import { inputStarGiftEquals } from '@appManagers/utils/gifts/inputStarGiftEquals';
import { randomLong } from '@helpers/random';
function mapPremiumOptions(premiumOptions) {
    const map = new Map();
    for (const option of premiumOptions) {
        if (option.users !== 1)
            continue;
        if (option.months !== 3 && option.months !== 6 && option.months !== 12)
            continue;
        if (map.has(option.months)) {
            const oldOption = map.get(option.months);
            if (oldOption.currency === STARS_CURRENCY) {
                oldOption.priceStars = oldOption.price;
                oldOption.price = option.amount;
                oldOption.currency = option.currency;
                oldOption.raw = option;
            }
            else if (option.currency === STARS_CURRENCY) {
                oldOption.priceStars = option.amount;
            }
            continue;
        }
        map.set(option.months, {
            type: 'premium',
            months: option.months,
            price: option.amount,
            currency: option.currency,
            discountPercent: 0,
            raw: option
        });
    }
    const threePrice = bigInt(map.get(3).price);
    const calcDiscount = (option, mul) => {
        const optionPrice = option.price;
        const rawPrice = threePrice.multiply(mul);
        if (rawPrice.lt(optionPrice))
            return;
        option.discountPercent = rawPrice.subtract(optionPrice).toJSNumber() / rawPrice.toJSNumber() * 100;
    };
    calcDiscount(map.get(6), 2);
    calcDiscount(map.get(12), 4);
    return [
        map.get(3),
        map.get(6),
        map.get(12)
    ];
}
export default class AppGiftsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.cachedStarGiftOptionsHash = 0;
        this.pinnedGiftsByPeer = new Map();
        this.activeStarGiftAuctions = undefined;
        this.activeStarGiftAuctionsResult = undefined;
    }
    after() {
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateNewMessage: ({ message }) => {
                if (message._ !== 'messageService')
                    return;
                const action = message.action;
                switch (action._) {
                    case 'messageActionStarGift':
                        this.rootScope.dispatchEvent('star_gift_list_update', { peerId: getPeerId(message.peer_id) });
                        break;
                    case 'messageActionStarGiftUnique': {
                        const peerId = getPeerId(message.peer_id);
                        this.rootScope.dispatchEvent('star_gift_list_update', { peerId });
                        if (action.pFlags.transferred && message.pFlags.out || action.resale_amount || action.pFlags.from_offer) {
                            this.rootScope.dispatchEvent('star_gift_list_update', { peerId: this.rootScope.myId });
                        }
                        if (action._ === 'messageActionStarGiftUnique' && action.pFlags.upgrade) {
                            this.wrapGiftFromMessage(message).then(gift => {
                                var _a;
                                this.rootScope.dispatchEvent('star_gift_upgrade', {
                                    gift,
                                    savedId: action.saved_id,
                                    fromMsgId: ((_a = message.reply_to) === null || _a === void 0 ? void 0 : _a._) === 'messageReplyHeader' ? message.reply_to.reply_to_msg_id : undefined
                                });
                            });
                        }
                        break;
                    }
                }
            },
            updateUserEmojiStatus: (upd) => {
                if (upd.user_id !== this.rootScope.myId)
                    return;
                if (this.wearingGiftSlug) {
                    this.rootScope.dispatchEvent('star_gift_update', { input: { _: 'inputSavedStarGiftSlug', slug: this.wearingGiftSlug }, wearing: false });
                }
                if (upd.emoji_status._ === 'emojiStatusCollectible') {
                    this.wearingGiftSlug = upd.emoji_status.slug;
                    this.rootScope.dispatchEvent('star_gift_update', { input: { _: 'inputSavedStarGiftSlug', slug: this.wearingGiftSlug }, wearing: true });
                }
                else {
                    this.wearingGiftSlug = null;
                }
            }
        });
    }
    async ensureHaveWearingGiftSlug() {
        var _a;
        if (this.wearingGiftSlug === undefined) {
            const self = this.appUsersManager.getSelf();
            if (!self)
                return;
            this.wearingGiftSlug = ((_a = self.emoji_status) === null || _a === void 0 ? void 0 : _a._) === 'emojiStatusCollectible' ? self.emoji_status.slug : null;
        }
        ;
    }
    wrapGift(gift) {
        if (gift._ === 'starGift') {
            return {
                type: 'stargift',
                raw: gift,
                sticker: this.appDocsManager.saveDoc(gift.sticker)
            };
        }
        else {
            let attrModel;
            let attrBackdrop;
            let attrPatern;
            let attrOrig;
            for (const attr of gift.attributes) {
                switch (attr._) {
                    case 'starGiftAttributeModel':
                        attr.document = this.appDocsManager.saveDoc(attr.document);
                        attrModel = attr;
                        break;
                    case 'starGiftAttributeBackdrop':
                        attrBackdrop = attr;
                        break;
                    case 'starGiftAttributePattern':
                        attr.document = this.appDocsManager.saveDoc(attr.document);
                        attrPatern = attr;
                        break;
                    case 'starGiftAttributeOriginalDetails':
                        attrOrig = attr;
                        break;
                }
            }
            let resellPriceStars;
            let resellPriceTon;
            if (gift.resell_amount) {
                for (const amount of gift.resell_amount) {
                    if (amount._ === 'starsAmount') {
                        resellPriceStars = amount.amount;
                    }
                    else if (amount._ === 'starsTonAmount') {
                        resellPriceTon = amount.amount;
                    }
                }
            }
            return {
                type: 'stargift',
                raw: gift,
                sticker: this.appDocsManager.saveDoc(attrModel.document),
                collectibleAttributes: {
                    model: attrModel,
                    backdrop: attrBackdrop,
                    pattern: attrPatern,
                    original: attrOrig
                },
                resellPriceStars,
                resellPriceTon,
                resellOnlyTon: gift.pFlags.resale_ton_only,
                ownerId: getPeerId(gift.owner_id),
                input: { _: 'inputSavedStarGiftSlug', slug: gift.slug },
                isWearing: gift.slug === this.wearingGiftSlug
            };
        }
    }
    async wrapGiftFromMessage(message) {
        var _a;
        const action = message.action;
        const gift = action.gift;
        const baseWrap = this.wrapGift(action.gift);
        const isIncomingGift = action._ === 'messageActionStarGiftUnique' && action.pFlags.upgrade ? !!message.pFlags.out : !message.pFlags.out;
        const saved = {
            _: 'savedStarGift',
            pFlags: {
                unsaved: action.pFlags.saved ? undefined : true,
                can_upgrade: action._ === 'messageActionStarGift' ? action.pFlags.can_upgrade : undefined,
                refunded: action.pFlags.refunded
            },
            from_id: isIncomingGift ? message.peer_id : { _: 'peerUser', user_id: this.rootScope.myId },
            date: message.date,
            gift,
            message: action._ === 'messageActionStarGift' ? action.message : (_a = baseWrap.collectibleAttributes.original) === null || _a === void 0 ? void 0 : _a.message,
            msg_id: action._ === 'messageActionStarGift' && action.pFlags.prepaid_upgrade ? action.gift_msg_id : message.id,
            convert_stars: gift._ === 'starGift' ? gift.convert_stars : undefined,
            upgrade_stars: gift._ === 'starGift' ? gift.upgrade_stars : undefined,
            transfer_stars: action._ === 'messageActionStarGiftUnique' ? action.transfer_stars : undefined,
            saved_id: action.saved_id,
            can_transfer_at: action._ === 'messageActionStarGiftUnique' ? action.can_transfer_at : undefined,
            can_resell_at: action._ === 'messageActionStarGiftUnique' ? action.can_resell_at : undefined,
            drop_original_details_stars: action._ === 'messageActionStarGiftUnique' ? action.drop_original_details_stars : undefined,
            prepaid_upgrade_hash: action._ === 'messageActionStarGift' ? action.prepaid_upgrade_hash : undefined
        };
        if (!baseWrap.ownerId) {
            baseWrap.ownerId = isIncomingGift ? this.rootScope.myId : message.peerId;
        }
        return Object.assign(Object.assign({}, baseWrap), { isIncoming: isIncomingGift, isConverted: action._ === 'messageActionStarGift' && Boolean(action.pFlags.converted), isUpgraded: action._ === 'messageActionStarGiftUnique' || Boolean(action.pFlags.upgraded), isUpgradedBySender: action._ === 'messageActionStarGift' && action.upgrade_stars !== undefined, saved, input: {
                _: 'inputSavedStarGiftUser',
                msg_id: saved.msg_id
            } });
    }
    async wrapGiftFromWebPage(attr) {
        return this.wrapGift(attr.gift);
    }
    async getPinnedGifts(peerId) {
        const res = await this.getProfileGifts({
            peerId,
            limit: (await this.apiManager.getAppConfig()).stargifts_pinned_to_top_limit
        });
        return res.gifts;
    }
    async getProfileGifts(params) {
        var _a, _b;
        if (params.peerId === this.rootScope.myId) {
            await this.ensureHaveWearingGiftSlug();
        }
        const isUser = params.peerId.isUser();
        const inputPeer = this.appPeersManager.getInputPeerById(params.peerId);
        const collectionsPromise = params.withCollections ?
            this.apiManager.invokeApiSingle('payments.getStarGiftCollections', {
                peer: inputPeer,
                hash: 0
            }) : null;
        const res = await this.apiManager.invokeApiSingleProcess({
            method: 'payments.getSavedStarGifts',
            params: {
                peer: inputPeer,
                offset: (_a = params.offset) !== null && _a !== void 0 ? _a : '',
                limit: (_b = params.limit) !== null && _b !== void 0 ? _b : 50,
                sort_by_value: params.sort === 'value',
                exclude_unlimited: params.unlimited === false,
                exclude_unupgradable: params.limited === false,
                exclude_upgradable: params.upgradable === false,
                exclude_unique: params.unique === false,
                exclude_saved: params.displayed === false,
                exclude_unsaved: params.hidden === false,
                collection_id: params.collectionId
            }
        });
        this.appPeersManager.saveApiPeers(res);
        const wrapped = res.gifts.map((it) => this.wrapSavedGift(it, params.peerId, inputPeer));
        let collections;
        if (collectionsPromise) {
            const res = await collectionsPromise;
            if (res._ === 'payments.starGiftCollections') {
                collections = res.collections;
                for (const it of collections) {
                    if (it.icon)
                        this.appDocsManager.saveDoc(it.icon);
                }
            }
        }
        if (!params.offset) {
            this.pinnedGiftsByPeer.set(params.peerId, wrapped.filter((it) => { var _a; return (_a = it.saved) === null || _a === void 0 ? void 0 : _a.pFlags.pinned_to_top; }).map((it) => it.input));
        }
        return {
            next: res.next_offset,
            gifts: wrapped,
            count: res.count,
            collections
        };
    }
    wrapSavedGift(saved, peerId, inputPeer = this.appPeersManager.getInputPeerById(peerId)) {
        const isUser = peerId.isUser();
        return Object.assign(Object.assign({}, this.wrapGift(saved.gift)), {
            ownerId: peerId,
            input: isUser ? {
                _: 'inputSavedStarGiftUser',
                msg_id: saved.msg_id
            } : {
                _: 'inputSavedStarGiftChat',
                peer: inputPeer,
                saved_id: saved.saved_id
            },
            isIncoming: isUser && this.rootScope.myId === peerId,
            saved
        });
    }
    async getStarGiftOptions() {
        const res = await this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarGifts',
            params: { hash: this.cachedStarGiftOptionsHash }
        });
        if (res._ === 'payments.starGiftsNotModified') {
            return this.cachedStarGiftOptions;
        }
        this.cachedStarGiftOptionsHash = res.hash;
        const options = [];
        for (const it of res.gifts) {
            const gift = this.wrapGift(it);
            const isResale = gift.raw._ === 'starGift' && !!gift.raw.availability_resale;
            if (isResale) {
                if (!!gift.raw.availability_remains) {
                    options.push(gift);
                    options.push(Object.assign(Object.assign({}, gift), { isResale }));
                }
                else {
                    gift.isResale = true;
                    options.push(gift);
                }
            }
            else {
                options.push(gift);
            }
        }
        return this.cachedStarGiftOptions = options;
    }
    checkCanSendGift(giftId) {
        return this.apiManager.invokeApiSingle('payments.checkCanSendGift', {
            gift_id: giftId
        });
    }
    async getCraftStarGifts({giftId, offset = '', limit = 50} = {}) {
        const result = await this.apiManager.invokeApiSingleProcess({
            method: 'payments.getCraftStarGifts',
            params: {gift_id: giftId, offset, limit},
            processResult: (res) => {
                this.appPeersManager.saveApiPeers(res);
                return res;
            }
        });
        const peerId = this.rootScope.myId;
        const peer = this.appPeersManager.getInputPeerById(peerId);
        return {
            count: result.count,
            next: result.next_offset,
            gifts: (result.gifts || []).map((saved) => this.wrapSavedGift(saved, peerId, peer)),
            raw: result
        };
    }
    craftStarGift(gifts) {
        const stargift = (Array.isArray(gifts) ? gifts : [gifts]).map((gift) => gift?._?.startsWith?.('inputSavedStarGift') ? gift : gift?.input || gift);
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.craftStarGift',
            params: {stargift},
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
                this.rootScope.dispatchEvent('star_gift_list_update', {peerId: this.rootScope.myId});
                return updates;
            }
        });
    }
    getGiftUpgradeAttributes(giftId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarGiftUpgradeAttributes',
            params: {gift_id: giftId},
            processResult: (result) => this.wrapAttributeList(result.attributes || [])
        });
    }
    getActiveStarGiftAuctions(overwrite = false) {
        if (!overwrite && this.activeStarGiftAuctions) {
            return this.activeStarGiftAuctions;
        }
        const request = this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarGiftActiveAuctions',
            params: {hash: 0},
            processResult: (result) => {
                if (result._ === 'payments.starGiftActiveAuctionsNotModified') {
                    return this.activeStarGiftAuctionsResult || result;
                }
                this.appPeersManager.saveApiPeers(result);
                const auctions = (result.auctions || []).map((auction) => Object.assign({}, auction, {
                    gift: this.wrapGift(auction.gift)
                }));
                return Object.assign({}, result, {auctions});
            },
            options: {overwrite}
        });
        this.activeStarGiftAuctions = request;
        request.then((result) => {
            this.activeStarGiftAuctions = result;
            this.activeStarGiftAuctionsResult = result;
            this.rootScope.dispatchEvent('star_gift_auctions_update', result);
        }, () => {
            if (this.activeStarGiftAuctions === request) {
                this.activeStarGiftAuctions = undefined;
            }
        });
        return request;
    }
    getStarGiftAuctionState(auction, version = 0) {
        let input = auction;
        if (typeof auction === 'number' || typeof auction === 'bigint') {
            input = {_: 'inputStarGiftAuction', gift_id: auction};
        } else if (typeof auction === 'string') {
            input = {_: 'inputStarGiftAuctionSlug', slug: auction};
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarGiftAuctionState',
            params: {auction: input, version},
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                if (result.gift) {
                    result.gift = this.wrapGift(result.gift);
                }
                return result;
            }
        });
    }
    getStarGiftAuctionAcquiredGifts(giftId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.getStarGiftAuctionAcquiredGifts',
            params: {gift_id: giftId},
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                return result;
            }
        });
    }
    reorderStarGiftCollections(peerId, order) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.reorderStarGiftCollections',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                order
            },
            processResult: (result) => {
                this.rootScope.dispatchEvent('star_gift_collections_update', {peerId, order});
                return result;
            }
        });
    }
    toggleChatStarGiftNotifications(peerId, enabled) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.toggleChatStarGiftNotifications',
            params: {
                enabled,
                peer: this.appPeersManager.getInputPeerById(peerId)
            },
            processResult: (result) => {
                this.rootScope.dispatchEvent('star_gift_notifications_update', {peerId, enabled});
                return result;
            }
        });
    }
    async toggleGiftHidden(gift, hidden) {
        this.rootScope.dispatchEvent('star_gift_update', { input: gift, unsaved: hidden });
        await this.apiManager.invokeApiSingle('payments.saveStarGift', {
            stargift: gift,
            unsave: hidden
        });
    }
    async convertGift(gift) {
        this.rootScope.dispatchEvent('star_gift_update', { input: gift, converted: true });
        await this.apiManager.invokeApiSingle('payments.convertStarGift', {
            stargift: gift
        });
    }
    async getPremiumGiftOptions() {
        const res = await this.apiManager.invokeApiCacheable('payments.getPremiumGiftCodeOptions');
        return mapPremiumOptions(res);
    }
    wrapAttributeList(attrs) {
        const models = [];
        const backdrops = [];
        const patterns = [];
        for (const attribute of attrs) {
            switch (attribute._) {
                case 'starGiftAttributeModel': {
                    attribute.document = this.appDocsManager.saveDoc(attribute.document);
                    models.push(attribute);
                    break;
                }
                case 'starGiftAttributeBackdrop': {
                    backdrops.push(attribute);
                    break;
                }
                case 'starGiftAttributePattern': {
                    attribute.document = this.appDocsManager.saveDoc(attribute.document);
                    patterns.push(attribute);
                    break;
                }
            }
        }
        return {
            models,
            backdrops,
            patterns
        };
    }
    async getUpgradePreview(giftId) {
        const res = await this.apiManager.invokeApiSingle('payments.getStarGiftUpgradePreview', {
            gift_id: giftId
        });
        return Object.assign(Object.assign({}, this.wrapAttributeList(res.sample_attributes)), { prices: res.prices.sort((a, b) => a.date - b.date), next_prices: res.next_prices.sort((a, b) => a.date - b.date) });
    }
    async getGiftBySlug(slug) {
        const [result, savedResult] = await Promise.all([
            this.apiManager.invokeApiSingle('payments.getUniqueStarGift', { slug }),
            this.apiManager.invokeApiSingle('payments.getSavedStarGift', {
                stargift: [{ _: 'inputSavedStarGiftSlug', slug }]
            }).catch(() => null)
        ]);
        this.appUsersManager.saveApiUsers(result.users);
        const ret = this.wrapGift(result.gift);
        if (savedResult) {
            this.appPeersManager.saveApiPeers(savedResult);
            ret.saved = savedResult.gifts[0];
            if (ret.raw._ === 'starGiftUnique' && !ret.raw.owner_id) {
                ret.raw.owner_id = { _: 'peerUser', user_id: this.rootScope.myId };
            }
        }
        return ret;
    }
    async getSavedGiftBySlug(slug) {
        const res = await this.apiManager.invokeApiSingle('payments.getSavedStarGift', {
            stargift: [{ _: 'inputSavedStarGiftSlug', slug }]
        }).catch(() => null);
        return res === null || res === void 0 ? void 0 : res.gifts[0];
    }
    async togglePinnedGift(gift, peerId) {
        var _a;
        const pinned = ((_a = this.pinnedGiftsByPeer.get(peerId)) !== null && _a !== void 0 ? _a : []).slice();
        const idx = pinned.findIndex((it) => inputStarGiftEquals(it, gift));
        if (idx !== -1) {
            pinned.splice(idx, 1);
        }
        else {
            pinned.push(gift);
        }
        await this.apiManager.invokeApiSingle('payments.toggleStarGiftsPinnedToTop', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            stargift: pinned
        });
        this.pinnedGiftsByPeer.set(peerId, pinned);
        this.rootScope.dispatchEvent('pinned_stargifts', { peerId, gifts: pinned });
    }
    upgradeStarGift(input, keepDetails) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.upgradeStarGift',
            params: {
                stargift: input,
                keep_original_details: keepDetails
            }
        }).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates);
        });
    }
    transferStarGift(input, toId, fromId) {
        return this.apiManager.invokeApiSingle('payments.transferStarGift', {
            stargift: input,
            to_id: this.appPeersManager.getInputPeerById(toId)
        }).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates);
            this.onStarGiftTransferred(fromId, toId);
        });
    }
    onPaidStarGiftTransfer({stargift, to_id}) {
        const fromId = stargift._ === 'inputSavedStarGiftChat' ?
            this.appPeersManager.getPeerId(stargift.peer) :
            this.rootScope.myId;
        this.onStarGiftTransferred(fromId, this.appPeersManager.getPeerId(to_id));
    }
    onStarGiftTransferred(fromId, toId) {
        if (fromId !== undefined) {
            this.rootScope.dispatchEvent('star_gift_list_update', { peerId: fromId });
        }
        this.rootScope.dispatchEvent('star_gift_list_update', { peerId: toId });
    }
    async getResaleOptions(params) {
        const res = await this.apiManager.invokeApi('payments.getResaleStarGifts', {
            gift_id: params.giftId,
            sort_by_num: params.sort === 'num',
            sort_by_price: params.sort === 'price',
            attributes: params.filters,
            attributes_hash: params.attributesHash,
            offset: params.offset,
            limit: 51 // divisible by 3 for even grid
        });
        this.appPeersManager.saveApiPeers(res);
        const wrappedGifts = res.gifts.map((it) => this.wrapGift(it));
        const ownedGifts = wrappedGifts.filter((it) => getPeerId(it.raw.owner_id) === this.rootScope.myId);
        if (ownedGifts.length > 0) {
            const savedGifts = await this.apiManager.invokeApiSingle('payments.getSavedStarGift', {
                stargift: ownedGifts.map((it) => it.input)
            }).catch(() => null);
            if (savedGifts) {
                this.appPeersManager.saveApiPeers(savedGifts);
                for (const it of ownedGifts) {
                    const savedGift = savedGifts.gifts.find((it) => it.gift.slug === it.gift.slug);
                    if (savedGift) {
                        it.saved = savedGift;
                    }
                }
            }
        }
        return {
            items: wrappedGifts,
            next: res.next_offset,
            count: res.count,
            counters: res.counters,
            attributes: res.attributes ? this.wrapAttributeList(res.attributes) : undefined,
            attributesHash: res.attributes_hash
        };
    }
    async updateResalePrice(gift, price) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'payments.updateStarGiftPrice',
            params: {
                stargift: gift,
                resell_amount: price !== null && price !== void 0 ? price : {
                    _: 'starsAmount',
                    amount: 0,
                    nanos: 0
                }
            },
            processResult: async(updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
                const prices = price ? [price] : [];
                if ((price === null || price === void 0 ? void 0 : price._) === 'starsTonAmount') {
                    // need price in stars. we cant refetch the gift directly so estimate it based on rates
                    const appConfig = await this.apiManager.getAppConfig();
                    const usd = nanotonToJsNumber(price.amount) * appConfig.ton_usd_rate;
                    const stars = usd / (appConfig.stars_usd_sell_rate_x1000 / 100) * 1000;
                    prices.push({
                        _: 'starsAmount',
                        amount: Math.round(stars),
                        nanos: 0
                    });
                }
                this.rootScope.dispatchEvent('star_gift_update', { input: gift, resalePrice: prices });
            }
        });
    }
    async getGiftValue(slug) {
        const res = await this.apiManager.invokeApiSingle('payments.getUniqueStarGiftValueInfo', {
            slug
        });
        return res;
    }
    async getFloorPrice(giftName) {
        var _a, _b, _c;
        return (_c = (_b = (_a = this.cachedStarGiftOptions) === null || _a === void 0 ? void 0 : _a.find(option => option.raw._ === 'starGift' && option.raw.title === giftName)) === null || _b === void 0 ? void 0 : _b.raw) === null || _c === void 0 ? void 0 : _c.resell_min_stars;
    }
    createCollection(options) {
        return this.apiManager.invokeApiSingle('payments.createStarGiftCollection', {
            peer: this.appPeersManager.getInputPeerById(options.peerId),
            title: options.title,
            stargift: options.stargift || []
        }).then((collection) => {
            if (collection.icon)
                this.appDocsManager.saveDoc(collection.icon);
            return collection;
        });
    }
    deleteCollection(options) {
        return this.apiManager.invokeApiSingle('payments.deleteStarGiftCollection', {
            peer: this.appPeersManager.getInputPeerById(options.peerId),
            collection_id: options.collectionId
        });
    }
    async updateCollection(options) {
        var _a, _b, _c, _d, _e, _f;
        // optimistically update collection_id on affected gifts
        for (const input of (_a = options.add) !== null && _a !== void 0 ? _a : []) {
            this.rootScope.dispatchEvent('star_gift_update', { input, addCollectionId: options.collectionId });
        }
        for (const input of (_b = options.delete) !== null && _b !== void 0 ? _b : []) {
            this.rootScope.dispatchEvent('star_gift_update', { input, removeCollectionId: options.collectionId });
        }
        try {
            const res = await this.apiManager.invokeApiSingle('payments.updateStarGiftCollection', {
                peer: this.appPeersManager.getInputPeerById(options.peerId),
                collection_id: options.collectionId,
                add_stargift: ((_c = options.add) === null || _c === void 0 ? void 0 : _c.length) ? options.add : undefined,
                delete_stargift: ((_d = options.delete) === null || _d === void 0 ? void 0 : _d.length) ? options.delete : undefined,
                title: options.title
            });
            if (res.icon)
                this.appDocsManager.saveDoc(res.icon);
            return res;
        }
        catch (err) {
            // revert optimistic updates
            for (const input of (_e = options.add) !== null && _e !== void 0 ? _e : []) {
                this.rootScope.dispatchEvent('star_gift_update', { input, removeCollectionId: options.collectionId });
            }
            for (const input of (_f = options.delete) !== null && _f !== void 0 ? _f : []) {
                this.rootScope.dispatchEvent('star_gift_update', { input, addCollectionId: options.collectionId });
            }
            throw err;
        }
    }
    async resolveGiftOffer(msgId, action) {
        await this.apiManager.invokeApiSingleProcess({
            method: 'payments.resolveStarGiftOffer',
            params: {
                offer_msg_id: msgId,
                decline: action === 'reject'
            },
            processResult: async(updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
    async createGiftOffer(options) {
        await this.apiManager.invokeApiSingleProcess({
            method: 'payments.sendStarGiftOffer',
            params: {
                peer: this.appPeersManager.getInputPeerById(options.peerId),
                slug: options.slug,
                price: options.amount,
                duration: options.duration,
                random_id: randomLong()
            },
            processResult: async(updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
}
