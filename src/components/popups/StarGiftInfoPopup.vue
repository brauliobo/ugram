<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';
import styles from './starGiftInfoPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const gift = computed(() => props.popupProps.gift || {});
const raw = computed(() => gift.value.raw || {});
const saved = computed(() => gift.value.saved || {});
const isUnique = computed(() => raw.value._ === 'starGiftUnique');
const isHidden = computed(() => !!saved.value.pFlags?.unsaved);
const modelName = computed(() => gift.value.collectibleAttributes?.model?.name || raw.value.model?.name || (typeof raw.value.model === 'string' ? raw.value.model : ''));
const backdropName = computed(() => gift.value.collectibleAttributes?.backdrop?.name || raw.value.backdrop?.name || (typeof raw.value.backdrop === 'string' ? raw.value.backdrop : ''));
const formattedValue = computed(() => {
  const val = props.popupProps.value;
  if(!val) return '';
  if(typeof val === 'string') return val;
  if(typeof val === 'object' && val.value !== undefined && val.currency) {
    return formatCurrencyPlain(val.value, val.currency);
  }
  return '';
});
const closeIcon = getIconContent('close');
const starIcon = getIconContent('star');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function statusTitle() {
  if(isUnique.value) return props.popupProps.title || raw.value.title || '';
  if(raw.value.availability_remains === 0) return t('StarGiftUnavailableTitle');
  return gift.value.isIncoming ? t('StarGiftReceivedTitle') : t('StarGiftTitle');
}

function date() {
  return saved.value.date ? new Date(saved.value.date * 1000).toLocaleDateString() : '';
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="star-gift-info-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    StarGiftSticker(:class="styles.gift" :gift="gift" :size="104" :show-backdrop="isUnique")
    h2 {{ statusTitle() }}
    p(v-if="date()" :class="styles.meta") {{ date() }}
  section(:class="styles.body")
    div(v-if="isUnique" :class="styles.title") {{ props.popupProps.title }}
    div(v-if="!isUnique && raw.stars" :class="styles.price")
      span.tgico(aria-hidden="true") {{ starIcon }}
      |  {{ numberThousandSplitterForStars(raw.stars) }}
    p(v-if="isUnique && raw.num" :class="styles.meta") {{ t('StarGiftCollectibleNum', [raw.num]) }}
    dl(:class="styles.details")
      div(v-if="modelName")
        dt {{ t('StarGiftModel') }}
        dd {{ modelName }}
      div(v-if="backdropName")
        dt {{ t('StarGiftBackdrop') }}
        dd {{ backdropName }}
      div(v-if="formattedValue")
        dt {{ t('StarGiftValue') }}
        dd {{ formattedValue }}
    p(v-if="isHidden" :class="styles.hint") {{ t('StarGiftHiddenHint') }}
  footer(:class="styles.footer")
    button.btn-secondary(v-if="isUnique" type="button" @click="props.popupProps.onShare()") {{ t('ShareFile') }}
    button.btn-secondary(v-if="isUnique" type="button" @click="props.popupProps.onValue()") {{ t('StarGiftValue') }}
    button.btn-secondary(v-if="props.popupProps.canUpgrade" type="button" @click="props.popupProps.onUpgrade()") {{ t('StarGiftStatusUpgrade') }}
    button.btn-secondary(v-if="isUnique && gift.ownerId" type="button" @click="props.popupProps.onWear()") {{ t('StarGiftWear') }}
    button.btn-secondary(v-if="props.popupProps.canAuction" type="button" @click="props.popupProps.onAuction()") {{ t('StarGiftAuction') }}
    button.btn-secondary(v-if="props.popupProps.canCraft" type="button" @click="props.popupProps.onCraft()") {{ t('StarGiftCraft') }}
    button.btn-secondary(v-if="saved.pFlags" type="button" @click="props.popupProps.onHide()") {{ t(isHidden ? 'StarGiftVisibleShowLink' : 'StarGiftVisibleHideLink') }}
    button.btn-primary(type="button" @click="props.controller.requestClose()") {{ t('OK') }}
</template>
