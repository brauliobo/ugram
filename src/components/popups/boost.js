
import PopupElement, { addCancelButton } from '.';
import createBadge from '@helpers/createBadge';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import formatDuration from '@helpers/formatDuration';
import appImManager from '@lib/appImManager';
import { i18n } from '@lib/langPack';
import AppSelectPeers from '@components/appSelectPeers';
import confirmationPopup, { ignoreConfirmationCancel, isConfirmationCanceled } from '@components/confirmationPopup';
import LimitLine from '@components/limit';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import PopupPeer from '@components/popups/peer';
import PopupPremium from '@components/popups/premium';
import PopupReassignBoost from '@components/popups/reassignBoost';
import { toastNew } from '@components/toast';
import '@components/popups/boost.scss';
import backend from '@backend';
const className = 'popup-boost';
export default class PopupBoost extends PopupPeer {
    constructor(peerId, 
    /** what the level is needed for; without it the copy is about unlocking stories */
    reason) {
        super(className, {
            closable: true,
            overlayClosable: true,
            description: true,
            old: true
        });
        this.peerId = peerId;
        this.reason = reason;
        this.btnClose.remove();
        this.header.remove();
        this.construct();
    }
    async construct() {
        
            let [boostsStatus, myBoosts, limits, availability, peer] = await Promise.all([
                backend.payments.getBoostsStatus(this.peerId).catch(() => undefined),
                backend.payments.getMyBoosts(),
                backend.session.getLimits(),
                backend.session.getAvailability(),
                backend.peers.get(this.peerId)
            ]);
            const isPremiumPurchaseBlocked = !availability.premiumPurchase;
            const isBroadcast = backend.model.peer.isBroadcastChannel(peer);
            if (!boostsStatus) {
                toastNew({ langPackKey: 'CantBoostChat' });
                this.hide();
                return;
            }
            const entity = AppSelectPeers.renderEntity({
                key: this.peerId,
                middleware: this.middlewareHelper.get(),
                avatarSize: 30
            });
            entity.element.classList.add(`${className}-entity`, 'selector-user-alone', 'hover-primary');
            const entityBoosts = createBadge('span', 20, 'premium');
            entityBoosts.classList.add(`${className}-entity-badge`);
            entity.element.append(entityBoosts);
            attachClickEvent(entity.element, () => {
                this.hideWithCallback(() => {
                    appImManager.setInnerPeer({ peerId: this.peerId });
                });
            }, { listenerSetter: this.listenerSetter });
            const title = document.createElement('div');
            title.classList.add(`${className}-title`);
            const descriptionPeerTitle = await wrapPeerTitle({ peerId: this.peerId });
            await entity.avatar.readyThumbPromise;
            let hasStories, needBoostsForNextLevel, isMaxLevel, hasMyBoost, updated = false;
            const setBoostsStatus = (_boostsStatus) => {
                boostsStatus = _boostsStatus;
                const statusDetails = backend.model.payment.boostsStatusDetails(boostsStatus);
                hasStories = boostsStatus.level > 0 || statusDetails.nextLevelBoosts === boostsStatus.boosts;
                needBoostsForNextLevel = statusDetails.nextLevelBoosts - boostsStatus.boosts;
                isMaxLevel = statusDetails.nextLevelBoosts === undefined;
                hasMyBoost = backend.model.peer.isBoostMine(boostsStatus);
            };
            // the reason only holds until the level is actually raised — after that the live
            // "you boosted it" / "reached level N" copy is the correct one again
            const showReason = () => !!this.reason && !isMaxLevel && !updated;
            const setTitle = () => {
                if (showReason()) {
                    title.replaceChildren(i18n(this.reason.titleLangKey));
                }
                else if (hasMyBoost) {
                    title.replaceChildren(i18n(isBroadcast ? 'YouBoostedChannel' : 'YouBoostedGroup'));
                }
                else if (isMaxLevel) {
                    title.replaceChildren(i18n('BoostsMaxLevelReached'));
                }
                else if (hasStories) {
                    title.replaceChildren(i18n(isBroadcast ? 'HelpUpgradeChannel' : 'HelpUpgradeGroup'));
                }
                else {
                    title.replaceChildren(i18n('Boost.EnableStoriesFor'));
                }
            };
            const setDescription = () => {
                if (showReason()) {
                    this.description.replaceChildren(i18n(this.reason.descriptionLangKey, this.reason.descriptionArgs));
                }
                else if (updated && boostsStatus.level === 0 && hasStories) {
                    this.description.replaceChildren(i18n(isBroadcast ? 'Boost.DescriptionJustReachedLevel1' : 'Boost.DescriptionJustReachedLevel1.Group'));
                }
                else if (isMaxLevel || (updated && boostsStatus.level > 0)) {
                    this.description.replaceChildren(i18n(isBroadcast ? 'Boost.DescriptionJustReachedLevel' : 'Boost.DescriptionJustReachedLevel.Group', [
                        boostsStatus.level,
                        i18n('Boost.StoriesCount', [boostsStatus.level + 1])
                    ]));
                }
                else if (hasStories) {
                    this.description.replaceChildren(i18n('ChannelNeedBoostsDescriptionForNewFeatures', [
                        descriptionPeerTitle,
                        i18n('MoreBoosts', [needBoostsForNextLevel])
                    ]));
                }
                else {
                    this.description.replaceChildren(i18n(isBroadcast ? 'ChannelNeedBoostsDescriptionLevel1' : 'GroupNeedBoostsDescriptionLevel1', [
                        i18n('MoreBoosts', [needBoostsForNextLevel])
                    ]));
                }
            };
            const limitLine = new LimitLine({
                progress: true,
                hint: {
                    icon: 'boost',
                    noStartEnd: true
                }
            });
            this.description.before(limitLine.container, title, entity.element);
            const getGivenBoosts = () => {
                return backend.model.payment.myBoostsList(myBoosts).filter((myBoost) => myBoost.peerId === this.peerId);
            };
            const setInfo = () => {
                const statusDetails = backend.model.payment.boostsStatusDetails(boostsStatus);
                const progress = isMaxLevel ?
                    1 :
                    (boostsStatus.boosts - statusDetails.currentLevelBoosts) / (statusDetails.nextLevelBoosts - statusDetails.currentLevelBoosts);
                limitLine.setProgress(progress, '' + boostsStatus.boosts, {
                    from1: i18n('BoostsLevel', [boostsStatus.level]),
                    to1: i18n('BoostsLevel', [boostsStatus.level + 1]),
                    from2: i18n('BoostsLevel', [boostsStatus.level]),
                    to2: i18n('BoostsLevel', [boostsStatus.level + 1])
                });
                setTitle();
                setDescription();
                setButtons();
                entityBoosts.textContent = `x${getGivenBoosts().length}`;
                entityBoosts.classList.toggle('is-badge-empty', !hasMyBoost);
            };
            const setButtons = () => {
                this.setButtons(addCancelButton([isMaxLevel || (getGivenBoosts().length === backend.model.payment.myBoostsList(myBoosts).length && isPremiumPurchaseBlocked) ? {
                        langKey: 'OK',
                        isCancel: true
                    } : {
                        langKey: isBroadcast ? 'BoostChannel' : 'BoostGroup',
                        iconLeft: 'boost',
                        callback: onClick
                    }]));
            };
            const handleErrorType = (type) => {
                if (type === 'PREMIUM_ACCOUNT_REQUIRED') {
                    showPremiumNeeded();
                }
                else if (type === 'BOOST_NOT_MODIFIED') {
                    showAlreadyBoosting();
                }
                else if (type.includes('FLOOD_WAIT')) {
                    const wait = +type.split('_')[2];
                    confirmationPopup({
                        titleLangKey: 'CantBoostTooOften',
                        descriptionLangKey: 'CantBoostTooOftenDescription',
                        descriptionLangArgs: [wrapFormattedDuration(formatDuration(wait, 2), false)],
                        button: {
                            langKey: 'OK',
                            isCancel: true
                        }
                    }).catch(ignoreConfirmationCancel);
                }
                else if (type === 'PREMIUM_GIFTED_NOT_ALLOWED' || type === 'PREMIUM_GIFTED_USERS') {
                    confirmationPopup({
                        titleLangKey: 'CantBoostWithGiftedPremium',
                        descriptionLangKey: 'CantBoostWithGiftedPremiumDescription',
                        button: {
                            langKey: 'OK',
                            isCancel: true
                        }
                    }).catch(ignoreConfirmationCancel);
                }
            };
            const showPremiumNeeded = () => {
                confirmationPopup({
                    titleLangKey: 'PremiumNeeded',
                    descriptionLangKey: 'PremiumNeededForBoosting',
                    button: {
                        langKey: 'Yes'
                    }
                }).then(() => {
                    PopupPremium.show();
                }, ignoreConfirmationCancel);
            };
            const showAlreadyBoosting = () => {
              confirmationPopup({
                titleLangKey: 'Boost.Already',
                descriptionLangKey: 'Boost.AlreadyDescription',
                button: {
                  langKey: 'OK',
                  isCancel: true
                }
              }).catch(ignoreConfirmationCancel);
            };
            const onClick = async (e) => {
                var _a;
                cancelEvent(e);
                try {
                    const myBoostsEntries = backend.model.payment.myBoostsList(myBoosts);
                    const givenBoosts = getGivenBoosts();
                    const availableBoost = myBoostsEntries.find((myBoost) => !myBoost.peerId);
                    let type;
                    if (!backend.session.peekPremium()) {
                        type = 'PREMIUM_ACCOUNT_REQUIRED';
                    }
                    else if (givenBoosts.length === myBoostsEntries.length) {
                        await confirmationPopup({
                            titleLangKey: 'BoostingMoreBoostsNeeded',
                            descriptionLangKey: 'Boost.GetMoreBoosts',
                            descriptionLangArgs: [
                                await wrapPeerTitle({ peerId: this.peerId }),
                                limits.boostsPerGift
                            ],
                            button: {
                                langKey: 'GiftPremium'
                            }
                        });
                        this.hideWithCallback(() => {
                            appImManager.initGifting();
                        });
                        return;
                    }
                    else if (!availableBoost) {
                        this.hide();
                        PopupElement.createPopup(PopupReassignBoost, this.peerId, myBoosts, limits);
                        return;
                    } /*  else if(hasMyBoost) {
                      type = 'BOOST_NOT_MODIFIED';
                    } */
                    if (type) {
                        throw { type };
                    }
                    // const slots = [...givenBoosts, availableBoost].filter(Boolean).map((myBoost) => myBoost.slot);
                    await backend.payments.applyBoost(this.peerId, [availableBoost.slot]);
                    [myBoosts, boostsStatus] = await Promise.all([
                        backend.payments.getMyBoosts(),
                        backend.payments.getBoostsStatus(this.peerId)
                    ]);
                    updated = true;
                    setBoostsStatus(boostsStatus);
                    setInfo();
                }
                catch (err) {
                    if (isConfirmationCanceled(err)) {
                        return false;
                    }
                    if (err?.type) {
                        handleErrorType(err.type);
                        return false;
                    }
                    throw err;
                }
                return false;
            };
            setBoostsStatus(boostsStatus);
            setInfo();
            limitLine._setHintActive();
            this.show();
        
    }
}
