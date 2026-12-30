<script setup>
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';

const props = defineProps({
  kind: {type: String, default: 'empty'},
  icon: {type: String, default: undefined},
  title: {type: String, default: ''},
  message: {type: String, default: ''},
  actionLabel: {type: String, default: ''},
  actionTestId: {type: String, default: undefined},
  compact: {type: Boolean, default: false},
  testId: {type: String, default: undefined}
});

const emit = defineEmits(['action']);

const resolvedRole = props.kind === 'error' ? 'alert' : (props.kind === 'loading' ? 'status' : undefined);
</script>

<template lang="pug">
.ds-state-block(
  :class="[`ds-state-block--${kind}`, {'is-compact': compact}]"
  :role="resolvedRole"
  :data-testid="testId"
)
  Icon.ds-state-block__icon(v-if="icon" :name="icon" size="2xl" :danger="kind === 'error'" :muted="kind !== 'error'")
  p.ds-state-block__title(v-if="title") {{ title }}
  p.ds-state-block__message(v-if="message") {{ message }}
  slot
  Button.ds-state-block__action(
    v-if="actionLabel"
    variant="ghost"
    size="sm"
    :test-id="actionTestId"
    @click="emit('action')"
  ) {{ actionLabel }}
</template>

<style scoped>
.ds-state-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-2-5);
  width: 100%;
  padding: var(--ds-space-7) var(--ds-space-5);
  color: var(--secondary-text-color);
  text-align: center;
  box-sizing: border-box;
}

.ds-state-block.is-compact {
  padding: var(--ds-space-4) var(--ds-space-4);
  gap: var(--ds-space-1-5);
}

.ds-state-block--error {
  color: var(--danger-color);
}

.ds-state-block__title {
  margin: 0;
  color: var(--primary-text-color);
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
}

.ds-state-block--error .ds-state-block__title {
  color: var(--danger-color);
}

.ds-state-block__message {
  margin: 0;
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-normal);
}
</style>
