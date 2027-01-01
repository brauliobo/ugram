<script setup>
import {useAttrs} from 'vue';
import {rgbIntToHex} from '@helpers/color';
import backend from '@backend';

const props = defineProps({
  backdropAttr: {type: Object, default: undefined},
  textClass: {type: String, default: undefined}
});
const attrs = useAttrs();

function badgeStyle() {
  const colors = backend.model.gift.backdropColors(props.backdropAttr);
  return colors ? {background: `linear-gradient(180deg, ${rgbIntToHex(colors.center)} 0%, ${rgbIntToHex(colors.edge)} 100%)`} : undefined;
}
</script>

<template lang="pug">
.stargift-badge(:class="attrs.class" :style="badgeStyle()" data-testid="stargift-badge")
  .stargift-badge__text(:class="props.textClass")
    slot
</template>

<style scoped>
.stargift-badge {
  position: absolute;
  top: calc(var(--ds-space-0-5) * -1);
  right: calc(var(--ds-space-1) * -1);
  width: var(--ds-space-14-5);
  height: var(--ds-space-14-5);
  z-index: 2;
  background: linear-gradient(180deg, var(--ds-color-sky-400) var(--ds-pct-1-72), var(--ds-color-blue-bright) var(--ds-pct-94-83));
  clip-path: path("M51.8187 26.4853L28.8481 3.51472C26.5977 1.26428 23.5454 0 20.3628 0H2.1618C0.379992 0 -0.51234 2.15429 0.74759 3.41422L51.9192 54.5858C53.1791 55.8457 55.3334 54.9534 55.3334 53.1716V34.9706C55.3334 31.788 54.0691 28.7357 51.8187 26.4853Z");
}

.stargift-badge__text {
  transform: rotate(45deg) translate(var(--ds-space-3-5), var(--ds-space-2-5));
  width: var(--ds-space-15);
  color: var(--ds-color-white);
  text-align: center;
  font-size: var(--ds-text-2xs);
  line-height: var(--ds-leading-none);
  font-weight: var(--ds-weight-semibold);
}
</style>
