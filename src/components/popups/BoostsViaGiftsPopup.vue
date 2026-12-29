<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter, toPlainText} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {formatMonthsDuration} from '@helpers/date';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';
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
  button.popup-close.btn-icon(type="button" :aria-label="t('Close')" :disabled="snapshot.loading" @click="props.controller.requestClose()")
    span.tgico(aria-hidden="true") {{ getIconContent('close') }}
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
        button.popup-boosts-mode-button(type="button" :class="{active: !snapshot.stars}" @click="model.setStars(false)")
          span.tgico {{ getIconContent('gift_premium') }}
          span {{ t('BoostingPremium') }}
        button.popup-boosts-mode-button(type="button" :class="{active: snapshot.stars}" @click="model.setStars(true)")
          span.tgico {{ getIconContent('star') }}
          span {{ t('BoostingStars') }}
    section.popup-boosts-section(v-if="snapshot.stars && snapshot.starsOptions.length")
      h3 {{ t('BoostingStarsOptions') }}
      button.popup-boosts-option(v-for="option in snapshot.starsOptions" :key="option.stars" type="button" :class="{active: snapshot.starsOption === option}" @click="model.selectStarsOption(option)")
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
        button.popup-boosts-option(v-for="option in snapshot.durationOptions" :key="option.months" type="button" :class="{active: snapshot.durationOption === option}" @click="model.setDurationOption(option)")
          span {{ toPlainText(formatMonthsDuration(option.months, true)) }}
          strong {{ formatCurrencyPlain(option.amount, option.currency) }}
    section.popup-boosts-section
      h3 {{ t('BoostsViaGifts.Channels') }}
      .popup-boosts-channel(v-for="peerId in snapshot.peerIds" :key="peerId")
        span {{ peerLabel(peerId) }}
        button.btn-icon(v-if="peerId !== model.peerId" type="button" :aria-label="t('Remove')" @click="model.removeChannel(peerId)") ×
      button.btn-secondary(type="button" :disabled="snapshot.peerIds.length >= model.channelsLimit" @click="model.addChannel()") {{ t('AddChannels') }}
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
      button.btn-secondary(type="button" @click="model.chooseUsers()") {{ snapshot.specific ? `${snapshot.specificPeerIds.length} ${t('Recipient')}` : t('Giveaway.Type.Specific.Modal.SelectUsers') }}
      button.btn-secondary(v-if="snapshot.specific" type="button" @click="model.clearSpecificUsers()") {{ t('AllSubscribers') }}
      button.btn-secondary(type="button" @click="model.chooseCountries()") {{ model.countryLabel() }}
  section.popup-boosts-section
    StandardCheckbox.popup-boosts-choice(
      :checked="snapshot.additionalPrizes"
      :label="t('BoostsViaGifts.AdditionalPrizes')"
      @change="model.setAdditionalPrizes($event)"
    )
    input(v-if="snapshot.additionalPrizes" type="text" maxlength="128" :value="snapshot.additionalPrize" :placeholder="t('BoostsViaGifts.AdditionalPrizeLabel')" @input="model.setAdditionalPrize($event.target.value)")
  section.popup-boosts-section
    StandardCheckbox.popup-boosts-choice(
      :checked="snapshot.showPrizes"
      :label="t('BoostsViaGifts.ShowWinners')"
      @change="model.setShowPrizes($event)"
    )
  section.popup-boosts-section.popup-boosts-end
    h3 {{ t('BoostsViaGifts.End') }}
    button.btn-secondary(type="button" @click="model.chooseExpiration()") {{ snapshot.expirationLabel }}
  p.popup-native-error(v-if="snapshot.error" role="alert") {{ snapshot.error }}
footer.popup-buttons
  button.popup-button.btn.primary(type="button" :disabled="!canSubmit" data-testid="boosts-via-gifts-submit" @click="model.submit()") {{ t('BoostsViaGifts.Start') }} {{ snapshot.boosts ? ` · ${snapshot.boosts}` : '' }}
</template>

<style scoped>
.popup-boosts-body { padding: 0 var(--ds-space-2) var(--ds-space-3); }
.popup-boosts-hero { text-align: center; }
.popup-boosts-star { width: var(--ds-size-140); height: var(--ds-size-128); object-fit: contain; }
.popup-boosts-section { display: grid; gap: var(--ds-space-2); padding: var(--ds-space-3) var(--ds-space-2); border-top: var(--ds-border); }
.popup-boosts-mode { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ds-space-2); }
.popup-boosts-mode-button, .popup-boosts-option, .popup-boosts-channel { display: flex; align-items: center; gap: var(--ds-space-2-5); min-height: var(--ds-space-11); padding: var(--ds-space-2) var(--ds-space-3); border-radius: var(--ds-radius-lg); background: var(--secondary-bg-color); text-align: start; }
.popup-boosts-mode-button.active, .popup-boosts-option.active { color: var(--primary-color); background: rgba(var(--primary-color-rgb), .12); }
.popup-boosts-option { justify-content: space-between; width: 100%; }
.popup-boosts-range { width: 100%; accent-color: var(--primary-color); }
.popup-boosts-range-labels { display: flex; justify-content: space-between; color: var(--secondary-text-color); font-size: var(--type-caption-size); }
.popup-boosts-boost-count { margin: 0; text-align: center; color: var(--secondary-text-color); }
.popup-boosts-channel { justify-content: space-between; }
.popup-boosts-choice { display: flex; align-items: center; gap: var(--ds-space-2-5); min-height: var(--ds-space-11); }
.popup-boosts-choice input { flex: 0 0 auto; }
.popup-boosts-end button { justify-content: space-between; }
.popup-boosts-prepaid { display: grid; gap: var(--ds-space-1); padding: var(--ds-space-4); text-align: center; }
</style>
