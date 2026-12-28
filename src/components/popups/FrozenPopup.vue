<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import wrapLocalSticker from '@components/wrappers/localSticker';
import anchorCallback from '@helpers/dom/anchorCallback';
import {formatDate} from '@helpers/date';
import {getMiddleware} from '@helpers/middleware';
import {i18n} from '@lib/langPack';
import styles from '@components/popups/featureDetailsPopup.module.scss';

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

const closeIcon = getIconContent('close');
const hourglassIcon = getIconContent('hourglass');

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
div(:class="styles.popup" data-testid="frozen-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.onClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.hero")
    div(ref="stickerHostRef" :class="styles.sticker" aria-hidden="true")
    h2(:class="styles.title") {{ title }}
  ul(:class="styles.list")
    li(v-for="row in staticRows" :key="row.title" :class="styles.row")
      span.tgico(:class="styles.rowIcon" aria-hidden="true") {{ getIconContent(row.icon) }}
      div
        strong {{ t(row.title) }}
        small {{ t(row.subtitle) }}
    li(:class="styles.row")
      span.tgico(:class="styles.rowIcon" aria-hidden="true") {{ hourglassIcon }}
      div
        strong {{ appealTitle }}
        small(ref="appealSubtitleRef")
  footer(:class="styles.footer")
    button.btn-primary.btn-color-primary(
      type="button"
      data-testid="frozen-appeal-button"
      @click="handleAppealClick"
    ) {{ appealButtonLabel }}
    button(
      type="button"
      :class="styles.secondary"
      data-testid="frozen-ok-button"
      @click="props.onClose()"
    ) {{ okButtonLabel }}
</template>
