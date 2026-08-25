<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './paymentMethodsPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const paymentForm = computed(() => props.popupProps.paymentForm || {});
const savedCard = computed(() => props.popupProps.savedCard);
const methods = computed(() => {
  const result = [{key: 'new-card', title: t('PaymentMethodNewCard'), checked: false, method: undefined}];
  if(savedCard.value) {
    result.push({key: 'saved-card', title: savedCard.value.title || savedCard.value.last4 || t('PaymentMethodSavedCard'), checked: true, method: undefined});
  }
  for(const method of paymentForm.value.additional_methods || []) {
    result.push({key: method.id || method.title, title: method.title || '', checked: false, method});
  }
  return result;
});

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function select(method) {
  props.popupProps.onSelect?.(method);
}

onBeforeUnmount(() => i18n.dispose?.());

const closeIcon = getIconContent('close');
const cardIcon = getIconContent('card');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="payment-methods-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    h2 {{ t('PaymentMethod') }}
  ul(:class="styles.list")
    li(v-for="method in methods" :key="method.key")
      button(type="button" :class="styles.row" @click="select(method.method)")
        span.tgico(:class="styles.icon" aria-hidden="true") {{ cardIcon }}
        span(:class="styles.label") {{ method.title }}
        span(v-if="method.checked" :class="styles.check" aria-hidden="true") ✓
</template>

