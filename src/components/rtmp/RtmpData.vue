<script setup vapor>
import {onBeforeUnmount, ref} from 'vue';
import {copyTextToClipboard} from '@helpers/clipboard';
import {toastNew} from '@components/toast';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import './rtmpData.css';

const props = defineProps({
  url: {type: String, required: true},
  streamKey: {type: String, required: true},
  loading: {type: Boolean, default: false},
  showRevoke: {type: Boolean, default: false},
  contrast: {type: Boolean, default: false},
  onRevoke: {type: Function, required: false}
});
const keyVisible = ref(false);
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const lifecycle = createAdapterLifecycle();
i18n.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function keyContent() {
  if(keyVisible.value) {
    return props.streamKey;
  }
  return props.streamKey.slice(0, 20).replace(/./g, '·');
}

function copy(value, langPackKey) {
  copyTextToClipboard(value);
  toastNew({langPackKey});
}

function toggleKeyVisible(event) {
  event.stopPropagation();
  keyVisible.value = !keyVisible.value;
}

function activate(event, value, langPackKey) {
  if(event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') {
    return;
  }
  event.preventDefault();
  copy(value, langPackKey);
}

onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
.rtmp-data(:class="{'rtmp-data_contrast': contrast}")
  .rtmp-data-row(data-testid="rtmp-admin-stream-url" role="button" tabindex="0" @click="copy(url, 'Rtmp.StreamPopup.URLCopied')" @keydown="activate($event, url, 'Rtmp.StreamPopup.URLCopied')")
    span.rtmp-data-row-icon.tgico(aria-hidden="true") {{ getIconContent('link') }}
    span.rtmp-data-row-item
      span.rtmp-data-row-item-text(v-if="!loading") {{ url }}
      span.rtmp-data-row-item-text.rtmp-data-row-item-text_loading(v-else aria-hidden="true") …
      span.rtmp-data-row-item-label {{ t('Rtmp.StreamPopup.ServerURL') }}
    span.rtmp-data-row-icon.tgico(aria-hidden="true") {{ getIconContent('copy') }}
  .rtmp-data-row(data-testid="rtmp-admin-stream-key" role="button" tabindex="0" @click="copy(streamKey, 'Rtmp.StreamPopup.KeyCopied')" @keydown="activate($event, streamKey, 'Rtmp.StreamPopup.KeyCopied')")
    span.rtmp-data-row-icon.tgico(aria-hidden="true") {{ getIconContent('lock') }}
    span.rtmp-data-row-item
      span.rtmp-data-row-item-text(:class="{'rtmp-data-row-item-text_hidden': !keyVisible}" v-if="!loading") {{ keyContent() }}
      span.rtmp-data-row-item-text.rtmp-data-row-item-text_loading(v-else aria-hidden="true") …
      span.rtmp-data-row-item-label
        | {{ t('Rtmp.StreamPopup.StreamKey') }}
        button.rtmp-data-row-item-show.tgico(type="button" data-testid="rtmp-admin-stream-show-key" :aria-label="keyVisible ? 'Hide stream key' : 'Show stream key'" @click.stop="toggleKeyVisible") {{ getIconContent(keyVisible ? 'eye2' : 'eye1') }}
    span.rtmp-data-row-icon.tgico(aria-hidden="true") {{ getIconContent('copy') }}
  .rtmp-data-row.rtmp-data-row_danger(v-if="showRevoke" role="button" tabindex="0" @click="onRevoke?.()")
    span.rtmp-data-row-icon.tgico(aria-hidden="true") {{ getIconContent('rotate_left') }}
    span.rtmp-data-row-item
      span.rtmp-data-row-item-label {{ t('Rtmp.StreamPopup.RevokeStreamKey') }}
</template>
