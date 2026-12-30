<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter, toPlainText} from '@/vue/adapters';
import {formatMonthsDuration} from '@helpers/date';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';
import DsButton from '@/vue/common/DsButton.vue';
import DsTextField from '@/vue/common/DsTextField.vue';
import DsTogglePill from '@/vue/common/DsTogglePill.vue';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';
import StandardRadio from '@/vue/common/StandardRadio.vue';
import StandardRange from '@/vue/common/StandardRange.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const model = props.popupProps.model;
const i18n = createI18nAdapter();
const snapshot = ref(model.getSnapshot());
let unsubscribe;
const isPrepaid = computed(() => !!model.prepaidGiveaway);
const canSubmit = computed(() => !snapshot.value.loading && (isPrepaid.value || snapshot.value.stars || !!snapshot.value.durationOption));
function t(key, args) { return i18n.t(key, args); }
function peerLabel(peerId) { return String(peerId); }

onMounted(() => unsubscribe = model.subscribe((next) => snapshot.value = next));
onBeforeUnmount(() => { unsubscribe?.(); i18n.dispose?.(); });
</script>

<template lang="pug">
header.popup-header
  DsButton.popup-close(variant="subtle" size="md" icon="close" icon-only :aria-label="t('Close')" :disabled="snapshot.loading" @click="props.controller.requestClose()")
  h2.popup-title {{ snapshot.title || t('BoostsViaGifts.Title') }}
.popup-body.popup-boosts-body(data-testid="boosts-via-gifts-popup-content")
  section.popup-boosts-hero
    img.popup-boosts-star(:src="'assets/img/premiumboostsstar.png'" alt="")
    h3.popup-boosts-title {{ snapshot.title }}
    p.popup-boosts-subtitle {{ snapshot.subtitle }}
  section.popup-boosts-prepaid(v-if="isPrepaid")
    strong {{ t('BoostsViaGifts.Quantity') }}: {{ snapshot.count }}
    span {{ t('BoostsViaGifts.EndSubtitle', [snapshot.count]) }}
  template(v-if="!isPrepaid")
    section.popup-boosts-section.popup-boosts-type-section
      div.popup-boosts-mode
        DsTogglePill.popup-boosts-mode-button(
          icon="gift_premium"
          :label="t('BoostingPremium')"
          :active="!snapshot.stars"
          @click="model.setStars(false)"
        )
        DsTogglePill.popup-boosts-mode-button(
          icon="star"
          :label="t('BoostingStars')"
          :active="snapshot.stars"
          @click="model.setStars(true)"
        )
    section.popup-boosts-section(v-if="snapshot.stars && snapshot.starsOptions.length")
      h3 {{ t('BoostingStarsOptions') }}
      DsButton.popup-boosts-option(v-for="option in snapshot.starsOptions" :key="option.stars" variant="secondary" full-width :class="{active: snapshot.starsOption === option}" @click="model.selectStarsOption(option)")
        span {{ option.stars }} {{ t('Stars') }}
        strong {{ formatCurrencyPlain(option.amount, option.currency) }}
    section.popup-boosts-section
      h3 {{ snapshot.stars ? t('BoostingStarsQuantityPrizes') : t('BoostsViaGifts.Quantity') }}
      StandardRange.popup-boosts-range(
        :min="0"
        :max="Math.max(snapshot.rangeValues.length - 1, 0)"
        :model-value="snapshot.rangeIndex"
        :disabled="!snapshot.rangeValues.length"
        :aria-label="snapshot.stars ? t('BoostingStarsQuantityPrizes') : t('BoostsViaGifts.Quantity')"
        @input="snapshot.stars ? model.setStarsWinner(snapshot.rangeValues[$event]) : model.setSubscriptionsCount(snapshot.rangeValues[$event])"
      )
      .popup-boosts-range-labels
        span(v-for="value in snapshot.rangeValues" :key="value") {{ value }}
      p.popup-boosts-boost-count {{ snapshot.count }} · {{ snapshot.boosts }} {{ t('Boosts') }}
    section.popup-boosts-section(v-if="!snapshot.stars")
      h3 {{ t('BoostsViaGifts.Duration') }}
      .popup-boosts-options
        DsButton.popup-boosts-option(v-for="option in snapshot.durationOptions" :key="option.months" variant="secondary" full-width :class="{active: snapshot.durationOption === option}" @click="model.setDurationOption(option)")
          span {{ toPlainText(formatMonthsDuration(option.months, true)) }}
          strong {{ formatCurrencyPlain(option.amount, option.currency) }}
    section.popup-boosts-section
      h3 {{ t('BoostsViaGifts.Channels') }}
      .popup-boosts-channel(v-for="peerId in snapshot.peerIds" :key="peerId")
        span {{ peerLabel(peerId) }}
        DsButton(v-if="peerId !== model.peerId" variant="subtle" size="xs" icon="close" icon-only :aria-label="t('Remove')" @click="model.removeChannel(peerId)")
      DsButton(variant="secondary" full-width :disabled="snapshot.peerIds.length >= model.channelsLimit" @click="model.addChannel()") {{ t('AddChannels') }}
    section.popup-boosts-section
      h3 {{ t('BoostsViaGifts.Users') }}
      StandardRadio.popup-boosts-choice(
        name="giveaway-users"
        :checked="!snapshot.onlyNewSubscribers"
        :label="t('AllSubscribers')"
        @change="model.setOnlyNewSubscribers(false)"
      )
      StandardRadio.popup-boosts-choice(
        name="giveaway-users"
        :checked="snapshot.onlyNewSubscribers"
        :label="t('OnlyNewSubscribers')"
        @change="model.setOnlyNewSubscribers(true)"
      )
      DsButton(variant="secondary" full-width @click="model.chooseUsers()") {{ snapshot.specific ? `${snapshot.specificPeerIds.length} ${t('Recipient')}` : t('Giveaway.Type.Specific.Modal.SelectUsers') }}
      DsButton(v-if="snapshot.specific" variant="secondary" full-width @click="model.clearSpecificUsers()") {{ t('AllSubscribers') }}
      DsButton(variant="secondary" full-width @click="model.chooseCountries()") {{ model.countryLabel() }}
  section.popup-boosts-section
    StandardCheckbox.popup-boosts-choice(
      :checked="snapshot.additionalPrizes"
      :label="t('BoostsViaGifts.AdditionalPrizes')"
      @change="model.setAdditionalPrizes($event)"
    )
    DsTextField(
      v-if="snapshot.additionalPrizes"
      :model-value="snapshot.additionalPrize"
      maxlength="128"
      :placeholder="t('BoostsViaGifts.AdditionalPrizeLabel')"
      @input="model.setAdditionalPrize($event)"
    )
  section.popup-boosts-section
    StandardCheckbox.popup-boosts-choice(
      :checked="snapshot.showPrizes"
      :label="t('BoostsViaGifts.ShowWinners')"
      @change="model.setShowPrizes($event)"
    )
  section.popup-boosts-section.popup-boosts-end
    h3 {{ t('BoostsViaGifts.End') }}
    DsButton(variant="secondary" full-width @click="model.chooseExpiration()") {{ snapshot.expirationLabel }}
  p.popup-native-error(v-if="snapshot.error" role="alert") {{ snapshot.error }}
footer.popup-buttons
  DsButton.popup-button(variant="primary" full-width :disabled="!canSubmit" test-id="boosts-via-gifts-submit" @click="model.submit()") {{ t('BoostsViaGifts.Start') }} {{ snapshot.boosts ? ` · ${snapshot.boosts}` : '' }}
</template>

<style scoped>
.popup-boosts-body { padding: 0 var(--ds-space-2) var(--ds-space-3); }
.popup-boosts-hero { text-align: center; }
.popup-boosts-star { width: var(--ds-size-140); height: var(--ds-size-128); object-fit: contain; }
.popup-boosts-section { display: grid; gap: var(--ds-space-2); padding: var(--ds-space-3) var(--ds-space-2); border-top: var(--ds-border); }
.popup-boosts-mode { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ds-space-2); }
.popup-boosts-mode-button, .popup-boosts-option, .popup-boosts-channel { display: flex; align-items: center; gap: var(--ds-space-2-5); min-height: var(--ds-space-11); padding: var(--ds-space-2) var(--ds-space-3); border-radius: var(--ds-radius-lg); background: var(--secondary-bg-color); text-align: start; }
.popup-boosts-mode-button.is-active, .popup-boosts-option.active { color: var(--primary-color); background: rgba(var(--primary-color-rgb), .12); }
.popup-boosts-option { justify-content: space-between; width: 100%; }
.popup-boosts-option :deep(.ds-button__label) { display: flex; justify-content: space-between; width: 100%; }
.popup-boosts-range { width: 100%; accent-color: var(--primary-color); }
.popup-boosts-range-labels { display: flex; justify-content: space-between; color: var(--secondary-text-color); font-size: var(--type-caption-size); }
.popup-boosts-boost-count { margin: 0; text-align: center; color: var(--secondary-text-color); }
.popup-boosts-channel { justify-content: space-between; }
.popup-boosts-choice { display: flex; align-items: center; gap: var(--ds-space-2-5); min-height: var(--ds-space-11); }
.popup-boosts-choice input { flex: 0 0 auto; }
.popup-boosts-end button { justify-content: space-between; }
.popup-boosts-prepaid { display: grid; gap: var(--ds-space-1); padding: var(--ds-space-4); text-align: center; }
</style>
