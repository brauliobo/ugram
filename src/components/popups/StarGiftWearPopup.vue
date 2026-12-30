<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';

const BENEFITS = [
  {glyph: '✦', title: 'StarGiftWearBenefit1Title', text: 'StarGiftWearBenefit1Text'},
  {glyph: '◈', title: 'StarGiftWearBenefit2Title', text: 'StarGiftWearBenefit2Text'},
  {glyph: '✓', title: 'StarGiftWearBenefit3Title', text: 'StarGiftWearBenefit3Text'}
];

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const gift = computed(() => props.popupProps.gift?.raw || {});
const title = computed(() => getCollectibleName(gift.value));
const peerName = computed(() => props.popupProps.peerName || '');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.gift-wear-popup(
  :scrollable="false"
  gap="none"
  data-testid="star-gift-wear-popup-content"
)
  template(#header="")
    DsStack.gift-wear-header(direction="column" align="center" gap="xs")
      DsButton.gift-wear-close(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      StarGiftSticker.gift-wear-sticker(:gift="props.popupProps.gift" :size="108" :show-backdrop="true")
      h2.gift-wear-peer {{ peerName }}
      p.gift-wear-status {{ t('Online') }}
  DsStack.gift-wear-body(direction="column" gap="md")
    h3.gift-wear-title {{ t('StarGiftWearTitle', [title]) }}
    p.gift-wear-subtitle {{ t('StarGiftWearSubtitle') }}
    DsStack.gift-wear-benefits(direction="column" gap="sm")
      DsRow.gift-wear-benefit(
        v-for="benefit in BENEFITS"
        :key="benefit.title"
        compact
        :title="t(benefit.title)"
        :subtitle="t(benefit.text)"
      )
        template(#leading="")
          span.gift-wear-benefit-icon(aria-hidden="true") {{ benefit.glyph }}
  template(#footer="")
    DsStack.gift-wear-footer(direction="row" full-width)
      DsButton(
        variant="primary"
        size="lg"
        full-width
        test-id="star-gift-wear-confirm"
        @click="props.popupProps.onSubmit()"
      ) {{ t('StarGiftWearStart') }}
</template>

<style scoped>
.gift-wear-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  border-radius: var(--ds-radius-xl);
  overflow: hidden;
  background: var(--surface-color);
}

.gift-wear-header {
  position: relative;
  padding: var(--ds-space-6) var(--ds-space-5) var(--ds-space-5);
  background: linear-gradient(145deg, var(--ds-premium-purple-dark), var(--ds-color-teal-mid));
  color: var(--ds-color-white);
  text-align: center;
}

.gift-wear-close {
  position: absolute;
  top: var(--ds-space-3);
  left: var(--ds-space-3);
  color: var(--ds-color-white);
}

.gift-wear-sticker {
  display: grid;
  place-items: center;
  width: var(--ds-size-120);
  height: var(--ds-size-120);
  margin-top: var(--ds-space-2);
  border-radius: var(--ds-radius-round);
  background: var(--ds-white-18);
}

.gift-wear-peer,
.gift-wear-status,
.gift-wear-title,
.gift-wear-subtitle {
  margin: 0;
  text-align: center;
}

.gift-wear-peer {
  margin-top: var(--ds-space-2);
  font-size: var(--ds-text-xl-lg);
}

.gift-wear-status {
  color: var(--ds-white-68);
}

.gift-wear-body {
  padding: var(--ds-space-5);
}

.gift-wear-title {
  font-size: var(--ds-text-2xl);
}

.gift-wear-subtitle {
  color: var(--secondary-text-color);
  line-height: var(--ds-leading-ratio-normal);
}

.gift-wear-benefit {
  padding-inline: 0;
}

.gift-wear-benefit-icon {
  display: grid;
  place-items: center;
  width: var(--ds-space-8);
  height: var(--ds-space-8);
  border-radius: var(--ds-radius-round);
  background: var(--ds-surface-subtle);
  color: var(--primary-color);
  font-size: var(--ds-text-md);
}

.gift-wear-footer {
  padding: 0 var(--ds-space-5) var(--ds-space-5);
}
</style>
