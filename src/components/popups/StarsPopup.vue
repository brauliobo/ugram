<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {getIconContent} from '@components/icon';
import styles from './starsPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const expanded = ref(false);
const options = computed(() => props.popupProps.options || []);
const visibleOptions = computed(() => expanded.value ? options.value : options.value.filter((option) => !option.pFlags?.extended).slice(0, 6));
const balance = computed(() => props.popupProps.balance || 0);
const needed = computed(() => props.popupProps.itemPrice ? Math.max(0, Number(props.popupProps.itemPrice) - Number(balance.value)) : 0);
const titleKey = computed(() => props.popupProps.giftPeerId ? 'GiftStarsTitle' : needed.value ? 'StarsNeededTitle' : props.popupProps.ton ? 'GramBalance' : 'TelegramStars');
const subtitleKey = computed(() => needed.value ? props.popupProps.ton ? 'TonNeededText' : 'StarsNeededText' : props.popupProps.purpose ? `Stars.TopUp.Reaction` : 'TelegramStarsInfo');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function choose(option) {
  props.popupProps.onTopUp?.(option);
}

onBeforeUnmount(() => i18n.dispose?.());

const closeIcon = getIconContent('close');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="stars-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.illustration" aria-hidden="true") ⭐
  h2(:class="styles.title") {{ t(titleKey, needed ? [numberThousandSplitterForStars(needed)] : undefined) }}
  p(:class="styles.subtitle") {{ t(subtitleKey) }}
  div(:class="styles.balance")
    span {{ t('StarsBalance') }}
    strong {{ numberThousandSplitterForStars(balance) }} ★
  div(v-if="props.popupProps.loading" :class="styles.loading" role="status") {{ t('Loading') }}
  section(v-else :class="styles.section")
    h3 {{ t('StarsTopUp') }}
    div(:class="styles.grid")
      button(v-for="option in visibleOptions" :key="String(option.stars)" type="button" :class="styles.option" @click="choose(option)")
        strong +{{ numberThousandSplitterForStars(option.stars) }} ★
        small {{ paymentsWrapCurrencyAmount(option.amount, option.currency) }}
    button(v-if="visibleOptions.length < options.length" type="button" :class="styles.more" @click="expanded = !expanded") {{ t(expanded ? 'ShowLess' : 'ShowMoreOptions') }}
</template>
