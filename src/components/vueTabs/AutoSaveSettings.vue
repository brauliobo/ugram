<script setup>
import {getPeerDisplayNameById} from '@helpers/peerDisplayName';
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import backend, {BACKEND_EVENTS} from '@backend';
import {autoSaveScope} from '@/ui/messages/autoSave';
import {formatAutoDownloadSize} from '@components/vueTabs/dataStorageModel';
import {showPickUser2Popup} from '@components/popups/pickUser';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import Row from '@/vue/common/layout/Row.vue';
import Switch from '@/vue/common/inputs/Switch.vue';
import Select from '@/vue/common/inputs/Select.vue';

const props = defineProps({t: {type: Function, required: true}, enabled: Boolean});
const emit = defineEmits(['enable']);
const settings = shallowRef();
const busy = ref(false);
const failed = ref(false);
const scope = ref('private');
const peerId = ref();
const scopes = computed(() => [
  {value: 'private', label: props.t('AutodownloadPrivateChats')},
  {value: 'groups', label: props.t('AutoDownloadGroups')},
  {value: 'channels', label: props.t('AutoDownloadChannels')}
]);
const current = computed(() => {
  const data = settings.value;
  if(!peerId.value) return data[scope.value];
  return data.exceptions.find((entry) => entry.peerId === peerId.value) ||
    data[autoSaveScope(backend.peers.peek(peerId.value))];
});
const limits = computed(() => [...new Set([10, 50, 100, 500, 1000, 2000, 4000]
.map((mb) => mb * 1024 * 1024).concat(current.value.videoLimit))]
.sort((a, b) => a - b).map((value) => ({value, label: formatAutoDownloadSize(value)})));
async function load() {
  failed.value = false;
  try {
    settings.value = await backend.files.getAutoSaveSettings();
  } catch{
    failed.value = true;
  }
}
async function save(changes) {
  busy.value = true;
  try {
    await backend.files.saveAutoSaveSettings({
      ...current.value, ...changes, peerId: peerId.value, scope: peerId.value ? undefined : scope.value
    });
    await load();
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  } finally {
    busy.value = false;
  }
}
async function pick() {
  try {
    peerId.value = await showPickUser2Popup({
      titleLangKey: 'SaveToGalleryAdd', peerType: ['dialogs', 'contacts'], exceptSelf: true
    });
  } catch(error) {
    if(!isConfirmationCanceled(error)) throw error;
  }
}
async function clear() {
  try {
    await confirmationPopup({descriptionLangKey: 'SaveToGalleryReset', button: {langKey: 'Delete', isDanger: true}});
    await backend.files.clearAutoSaveExceptions();
    peerId.value = undefined;
    await load();
  } catch(error) {
    if(!isConfirmationCanceled(error)) toastNew({langPackKey: 'Error.AnError'});
  }
}
onBeforeUnmount(backend.events.on(BACKEND_EVENTS.AUTO_SAVE_SETTINGS_UPDATE, load));
void load();
</script>

<template lang="pug">
.sidebar-left-section-container(data-testid="auto-save")
  .sidebar-left
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('SaveToGallery') }}
        Row(:title="t('SaveToGalleryDevice')")
          template(#trailing)
            Switch(test-id="auto-save-device" :checked="enabled" :aria-label="t('SaveToGalleryDevice')" @change="emit('enable', $event)")
        Row(v-if="failed" clickable :title="t('Error.AnError')" @click="load")
        Row(v-else-if="!settings" :title="t('Loading')")
        template(v-else-if="enabled")
          Row(v-if="peerId" clickable :title="getPeerDisplayNameById(peerId)" :value="t('Back')" @click="peerId = undefined")
          Select(v-else v-model="scope" :options="scopes" :aria-label="t('SaveToGallery')" full-width)
          Row(v-for="kind in ['photos', 'videos']" :key="kind" :title="t(kind === 'photos' ? 'AutoDownloadPhotos' : 'AutoDownloadVideos')")
            template(#trailing)
              Switch(:test-id="'auto-save-' + kind" :checked="current[kind]" :disabled="busy" :aria-label="t(kind === 'photos' ? 'AutoDownloadPhotos' : 'AutoDownloadVideos')" @change="save({[kind]: $event})")
          Row(v-if="current.videos" :title="t('SaveToGalleryLimit')")
            template(#trailing)
              Select(:model-value="current.videoLimit" :options="limits" :disabled="busy" :aria-label="t('SaveToGalleryLimit')" compact variant="inline" @change="save({videoLimit: $event})")
          .sidebar-left-h2.sidebar-left-section-name {{ t('Exceptions') }}
          Row(clickable test-id="auto-save-add" :title="t('SaveToGalleryAdd')" @click="pick")
          Row(v-for="item in settings.exceptions" :key="item.peerId" clickable test-id="auto-save-exception" :title="getPeerDisplayNameById(item.peerId)" @click="peerId = item.peerId")
          Row(v-if="settings.exceptions.length" clickable danger test-id="auto-save-clear" :title="t('WebBrowser.Clear')" @click="clear")
          Row(v-else :title="t('Permissions.NoExceptions')")
      .sidebar-left-section-caption {{ t('SaveToGalleryHint') }}
</template>
