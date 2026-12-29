<script setup vapor>
import {computed} from 'vue';

const props = defineProps({
  text: {type: [String, Number], default: ''},
  tone: {type: String, default: 'neutral'},
  compact: {type: Boolean, default: false},
  testId: {type: String, default: undefined}
});

const hasText = computed(() => props.text !== '' && props.text !== null && props.text !== undefined);
</script>

<template lang="pug">
span.ds-badge(
  :class="[`ds-badge--${tone}`, {'ds-badge--compact': compact}]"
  :data-testid="testId"
)
  template(v-if="hasText") {{ text }}
  slot
</template>
