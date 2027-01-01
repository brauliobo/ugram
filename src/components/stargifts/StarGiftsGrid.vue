<script setup>
import {onBeforeUnmount, onMounted, ref, toRaw, watch} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Grid from '@/vue/common/layout/Grid.vue';
import Icon from '@/vue/common/display/Icon.vue';
import {AvatarNew} from '@components/avatarNew';
import backend from '@backend';
import LazyLoadQueue from '@components/lazyLoadQueue';
import SuperStickerRenderer from '@components/emoticonsDropdown/tabs/SuperStickerRenderer';
import StarGiftBackdrop from '@components/stargifts/StarGiftBackdrop.vue';
import StarGiftBadge from '@components/stargifts/StarGiftBadge.vue';
import {changeBrightness, getRgbColorFromTelegramColor, rgbaToHexa} from '@helpers/color';
import createContextMenu from '@helpers/dom/createContextMenu';
import {showSharingPicker2Popup} from '@components/popups/pickUser';
import appImManager from '@lib/appImManager';
import {copyTextToClipboard} from '@helpers/clipboard';
import {toastNew} from '@components/toast';
import transferStarGift from '@components/popups/transferStarGift';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {formatGiftTon} from '@components/popups/floatingStarsBalance';
import tsNow from '@helpers/tsNow';
import PopupStarGiftWear from '@components/popups/starGiftWear';
import createSubmenuTrigger from '@components/createSubmenuTrigger';
import {ButtonMenuSync} from '@components/buttonMenu';
import CheckboxField from '@components/checkboxField';
import {getMiddleware} from '@helpers/middleware';

const props = defineProps({
  autoplay: {type: Boolean, default: true},
  canManageGifts: {type: Boolean, default: false},
  class: {type: String, default: undefined},
  giftActions: {type: Object, default: undefined},
  items: {type: Array, default: () => []},
  onClick: {type: Function, default: undefined},
  profileCollections: {type: Array, default: () => []},
  profilePeerId: {type: [Number, Object, String], default: undefined},
  avatarFactory: {type: Function, default: undefined},
  rendererFactory: {type: Function, default: undefined},
  scrollParent: {type: Object, default: undefined},
  selected: {type: Function, default: undefined},
  view: {type: String, required: true}
});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const lazyLoadQueue = new LazyLoadQueue();
const middlewareHelper = getMiddleware();
const itemMenus = new Map();
const avatars = new Map();
const itemByKey = new Map();
const gridRef = ref();
const renderer = props.rendererFactory ? props.rendererFactory({lazyLoadQueue}) : new SuperStickerRenderer({
  regularLazyLoadQueue: lazyLoadQueue,
  group: 'none',
  intersectionObserverInit: {root: props.scrollParent},
  visibleRenderOptions: {
    loop: false,
    play: props.autoplay,
    width: 120,
    height: 120
  },
  withLock: false,
  playOnHover: true
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function giftKey(item, index) {
  if(item.isResale) return `resale-${item.raw.id}`;
  return item.raw?.slug || item.raw?.id || item.raw?.num || backend.model.gift.savedDetails(item.saved)?.messageId || String(index);
}

function itemForKey(key) {
  return itemByKey.get(String(key));
}

function isSelected(item) {
  return props.selected ? !!props.selected(item) : false;
}

function isPinned(item) {
  return backend.model.gift.isSavedPinnedToTop(item.saved);
}

function isUnsaved(item) {
  return backend.model.gift.isSavedUnsaved(item.saved);
}

function isNameHidden(item) {
  return backend.model.gift.isSavedNameHidden(item.saved);
}

function isRegularGift(item) {
  return backend.model.gift.isRegular(item.raw);
}

function isPremium(item) {
  return props.view === 'list' && backend.model.gift.isRegular(item.raw) && backend.model.gift.isRequirePremium(item.raw) && backend.model.gift.details(item.raw)?.availability?.remains > 0;
}

function isLocked(item) {
  return props.view === 'list' && backend.model.gift.isRegular(item.raw) && backend.model.gift.details(item.raw)?.lockedUntil > tsNow(true);
}

function itemStyle(item) {
  const color = backend.model.gift.backdropColors(item.collectibleAttributes?.backdrop)?.edge || 0;
  return {'--overlay-color': rgbaToHexa(changeBrightness(getRgbColorFromTelegramColor(color), 0.9))};
}

function limitedBadge(item) {
  const gift = item.raw;
  if(!gift)
    return;
  const availability = backend.model.gift.details(gift)?.availability;
  if(!backend.model.gift.isRegular(gift)) {
    if(props.view === 'profile' && (item.resellPriceStars || item.resellPriceTon))
      return {key: 'StarGiftResaleBadgeProfile', class: 'stargifts-badge--resale'};
    return {text: isPinned(item) || props.view === 'resale' ? `#${gift.num}` : t('StarGiftLimitedBadgeNum', [availability?.total]), class: 'stargifts-badge--unique', backdropAttr: item.collectibleAttributes?.backdrop};
  }
  if(props.view === 'list' && item.isResale)
    return {key: 'StarGiftResaleBadge', class: 'stargifts-badge--resale'};
  if(isPremium(item))
    return {key: 'StarGiftPremiumBadge', class: 'stargifts-badge--premium'};
  if(props.view === 'list' && availability?.remains === 0)
    return {key: 'StarGiftSoldOutBadge', class: 'stargifts-badge--soldout'};
  if(availability?.total)
    return {text: props.view === 'list' ? t('StarGiftLimitedBadge') : t('StarGiftLimitedBadgeNum', [availability.total])};
}

function buildGiftMenu(item, element, key) {
  if(props.view !== 'profile' || props.selected)
    return;
  const raw = item.raw;
  const saved = item.saved;
  const profilePeerId = props.profilePeerId ?? backend.session.peekMyId();
  const isUniqueGift = backend.model.gift.isUnique(raw);
  const isEditableUniqueGift = !!(isUniqueGift && props.canManageGifts && saved);
  const buttons = [
    {
      icon: 'forward',
      text: 'ShareFile',
      verify: () => isUniqueGift,
      onClick: async() => {
        const chosen = await showSharingPicker2Popup();
        if(!chosen)
          return;
        await props.giftActions?.sendGiftLink?.(chosen, raw.slug);
        appImManager.setInnerPeer(chosen);
      }
    },
    {
      icon: backend.model.gift.isSavedPinnedToTop(saved) ? 'unpin' : 'pin',
      text: backend.model.gift.isSavedPinnedToTop(saved) ? 'StarGiftUnpin' : 'StarGiftPin',
      verify: () => isEditableUniqueGift,
      onClick: () => props.giftActions?.togglePinnedGift(item.input, profilePeerId)
    },
    {
      icon: 'link',
      text: 'CopyLink',
      verify: () => isUniqueGift,
      onClick: () => {
        copyTextToClipboard(`https://t.me/nft/${raw.slug}`);
        toastNew({langPackKey: 'LinkCopied'});
      }
    },
    {
      icon: 'gem_transfer_outline',
      text: 'StarGiftTransferFull',
      verify: () => isEditableUniqueGift,
      onClick: () => transferStarGift(item)
    },
    createSubmenuTrigger({
      options: {
        icon: 'folder',
        text: 'StarGiftCollectionsAddToCollection',
        verify: () => isEditableUniqueGift && props.profileCollections.length > 0
      },
      createSubmenu: () => {
        if(!saved || !item.input || !props.profileCollections.length)
          return ButtonMenuSync({buttons: []});
        const savedCollectionIds = backend.model.gift.savedDetails(saved)?.collectionIds;
        const submenuButtons = props.profileCollections.map((collection) => {
          const collectionId = backend.model.gift.collectionId(collection);
          const checkboxField = new CheckboxField({checked: !!savedCollectionIds?.includes(collectionId)});
          return {
            regularText: collection.title,
            checkboxField,
            noCheckboxClickListener: true,
            keepOpen: true,
            onClick: async() => {
              const wasChecked = checkboxField.checked;
              checkboxField.checked = !wasChecked;
              try {
                await props.giftActions?.updateGiftCollection({
                  peerId: props.profilePeerId,
                  collectionId,
                  [wasChecked ? 'delete' : 'add']: [item.input]
                });
              } catch{
                checkboxField.checked = wasChecked;
                toastNew({langPackKey: 'Error.AnError'});
              }
            }
          };
        });
        return ButtonMenuSync({buttons: submenuButtons});
      }
    }),
    {
      icon: item.isWearing ? 'crownoff_outline' : 'crown_outline',
      text: item.isWearing ? 'StarGiftWearStopFull' : 'StarGiftWearFull',
      verify: () => isEditableUniqueGift,
      onClick: async() => {
        if(item.isWearing) {
          await props.giftActions?.setEmojiStatus(profilePeerId, backend.model.input.emojiStatus({empty: true}));
        } else {
          PopupStarGiftWear.open(item, profilePeerId);
        }
      }
    },
    {
      icon: backend.model.gift.isSavedUnsaved(saved) ? 'eye' : 'eyecross_outline',
      text: backend.model.gift.isSavedUnsaved(saved) ? 'Show' : 'Hide',
      verify: () => !!item.isIncoming || isEditableUniqueGift,
      onClick: () => props.giftActions?.toggleGiftHidden(item.input, !backend.model.gift.isSavedUnsaved(saved))
    }
  ];
  const menu = createContextMenu({
    listenTo: element,
    buttons,
    middleware: middlewareHelper.get(),
    onElementReady: () => buttons.forEach((button) => button.onOpen?.())
  });
  itemMenus.set(String(key), menu);
}

function hydrateItems() {
  itemByKey.clear();
  props.items.forEach((item, index) => itemByKey.set(String(giftKey(item, index)), item));
  const createAvatar = props.avatarFactory || AvatarNew;
  gridRef.value?.querySelectorAll('[data-stargift-grid-item]').forEach((element) => {
    const key = element.dataset.stargiftGridItem;
    const item = itemForKey(key);
    if(!item)
      return;
    const sticker = element.querySelector('[data-stargift-sticker]');
    if(sticker && !sticker.dataset.rendered && item.sticker) {
      sticker.dataset.rendered = 'true';
      renderer.renderSticker(toRaw(item.sticker), sticker);
      renderer.observeAnimated(sticker);
    }
    const avatarMount = element.querySelector('[data-stargift-avatar]');
    if(avatarMount && !avatars.has(key)) {
      const peerId = backend.model.gift.savedDetails(item.saved)?.fromPeerId;
      if(peerId !== undefined) {
        const avatar = createAvatar({peerId, size: 20, middleware: middlewareHelper.get()});
        avatarMount.append(avatar.element);
        avatars.set(key, avatar);
      }
    }
    if(!itemMenus.has(key))
      buildGiftMenu(item, element, key);
  });
}

function handleItemKeydown(event, item) {
  if(event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  props.onClick?.(item);
}

onMounted(hydrateItems);
watch(() => props.items, hydrateItems, {flush: 'post'});
onBeforeUnmount(() => {
  itemMenus.forEach((menu) => menu.destroy());
  itemMenus.clear();
  avatars.forEach((avatar) => avatar.dispose?.());
  avatars.clear();
  middlewareHelper.destroy();
  renderer.destroy?.();
  lazyLoadQueue.clear();
  i18n.dispose?.();
});
</script>

<template lang="pug">
.stargifts-grid-wrap(ref="gridRef" :class="props.class" data-testid="stargifts-grid")
  Grid.stargifts-grid(:columns="3" gap="sm" :class="`stargifts-grid--${props.view}`")
    .stargifts-grid-item(
      v-for="(item, index) in props.items"
      :key="giftKey(item, index)"
      :class="[`is-${props.view}`, {'is-premium': isPremium(item)}]"
      :style="itemStyle(item)"
      :data-stargift-grid-item="giftKey(item, index)"
      data-testid="stargift-grid-item"
      tabindex="0"
      @click="props.onClick?.(item)"
      @keydown="handleItemKeydown($event, item)"
    )
      span.stargifts-item-checkbox(v-if="props.selected" :data-selected="isSelected(item)" aria-hidden="true") {{ isSelected(item) ? '✓' : '' }}
      .stargifts-item-premium-bg(v-if="isPremium(item)")
      StarGiftBackdrop.stargifts-item-backdrop(
        v-if="item.collectibleAttributes"
        :backdrop="item.collectibleAttributes.backdrop"
        :pattern-emoji="item.collectibleAttributes.pattern?.document"
        :small="true"
      )
      Icon.stargifts-item-pin(v-if="isPinned(item) && !item.resellOnlyTon" name="pin2")
      Icon.stargifts-item-lock(v-if="isLocked(item)" name="time_lock" danger)
      Icon.stargifts-item-ton(v-if="item.resellOnlyTon && props.view !== 'transfer'" name="ton")
      Icon.stargifts-item-unsaved(v-if="props.view === 'profile' && isUnsaved(item)" name="hide")
      span.stargifts-item-sticker(data-stargift-sticker)
      .stargifts-item-price(v-if="props.view === 'list' && isRegularGift(item)")
        Icon(name="star" size="xs")
        span {{ item.isResale && backend.model.gift.details(item.raw)?.resellMinStars ? `${numberThousandSplitterForStars(backend.model.gift.details(item.raw).resellMinStars)}+` : numberThousandSplitterForStars(item.raw.stars) }}
      .stargifts-item-price(v-if="item.resellOnlyTon && props.view !== 'transfer'") {{ formatGiftTon(item.resellPriceTon) }}
      .stargifts-item-price(v-else-if="item.resellPriceStars && props.view !== 'transfer'")
        Icon(name="star" size="xs")
        span {{ numberThousandSplitterForStars(item.resellPriceStars) }}
      .stargifts-item-price(v-if="props.view === 'transfer'") {{ t('StarGiftTransferFull') }}
      span.stargifts-item-from(v-if="props.view === 'profile' && isRegularGift(item) && !props.selected")
        span(v-if="backend.model.gift.savedDetails(item.saved)?.fromPeerId && !isNameHidden(item)" data-stargift-avatar)
        span.stargifts-item-from-anon(v-else="")
          img(:src="'assets/img/anon_paid_reaction.png'" alt="Anonymous")
      StarGiftBadge(
        v-if="limitedBadge(item)"
        :class="limitedBadge(item).class"
        :backdrop-attr="limitedBadge(item).backdropAttr"
      )
        template(v-if="limitedBadge(item).key") {{ t(limitedBadge(item).key) }}
        template(v-else="") {{ limitedBadge(item).text }}
</template>

<style scoped lang="scss">
@use "../../scss/variables.scss" as *;
@use "../../scss/mixins/respondTo" as *;

.stargifts-grid-wrap {
  flex: 1 0 auto;
  height: min-content;
}

.stargifts-grid {
  padding: 0 var(--ds-space-4) var(--ds-space-4);
  gap: var(--ds-space-2-5);
}

.stargifts-grid--profile {
  @include respond-to(handhelds) {
    max-width: var(--ds-size-384);
  }
}

.stargifts-grid-item {
  min-width: 0;
  overflow: hidden;
  padding: var(--ds-space-3-5) var(--ds-space-2-5) var(--ds-space-2-5);
  gap: var(--ds-space-2-5);
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;
  border-radius: var(--ds-radius-md-lg);
  cursor: pointer;
  background: var(--surface-color);

  &::before {
    content: "";
    position: absolute;
    inset: 0;
    background: var(--light-filled-secondary-text-color);
    opacity: 0;
    pointer-events: none;
  }

  &.is-premium {
    background: linear-gradient(180deg, var(--ds-star-amber-mid) 0%, var(--ds-star-orange-deep) 100%);
  }
}

.stargifts-item-premium-bg {
  position: absolute;
  z-index: 0;
  inset: var(--ds-space-0-5);
  background: var(--surface-color);
  opacity: 1;
  border-radius: var(--ds-radius-md);
}

:deep(.stargifts-item-backdrop) {
  position: absolute;
  inset: 0;
  --stargift-backdrop-offset-y: calc(var(--ds-space-12-5) * -1);
  border-radius: var(--ds-radius-md-lg);
}

.stargifts-item-sticker {
  position: relative;
  width: 100%;
  max-width: var(--ds-size-88);
  aspect-ratio: 1;
  z-index: 1;

  @include respond-to(handhelds) {
    width: var(--ds-size-72);
    height: var(--ds-size-72);
    max-width: none;
    aspect-ratio: auto;
  }
}

.stargifts-item-price {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: var(--ds-space-0-5);
  color: var(--ds-color-white);
  font-weight: var(--ds-weight-medium);
  font-size: var(--type-body-size);
  line-height: var(--ds-leading-none);
  padding: var(--ds-space-1-5) var(--ds-space-2-5) var(--ds-space-1-5) var(--ds-space-3);
  position: relative;
  z-index: 1;
}

.stargifts-grid-item.is-list .stargifts-item-price {
  overflow: hidden;
  background: var(--ds-amber-20-soft);
  color: var(--ds-star-orange-warm);
  border-radius: var(--ds-radius-pill);
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-medium);
  transition: background-color var(--transition-standard-in);

  &:hover {
    background: var(--ds-gold-31);
  }
}

.stargifts-grid-item.is-transfer .stargifts-item-price {
  overflow: hidden;
  background: var(--overlay-color);
  color: var(--ds-color-white);
  border-radius: var(--ds-radius-pill);
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-medium);
}

.stargifts-grid-item.is-resale .stargifts-item-price {
  background: var(--overlay-color);
  border-radius: var(--ds-radius-pill);
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-semibold);
}

.stargifts-grid-item.is-profile .stargifts-item-price {
  position: absolute;
  bottom: var(--ds-space-1-5);
  background: var(--overlay-color);
  border-radius: var(--ds-radius-pill);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-none);
  font-weight: var(--ds-weight-medium);
  gap: var(--ds-space-0-5);
  height: var(--ds-space-4-5);
  padding: 0 var(--ds-space-1-5);
}

.stargifts-item-from {
  position: absolute;
  left: 0;
  top: 0;
  padding: var(--ds-space-0-5);
  z-index: 1;
}

.stargifts-item-from-anon {
  background: linear-gradient(180deg, var(--ds-color-sky-400) var(--ds-pct-1-72), var(--ds-color-blue-bright) var(--ds-pct-94-83));
  border-radius: var(--ds-radius-round);
  width: var(--ds-space-5);
  height: var(--ds-space-5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1;

  img {
    width: var(--ds-space-4);
    object-fit: contain;
  }
}

.stargifts-item-pin {
  position: absolute;
  left: var(--ds-space-0-5);
  top: var(--ds-space-0-5);
  z-index: 1;
  font-size: var(--ds-text-5xl);
  color: var(--ds-color-white);
}

.stargifts-item-lock {
  position: absolute;
  left: var(--ds-space-1);
  top: var(--ds-space-1);
  z-index: 1;
  font-size: var(--ds-text-3xl);
}

.stargifts-item-unsaved {
  position: absolute;
  left: var(--ds-pct-50);
  top: var(--ds-pct-50);
  transform: translate(var(--ds-pct-neg-50), var(--ds-pct-neg-50));
  z-index: 2;
  font-size: var(--ds-text-xl);
  color: var(--ds-color-white);
  background: var(--ds-black-50);
  border-radius: var(--ds-radius-round);
  padding: var(--ds-space-2);
}

.stargifts-item-ton {
  width: var(--ds-space-6);
  height: var(--ds-space-6);
  background: var(--overlay-color);
  border-radius: var(--ds-radius-round);
  position: absolute;
  top: var(--ds-space-1);
  left: var(--ds-space-1);
  font-size: var(--ds-text-xl-lg);
  color: var(--ds-color-white);
  z-index: 2;
}

.stargifts-item-checkbox {
  position: absolute;
  top: var(--ds-space-2);
  left: var(--ds-space-2);
  z-index: 3;
  margin: 0;
  --size: var(--ds-space-5);
}

:deep(.stargifts-badge--soldout) {
  background: linear-gradient(180deg, var(--ds-color-red-coral) var(--ds-pct-1-72), var(--ds-color-red-gift) var(--ds-pct-94-83)) !important;
}

:deep(.stargifts-badge--resale) {
  background: linear-gradient(353.21deg, var(--ds-color-green-gift) var(--ds-pct-23-88), var(--ds-color-green-bright) var(--ds-pct-117-26)) !important;
}

:deep(.stargifts-badge--premium) {
  background: linear-gradient(353.21deg, var(--ds-star-amber-deep) var(--ds-pct-23-88), var(--ds-star-gold) var(--ds-pct-117-26)) !important;
}

:deep(.stargifts-badge--unique) {
  color: var(--ds-color-white);
}
</style>
