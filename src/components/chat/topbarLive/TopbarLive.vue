<script setup vapor>
import {onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {numberThousandSplitterForWatching} from '@helpers/number/numberThousandSplitter';

const props = defineProps({
  controller: {type: Object, required: true},
  onJoin: {type: Function, required: true}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const snapshot = ref(props.controller.getSnapshot());
const unsubscribe = props.controller.subscribe((next) => snapshot.value = next);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function watching() {
  if(snapshot.value.watching === undefined) {
    return '';
  }
  return snapshot.value.watching > 0 ?
    t('Rtmp.Watching', [numberThousandSplitterForWatching(Math.max(0, snapshot.value.watching))]) :
    t('Rtmp.Topbar.NoViewers');
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => {
  unsubscribe();
  lifecycle.dispose();
});
</script>

<template lang="pug">
span.tgico.pinned-live-icon.danger.disable-hover(aria-hidden="true") {{ getIconContent('livestream') }}
.pinned-live-content
  .pinned-live-title.primary.text-bold {{ t('Rtmp.Topbar.Title') }}
  .pinned-live-subtitle.secondary(v-if="snapshot.watching !== undefined") {{ watching() }}
  .pinned-live-subtitle.secondary.skeleton(v-else aria-hidden="true")
button.pinned-live-action-button.btn-primary.btn-transparent.text-overflow-no-wrap(type="button" @click="onJoin") {{ t('Rtmp.Topbar.Join') }}
</template>
