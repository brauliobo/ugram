<script setup>
import {computed, ref} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Select from '@/vue/common/inputs/Select.vue';
import Row from '@/vue/common/layout/Row.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';

const props = defineProps({botId: {type: Number, required: true}});
const {t} = createI18nAdapter();
const settings = ref();
const busy = ref(false);
const error = ref(false);
const percent = ref('');
const months = ref(1);
const review = ref();
const program = computed(() => settings.value?.program);
const asPercent = (value) => Number((value * 100).toFixed(1));
const min = computed(() => asPercent(Math.max(settings.value.min, program.value?.commission || 0)));
const max = computed(() => asPercent(settings.value.max));
const rate = computed(() => Number(percent.value));
const durations = computed(() => [1, 3, 6, 12, 24, 36, 0].map((value) => ({
  value,
  label: value ? t('Months', [value]) : t('UserPermissions.Duration.Forever'),
  disabled: !!(value && program.value && (!program.value.durationMonths || value < program.value.durationMonths))
})));
const duration = computed(() => durations.value.find((option) => option.value === months.value)?.label);
const valid = computed(() => rate.value >= min.value && rate.value <= max.value &&
  Number.isInteger(rate.value * 10) &&
  (!program.value || rate.value !== asPercent(program.value.commission) || months.value !== (program.value?.durationMonths || 0)));
const action = computed(() => program.value ? 'AffiliateProgramChange' : 'AffiliateProgramStart');

function reset() {
  percent.value = String(program.value ? asPercent(program.value.commission) : Math.min(max.value, Math.max(min.value, 5)));
  months.value = program.value ? program.value.durationMonths || 0 : 1;
  review.value = undefined;
}

async function load() {
  if(busy.value) return;
  busy.value = true;
  error.value = false;
  try {
    settings.value = await backend.payments.getAffiliateProgram(props.botId);
    reset();
  } catch{
    error.value = true;
  } finally {
    busy.value = false;
  }
}

async function confirm() {
  if(busy.value || !review.value) return;
  busy.value = true;
  error.value = false;
  const ending = review.value === 'AffiliateProgramEnd';
  try {
    settings.value.program = await backend.payments.updateAffiliateProgram({
      botId: props.botId,
      commission: ending ? 0 : rate.value / 100,
      durationMonths: ending ? undefined : months.value || undefined
    });
    reset();
  } catch{
    error.value = true;
  } finally {
    busy.value = false;
  }
}
</script>

<template lang="pug">
section.sidebar-left-section-container
  .sidebar-left-section(data-testid="bot-affiliate")
    Row(v-if="!settings" clickable icon="star" :title="t('AffiliateProgram')" :disabled="busy" @click="load")
    Stack.sidebar-left-section-content(v-else gap="md" full-width)
      h3 {{ t('AffiliateProgram') }}
      p(v-if="program?.endsAt") {{ t('AffiliateProgramEnds', [new Date(program.endsAt * 1000).toLocaleString()]) }}
      template(v-else-if="review")
        p {{ review === 'AffiliateProgramEnd' ? t('AffiliateProgramEndReview') : t('AffiliateProgramReview', [percent + '%', duration]) }}
        Button(:variant="review === 'AffiliateProgramEnd' ? 'danger-solid' : 'primary'" :disabled="busy" @click="confirm") {{ t('Confirm') }}
        Button(variant="ghost" :disabled="busy" @click="review = undefined") {{ t('Cancel') }}
      template(v-else)
        TextField(
          v-model="percent"
          type="number"
          inputmode="decimal"
          :label="t('AffiliateProgramCommission')"
          :min="min"
          :max="max"
          :hint="min + '% – ' + max + '%'"
          step="0.1"
        )
        span {{ t('AffiliateProgramDuration') }}
        Select(v-model="months" :options="durations" :aria-label="t('AffiliateProgramDuration')" full-width)
        Button(variant="primary" :disabled="!valid" @click="review = action") {{ t(action) }}
        Button(v-if="program" variant="danger" @click="review = 'AffiliateProgramEnd'") {{ t('AffiliateProgramEnd') }}
    StateBlock(v-if="busy" kind="loading" compact :message="t('Loading')")
    StateBlock(v-if="error" kind="error" compact :message="t('Error.AnError')")
</template>
