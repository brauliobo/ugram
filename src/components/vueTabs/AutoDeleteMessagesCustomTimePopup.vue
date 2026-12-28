<script setup vapor>import {computed, onBeforeUnmount, ref} from 'vue';
import AutoDeleteDurationWheel from '@components/vueTabs/AutoDeleteDurationWheel.vue';
import {createCustomAutoDeleteOptions, getAutoDeleteOptionLabel} from '@components/vueTabs/autoDeleteMessagesModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
const props = defineProps({
    initialPeriod: {type: Number, required: true},
    descriptionLangKey: {type: null, required: true},
    onChange: {type: Function, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const period = ref(props.initialPeriod || 0);
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const options = computed(() => [
    {
        value: 0,
        label: t('Never')
    },
    ...createCustomAutoDeleteOptions().map((option) => ({
        value: option.value,
        label: getAutoDeleteOptionLabel(option, t('Never'))
    }))
]);
function onWheelChange(value) {
    period.value = value;
    props.onChange(value);
}
onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
div.auto-delete-custom-time-content(data-testid="auto-delete-custom-time-content")
  .auto-delete-custom-time-description {{ t(props.descriptionLangKey) }}
  AutoDeleteDurationWheel(:value="period" :options="options" @change="onWheelChange")
</template>

<style lang="scss">
.auto-delete-custom-time-content {
  padding: 0 var(--ds-space-3);
}

.auto-delete-custom-time-description {
  margin-bottom: var(--ds-space-4);
}
</style>
