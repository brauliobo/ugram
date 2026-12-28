<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import wrapLocalSticker from '@components/wrappers/localSticker';
import {getMiddleware} from '@helpers/middleware';
import styles from '@components/popups/featureDetailsPopup.module.scss';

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

const closeIcon = getIconContent('close');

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
div(:class="styles.popup" data-testid="no-forwards-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.onClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.hero")
    div(ref="stickerHostRef" :class="styles.sticker" aria-hidden="true")
    h2(:class="styles.title") {{ title }}
  ul(:class="styles.list")
    li(v-for="row in rows" :key="row.title" :class="styles.row")
      span.tgico(:class="styles.rowIcon" aria-hidden="true") {{ getIconContent(row.icon) }}
      div
        strong {{ t(row.title) }}
        small {{ t(row.subtitle) }}
  footer(:class="styles.footer")
    button.btn-primary.btn-color-primary(
      type="button"
      data-testid="no-forwards-confirm"
      @click="handleConfirm"
    ) {{ title }}
</template>
