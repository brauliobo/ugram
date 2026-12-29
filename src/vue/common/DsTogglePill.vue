<script setup vapor>
import {computed, useAttrs} from 'vue';
import {getIconContent} from '@components/icon';

defineOptions({inheritAttrs: false});

const props = defineProps({
  label: {type: String, default: ''},
  icon: {type: String, default: ''},
  activeIcon: {type: String, default: ''},
  active: {type: Boolean, default: false},
  variant: {type: String, default: 'surface'},
  size: {type: String, default: 'md'},
  mono: {type: Boolean, default: false},
  removable: {type: Boolean, default: false},
  removeLabel: {type: String, default: ''},
  removeTestId: {type: String, default: undefined},
  disabled: {type: Boolean, default: false},
  testId: {type: String, default: undefined},
  ariaLabel: {type: String, default: undefined},
  role: {type: String, default: undefined},
  ariaSelected: {type: String, default: undefined}
});

const emit = defineEmits(['click', 'remove']);
const attrs = useAttrs();

const rootAttrs = computed(() => {
  const {class: _cls, ...rest} = attrs;
  return rest;
});

const resolvedIcon = computed(() => {
  const iconName = props.active && props.activeIcon ? props.activeIcon : props.icon;
  return iconName ? getIconContent(iconName) : '';
});

const resolvedRemoveLabel = computed(() => (
  props.removeLabel || (props.label ? `Remove ${props.label}` : 'Remove')
));

const pillClasses = computed(() => [
  'ds-pill',
  props.variant === 'subtle' ? 'ds-pill--subtle' : 'ds-pill--surface',
  {
    'ds-pill--sm': props.size === 'sm',
    'ds-pill--mono': props.mono,
    'ds-pill--removable': props.removable,
    'is-active': props.active,
    'is-disabled': props.disabled
  },
  attrs.class
]);

function onClick(event) {
  if(props.disabled) return;
  emit('click', event);
}

function onRemove(event) {
  if(props.disabled) return;
  emit('remove', event);
}
</script>

<template lang="pug">
span(
  v-if="removable"
  v-bind="rootAttrs"
  :class="pillClasses"
  :data-testid="testId"
  :aria-label="ariaLabel"
)
  slot(name="prefix")
  span.tgico.ds-pill__icon(v-if="resolvedIcon" aria-hidden="true") {{ resolvedIcon }}
  span.ds-pill__label(v-if="label") {{ label }}
  slot
  button.ds-pill__remove(
    type="button"
    :aria-label="resolvedRemoveLabel"
    :data-testid="removeTestId"
    :disabled="disabled"
    @click.stop="onRemove"
  ) ×
button(
  v-else
  v-bind="rootAttrs"
  type="button"
  :class="pillClasses"
  :role="role"
  :aria-selected="ariaSelected"
  :aria-pressed="role ? undefined : (active ? 'true' : 'false')"
  :aria-label="ariaLabel"
  :data-testid="testId"
  :disabled="disabled"
  @click="onClick"
)
  slot(name="prefix")
  span.tgico.ds-pill__icon(v-if="resolvedIcon" aria-hidden="true") {{ resolvedIcon }}
  span.ds-pill__label(v-if="label") {{ label }}
  slot
</template>
