<script setup>
import {computed, onMounted, ref} from 'vue';
import backend from '@backend';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import Select from '@/vue/common/inputs/Select.vue';

const props = defineProps({t: {type: Function, required: true}});
const emit = defineEmits(['error']);
const days = ref();
const busy = ref(false);
const periods = [[30, 1], [90, 3], [182, 6], [365, 12], [548, 18], [730, 24]];
const options = computed(() => {
  const items = periods.map(([value, months]) => ({
    value: String(value),
    label: months % 12 ? props.t('Months', [months]) : props.t('Years', [months / 12])
  }));
  if(days.value && !items.some((item) => item.value === days.value)) {
    items.push({value: days.value, label: props.t('Days', [Number(days.value)])});
  }
  return items;
});

async function update(value) {
  busy.value = true;
  try {
    if(!value) days.value = String(await backend.account.getInactivityDays());
    else if(await backend.account.setInactivityDays(Number(value))) days.value = value;
    else emit('error', new Error('Account inactivity period rejected'));
  } catch(error) {
    emit('error', error);
  } finally {
    busy.value = false;
  }
}
onMounted(() => update());
</script>

<template lang="pug">
.sidebar-left-section-container
  .sidebar-left
    .sidebar-left-section
      .sidebar-left-section-content
        SectionHeader(:title="t('DeleteAccountTitle')")
        .row.row-with-padding.no-subtitle
          .row-title-row.row-row
            label.row-title(for="account-inactivity") {{ t('DeleteAccountIfAwayFor') }}
            .row-title.row-title-right
              Select(
                id="account-inactivity"
                select-test-id="account-inactivity"
                :aria-label="t('DeleteAccountIfAwayFor')"
                :model-value="days"
                :options="options"
                :placeholder="t('Loading')"
                :disabled="busy"
                compact
                @change="update"
              )
  .sidebar-left-section-caption.sidebar-left-section-content {{ t('DeleteAccountHelp') }}
</template>
