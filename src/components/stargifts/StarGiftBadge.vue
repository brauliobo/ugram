<script setup vapor>
import {useAttrs} from 'vue';
import {rgbIntToHex} from '@helpers/color';
import styles from '@components/stargifts/stargiftBadge.module.scss';

const props = defineProps({
  backdropAttr: {type: Object, default: undefined},
  textClass: {type: String, default: undefined}
});
const attrs = useAttrs();

function badgeStyle() {
  const backdrop = props.backdropAttr;
  return backdrop ? {background: `linear-gradient(180deg, ${rgbIntToHex(backdrop.center_color)} 0%, ${rgbIntToHex(backdrop.edge_color)} 100%)`} : undefined;
}
</script>

<template lang="pug">
div(:class="[styles.badge, attrs.class]" :style="badgeStyle()" data-testid="stargift-badge")
  div(:class="[styles.text, props.textClass]")
    slot
</template>
