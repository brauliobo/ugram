<script setup>
import {computed} from 'vue';
import {getIconContent} from '@components/icon';
import {TGICO_CLASS} from '@helpers/tgico';

const props = defineProps({
  name: {type: String, required: true},
  size: {type: String, default: undefined},
  decorative: {type: Boolean, default: true},
  label: {type: String, default: undefined},
  interactive: {type: Boolean, default: false},
  muted: {type: Boolean, default: false},
  danger: {type: Boolean, default: false},
  accent: {type: Boolean, default: false}
});

const glyph = computed(() => getIconContent(props.name));
const ariaHidden = computed(() => (props.label ? undefined : (props.decorative ? 'true' : undefined)));
</script>

<template lang="pug">
span.ds-icon(
  :class="[TGICO_CLASS, size && `ds-icon--${size}`, {'is-interactive': interactive, 'is-muted': muted, 'is-danger': danger, 'is-accent': accent}]"
  :aria-hidden="ariaHidden"
  :aria-label="label"
  :role="label ? 'img' : undefined"
) {{ glyph }}
</template>

<style scoped>
.ds-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  line-height: var(--ds-leading-none);
  user-select: none;
}

.ds-icon--xs {
  font-size: var(--ds-text-sm);
}

.ds-icon--sm {
  font-size: var(--ds-text-base);
}

.ds-icon--md {
  font-size: var(--ds-text-xl);
}

.ds-icon--lg {
  font-size: var(--ds-text-2xl);
}

.ds-icon--xl {
  font-size: var(--ds-text-3xl);
}

.ds-icon--2xl {
  font-size: var(--ds-text-4xl);
}

.ds-icon.is-muted {
  color: var(--secondary-text-color);
}

.ds-icon.is-accent {
  color: var(--primary-color);
}

.ds-icon.is-danger {
  color: var(--danger-color);
}

.ds-icon.is-interactive {
  cursor: pointer;
  border-radius: var(--ds-radius-md);
  transition:
    background-color var(--ds-duration-fast) var(--ds-ease-standard),
    color var(--ds-duration-fast) var(--ds-ease-standard);
}

.ds-icon.is-interactive:hover {
  background: var(--ds-hover-surface, var(--light-secondary-text-color));
}
</style>
