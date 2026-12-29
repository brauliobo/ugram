<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';
import {formatSystemDateTimestamp} from '@helpers/date';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';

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
  return saved.value.date ? formatSystemDateTimestamp(saved.value.date) : '';
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.gift-info-popup(
  :scrollable="false"
  gap="none"
  data-testid="star-gift-info-popup-content"
)
  template(#header="")
    DsStack.gift-info-header(direction="column" align="center" gap="xs")
      DsButton.gift-info-close(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      StarGiftSticker.gift-info-sticker(:gift="gift" :size="104" :show-backdrop="isUnique")
      h2.gift-info-heading {{ statusTitle() }}
      p.gift-info-meta(v-if="date()") {{ date() }}
  DsStack.gift-info-body(direction="column" gap="md")
    .gift-info-title(v-if="isUnique") {{ props.popupProps.title }}
    DsStack.gift-info-price(v-if="!isUnique && raw.stars" direction="row" align="center" justify="center" gap="xs")
      DsIcon(name="star" size="md")
      span {{ numberThousandSplitterForStars(raw.stars) }}
    p.gift-info-meta.is-centered(v-if="isUnique && raw.num") {{ t('StarGiftCollectibleNum', [raw.num]) }}
    DsStack.gift-info-details(direction="column" gap="none")
      DsRow.gift-info-row(v-if="modelName" compact bordered :title="t('StarGiftModel')" :value="modelName")
      DsRow.gift-info-row(v-if="backdropName" compact bordered :title="t('StarGiftBackdrop')" :value="backdropName")
      DsRow.gift-info-row(v-if="formattedValue" compact bordered :title="t('StarGiftValue')" :value="formattedValue")
    p.gift-info-hint(v-if="isHidden") {{ t('StarGiftHiddenHint') }}
  template(#footer="")
    DsStack.gift-info-footer(direction="row" justify="end" gap="sm" wrap full-width)
      DsButton(v-if="isUnique" variant="secondary" @click="props.popupProps.onShare()") {{ t('ShareFile') }}
      DsButton(v-if="isUnique" variant="secondary" @click="props.popupProps.onValue()") {{ t('StarGiftValue') }}
      DsButton(v-if="props.popupProps.canUpgrade" variant="secondary" @click="props.popupProps.onUpgrade()") {{ t('StarGiftStatusUpgrade') }}
      DsButton(v-if="isUnique && gift.ownerId" variant="secondary" @click="props.popupProps.onWear()") {{ t('StarGiftWear') }}
      DsButton(v-if="props.popupProps.canAuction" variant="secondary" @click="props.popupProps.onAuction()") {{ t('StarGiftAuction') }}
      DsButton(v-if="props.popupProps.canCraft" variant="secondary" @click="props.popupProps.onCraft()") {{ t('StarGiftCraft') }}
      DsButton(v-if="saved.pFlags" variant="secondary" @click="props.popupProps.onHide()") {{ t(isHidden ? 'StarGiftVisibleShowLink' : 'StarGiftVisibleHideLink') }}
      DsButton(variant="primary" @click="props.controller.requestClose()") {{ t('OK') }}
</template>

<style scoped>
.gift-info-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  border-radius: var(--ds-radius-xl);
  overflow: hidden;
  background: var(--surface-color);
}

.gift-info-header {
  position: relative;
  padding: var(--ds-space-5);
  background: linear-gradient(145deg, var(--ds-color-navy-card), var(--ds-color-teal-dark));
  color: var(--ds-color-white);
  text-align: center;
}

.gift-info-close {
  position: absolute;
  top: var(--ds-space-3);
  left: var(--ds-space-3);
  color: var(--ds-color-white);
}

.gift-info-sticker {
  display: grid;
  place-items: center;
  width: var(--ds-size-112);
  height: var(--ds-size-112);
  margin: var(--ds-space-2) auto var(--ds-space-2);
  border-radius: var(--ds-radius-round);
  background: var(--ds-white-12);
}

.gift-info-heading {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.gift-info-meta,
.gift-info-hint {
  margin: 0;
  color: var(--secondary-text-color, var(--ds-white-68));
}

.gift-info-header .gift-info-meta {
  color: var(--ds-white-68);
}

.gift-info-meta.is-centered {
  text-align: center;
}

.gift-info-body {
  padding: var(--ds-space-5);
}

.gift-info-title {
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-semibold);
  text-align: center;
}

.gift-info-price {
  font-size: var(--ds-text-xl-lg);
}

.gift-info-details {
  margin-top: var(--ds-space-2);
}

.gift-info-row {
  padding-inline: 0;
}

.gift-info-footer {
  padding: 0 var(--ds-space-5) var(--ds-space-5);
}
</style>
