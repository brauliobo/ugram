<script setup vapor>
import {onBeforeUnmount, onMounted, onUpdated, ref, toRaw} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {AvatarNew} from '@components/avatarNew';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import LazyLoadQueue from '@components/lazyLoadQueue';
import SuperStickerRenderer from '@components/emoticonsDropdown/tabs/SuperStickerRenderer';
import rootScope from '@lib/rootScope';
import styles from '@components/stargifts/stargiftsGrid.module.scss';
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
  managers: rootScope.managers,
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
  return item.raw?.slug || item.raw?.id || item.raw?.num || item.saved?.msg_id || String(index);
}

function itemForKey(key) {
  return itemByKey.get(String(key));
}

function isSelected(item) {
  return props.selected ? !!props.selected(item) : false;
}

function isPinned(item) {
  return !!item.saved?.pFlags?.pinned_to_top;
}

function isPremium(item) {
  return props.view === 'list' && item.raw?._ === 'starGift' && item.raw.pFlags?.require_premium && item.raw.availability_remains > 0;
}

function isLocked(item) {
  return props.view === 'list' && item.raw?._ === 'starGift' && item.raw.locked_until_date > tsNow(true);
}

function itemStyle(item) {
  const color = item.collectibleAttributes?.backdrop?.edge_color || 0;
  return {'--overlay-color': rgbaToHexa(changeBrightness(getRgbColorFromTelegramColor(color), 0.9))};
}

function limitedBadge(item) {
  const gift = item.raw;
  if(!gift)
    return;
  if(gift?._ !== 'starGift') {
    if(props.view === 'profile' && item.resellPriceStars)
      return {key: 'StarGiftResaleBadgeProfile', class: styles.badgeResale};
    return {text: isPinned(item) || props.view === 'resale' ? `#${gift.num}` : t('StarGiftLimitedBadgeNum', [gift.availability_total]), class: styles.badgeUnique, backdropAttr: item.collectibleAttributes?.backdrop};
  }
  if(props.view === 'list' && item.isResale)
    return {key: 'StarGiftResaleBadge', class: styles.badgeResale};
  if(isPremium(item))
    return {key: 'StarGiftPremiumBadge', class: styles.badgePremium};
  if(props.view === 'list' && gift.availability_remains === 0)
    return {key: 'StarGiftSoldOutBadge', class: styles.badgeSoldout};
  if(gift.availability_total)
    return {text: props.view === 'list' ? t('StarGiftLimitedBadge') : t('StarGiftLimitedBadgeNum', [gift.availability_total])};
}

function buildGiftMenu(item, element, key) {
  if(props.view !== 'profile' || props.selected)
    return;
  const raw = item.raw;
  const saved = item.saved;
  const profilePeerId = props.profilePeerId ?? rootScope.myId;
  const isEditableUniqueGift = !!(raw?._ === 'starGiftUnique' && props.canManageGifts && saved);
  const buttons = [
    {
      icon: 'forward',
      text: 'ShareFile',
      verify: () => raw?._ === 'starGiftUnique',
      onClick: async() => {
        const chosen = await showSharingPicker2Popup();
        if(!chosen)
          return;
        await props.giftActions?.sendGiftLink?.(chosen, raw.slug);
        appImManager.setInnerPeer(chosen);
      }
    },
    {
      icon: saved?.pFlags?.pinned_to_top ? 'unpin' : 'pin',
      text: saved?.pFlags?.pinned_to_top ? 'StarGiftUnpin' : 'StarGiftPin',
      verify: () => isEditableUniqueGift,
      onClick: () => props.giftActions?.togglePinnedGift(item.input, profilePeerId)
    },
    {
      icon: 'link',
      text: 'CopyLink',
      verify: () => raw?._ === 'starGiftUnique',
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
        const submenuButtons = props.profileCollections.map((collection) => {
          const checkboxField = new CheckboxField({checked: !!saved.collection_id?.includes(collection.collection_id)});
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
                  collectionId: collection.collection_id,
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
          await props.giftActions?.setEmojiStatus(profilePeerId, {_: 'emojiStatusEmpty'});
        } else {
          PopupStarGiftWear.open(item, profilePeerId);
        }
      }
    },
    {
      icon: saved?.pFlags?.unsaved ? 'eye' : 'eyecross_outline',
      text: saved?.pFlags?.unsaved ? 'Show' : 'Hide',
      verify: () => !!item.isIncoming || isEditableUniqueGift,
      onClick: () => props.giftActions?.toggleGiftHidden(item.input, !saved?.pFlags?.unsaved)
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
      const peerId = item.saved?.from_id ? getPeerId(item.saved.from_id) : undefined;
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
onUpdated(hydrateItems);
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
div(ref="gridRef" :class="[styles.grid, props.class]" data-testid="stargifts-grid")
  div(
    v-for="(item, index) in props.items"
    :key="giftKey(item, index)"
    :class="[styles.gridItem, {profile: styles.viewProfile, transfer: styles.viewTransfer, list: styles.viewList, resale: styles.viewResale}[props.view], isPremium(item) && styles.itemPremium]"
    :style="itemStyle(item)"
    :data-stargift-grid-item="giftKey(item, index)"
    data-testid="stargift-grid-item"
    tabindex="0"
    @click="props.onClick?.(item)"
    @keydown="handleItemKeydown($event, item)"
  )
    span(v-if="props.selected" :class="styles.checkbox" :data-selected="isSelected(item)" aria-hidden="true") {{ isSelected(item) ? '✓' : '' }}
    div(v-if="isPremium(item)" :class="styles.itemPremiumBackground")
    StarGiftBackdrop(
      v-if="item.collectibleAttributes"
      :class="styles.itemBackdrop"
      :backdrop="item.collectibleAttributes.backdrop"
      :pattern-emoji="item.collectibleAttributes.pattern?.document"
      :small="true"
    )
    span(v-if="isPinned(item) && !item.resellOnlyTon" :class="[styles.itemPin, 'tgico']" aria-hidden="true") {{ getIconContent('pin2') }}
    span(v-if="isLocked(item)" :class="[styles.itemLock, 'tgico']" aria-hidden="true") {{ getIconContent('time_lock') }}
    span(v-if="item.resellOnlyTon && props.view !== 'transfer'" :class="[styles.tonIcon, 'tgico']" aria-hidden="true") {{ getIconContent('ton') }}
    span(v-if="props.view === 'profile' && item.saved?.pFlags?.unsaved" :class="[styles.itemUnsaved, 'tgico']" aria-hidden="true") {{ getIconContent('hide') }}
    span(:class="styles.itemSticker" data-stargift-sticker)
    div(v-if="props.view === 'list' && item.raw?._ === 'starGift'" :class="styles.itemPrice")
      span.tgico(aria-hidden="true") {{ getIconContent('star') }}
      span {{ item.isResale && item.raw.resell_min_stars ? `${numberThousandSplitterForStars(item.raw.resell_min_stars)}+` : numberThousandSplitterForStars(item.raw.stars) }}
    div(v-if="item.resellPriceStars && props.view !== 'transfer'" :class="styles.itemPrice")
      span.tgico(aria-hidden="true") {{ getIconContent('star') }}
      span {{ numberThousandSplitterForStars(item.resellPriceStars) }}
    div(v-if="props.view === 'transfer'" :class="styles.itemPrice") {{ t('StarGiftTransferFull') }}
    span(v-if="props.view === 'profile' && item.raw?._ === 'starGift' && !props.selected" :class="styles.itemFrom")
      span(v-if="item.saved?.from_id && !item.saved?.pFlags?.name_hidden" data-stargift-avatar)
      span(v-else :class="styles.itemFromAnonymous")
        img(src="/assets/img/anon_paid_reaction.png" alt="Anonymous")
    StarGiftBadge(
      v-if="limitedBadge(item)"
      :class="limitedBadge(item).class"
      :backdrop-attr="limitedBadge(item).backdropAttr"
    )
      template(v-if="limitedBadge(item).key") {{ t(limitedBadge(item).key) }}
      template(v-else) {{ limitedBadge(item).text }}
</template>
