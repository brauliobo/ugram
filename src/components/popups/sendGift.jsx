var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import bigInt from 'big-integer';
import PopupElement from '.';
import {STARS_CURRENCY} from '@appManagers/constants';
import {AvatarNewTsx} from '@components/avatarNew';
import {i18n} from '@lib/langPack';
import {createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show} from 'solid-js';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {StarsBalance, StarsStar} from '@components/popups/stars';
import LottieAnimation from '@components/lottieAnimation';
import lottieLoader from '@lib/lottie/lottieLoader';
import classNames from '@helpers/string/classNames';
import {StarGiftsGrid} from '@components/stargifts/stargiftsGrid';
import {fastRaf} from '@helpers/schedulers';
import PopupStarGiftInfo from '@components/popups/starGiftInfo';
import {createFakeBubbles} from '@components/chat/bubbles/fakeBubbles';
import {createServiceBubble} from '@components/chat/bubbles/service';
import {createStarGiftBubbleController} from '@components/chat/bubbles/starGiftNative';
import {InputFieldTsx} from '@components/inputFieldTsx';
import rootScope from '@lib/rootScope';
import Row from '@components/rowTsx';
import CheckboxFieldTsx from '@components/checkboxFieldTsx';
import Button from '@components/buttonTsx';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import {PremiumGiftBubble} from '@components/chat/bubbles/premiumGift';
import {formatMonthsDuration} from '@helpers/date';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {render} from 'solid-js/web';
import {ButtonIconTsx} from '@components/buttonIconTsx';
import numberThousandSplitter, {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import PopupPayment from '@components/popups/payment';
import {TransitionSliderTsx} from '@components/transitionTsx';
import maybe2x from '@helpers/maybe2x';
import {I18nTsx} from '@helpers/solid/i18n';
import {StarGiftBadge} from '@components/stargifts/stargiftBadge';
import Scrollable from '@components/scrollable2';
import {approxEquals} from '@helpers/number/approxEquals';
import {useAppState} from '@stores/appState';
import anchorCallback from '@helpers/dom/anchorCallback';
import {getOverlayRoot} from '@helpers/appWindow';
import {PeerTitleTsx} from '@components/peerTitleTsx';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import {IconTsx} from '@components/iconTsx';
import {ButtonMenuSelect, ButtonMenuSelectText} from '@components/buttonMenuSelect';
import {rgbIntToHex} from '@helpers/color';
import {PreloaderTsx} from '@components/putPreloader';
import {FloatingStarsBalance} from '@components/popups/floatingStarsBalance';
import {positionMenuTrigger} from '@helpers/positionMenu';
import appNavigationController from '@components/appNavigationController';
import {subscribeOn} from '@helpers/solid/subscribeOn';
import {inputStarGiftEquals} from '@appManagers/utils/gifts/inputStarGiftEquals';
import getStarGiftSendPolicy from '@appManagers/utils/gifts/getStarGiftSendPolicy';
import {updateStarGift} from '@appManagers/utils/gifts/updateStarGift';
import {ChipTab, ChipTabs} from '@components/chipTabs';
import safeAssign from '@helpers/object/safeAssign';
import PopupPremium from '@components/popups/premium';
import tsNow from '@helpers/tsNow';
import confirmationPopup from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import createStarGiftUpgradePopup from '@components/popups/starGiftUpgrade';
import {createProfileGiftsStore} from '@components/stargifts/profileStore';
import transferStarGift from '@components/popups/transferStarGift';
import {unwrap} from 'solid-js/store';
import styles from '@components/popups/sendGift.module.scss';
import Animated from '@helpers/solid/animations';
function prioritizeBirthdayGifts(gifts) {
    return gifts.slice().sort((a, b) => {
        const isBirthdayGift = (gift) => gift.raw._ === 'starGift' &&
            !gift.isResale &&
            !!gift.raw.pFlags.birthday;
        return Number(isBirthdayGift(b)) - Number(isBirthdayGift(a));
    });
}
function isStarGiftAllowed(gift, disallowedGifts) {
    return getStarGiftSendPolicy(gift, disallowedGifts).allowed;
}
function isBirthdayNearby(birthday) {
    if(!birthday)
        return false;
    const now = new Date();
    return [-1, 0, 1].some((offset) => {
        const date = new Date(now);
        date.setDate(date.getDate() + offset);
        return birthday.day === date.getDate() && birthday.month === date.getMonth() + 1;
    });
}
function GiftOptionsPage(props) {
    const [isPinned, setIsPinned] = createSignal(false);
    const isToSelf = props.peerId === rootScope.myId;
    const [category, setCategory] = createSignal('All');
    let categoriesContainer;
    let container;
    const giftPremiumSection = !!props.premiumOptions.length && props.peer._ === 'user' && !isToSelf && (<>
      <div class={styles.mainTitle}>
        {i18n('GiftPremium')}
      </div>
      <div class={styles.mainSubtitle}>
        <I18nTsx key="GiftTelegramPremiumDescription" args={<PeerTitleTsx peerId={props.peerId} onlyFirstName={props.peer._ === 'user'}/>}/>
      </div>
      <div class={styles.premiumOptionsContainer}>
        <For each={props.premiumOptions}>
          {(option) => {
            return (<div class={styles.premiumOption} onClick={() => props.onGiftChosen(option)}>
                <LottieAnimation lottieLoader={lottieLoader} class={styles.premiumOptionSticker} name={`Gift${option.months}`} size={84}/>
                <div class={styles.premiumOptionTitle}>
                  {formatMonthsDuration(option.months, false)}
                </div>
                <div class={styles.premiumOptionSubtitle}>
                  {i18n('PremiumStickersShort')}
                </div>
                <div class={styles.premiumOptionPrice}>
                  {paymentsWrapCurrencyAmount(option.price, option.currency)}
                </div>

                {option.discountPercent && (<StarGiftBadge class={styles.premiumOptionBadge} textClass={styles.premiumOptionBadgeText}>
                      -{Math.round(option.discountPercent)}%
                  </StarGiftBadge>)}

                {option.priceStars && (<div class={styles.premiumOptionPriceStars}>
                    {i18n('PremiumOr')}
                    <div class={styles.premiumOptionPriceStarsInner}>
                      <StarsStar />
                      {numberThousandSplitterForStars(option.priceStars)}
                    </div>
                  </div>)}
              </div>);
        }}
        </For>
      </div>
    </>);
    const handleCategoryChanged = (it) => {
        const wasPinned = isPinned();
        setCategory(it);
        fastRaf(() => {
            container.scrollTo({top: categoriesContainer.offsetTop - 56, behavior: wasPinned ? 'instant' : 'smooth'});
        });
    };
    const allowedOwnedGifts = createMemo(() => (unwrap(props.profileStore.items).filter((gift) => isStarGiftAllowed(gift, props.disallowedGifts))));
    const filteredGiftOptions = createMemo(() => {
        const category$ = category();
        if(category$ === 'All')
            return props.giftOptions;
        if(category$ === 'Collectibles') {
            return props.giftOptions.filter((it) => (it.raw.availability_remains > 0 && it.raw.upgrade_stars !== undefined) ||
                it.isResale);
        }
        return allowedOwnedGifts();
    });
    const handleGiftClick = (item) => __awaiter(this, void 0, void 0, function* () {
        if(category() === 'Owned') {
            transferStarGift(item, props.peerId).then((result) => {
                if(result) {
                    props.onClose();
                }
            });
            return;
        }
        const gift = item.raw;
        if(gift.availability_remains === 0 && !gift.resell_min_stars) {
            PopupElement.createPopup(PopupStarGiftInfo, {gift: item});
            return;
        }
        if(gift.pFlags.require_premium && !rootScope.premium) {
            PopupPremium.show();
            return;
        }
        if(gift.per_user_total && !gift.per_user_remains) {
            toastNew({langPackKey: 'StarGiftLimitReached', langPackArguments: [gift.per_user_total]});
            return;
        }
        if(gift.locked_until_date > tsNow(true)) {
            const result = yield rootScope.managers.apiManager.invokeApi('payments.checkCanSendGift', {
                gift_id: gift.id
            });
            if(result._ === 'payments.checkCanSendGiftResultFail') {
                confirmationPopup({
                    button: {langKey: 'OK', isCancel: true},
                    description: wrapRichText(result.reason.text, {entities: result.reason.entities})
                });
                return;
            }
        }
        props.onGiftChosen(item);
    });
    onMount(() => {
        fastRaf(() => {
            container.style.setProperty('--height', `${container.offsetHeight}px`);
        });
    });
    return (<Scrollable ref={container} onScroll={() => {
            container.classList.toggle(styles.isScrolled, container.scrollTop > 0);
            const containerRect = container.getBoundingClientRect();
            const rect = categoriesContainer.getBoundingClientRect();
            setIsPinned(approxEquals(rect.top - containerRect.top, 56, 0.1));
        }} onScrolledBottom={() => {
            if(category() === 'Owned') {
                props.profileStoreActions.loadNext();
            }
        }}>
      <div class={styles.mainContainer}>
        <div class={styles.mainHeader}>
          <ButtonIconTsx icon="close" onClick={props.onClose}/>
          <div class="popup-title">
            {i18n('StarGiftSendGift')}
          </div>
        </div>

        <div class={styles.recipientAvatar}>
          <img class={styles.recipientBackground} src={`assets/img/${maybe2x('stars_pay')}.png`}/>
          <AvatarNewTsx peerId={props.peerId} size={100}/>
        </div>

        {giftPremiumSection}

        <div class={styles.mainTitle}>
          {isToSelf ? i18n('StarGiftSendGiftSelf') : i18n('StarGiftSendGift')}
        </div>
        <div class={styles.mainSubtitle}>
          <I18nTsx key={isToSelf ? 'SendStarGiftSubtitleSelf' : 'SendStarGiftSubtitle'} args={isToSelf ? undefined : [<PeerTitleTsx peerId={props.peerId} onlyFirstName={props.peer._ === 'user'}/>]}/>
        </div>

        <ChipTabs value={category()} onChange={handleCategoryChanged} view={isPinned() ? 'secondary' : 'surface'} class={classNames(styles.categoriesContainer, isPinned() && styles.categoriesContainerPinned)} ref={categoriesContainer} center>
          <ChipTab value="All">
            {i18n('StarGiftCategoryAll')}
          </ChipTab>
          <Show when={!isToSelf && allowedOwnedGifts().length > 0}>
            <ChipTab value="Owned">
              {i18n('StarGiftCategoryOwned')}
            </ChipTab>
          </Show>
          <ChipTab value="Collectibles">
            {i18n('StarGiftCategoryCollectibles')}
          </ChipTab>
        </ChipTabs>

        <div class={styles.giftsGridContainer}>
          <Show when={category() === 'Owned' && props.profileStore.loading}>
            <PreloaderTsx />
          </Show>
          <StarGiftsGrid items={filteredGiftOptions()} view={category() === 'Owned' ? 'transfer' : 'list'} scrollParent={container} onClick={handleGiftClick}/>
        </div>
      </div>
    </Scrollable>);
}
function createSomeOrAll(options) {
    const [chosen, setChosen] = createSignal(null);
    return [
        () => {
            const chosen$ = chosen();
            if(chosen$ === null)
                return options();
            return chosen$;
        },
        (value) => {
            if(value && (value.length === options().length || value.length === 0)) {
                value = null;
            }
            setChosen(value);
        },
        () => chosen() !== null
    ];
}
function ResaleOptionsPage(props) {
    const [total, setTotal] = createSignal(null);
    const [sort, setSort] = createSignal('price');
    const [items, setItems] = createSignal([]);
    const [loading, setLoading] = createSignal(true);
    const [modelOptions, setModelOptions] = createSignal([]);
    const [chosenModelOptions, setChosenModelOptions, hasChosenModelOptions] = createSomeOrAll(modelOptions);
    const [modelPopupVisible, setModelPopupVisible] = createSignal(false);
    const [patternOptions, setPatternOptions] = createSignal([]);
    const [chosenPatternOptions, setChosenPatternOptions, hasChosenPatternOptions] = createSomeOrAll(patternOptions);
    const [patternPopupVisible, setPatternPopupVisible] = createSignal(false);
    const [backdropOptions, setBackdropOptions] = createSignal([]);
    const [chosenBackdropOptions, setChosenBackdropOptions, hasChosenBackdropOptions] = createSomeOrAll(backdropOptions);
    const [backdropPopupVisible, setBackdropPopupVisible] = createSignal(false);
    if(props.initialFilter) {
        switch(props.initialFilter._) {
            case 'starGiftAttributeModel':
                setChosenModelOptions([props.initialFilter]);
                break;
            case 'starGiftAttributePattern':
                setChosenPatternOptions([props.initialFilter]);
                break;
            case 'starGiftAttributeBackdrop':
                setChosenBackdropOptions([props.initialFilter]);
                break;
        }
    }
    let offset = '';
    let attributesHash = 0;
    let tempId = 0;
    const countersMap = new Map();
    function getCounterKey(attribute) {
        switch(attribute._) {
            case 'starGiftAttributeModel':
            case 'starGiftAttributePattern':
                return `model:${attribute.document.id}`;
            case 'starGiftAttributeIdModel':
            case 'starGiftAttributeIdPattern':
                return `model:${attribute.document_id}`;
            case 'starGiftAttributeIdBackdrop':
            case 'starGiftAttributeBackdrop':
                return `backdrop:${attribute.backdrop_id}`;
        }
    }
    let lastRequestedOffset = null;
    function loadMore() {
        return __awaiter(this, void 0, void 0, function* () {
            const _tempId = tempId;
            if(lastRequestedOffset === offset)
                return;
            if(offset === undefined)
                return; // no more items
            lastRequestedOffset = offset;
            const filters = [];
            if(hasChosenModelOptions()) {
                for(const option of chosenModelOptions()) {
                    filters.push({_: 'starGiftAttributeIdModel', document_id: option.document.id});
                }
            }
            if(hasChosenPatternOptions()) {
                for(const option of chosenPatternOptions()) {
                    filters.push({_: 'starGiftAttributeIdPattern', document_id: option.document.id});
                }
            }
            if(hasChosenBackdropOptions()) {
                for(const option of chosenBackdropOptions()) {
                    filters.push({_: 'starGiftAttributeIdBackdrop', backdrop_id: option.backdrop_id});
                }
            }
            const res = yield rootScope.managers.appGiftsManager.getResaleOptions({
                giftId: props.gift.raw.id,
                sort: sort(),
                attributesHash,
                filters,
                offset
            });
            if(_tempId !== tempId)
                return;
            if(res.counters) {
                for(const it of res.counters) {
                    countersMap.set(getCounterKey(it.attribute), it.count);
                }
            }
            if(res.attributes) {
                // ! filter attributes with 0 counts because they dont work server-side
                setModelOptions(res.attributes.models.filter(it => { var _a; return (_a = countersMap.get(getCounterKey(it))) !== null && _a !== void 0 ? _a : 0 > 0; }));
                setPatternOptions(res.attributes.patterns.filter(it => { var _a; return (_a = countersMap.get(getCounterKey(it))) !== null && _a !== void 0 ? _a : 0 > 0; }));
                setBackdropOptions(res.attributes.backdrops.filter(it => { var _a; return (_a = countersMap.get(getCounterKey(it))) !== null && _a !== void 0 ? _a : 0 > 0; }));
                attributesHash = res.attributesHash;
            }
            setItems((prev) => [...prev, ...res.items]);
            offset = res.next;
            setTotal(res.count);
            setLoading(false);
        });
    }
    onMount(() => {
        loadMore();
    });
    function loadFromStart() {
        offset = '';
        setItems([]);
        countersMap.clear();
        attributesHash = 0;
        lastRequestedOffset = null;
        tempId += 1;
        setLoading(true);
        loadMore();
    }
    subscribeOn(rootScope)('star_gift_update', (event) => {
        const idx = items().findIndex((it) => inputStarGiftEquals(it, event.input));
        if(idx !== -1) {
            if(event.resalePrice) {
                loadFromStart();
            }
            else {
                updateStarGift(items()[idx], event);
            }
        }
    });
    createEffect(on(() => [sort(), hasChosenModelOptions(), hasChosenPatternOptions(), hasChosenBackdropOptions()], loadFromStart, {defer: true}));
    const SORT_OPTIONS = {
        price: {
            icon: 'sort_price',
            text: 'StarGiftResaleSortPriceShort'
        },
        date: {
            icon: 'sort_date',
            text: 'StarGiftResaleSortDateShort'
        },
        num: {
            icon: 'sort_num',
            text: 'StarGiftResaleSortNumShort'
        }
    };
    let container;
    return (<div class={styles.secondPageContainer}>
      <div class={styles.resaleHeader}>
        <div class={styles.resaleHeaderInner}>
          <ButtonIconTsx icon={props.isFirst ? 'close' : 'back'} onClick={props.isFirst ? props.onClose : props.onBack}/>
          <div class={`popup-title ${styles.resaleTitle}`}>
            {props.gift.raw.title}
            <I18nTsx class={styles.resaleSubtitle} key="StarGiftResaleSubtitle" args={[total() !== null ? numberThousandSplitter(total()) : '...']}/>
          </div>
        </div>
        <div class={styles.resaleFilters}>
          <Scrollable axis="x">
            <div class={`${styles.resaleFilterChip} ${styles.resaleFilterChipSort} btn-menu-toggle`} ref={(el) => {
            ButtonMenuToggle({
                container: el,
                appendTo: getOverlayRoot(),
                onOpen: (e, menu) => {
                    positionMenuTrigger(el, menu, 'bottom-right', {top: 8});
                },
                direction: 'bottom-right',
                buttons: [
                    {
                        icon: 'sort_price',
                        text: 'StarGiftResaleSortPrice',
                        onClick: () => setSort('price')
                    },
                    {
                        icon: 'sort_date',
                        text: 'StarGiftResaleSortDate',
                        onClick: () => setSort('date')
                    },
                    {
                        icon: 'sort_num',
                        text: 'StarGiftResaleSortNum',
                        onClick: () => setSort('num')
                    }
                ]
            });
        }}>
              <IconTsx icon={SORT_OPTIONS[sort()].icon}/>
              <I18nTsx key={SORT_OPTIONS[sort()].text}/>
            </div>

            <ButtonMenuSelect class={styles.resaleFilterSelect} value={chosenModelOptions()} onValueChange={setChosenModelOptions} options={modelOptions()} deselectAllOnFirstSelect needStickerRenderer renderOption={(props) => {
            var _a;
            let stickerRef;
            onMount(() => {
                props.stickerRenderer.renderSticker(props.option.document, stickerRef);
                props.stickerRenderer.observeAnimated(stickerRef);
            });
            return (<>
                    <div class="btn-menu-item-icon" ref={stickerRef}/>
                    <div class="btn-menu-item-text">
                      <ButtonMenuSelectText text={props.option.name} highlight={props.highlight}/>
                      <span class={styles.resaleFilterChipCount}>
                        {' '}
                        {(_a = countersMap.get(getCounterKey(props.option))) !== null && _a !== void 0 ? _a : 0}
                      </span>
                    </div>
                    {props.chosen && <IconTsx icon="check" class="btn-menu-item-icon-right"/>}
                  </>);
        }} optionSearchText={(it) => it.name} optionKey={(it) => String(it.document.id)} onToggleMenu={setModelPopupVisible} direction="bottom-right">
              <div class={styles.resaleFilterChip}>
                <I18nTsx key={hasChosenModelOptions() ? 'StarGiftNModels' : 'StarGiftModel'} args={[String(chosenModelOptions().length)]}/>
                <IconTsx icon={modelPopupVisible() ? 'down_up' : 'up_down'}/>
              </div>
            </ButtonMenuSelect>

            <ButtonMenuSelect class={styles.resaleFilterSelect} value={chosenBackdropOptions()} onValueChange={setChosenBackdropOptions} options={backdropOptions()} deselectAllOnFirstSelect renderOption={(props) => {
            var _a;
            return (<>
                  <div class="btn-menu-item-icon">
                    <div class={styles.resaleFilterChipBackdrop} style={{
                    '--backdrop-center-color': rgbIntToHex(props.option.center_color),
                    '--backdrop-edge-color': rgbIntToHex(props.option.edge_color)
                }}/>
                  </div>
                  <div class="btn-menu-item-text">
                    <ButtonMenuSelectText text={props.option.name} highlight={props.highlight}/>
                    <span class={styles.resaleFilterChipCount}>
                      {' '}
                      {(_a = countersMap.get(getCounterKey(props.option))) !== null && _a !== void 0 ? _a : 0}
                    </span>
                  </div>
                  {props.chosen && <IconTsx icon="check" class="btn-menu-item-icon-right"/>}
                </>);
        }} optionSearchText={(it) => it.name} optionKey={(it) => String(it.backdrop_id)} onToggleMenu={setBackdropPopupVisible} direction="bottom-left">
              <div class={styles.resaleFilterChip}>
                <I18nTsx key={hasChosenBackdropOptions() ? 'StarGiftNBackdrops' : 'StarGiftBackdrop'} args={[String(chosenBackdropOptions().length)]}/>
                <IconTsx icon={backdropPopupVisible() ? 'down_up' : 'up_down'}/>
              </div>
            </ButtonMenuSelect>

            <ButtonMenuSelect class={styles.resaleFilterSelect} value={chosenPatternOptions()} onValueChange={setChosenPatternOptions} options={patternOptions()} deselectAllOnFirstSelect needStickerRenderer stickerOptions={{textColor: 'primary-text-color'}} renderOption={(props) => {
            var _a;
            let stickerRef;
            onMount(() => {
                props.stickerRenderer.renderSticker(props.option.document, stickerRef);
                props.stickerRenderer.observeAnimated(stickerRef);
            });
            return (<>
                    <div class="btn-menu-item-icon" ref={stickerRef}/>
                    <div class="btn-menu-item-text">
                      <ButtonMenuSelectText text={props.option.name} highlight={props.highlight}/>
                      <span class={styles.resaleFilterChipCount}>
                        {' '}
                        {(_a = countersMap.get(getCounterKey(props.option))) !== null && _a !== void 0 ? _a : 0}
                      </span>
                    </div>
                    {props.chosen && <IconTsx icon="check" class="btn-menu-item-icon-right"/>}
                  </>);
        }} optionSearchText={(it) => it.name} optionKey={(it) => String(it.document.id)} onToggleMenu={setPatternPopupVisible} direction="bottom-left">
              <div class={styles.resaleFilterChip}>
                <I18nTsx key={hasChosenPatternOptions() ? 'StarGiftNPatterns' : 'StarGiftPattern'} args={[String(chosenPatternOptions().length)]}/>
                <IconTsx icon={patternPopupVisible() ? 'down_up' : 'up_down'}/>
              </div>
            </ButtonMenuSelect>
          </Scrollable>
        </div>
      </div>

      <div class={styles.secondPageBody}>
        <Scrollable ref={container} onScrolledBottom={loadMore}>
          <Animated type="cross-fade">
            <Show when={!loading() && items().length > 0} fallback={loading() ? <PreloaderTsx /> : (<div class={styles.emptyPlaceholder}>
                  <I18nTsx key="StarGiftResaleNothingFound"/>
                </div>)}>
              <StarGiftsGrid class={styles.resaleGrid} items={items()} view="resale" scrollParent={container} autoplay={false} // ! todo: need shared canvas for decent performance
     onClick={(item) => {
            const popup = PopupElement.createPopup(PopupStarGiftInfo, {
                gift: item,
                resaleRecipient: props.peerId,
                onClickAway: props.onClose,
                onAttributeClick: (attribute) => {
                    switch(attribute._) {
                        case 'starGiftAttributeModel':
                            setChosenModelOptions([attribute]);
                            break;
                        case 'starGiftAttributeBackdrop':
                            setChosenBackdropOptions([attribute]);
                            break;
                        case 'starGiftAttributePattern':
                            setChosenPatternOptions([attribute]);
                            break;
                    }
                    popup.hide();
                }
            });
        }}/>
            </Show>
          </Animated>
        </Scrollable>
      </div>
    </div>);
}
function StarGiftLimitedProgress(props) {
    // NB: deliberately not reactive, gift won't change
    const left = i18n('StarGiftLimitedLeft', [props.gift.availability_remains]);
    left.classList.add(styles.limitedProgressLeft);
    const progress = 100 * props.gift.availability_remains / props.gift.availability_total;
    return (<div class={styles.limitedProgressWrap}>
      <div class={styles.limitedProgressBar}>
        <div class={styles.limitedProgressProgress} style={{width: `${100 * props.gift.availability_remains / props.gift.availability_total}%`}}/>
        <div class={styles.limitedProgressText} style={{
            'background-image': `linear-gradient(90deg, #fff ${progress}%, var(--secondary-text-color) ${progress}%)`
        }}>
          {left}
          {i18n('StarGiftLimitedSold2', [props.gift.availability_total - props.gift.availability_remains])}
        </div>
      </div>
    </div>);
}
function GiftPreviewBubbles(props) {
    const preview = createFakeBubbles({
        className: styles.bubblesContainer,
        peerId: props.peerId
    });
    preview.content.append(props.children);
    onCleanup(() => preview.destroy());
    return preview.element;
}
function GiftServiceBubble(props) {
    const service = createServiceBubble();
    service.element.append(props.children);
    createEffect(() => void service.update(props.message));
    onCleanup(() => service.destroy());
    return service.element;
}
function GiftStarBubble(props) {
    const controller = createStarGiftBubbleController(props);
    createEffect(() => controller.update({
        asUpgrade: props.asUpgrade,
        message: props.message
    }));
    onCleanup(() => controller.destroy());
    return controller.element;
}
function ChosenGiftPage(props) {
    const giftPolicy = props.chosenGift.type === 'stargift' ?
        getStarGiftSendPolicy(props.chosenGift, props.disallowedGifts) : undefined;
    const [textWithEntities, setTextWithEntities] = createSignal();
    const [anonymous, setAnonymous] = createSignal(false);
    const [payWithStars, setPayWithStars] = createSignal(false);
    const [withUpgrade, setWithUpgrade] = createSignal(!!(giftPolicy === null || giftPolicy === void 0 ? void 0 : giftPolicy.forceUpgrade));
    const [sending, setSending] = createSignal(false);
    const message = createMemo(() => ({
        _: 'messageService',
        pFlags: {out: true},
        id: 0,
        peer_id: {_: 'peerUser', user_id: props.peerId.toUserId()},
        date: 0,
        action: props.chosenGift.type === 'stargift' ? {
            _: 'messageActionStarGift',
            gift: props.chosenGift.raw,
            pFlags: {}
        } : {
            _: 'messageActionGiftPremium',
            currency: payWithStars() ? STARS_CURRENCY : props.chosenGift.currency,
            amount: payWithStars() ? props.chosenGift.priceStars : props.chosenGift.price,
            days: props.chosenGift.months * 30
        }
    }));
    function handleSubmit() {
        return __awaiter(this, void 0, void 0, function* () {
            setSending(true);
            let invoice;
            if(props.chosenGift.type === 'stargift') {
                const peer = yield rootScope.managers.appPeersManager.getInputPeerById(props.peerId);
                invoice = {
                    _: 'inputInvoiceStarGift',
                    pFlags: {
                        hide_name: anonymous() ? true : undefined,
                        include_upgrade: withUpgrade() ? true : undefined
                    },
                    message: textWithEntities(),
                    peer,
                    gift_id: props.chosenGift.raw.id
                };
            }
            else {
                const payWithStars$ = payWithStars();
                const inputUser = yield rootScope.managers.appUsersManager.getUserInput(props.peerId.toUserId());
                if(payWithStars$) {
                    invoice = {
                        _: 'inputInvoicePremiumGiftStars',
                        user_id: inputUser,
                        months: props.chosenGift.months,
                        message: textWithEntities()
                    };
                }
                else {
                    invoice = {
                        _: 'inputInvoicePremiumGiftCode',
                        purpose: {
                            _: 'inputStorePaymentPremiumGiftCode',
                            users: [inputUser],
                            currency: props.chosenGift.currency,
                            amount: props.chosenGift.price,
                            message: textWithEntities()
                        },
                        option: props.chosenGift.raw
                    };
                }
            }
            try {
                const popup = yield PopupPayment.create({
                    inputInvoice: invoice,
                    noShowIfStars: true,
                    purpose: 'stargift'
                });
                popup.addEventListener('finish', (result) => {
                    if(result === 'paid' || result === 'pending') {
                        props.onClose();
                        if(props.chosenGift.type === 'stargift' &&
                            props.chosenGift.raw._ === 'starGift' &&
                            props.chosenGift.raw.per_user_total &&
                            props.chosenGift.raw.per_user_remains) {
                            toastNew({
                                langPackKey: 'StarGiftLimitSent',
                                langPackArguments: [props.chosenGift.raw.per_user_remains - 1]
                            });
                        }
                    }
                    else {
                        setSending(false);
                    }
                });
            }
            catch(err) {
                setSending(false);
                toastNew({langPackKey: 'Error.AnError'});
                console.error('send gift error', err);
            }
        });
    }
    return (<div class={styles.secondPageContainer}>
      <div class={styles.secondPageHeader}>
        <ButtonIconTsx icon="back" onClick={props.onBack}/>
        <div class="popup-title">
          {i18n('StarGiftSendGift')}
        </div>
        {StarsBalance()}
      </div>

      <div class={styles.secondPageBody}>
        <Scrollable>
          <GiftPreviewBubbles peerId={props.peerId}>
            <GiftServiceBubble message={message()}>
              {props.chosenGift.type === 'stargift' ? (<GiftStarBubble gift={props.chosenGift} fromId={rootScope.myId} asUpgrade={withUpgrade()} ownerId={props.peerId} message={textWithEntities()} middleware={props.middleware} wrapStickerOptions={{play: true, loop: false}}/>) : (<PremiumGiftBubble title={i18n('ActionGiftPremiumTitle2', [formatMonthsDuration(props.chosenGift.months, false)])} subtitle={textWithEntities() ?
                wrapRichText(textWithEntities().text, {entities: textWithEntities().entities}) :
                i18n('ActionGiftPremiumSubtitle2')} buttonText={i18n('ActionGiftPremiumView')} assetName={`Gift${props.chosenGift.months}`}/>)}
            </GiftServiceBubble>
          </GiftPreviewBubbles>

          <div class={styles.formSheet}>
            {props.chosenGift.type === 'stargift' && props.chosenGift.raw.availability_total && (<StarGiftLimitedProgress gift={props.chosenGift.raw}/>)}
            <InputFieldTsx class={styles.formInput} placeholder='StarGiftMessagePlaceholder' instanceRef={(input) => {
            input.input.addEventListener('input', () => {
                const value = getRichValueWithCaret(input.input, true);
                setTextWithEntities(value.value ? {
                    _: 'textWithEntities',
                    text: value.value,
                    entities: value.entities
                } : undefined);
            });
        }} maxLength={useAppState()[0].appConfig.stargifts_message_length_max}/>
            {props.chosenGift.type === 'stargift' && (<Row>
                <Row.CheckboxFieldToggle>
                  <CheckboxFieldTsx checked={anonymous()} toggle onChange={setAnonymous}/>
                </Row.CheckboxFieldToggle>
                <Row.Title>{i18n('StarGiftHideMyName')}</Row.Title>
              </Row>)}
            {'months' in props.chosenGift && props.chosenGift.priceStars && (<Row>
                <Row.CheckboxFieldToggle>
                  <CheckboxFieldTsx checked={payWithStars()} toggle onChange={setPayWithStars}/>
                </Row.CheckboxFieldToggle>
                <Row.Title>
                  <I18nTsx key="PayWithStars" args={[
                <StarsStar />,
                numberThousandSplitterForStars(props.chosenGift.priceStars)
            ]}/>
                </Row.Title>
              </Row>)}
          </div>
          <div class={styles.formHint}>
            {props.chosenGift.type === 'stargift' ? i18n('StarGiftHideMyNameHint', [
            wrapRichText(props.peerName),
            wrapRichText(props.peerName)
        ]) : ''}
          </div>

          {props.chosenGift.type === 'stargift' &&
            props.chosenGift.raw.upgrade_stars &&
            (giftPolicy === null || giftPolicy === void 0 ? void 0 : giftPolicy.upgradeAllowed) &&
            !giftPolicy.forceUpgrade && (<>
              <div class={styles.formSheet}>
                <Row>
                  <Row.CheckboxFieldToggle>
                    <CheckboxFieldTsx checked={withUpgrade()} toggle onChange={setWithUpgrade}/>
                  </Row.CheckboxFieldToggle>
                  <Row.Title>
                    <I18nTsx key="StarGiftMakeUnique" args={[
                <StarsStar />,
                numberThousandSplitterForStars(props.chosenGift.raw.upgrade_stars)
            ]}>
                    </I18nTsx>
                  </Row.Title>
                </Row>
              </div>
              <div class={styles.formHint}>
                <I18nTsx key="StarGiftMakeUniqueHint" args={[
                wrapRichText(props.peerName),
                (() => {
                    const a = anchorCallback(() => createStarGiftUpgradePopup({
                        gift: props.chosenGift,
                        descriptionForPeerId: props.peerId
                    }));
                    a.append(i18n('StarGiftMakeUniqueLink'));
                    return a;
                })()
            ]}/>
              </div>
            </>)}
        </Scrollable>
      </div>

      <Button class={`${styles.formSend} btn-primary btn-color-primary`} onClick={handleSubmit} disabled={sending()}>
        <I18nTsx key="StarGiftSend" args={[(() => {
                if(props.chosenGift.type === 'stargift') {
                    const gift = props.chosenGift.raw;
                    let stars = gift.stars;
                    if(withUpgrade()) {
                        stars = bigInt(stars).add(gift.upgrade_stars).toString();
                    }
                    return paymentsWrapCurrencyAmount(stars, STARS_CURRENCY);
                }
                if(payWithStars()) {
                    return paymentsWrapCurrencyAmount(props.chosenGift.priceStars, STARS_CURRENCY);
                }
                return paymentsWrapCurrencyAmount(props.chosenGift.price, props.chosenGift.currency);
            })()
        ]}/>
      </Button>
    </div>);
}
export default class PopupSendGift extends PopupElement {
    constructor(options) {
        super(styles.popup, {
            title: 'StarGiftSendGift',
            closable: true,
            overlayClosable: true,
            body: true,
            onBackClick: () => {
                if(this.chosenGift()) {
                    this.setChosenGift(undefined);
                }
            }
        });
        safeAssign(this, options);
        this.construct();
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const [profileStore, profileStoreActions] = createProfileGiftsStore({
                peerId: rootScope.myId,
                initialFilters: {
                    unlimited: false,
                    limited: false,
                    upgradable: false
                }
            });
            const [loadedPremiumOptions, loadedGiftOptions, peer, cachedBirthdayNearby, userFull] = yield Promise.all([
                this.peerId.isUser() ? this.managers.appGiftsManager.getPremiumGiftOptions() : [],
                this.managers.appGiftsManager.getStarGiftOptions(),
                this.managers.appPeersManager.getPeer(this.peerId),
                this.peerId.isUser() ? this.managers.appPromoManager.isCachedBirthdayNearby(this.peerId).catch(() => false) : false,
                this.peerId.isUser() && this.peerId !== rootScope.myId ?
                    this.managers.appProfileManager.getProfile(this.peerId.toUserId()).catch(() => undefined) : undefined,
                !this.resaleParams && this.peerId !== rootScope.myId && profileStoreActions.loadNext()
            ]);
            const disallowedGifts = (_a = userFull === null || userFull === void 0 ? void 0 : userFull.disallowed_gifts) === null || _a === void 0 ? void 0 : _a.pFlags;
            const premiumOptions = (disallowedGifts === null || disallowedGifts === void 0 ? void 0 : disallowedGifts.disallow_premium_gifts) ? [] : loadedPremiumOptions;
            const allowedGiftOptions = loadedGiftOptions.filter((gift) => isStarGiftAllowed(gift, disallowedGifts));
            const allowedOwnedGifts = unwrap(profileStore.items).filter((gift) => isStarGiftAllowed(gift, disallowedGifts));
            const isBirthday = this.birthday || cachedBirthdayNearby || isBirthdayNearby(userFull === null || userFull === void 0 ? void 0 : userFull.birthday);
            const giftOptions = isBirthday ? prioritizeBirthdayGifts(allowedGiftOptions) : allowedGiftOptions;
            const hasAvailableGift = premiumOptions.length > 0 ||
                giftOptions.length > 0 ||
                allowedOwnedGifts.length > 0;
            if(!this.resaleParams && peer._ === 'user' && this.peerId !== rootScope.myId && !hasAvailableGift) {
                this.hide();
                toastNew({langPackKey: 'GiftRecipientDoesNotAccept'});
                return;
            }
            const [chosenGift, setChosenGift] = createSignal();
            if(this.resaleParams) {
                const selectedGift = giftOptions.find((it) => it.raw.id === this.resaleParams.giftId && it.isResale);
                if(!selectedGift && disallowedGifts &&
                    loadedGiftOptions.some((it) => it.raw.id === this.resaleParams.giftId && it.isResale)) {
                    this.hide();
                    toastNew({langPackKey: 'GiftRecipientDoesNotAccept'});
                    return;
                }
                setChosenGift(selectedGift);
            }
            this.chosenGift = chosenGift;
            this.setChosenGift = setChosenGift;
            const [currentPage, setCurrentPage] = createSignal(this.resaleParams ? 2 : 0);
            const secondPageNavigationItem = {
                type: 'left',
                onPop: () => void setCurrentPage(0)
            };
            onCleanup(() => {
                appNavigationController.removeItem(secondPageNavigationItem);
            });
            this.container.replaceChildren();
            const dispose = render(() => {
                var _a;
                return (<>
        <TransitionSliderTsx type="navigation" transitionTime={150} animateFirst={false} onTransitionStart={(id) => {
                        this.container.classList.toggle(styles.isChosenGift, id === 1);
                        if(id === 0) {
                            appNavigationController.removeItem(secondPageNavigationItem);
                        }
                        else {
                            appNavigationController.pushItem(secondPageNavigationItem);
                        }
                    }} onTransitionEnd={(id) => {
                        if(id === 0) {
                            this.setChosenGift(undefined);
                        }
                    }} currentPage={currentPage()}>
          <GiftOptionsPage peer={peer} peerId={this.peerId} premiumOptions={premiumOptions} giftOptions={giftOptions} disallowedGifts={disallowedGifts} onGiftChosen={(option) => {
                        setChosenGift(option);
                        setCurrentPage(option.isResale ? 2 : 1);
                    }} onClose={() => this.hide()} profileStore={profileStore} profileStoreActions={profileStoreActions}/>
          <Show when={chosenGift() !== undefined && !chosenGift().isResale}>
            <ChosenGiftPage peerId={this.peerId} peerName={peer._ === 'user' ? peer.first_name : peer.title} chosenGift={chosenGift()} disallowedGifts={disallowedGifts} middleware={this.middlewareHelper.get()} onBack={() => setCurrentPage(0)} onClose={() => this.hide()}/>
          </Show>
          <Show when={chosenGift() !== undefined && chosenGift().isResale}>
            <ResaleOptionsPage gift={chosenGift()} peerId={this.peerId} isFirst={this.resaleParams !== undefined} onBack={() => setCurrentPage(0)} onClose={() => this.hide()} initialFilter={(_a = this.resaleParams) === null || _a === void 0 ? void 0 : _a.filter}/>
          </Show>
        </TransitionSliderTsx>
        <FloatingStarsBalance class={styles.starsBalance}/>
      </>);
            }, this.container);
            this.addEventListener('closeAfterTimeout', dispose);
            this.show();
        });
    }
}
