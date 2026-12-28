<script setup vapor>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import ripple from '@components/ripple';

const LANG_KEY_MAP = {
  add_contact: 'AddContact',
  autoarchived: 'Unarchive',
  block_contact: 'BlockUser',
  report_spam: 'DeleteReportSpam'
};

const props = defineProps({
  controller: {type: Object, required: true},
  onClose: {type: Function, required: true}
});

const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const snapshot = ref(props.controller.getSnapshot());
const buttonsContainer = ref();
const closeIcon = getIconContent('close');

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function buttonClass(action, index) {
  const total = snapshot.value.buttons.length;
  return [
    action.danger ? 'danger' : 'primary',
    total > 1 ? 'half' : '',
    total > 1 ? (index === 0 ? 'is-first' : 'is-last') : ''
  ];
}

function attachRipples() {
  buttonsContainer.value?.querySelectorAll('.pinned-actions-button').forEach((el) => {
    ripple(el);
  });
}

const unsubscribe = props.controller.subscribe((next) => {
  snapshot.value = next;
});
i18n.subscribe(() => languageVersion.value++, lifecycle);

onMounted(() => {
  attachRipples();
});

watch(() => snapshot.value.buttons, () => {
  attachRipples();
}, {flush: 'post'});

onBeforeUnmount(() => {
  unsubscribe();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.pinned-container-wrapper.pinned-actions-wrapper
  .pinned-actions-buttons(
    ref="buttonsContainer"
    :class="{hide: !snapshot.buttons.length, 'is-disabled': snapshot.disabled}"
  )
    .pinned-actions-button(
      v-for="(action, index) in snapshot.buttons"
      :key="action.key"
      :class="buttonClass(action, index)"
      @click="action.onClick()"
    ) {{ t(LANG_KEY_MAP[action.key]) }}
  .pinned-container-wrapper-utils.pinned-actions-wrapper-utils
    button.btn-icon.pinned-container-close.pinned-actions-close(
      type="button"
      aria-label="Close"
      @click="onClose"
    )
      span.tgico.button-icon(aria-hidden="true") {{ closeIcon }}
</template>
