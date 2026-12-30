<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import wrapLocalSticker from '@components/wrappers/localSticker';
import {getMiddleware} from '@helpers/middleware';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Row from '@/vue/common/layout/Row.vue';
import Stack from '@/vue/common/layout/Stack.vue';

const props = defineProps({
  onConfirm: {type: Function, default: undefined},
  onClose: {type: Function, required: true}
});

const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const middlewareHelper = getMiddleware();
const languageVersion = ref(0);
const stickerHostRef = ref(null);

const rows = [
  {icon: 'sharingoff', title: 'DisableSharing.Row1.Title', subtitle: 'DisableSharing.Row1.Subtitle'},
  {icon: 'down_crossed', title: 'DisableSharing.Row2.Title', subtitle: 'DisableSharing.Row2.Subtitle'}
];

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const title = computed(() => t('DisableSharing'));

async function handleConfirm() {
  const result = await props.onConfirm?.(() => props.onClose());
  if(result !== false) props.onClose();
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  if(stickerHostRef.value) {
    void wrapLocalSticker({
      container: stickerHostRef.value,
      assetName: 'hand_stop',
      width: 120,
      height: 120,
      middleware: middlewareHelper.get(),
      loop: false,
      autoplay: true
    });
  }
});

onBeforeUnmount(() => {
  middlewareHelper.destroy();
  lifecycle.dispose();
});
</script>

<template lang="pug">
PopupLayout.no-forwards-popup(gap="md" data-testid="no-forwards-popup-content")
  template(#header="")
    Stack(direction="row" align="center" justify="start")
      button.btn-icon.no-forwards-close(type="button" :aria-label="t('Close')" @click="props.onClose()")
        Icon(name="close" size="lg")
  Stack.no-forwards-hero(align="center" gap="sm")
    .no-forwards-sticker(ref="stickerHostRef" aria-hidden="true")
    h2.no-forwards-title {{ title }}
  ul.no-forwards-list
    li(v-for="row in rows" :key="row.title")
      Row.no-forwards-row(:title="t(row.title)" :subtitle="t(row.subtitle)")
        template(#leading="")
          Icon(:name="row.icon" size="2xl" accent)
  template(#footer="")
    Button(
      variant="primary"
      size="lg"
      full-width
      test-id="no-forwards-confirm"
      @click="handleConfirm"
    ) {{ title }}
</template>

<style scoped>
.no-forwards-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-4);
}

.no-forwards-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.no-forwards-hero {
  text-align: center;
}

.no-forwards-sticker {
  display: grid;
  place-items: center;
  width: var(--ds-size-120);
  height: var(--ds-size-120);
  border-radius: var(--ds-radius-round);
  background: var(--secondary-bg-color);
}

.no-forwards-title {
  margin: var(--ds-space-2) 0 0;
  font-size: var(--ds-text-3xl);
}

.no-forwards-list {
  display: grid;
  gap: var(--ds-space-2);
  margin: var(--ds-space-2) 0 0;
  padding: 0;
  list-style: none;
}

.no-forwards-row {
  padding-inline: 0;
}
</style>
