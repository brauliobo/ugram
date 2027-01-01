<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Row from '@/vue/common/layout/Row.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import GiftAttributes from '@components/stargifts/GiftAttributes.vue';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const keepInfo = ref(true);
const preview = computed(() => backend.model.gift.upgradePreviewDetails(props.popupProps.preview));
const prices = computed(() => preview.value?.nextPrices || []);
const price = computed(() => backend.model.gift.savedDetails(props.popupProps.gift.saved)?.upgradeStars ??
  backend.model.gift.details(props.popupProps.gift.raw).upgradeStars);
const submitting = ref(false);
const paymentError = ref('');
const titleKey = computed(() => props.popupProps.descriptionForPeerId ? 'StarGiftUpgradeTitleFor' : 'StarGiftUpgradeTitle');
const subtitleKey = computed(() => props.popupProps.descriptionForPeerId ? 'StarGiftUpgradeSubtitleFor' : 'StarGiftUpgradeSubtitle');
const confirmKey = computed(() => props.popupProps.freeUpgrade ? 'StarGiftUpgradeFree' : props.popupProps.descriptionForPeerId ? 'StarGiftUpgradePrepaid' : 'StarGiftUpgrade');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

async function submit() {
  if(submitting.value) return;
  submitting.value = true;
  paymentError.value = '';
  try {
    await props.popupProps.onSubmit(keepInfo.value, price.value);
  } catch(error) {
    paymentError.value = error.message || t('Error.AnError');
  } finally {
    submitting.value = false;
  }
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
PopupLayout.gift-upgrade-popup(
  scrollable
  gap="none"
  data-testid="star-gift-upgrade-popup-content"
)
  template(#header="")
    Stack.gift-upgrade-header(direction="column" align="center" gap="xs")
      Button.gift-upgrade-close(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      StarGiftSticker.gift-upgrade-sticker(:gift="props.popupProps.gift" :size="104" :show-backdrop="true")
      h2.gift-upgrade-heading {{ t(titleKey) }}
      p.gift-upgrade-subtitle {{ t(subtitleKey, [props.popupProps.peerName || '']) }}
  Stack.gift-upgrade-body(direction="column" gap="md")
    Row.gift-upgrade-feature(
      v-for="feature in ['Unique', 'Transferable', 'Tradable']"
      :key="feature"
      :title="t(`StarGiftUpgrade${feature}Title`)"
      :subtitle="t(`StarGiftUpgrade${feature}Text`)"
      compact
    )
      template(#leading="")
        span.gift-upgrade-feature-icon(aria-hidden="true") ✦
    GiftAttributes(:gift-id="props.popupProps.gift.raw.id")
    Checkbox(
      v-if="!props.popupProps.descriptionForPeerId"
      v-model="keepInfo"
      :label="t('StarGiftUpgradeKeepInfo')"
    )
    Stack(v-if="prices.length > 1 && !props.popupProps.canPrepay" direction="row" justify="center" full-width)
      Button(
        variant="ghost"
        size="sm"
        @click="props.popupProps.onPriceDetails()"
      ) {{ t('StarGiftPriceDecreaseLink') }}
    p(v-if="paymentError" role="alert") {{ paymentError }}
  template(#footer="")
    Stack.gift-upgrade-footer(direction="row" justify="end" gap="sm" full-width)
      Button(variant="secondary" @click="props.controller.requestClose()") {{ t(props.popupProps.descriptionForPeerId && !props.popupProps.canPrepay ? 'OK' : 'Cancel') }}
      Button(
        v-if="!props.popupProps.descriptionForPeerId || props.popupProps.canPrepay"
        variant="primary"
        :disabled="props.popupProps.loading || submitting || (!props.popupProps.freeUpgrade && !price)"
        :loading="props.popupProps.loading || submitting"
        test-id="star-gift-upgrade-confirm"
        @click="submit"
      ) {{ t(confirmKey, [t('StarsCount', [+price])]) }}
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

<style lang="scss">
@use "@/scss/shared" as *;
.popup-star-gift-upgrade {
  $parent: ".popup";

  #{$parent} {
    &-container {
      width: var(--ds-size-420);
      padding: 0;
      border-radius: var(--ds-radius-xl);
      background: none;
    }

    &-body {
      overflow: visible;
    }

    &-footer {
      background: var(--surface-color);
      padding: var(--ds-space-2-5) var(--ds-space-4) var(--ds-space-4);

      &-button {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        line-height: var(--ds-leading-normal);
      }
    }
  }

  &-container {
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  &-header {
    background: var(--ds-color-blue-steel); // todo
    display: flex;
    flex-direction: column;
    align-items: center;
    color: var(--ds-color-white);
    text-align: center;
    padding-inline: var(--ds-space-4);
    position: relative;
    width: 100%;
  }

  &-close {
    position: absolute;
    top: var(--ds-space-1);
    left: var(--ds-space-1);
    z-index: 1;
    color: var(--ds-color-white);
  }

  &-backdrop {
    position: absolute;
    inset: 0;
    display: block;
  }

  &-sticker {
    width: var(--ds-size-120);
    height: var(--ds-size-120);
    position: relative;
    margin-top: var(--ds-space-6);
    z-index: 1;
  }

  &-title {
    font-size: var(--ds-text-3xl);
    line-height: var(--ds-leading-none);
    font-weight: var(--ds-weight-semibold);
    margin-top: var(--ds-space-4);
    z-index: 1;
  }

  &-subtitle {
    font-size: var(--ds-text-xl);
    line-height: var(--ds-leading-heading);
    margin-top: var(--ds-space-3);
    margin-bottom: var(--ds-space-5);
    text-wrap: balance;
    color: var(--ds-white-60);
    z-index: 1;
  }

  &-body {
    padding: var(--ds-space-6) var(--ds-space-12);
    display: flex;
    flex-direction: column;
    gap: var(--ds-space-6);
    background: var(--surface-color);
  }

  &-feature {
    display: flex;
    flex-direction: row;
    align-items: flex-start;
    gap: var(--ds-space-2-5);

    &-icon {
      font-size: var(--ds-text-4xl);
      margin-top: var(--ds-space-1);
      flex-shrink: 0;
      color: var(--primary-color);
    }

    &-body {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: var(--ds-space-0-5);
    }

    &-title {
      font-size: var(--type-secondary-size);
      line-height: var(--type-body-leading);
      font-weight: var(--font-weight-bold);
    }

    &-text {
      color: var(--secondary-text-color);
      font-size: var(--type-secondary-size);
      line-height: var(--ds-leading-heading);
    }
  }

  &-footer {
    background: var(--surface-color);
    display: flex;
    width: 100%;
    justify-content: center;

    .row {
      padding-inline-start: var(--ds-space-14);
    }
  }

  &-price-decrease {
    font-size: var(--ds-text-xs);
    line-height: var(--ds-leading-tight);
    color: var(--ds-color-white);
    opacity: var(--ds-opacity-medium);
    text-transform: none;
  }

  &-price-wrap {
    display: inline-flex;
    align-items: center;
    vertical-align: top;

    .currency-star-icon {
      font-size: var(--ds-text-md);
      margin-right: var(--ds-space-0-5);
    }
  }

  &-price-decrease-link {
    margin-top: var(--ds-space-2-5);
    padding-block: var(--ds-space-1);
    cursor: pointer;
    color: var(--primary-color);

    .tgico {
      vertical-align: middle;
    }
  }
}
</style>
