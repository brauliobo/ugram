<script setup>
import {ref, useSlots} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';

const props = defineProps({
  clickable: {type: Boolean, default: false},
  icon: {type: String, default: undefined},
  title: {type: String, default: ''},
  subtitle: {type: String, default: ''},
  badge: {type: String, default: ''},
  value: {type: [String, Number], default: undefined},
  danger: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false},
  selected: {type: Boolean, default: false},
  compact: {type: Boolean, default: false},
  bordered: {type: Boolean, default: false},
  singleLine: {type: Boolean, default: false},
  role: {type: String, default: undefined},
  ariaChecked: {type: [Boolean, String], default: undefined},
  ariaDescribedby: {type: String, default: undefined},
  ariaDisabled: {type: [Boolean, String], default: undefined},
  testId: {type: String, default: undefined}
});

const emit = defineEmits(['click']);
const slots = useSlots();
const el = ref(null);

function onClick(event) {
  if(props.disabled) return;
  emit('click', event);
}

defineExpose({
  el,
  get $el() {
    return el.value;
  },
  focus: () => el.value?.focus?.(),
  scrollIntoView: (...args) => el.value?.scrollIntoView?.(...args)
});
</script>

<template lang="pug">
.ds-row__wrap(
  v-if="clickable && slots.actions"
  :class="{'is-compact': compact, 'is-bordered': bordered, 'is-selected': selected, 'is-disabled': disabled}"
)
  button.ds-row(
    ref="el"
    type="button"
    :role="role"
    :aria-checked="ariaChecked"
    :aria-describedby="ariaDescribedby"
    :aria-disabled="ariaDisabled"
    :data-testid="testId"
    :disabled="disabled"
    :class="{'is-clickable': true, 'is-danger': danger, 'is-selected': selected, 'is-compact': compact, 'is-disabled': disabled, 'is-single-line': singleLine}"
    @click="onClick"
  )
    .ds-row__leading(v-if="icon || slots.leading")
      slot(name="leading")
        Icon(:name="icon" size="lg" :danger="danger" :muted="!danger")
    .ds-row__copy
      slot
        .ds-row__title-row(v-if="title || badge")
          .ds-row__title(v-if="title") {{ title }}
          span.ds-row__badge(v-if="badge") {{ badge }}
        .ds-row__subtitle(v-if="subtitle") {{ subtitle }}
    .ds-row__trailing(v-if="value !== undefined || slots.trailing")
      slot(name="trailing")
        span.ds-row__value {{ value }}
  .ds-row__actions
    slot(name="actions")
button.ds-row(
  v-else-if="clickable"
  ref="el"
  type="button"
  :role="role"
  :aria-checked="ariaChecked"
  :aria-describedby="ariaDescribedby"
  :aria-disabled="ariaDisabled"
  :data-testid="testId"
  :disabled="disabled"
  :class="{'is-clickable': true, 'is-danger': danger, 'is-selected': selected, 'is-compact': compact, 'is-bordered': bordered, 'is-disabled': disabled, 'is-single-line': singleLine}"
  @click="onClick"
)
  .ds-row__leading(v-if="icon || slots.leading")
    slot(name="leading")
      Icon(:name="icon" size="lg" :danger="danger" :muted="!danger")
  .ds-row__copy
    slot
      .ds-row__title-row(v-if="title || badge")
        .ds-row__title(v-if="title") {{ title }}
        span.ds-row__badge(v-if="badge") {{ badge }}
      .ds-row__subtitle(v-if="subtitle") {{ subtitle }}
  .ds-row__trailing(v-if="value !== undefined || slots.trailing")
    slot(name="trailing")
      span.ds-row__value {{ value }}
.ds-row(
  v-else
  ref="el"
  :role="role"
  :aria-checked="ariaChecked"
  :aria-describedby="ariaDescribedby"
  :aria-disabled="ariaDisabled"
  :data-testid="testId"
  :class="{'is-danger': danger, 'is-selected': selected, 'is-compact': compact, 'is-bordered': bordered, 'is-disabled': disabled, 'is-single-line': singleLine}"
  @click="onClick"
)
  .ds-row__leading(v-if="icon || slots.leading")
    slot(name="leading")
      Icon(:name="icon" size="lg" :danger="danger" :muted="!danger")
  .ds-row__copy
    slot
      .ds-row__title-row(v-if="title || badge")
        .ds-row__title(v-if="title") {{ title }}
        span.ds-row__badge(v-if="badge") {{ badge }}
      .ds-row__subtitle(v-if="subtitle") {{ subtitle }}
  .ds-row__trailing(v-if="value !== undefined || slots.trailing")
    slot(name="trailing")
      span.ds-row__value {{ value }}
</template>

<style scoped>
.ds-row__wrap {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: var(--ds-space-2);
  width: 100%;
  min-width: 0;
  border-radius: var(--ds-radius-md);
}

.ds-row__wrap > .ds-row {
  flex: 1 1 0;
  width: auto;
}

.ds-row__wrap.is-bordered {
  border-radius: 0;
  border-bottom: var(--ds-border-width-hairline) solid var(--border-color);
}

.ds-row__wrap.is-bordered:last-child {
  border-bottom: 0;
}

.ds-row__actions {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1-5);
  flex: 0 0 auto;
  padding-inline-end: var(--ds-space-3-5);
}

.ds-row {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  gap: var(--ds-space-3);
  width: 100%;
  min-width: 0;
  min-height: var(--ds-space-12);
  padding: var(--ds-space-2) var(--ds-space-3-5);
  border: 0;
  border-radius: var(--ds-radius-md);
  background: transparent;
  color: var(--primary-text-color);
  font-family: inherit;
  text-align: start;
  box-sizing: border-box;
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.ds-row.is-compact {
  min-height: var(--ds-space-10);
  padding: var(--ds-space-1-5) var(--ds-space-3);
}

.ds-row.is-bordered {
  border-radius: 0;
  border-bottom: var(--ds-border-width-hairline) solid var(--border-color);
}

.ds-row.is-bordered:last-child {
  border-bottom: 0;
}

.ds-row.is-clickable {
  cursor: pointer;
}

.ds-row.is-clickable:hover:not(:disabled),
.ds-row.is-clickable:focus-visible:not(:disabled) {
  background: var(--ds-hover-surface, var(--light-secondary-text-color));
  outline: none;
}

.ds-row.is-selected {
  background: color-mix(in srgb, var(--primary-color) var(--ds-pct-14), transparent);
}

.ds-row.is-selected:hover:not(:disabled) {
  background: color-mix(in srgb, var(--primary-color) var(--ds-pct-20), transparent);
}

.ds-row.is-danger {
  color: var(--danger-color);
}

.ds-row.is-disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}

.ds-row__leading {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}

.ds-row__copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  flex: 1 1 0;
  min-width: 0;
  gap: var(--ds-space-0-5);
}

.ds-row__title-row {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  width: 100%;
  min-width: 0;
}

.ds-row__title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  overflow-wrap: anywhere;
}

.ds-row__badge {
  flex: 0 0 auto;
  color: var(--primary-color);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  white-space: nowrap;
}

.ds-row__subtitle {
  width: 100%;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  overflow-wrap: anywhere;
}

.ds-row.is-single-line .ds-row__title,
.ds-row.is-single-line .ds-row__subtitle {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow-wrap: normal;
}

.ds-row__trailing {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1-5);
  flex: 0 0 auto;
}

.ds-row__value {
  color: var(--primary-color);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-medium);
  white-space: nowrap;
}
</style>
