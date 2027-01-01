<script setup>
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import backend, {BACKEND_EVENTS} from '@backend';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import Row from '@/vue/common/layout/Row.vue';
import Switch from '@/vue/common/inputs/Switch.vue';
import TextField from '@/vue/common/inputs/TextField.vue';

defineProps({t: {type: Function, required: true}});
const settings = shallowRef();
const busy = ref(false);
const address = ref('');
const origin = computed(() => {
  const value = address.value.trim();
  const url = URL.parse(value.includes('://') ? value : 'https://' + value);
  if(url && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.origin;
});
let revision = 0;
async function apply(request) {
  const current = ++revision;
  busy.value = true;
  try {
    const result = await request;
    if(current === revision) settings.value = result;
    return true;
  } catch {
    toastNew({langPackKey: 'Error.AnError'});
    return false;
  } finally {
    if(current === revision) busy.value = false;
  }
}
function load() {
  return apply(backend.account.getBrowserSettings());
}
function update(changes) {
  const {openExternalBrowser, displayCloseButton} = settings.value;
  return apply(backend.account.updateBrowserSettings({openExternalBrowser, displayCloseButton, ...changes}));
}
async function add() {
  if(!origin.value || busy.value) return;
  if(await apply(backend.account.setBrowserException(origin.value, !settings.value.openExternalBrowser))) address.value = '';
}
async function clear() {
  try {
    await confirmationPopup({
      descriptionLangKey: 'WebBrowser.ConfirmClear',
      button: {langKey: 'Delete', isDanger: true}
    });
    await apply(backend.account.clearBrowserExceptions());
  } catch(error) {
    if(!isConfirmationCanceled(error)) throw error;
  }
}
onBeforeUnmount(backend.events.on(BACKEND_EVENTS.BROWSER_SETTINGS_UPDATE, load));
void load();
</script>

<template lang="pug">
.sidebar-left-section-container(data-testid="browser-settings" :aria-busy="busy")
  .sidebar-left
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('WebBrowser') }}
        Row(v-if="!settings" :title="t(busy ? 'Loading' : 'Error.AnError')" clickable :disabled="busy" @click="load")
        template(v-else)
          Row(:title="t('WebBrowser.Use')")
            template(#trailing)
              Switch(test-id="browser-use" :label="t('WebBrowser.Use')" :checked="!settings.openExternalBrowser" :disabled="busy" @change="update({openExternalBrowser: !$event})")
          Row(v-if="!settings.openExternalBrowser" :title="t('WebBrowser.Close')")
            template(#trailing)
              Switch(test-id="browser-close" :label="t('WebBrowser.Close')" :checked="settings.displayCloseButton" :disabled="busy" @change="update({displayCloseButton: $event})")
          .sidebar-left-h2.sidebar-left-section-name {{ t('Exceptions') }}
          Row(v-if="!settings.exceptions.length" :title="t('Permissions.NoExceptions')")
          Row(v-for="item in settings.exceptions" :key="item.domain" :title="item.domain" :subtitle="t(item.external ? 'WebBrowser.External' : 'WebBrowser')" :value="t('Delete')" clickable :disabled="busy" @click="apply(backend.account.setBrowserException(item.url))")
          form(@submit.prevent="add")
            TextField(v-model="address" input-test-id="browser-domain" :label="t('WebBrowser.Website')")
            button.btn-primary.btn-transparent.primary(type="submit" data-testid="browser-add" :disabled="!origin || busy") {{ t('Add') }} · {{ t(settings.openExternalBrowser ? 'WebBrowser' : 'WebBrowser.External') }}
          Row(v-if="settings.exceptions.length" test-id="browser-clear" clickable danger :title="t('WebBrowser.Clear')" :disabled="busy" @click="clear")
      .sidebar-left-section-caption {{ t('WebBrowser.Help') }}
</template>
