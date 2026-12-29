<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import wrapLocalSticker from '@components/wrappers/localSticker';
import anchorCallback from '@helpers/dom/anchorCallback';
import {formatDate} from '@helpers/date';
import {getMiddleware} from '@helpers/middleware';
import {i18n} from '@lib/langPack';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsStack from '@/vue/common/DsStack.vue';

const props = defineProps({
  username: {type: String, required: true},
  untilDate: {type: Number, required: true},
  onAppeal: {type: Function, required: true},
  onClose: {type: Function, required: true}
});

const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const middlewareHelper = getMiddleware();
const languageVersion = ref(0);
const stickerHostRef = ref(null);
const appealSubtitleRef = ref(null);

const staticRows = [
  {icon: 'hand', title: 'Frozen.Violation.Title', subtitle: 'Frozen.Violation.Subtitle'},
  {icon: 'lock', title: 'Frozen.ReadOnly.Title', subtitle: 'Frozen.ReadOnly.Subtitle'}
];

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const title = computed(() => t('Frozen.Title'));
const appealTitle = computed(() => t('Frozen.Appeal.Title'));
const appealButtonLabel = computed(() => t('Frozen.Button'));
const okButtonLabel = computed(() => t('Frozen.Ok'));

function renderAppealSubtitle() {
  if(!appealSubtitleRef.value) return;
  const anchor = anchorCallback(() => props.onAppeal(), true);
  anchor.innerText = '@' + props.username;
  appealSubtitleRef.value.replaceChildren(
    i18n('Frozen.Appeal.Subtitle', [anchor, formatDate(new Date(props.untilDate), {withTime: true})])
  );
}

function handleAppealClick() {
  props.onClose();
  props.onAppeal();
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
  renderAppealSubtitle();
}, lifecycle);

onMounted(() => {
  renderAppealSubtitle();
  if(stickerHostRef.value) {
    void wrapLocalSticker({
      container: stickerHostRef.value,
      assetName: 'UtyanRestricted',
      width: 130,
      height: 130,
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
DsPopupLayout.frozen-popup(gap="md" data-testid="frozen-popup-content")
  template(#header="")
    DsStack(direction="row" align="center" justify="start")
      button.btn-icon.frozen-close(type="button" :aria-label="t('Close')" @click="props.onClose()")
        DsIcon(name="close" size="lg")
  DsStack.frozen-hero(align="center" gap="sm")
    .frozen-sticker(ref="stickerHostRef" aria-hidden="true")
    h2.frozen-title {{ title }}
  ul.frozen-list
    li(v-for="row in staticRows" :key="row.title")
      DsRow.frozen-row(:title="t(row.title)" :subtitle="t(row.subtitle)")
        template(#leading="")
          DsIcon(:name="row.icon" size="2xl" accent)
    li
      DsRow.frozen-row
        template(#leading="")
          DsIcon(name="hourglass" size="2xl" accent)
        strong.frozen-row-title {{ appealTitle }}
        small.frozen-row-subtitle(ref="appealSubtitleRef")
  template(#footer="")
    DsStack(gap="sm" full-width)
      DsButton(
        variant="primary"
        size="lg"
        full-width
        test-id="frozen-appeal-button"
        @click="handleAppealClick"
      ) {{ appealButtonLabel }}
      DsButton(
        variant="secondary"
        size="lg"
        full-width
        test-id="frozen-ok-button"
        @click="props.onClose()"
      ) {{ okButtonLabel }}
</template>

<style scoped>
.frozen-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-4);
}

.frozen-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.frozen-hero {
  text-align: center;
}

.frozen-sticker {
  display: grid;
  place-items: center;
  width: var(--ds-size-120);
  height: var(--ds-size-120);
  border-radius: var(--ds-radius-round);
  background: var(--secondary-bg-color);
}

.frozen-title {
  margin: var(--ds-space-2) 0 0;
  font-size: var(--ds-text-3xl);
}

.frozen-list {
  display: grid;
  gap: var(--ds-space-2);
  margin: var(--ds-space-2) 0 0;
  padding: 0;
  list-style: none;
}

.frozen-row {
  padding-inline: 0;
}

.frozen-row-title {
  display: block;
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
}

.frozen-row-subtitle {
  display: block;
  margin-top: var(--ds-space-0-5);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
}
</style>
