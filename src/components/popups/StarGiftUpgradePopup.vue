<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const keepInfo = ref(true);
const preview = computed(() => props.popupProps.preview || {});
const prices = computed(() => preview.value.next_prices || []);
const price = computed(() => prices.value.at(-1)?.upgrade_stars || 0);
const titleKey = computed(() => props.popupProps.descriptionForPeerId ? 'StarGiftUpgradeTitleFor' : 'StarGiftUpgradeTitle');
const subtitleKey = computed(() => props.popupProps.descriptionForPeerId ? 'StarGiftUpgradeSubtitleFor' : 'StarGiftUpgradeSubtitle');
const confirmKey = computed(() => props.popupProps.freeUpgrade ? 'StarGiftUpgradeFree' : props.popupProps.descriptionForPeerId ? 'StarGiftUpgradePrepaid' : 'StarGiftUpgrade');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function submit() {
  props.popupProps.onKeepInfo(keepInfo.value);
  void props.popupProps.onSubmit();
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.gift-upgrade-popup(
  :scrollable="false"
  gap="none"
  data-testid="star-gift-upgrade-popup-content"
)
  template(#header="")
    DsStack.gift-upgrade-header(direction="column" align="center" gap="xs")
      DsButton.gift-upgrade-close(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      StarGiftSticker.gift-upgrade-sticker(:gift="props.popupProps.gift" :size="104" :show-backdrop="true")
      h2.gift-upgrade-heading {{ t(titleKey) }}
      p.gift-upgrade-subtitle {{ t(subtitleKey, [props.popupProps.peerName || '']) }}
  DsStack.gift-upgrade-body(direction="column" gap="md")
    DsRow.gift-upgrade-feature(
      v-for="feature in ['Unique', 'Transferable', 'Tradable']"
      :key="feature"
      :title="t(`StarGiftUpgrade${feature}Title`)"
      :subtitle="t(`StarGiftUpgrade${feature}Text`)"
      compact
    )
      template(#leading="")
        span.gift-upgrade-feature-icon(aria-hidden="true") ✦
    StandardCheckbox(
      v-if="!props.popupProps.descriptionForPeerId"
      v-model="keepInfo"
      :label="t('StarGiftUpgradeKeepInfo')"
    )
    DsStack(v-if="prices.length > 1 && !props.popupProps.canPrepay" direction="row" justify="center" full-width)
      DsButton(
        variant="ghost"
        size="sm"
        @click="props.popupProps.onPriceDetails()"
      ) {{ t('StarGiftPriceDecreaseLink') }}
  template(#footer="")
    DsStack.gift-upgrade-footer(direction="row" justify="end" gap="sm" full-width)
      DsButton(variant="secondary" @click="props.controller.requestClose()") {{ t(props.popupProps.descriptionForPeerId && !props.popupProps.canPrepay ? 'OK' : 'Cancel') }}
      DsButton(
        v-if="!props.popupProps.descriptionForPeerId || props.popupProps.canPrepay"
        variant="primary"
        :disabled="props.popupProps.loading"
        :loading="props.popupProps.loading"
        test-id="star-gift-upgrade-confirm"
        @click="submit"
      ) {{ t(confirmKey, [price]) }}
</template>

<style scoped>
.gift-upgrade-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  border-radius: var(--ds-radius-xl);
  overflow: hidden;
  background: var(--surface-color);
}

.gift-upgrade-header {
  position: relative;
  padding: var(--ds-space-5);
  background: linear-gradient(145deg, var(--ds-premium-violet-deep), var(--ds-color-teal-deep));
  color: var(--ds-color-white);
  text-align: center;
}

.gift-upgrade-close {
  position: absolute;
  top: var(--ds-space-3);
  left: var(--ds-space-3);
  color: var(--ds-color-white);
}

.gift-upgrade-sticker {
  display: grid;
  place-items: center;
  width: var(--ds-size-112);
  height: var(--ds-size-112);
  margin: var(--ds-space-2) auto var(--ds-space-2);
  border-radius: var(--ds-radius-round);
  background: var(--ds-white-12);
}

.gift-upgrade-heading {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.gift-upgrade-subtitle {
  margin: var(--ds-space-1) 0 0;
  color: var(--ds-white-68);
}

.gift-upgrade-body {
  padding: var(--ds-space-5);
}

.gift-upgrade-feature {
  padding-inline: 0;
}

.gift-upgrade-feature-icon {
  display: grid;
  place-items: center;
  width: var(--ds-space-8);
  height: var(--ds-space-8);
  border-radius: var(--ds-radius-round);
  background: var(--ds-surface-subtle);
  color: var(--primary-color);
  font-size: var(--ds-text-md);
}

.gift-upgrade-footer {
  padding: 0 var(--ds-space-5) var(--ds-space-5);
}
</style>
