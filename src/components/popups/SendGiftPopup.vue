<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {STARS_CURRENCY} from '@appManagers/constants';
import {getIconContent} from '@components/icon';
import styles from './sendGiftPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const chosen = ref();
const message = ref('');
const anonymous = ref(false);
const payWithStars = ref(false);
const withUpgrade = ref(false);
const sending = ref(false);
const loading = computed(() => props.popupProps.loading);
const premiumOptions = computed(() => props.popupProps.premiumOptions || []);
const giftOptions = computed(() => props.popupProps.giftOptions || []);
const peerName = computed(() => props.popupProps.peerName || '');
const isToSelf = computed(() => props.popupProps.peerId === props.popupProps.myId);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function currency(amount, code) {
  return paymentsWrapCurrencyAmount(amount, code);
}

function choose(option) {
  chosen.value = option;
  withUpgrade.value = !!option.raw?.upgrade_stars;
}

function back() {
  chosen.value = undefined;
  message.value = '';
  anonymous.value = false;
  payWithStars.value = false;
}

async function submit() {
  if(!chosen.value || sending.value) return;
  sending.value = true;
  try {
    await props.popupProps.onSubmit({
      gift: chosen.value,
      message: message.value,
      anonymous: anonymous.value,
      payWithStars: payWithStars.value,
      withUpgrade: withUpgrade.value
    });
  } catch(error) {
    props.controller.setError(error);
  } finally {
    sending.value = false;
  }
}

onBeforeUnmount(() => i18n.dispose?.());

const closeIcon = getIconContent('close');
const backIcon = getIconContent('back');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="send-gift-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="chosen ? back() : props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ chosen ? backIcon : closeIcon }}
    h2 {{ chosen ? t('StarGiftSendGift') : t('StarGiftSendGift') }}
  div(v-if="loading" :class="styles.loading" role="status") {{ t('Loading') }}
  template(v-else-if="!chosen")
    p(:class="styles.subtitle") {{ t(isToSelf ? 'StarGiftSendGiftSelf' : 'StarGiftSendGift') }}
    section(v-if="premiumOptions.length" :class="styles.section")
      h3 {{ t('GiftPremium') }}
      div(:class="styles.grid")
        button(v-for="option in premiumOptions" :key="`premium-${option.months}`" type="button" :class="styles.card" @click="choose({type: 'premium', ...option})")
          span(:class="styles.cardIcon" aria-hidden="true") 🎁
          strong {{ option.months }} {{ t('Months') }}
          small {{ currency(option.price, option.currency) }}
          small(v-if="option.priceStars") {{ t('PremiumOr') }} {{ numberThousandSplitterForStars(option.priceStars) }} ★
    section(:class="styles.section")
      h3 {{ t('StarGiftSendGift') }}
      div(:class="styles.grid")
        button(v-for="option in giftOptions" :key="String(option.raw?.id || option.id)" type="button" :class="styles.card" @click="choose({type: 'stargift', ...option})")
          span(:class="styles.cardIcon" aria-hidden="true") {{ option.raw?.title?.slice(0, 2).toUpperCase() || '★' }}
          strong {{ option.raw?.title || t('StarGift') }}
          small {{ currency(option.raw?.stars, STARS_CURRENCY) }}
  form(v-else :class="styles.form" @submit.prevent="submit")
    div(:class="styles.preview")
      span(:class="styles.cardIcon" aria-hidden="true") {{ chosen.raw?.title?.slice(0, 2).toUpperCase() || '🎁' }}
      strong {{ chosen.raw?.title || `${chosen.months} ${t('Months')}` }}
      small {{ chosen.type === 'stargift' ? currency(chosen.raw?.stars, STARS_CURRENCY) : currency(payWithStars && chosen.priceStars ? chosen.priceStars : chosen.price, payWithStars && chosen.priceStars ? STARS_CURRENCY : chosen.currency) }}
    label(:class="styles.field")
      span {{ t('StarGiftMessagePlaceholder') }}
      textarea(v-model="message" maxlength="512" rows="3")
    label(v-if="chosen.type === 'stargift'" :class="styles.toggle")
      input(v-model="anonymous" type="checkbox")
      span {{ t('StarGiftHideMyName') }}
    label(v-if="chosen.type === 'stargift' && chosen.raw?.upgrade_stars" :class="styles.toggle")
      input(v-model="withUpgrade" type="checkbox")
      span {{ t('StarGiftMakeUnique') }} ({{ numberThousandSplitterForStars(chosen.raw.upgrade_stars) }} ★)
    label(v-if="chosen.type === 'premium' && chosen.priceStars" :class="styles.toggle")
      input(v-model="payWithStars" type="checkbox")
      span {{ t('PayWithStars') }} ({{ numberThousandSplitterForStars(chosen.priceStars) }} ★)
    button.btn-primary(type="submit" :disabled="sending") {{ t('StarGiftSend') }}
</template>
