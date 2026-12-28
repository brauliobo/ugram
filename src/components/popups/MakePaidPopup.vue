<script setup vapor>
import {nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import anchorCallback from '@helpers/dom/anchorCallback';
import shake from '@helpers/dom/shake';
import {i18n as createI18nNode} from '@lib/langPack';
import PopupElement from '@components/popups';
import PopupStars from '@components/popups/stars';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const value = ref(props.popupProps.editingFrom ? String(props.popupProps.editingFrom) : '');
const inputWrapRef = ref(null);
const inputRef = ref(null);
const captionRef = ref(null);
const closeIcon = getIconContent('close');
const starIcon = getIconContent('star');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function handleInput(event) {
  const max = props.popupProps.max;
  let clean = String(event.target.value || '').replace(/[^0-9]/g, '');
  if(clean) {
    let num = Number(clean);
    if(max && num > max) num = max;
    clean = String(num);
  }
  value.value = clean;
  if(event.target.value !== clean) {
    event.target.value = clean;
  }
}

function handleConfirm() {
  const num = parseInt(value.value || '0', 10);
  if(num > 0) {
    props.popupProps.onSave?.(num);
    props.controller.hide();
  } else if(inputWrapRef.value) {
    shake(inputWrapRef.value);
  }
}

function handleKeepFree() {
  props.popupProps.onSave?.(0);
  props.controller.hide();
}

function renderCaption() {
  if(!captionRef.value) return;
  captionRef.value.replaceChildren(createI18nNode('PaidMedia.Caption', [
    anchorCallback(() => PopupElement.createPopup(PopupStars))
  ]));
}

onMounted(async() => {
  i18n.subscribe(() => {
    languageVersion.value++;
    renderCaption();
  }, lifecycle);
  renderCaption();
  await nextTick();
  inputRef.value?.focus();
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
header.popup-header
  button.popup-close.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
    span.tgico(aria-hidden="true") {{ closeIcon }}
  h2.popup-title {{ t('PaidMedia.Title') }}
.popup-body(data-testid="make-paid-popup-content")
  .make-paid-section
    .make-paid-input-wrap(ref="inputWrapRef")
      span.tgico.make-paid-star(aria-hidden="true") {{ starIcon }}
      input.make-paid-input(
        ref="inputRef"
        type="text"
        inputmode="numeric"
        autofocus
        :value="value"
        :placeholder="t('PaidMedia.Enter')"
        :aria-label="t('PaidMedia.Enter')"
        data-testid="make-paid-input"
        @input="handleInput"
        @keydown.enter.prevent="handleConfirm"
      )
    p.make-paid-caption(ref="captionRef")
footer.popup-footer.abitlarger
  button.btn-primary.btn-color-primary(
    type="button"
    data-testid="make-paid-confirm"
    @click="handleConfirm"
  ) {{ t('PaidMedia.Button') }}
  button.btn-primary.btn-primary-transparent.primary(
    v-if="props.popupProps.editingFrom"
    type="button"
    data-testid="make-paid-keep-free"
    @click="handleKeepFree"
  ) {{ t('PaidMedia.KeepFree') }}
</template>

<style scoped>
.make-paid-section {
  display: grid;
  gap: var(--ds-space-3, var(--ds-space-3));
}

.make-paid-input-wrap {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2, var(--ds-space-2));
  padding: 0 var(--ds-space-3, var(--ds-space-3));
  min-height: var(--ds-space-12);
  border: var(--ds-border);
  border-radius: var(--ds-radius-md, var(--ds-radius-lg));
  background: var(--surface-color);
}

.make-paid-input-wrap:focus-within {
  border-color: var(--primary-color);
}

.make-paid-star {
  color: var(--warning-color, var(--primary-color));
  font-size: var(--ds-text-2xl);
}

.make-paid-input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--primary-text-color);
  font-size: var(--type-body-size, var(--ds-text-xl));
}

.make-paid-caption {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, var(--ds-text-md));
  line-height: var(--type-caption-leading, 1.35);
}
</style>
