<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsStack from '@/vue/common/DsStack.vue';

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
</script>

<template lang="pug">
DsPopupLayout.payment-methods-popup(gap="md" data-testid="payment-methods-popup-content")
  template(#header="")
    DsStack(direction="row" align="center" gap="md")
      button.btn-icon.payment-methods-close(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        DsIcon(name="close" size="lg")
      h2.payment-methods-title {{ t('PaymentMethod') }}
  ul.payment-methods-list
    li(v-for="method in methods" :key="method.key")
      DsRow.payment-methods-row(
        clickable
        :selected="method.checked"
        :title="method.title"
        @click="select(method.method)"
      )
        template(#leading="")
          DsIcon(name="card" size="xl" accent)
        template(v-if="method.checked" #trailing="")
          DsIcon(name="check" size="lg" accent)
</template>

<style scoped>
.payment-methods-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-4);
}

.payment-methods-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.payment-methods-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.payment-methods-list {
  display: grid;
  gap: var(--ds-space-2);
  margin: var(--ds-space-1) 0 0;
  padding: 0;
  list-style: none;
}

.payment-methods-row {
  min-height: var(--ds-space-14);
  border-radius: var(--ds-radius-lg);
  background: var(--secondary-bg-color);
}
</style>

<style lang="scss">
.popup-payment-methods {
  .popup-container {
    padding-bottom: var(--ds-space-2);
  }
}
</style>
