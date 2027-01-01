<script setup>
import {ref} from 'vue';
import backend from '@backend';
import {toastNew} from '@components/toast';
import Row from '@/vue/common/layout/Row.vue';
import Switch from '@/vue/common/inputs/Switch.vue';

const props = defineProps({
  t: {type: Function, required: true},
  peerId: {type: Number, default: undefined}
});
const enabled = ref();
const busy = ref(false);
const reportError = () => toastNew({langPackKey: 'Error.AnError'});
const load = props.peerId ? backend.channels.getAdsEnabled(props.peerId) : backend.account.getAdsEnabled();
load.then((value) => enabled.value = value, reportError);

async function toggle(disabled) {
  busy.value = true;
  try {
    if(props.peerId) await backend.channels.setAdsEnabled(props.peerId, !disabled);
    else await backend.account.setAdsEnabled(!disabled);
    enabled.value = !disabled;
  } catch{
    reportError();
  } finally {
    busy.value = false;
  }
}
</script>

<template lang="pug">
Row(v-if="enabled !== undefined" :title="t('MonetizationSwitchOff')")
  template(#trailing)
    Switch(test-id="disable-ads" :aria-label="t('MonetizationSwitchOff')" :checked="!enabled" :disabled="busy" @change="toggle")
</template>
