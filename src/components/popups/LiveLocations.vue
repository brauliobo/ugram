<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Stack from '@/vue/common/layout/Stack.vue';
import Button from '@/vue/common/buttons/Button.vue';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import {formatSystemTimeTimestamp} from '@helpers/date';
import backend, {BACKEND_EVENTS} from '@backend';
import {MediaKind} from '@backend/model';

const props = defineProps({peerId: Number, onSelect: Function});
const {t} = createI18nAdapter();
const locations = ref([]);
const now = ref(Date.now());
const clock = window.setInterval(() => now.value = Date.now(), 1000);
const rows = computed(() => locations.value.filter(({expires}) => expires > now.value));
const status = ref('Loading');
const model = backend.model.message;
let version = 0;

async function refresh() {
  const request = ++version;
  try {
    const messages = await backend.messages.getLiveLocations({peerId: props.peerId, limit: 100});
    const active = await Promise.all(messages.filter((message) =>
      backend.model.media.kind(message.media) === MediaKind.GEO_LIVE
    ).map(async(message) => ({
      id: model.id(message),
      expires: (model.date(message) + message.media.period) * 1000,
      title: await getPeerTitle({peerId: model.senderPeerId(message), plainText: true, useManagers: true}),
      time: formatSystemTimeTimestamp(model.editDate(message) || model.date(message))
    })));
    if(request !== version) return;
    locations.value = active;
    status.value = '';
  } catch{
    if(request === version) status.value = 'Error.AnError';
  }
}

function changed(message) {
  if(message.peerId === props.peerId && (backend.model.media.kind(message.media) === MediaKind.GEO_LIVE ||
    rows.value.some(({id}) => id === model.id(message)))) refresh();
}

const remove = [
  backend.events.on(BACKEND_EVENTS.HISTORY_MULTIAPPEND, changed),
  backend.events.on(BACKEND_EVENTS.MESSAGE_EDIT, ({message}) => changed(message)),
  backend.events.on(BACKEND_EVENTS.HISTORY_DELETE, ({peerId, msgs}) => {
    if(peerId === props.peerId) locations.value = locations.value.filter(({id}) => !msgs.has(id));
  })
];
onBeforeUnmount(() => {
  window.clearInterval(clock);
  remove.forEach((dispose) => dispose());
});
refresh();
</script>

<template lang="pug">
Stack(gap="sm")
  p(v-if="status" role="status") {{ t(status) }}
  p(v-else-if="!rows.length") {{ t('NoLiveLocations') }}
  Button(v-for="row in rows" :key="row.id" variant="secondary" full-width @click="onSelect(row.id)")
    | {{ row.title }} · {{ row.time }}
</template>
