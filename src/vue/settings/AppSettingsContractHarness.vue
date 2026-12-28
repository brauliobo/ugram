<script setup vapor>
import useAppSettings from '@/vue/composables/useAppSettings';

const props = defineProps({
  settingsAdapter: {type: Object, required: true}
});
const {setPath, settings} = useAppSettings(props.settingsAdapter);
</script>

<template lang="pug">
section(data-testid="app-settings-contract-harness")
  output(data-testid="app-settings-theme") {{ settings.theme }}
  button(type="button" data-testid="app-settings-set-night" @click="setPath(['theme'], 'night')") Set night
</template>
