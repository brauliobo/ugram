<script setup vapor>import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {animateValue, simpleEasing} from '@helpers/animateValue';
import liteMode from '@helpers/liteMode';
import styles from '@components/sidebarLeft/tabs/passcodeLock/inlineSelect.module.scss';
const props = defineProps({
    isOpen: {type: Boolean, required: true},
    value: {type: Number, required: true},
    options: {type: Array, required: true},
    parent: {type: Object, required: false}
});
const emit = defineEmits(['close', 'change']);
const valueHost = ref();
const selectHost = ref();
let cancelClipAnimation;
const stopClipAnimation = () => {
    cancelClipAnimation?.();
    cancelClipAnimation = undefined;
    selectHost.value?.style.removeProperty('clip-path');
};
const onResize = () => {
    if(props.isOpen)
        emit('close');
};
function position() {
    if(!valueHost.value || !selectHost.value)
        return;
    stopClipAnimation();
    const valueRect = valueHost.value.getBoundingClientRect();
    const selectRect = selectHost.value.getBoundingClientRect();
    const option = selectHost.value.querySelector('.' + styles.selected);
    if(!option)
        return;
    const optionRect = option.getBoundingClientRect();
    const optionTop = optionRect.top - selectRect.top;
    const optionBottom = optionTop + optionRect.height;
    let y = valueRect.top + valueRect.height / 2 - optionTop - optionRect.height / 2;
    const overflow = y + selectRect.height > window.innerHeight || y < 0;
    if(overflow)
        y += Math.max(0, -y) + Math.min(0, window.innerHeight - (y + selectRect.height));
    selectHost.value.style.setProperty('--x', String(valueRect.left + valueRect.width / 2));
    selectHost.value.style.setProperty('--y', String(y));
    if(!liteMode.isAvailable('animations'))
        return;
    selectHost.value.animate?.({opacity: [0, 1]}, {duration: 120});
    if(overflow)
        return;
    const maxDist = Math.max(optionTop, selectRect.height - optionBottom);
    cancelClipAnimation = animateValue(0, maxDist, 400, (distance) => {
        var _a;
        (_a = selectHost.value) === null || _a === void 0 ? void 0 : _a.style.setProperty('clip-path', `polygon(0% ${optionTop - distance}px, 100% ${optionTop - distance}px, 100% ${optionBottom + distance}px, 0px ${optionBottom + distance}px)`);
    }, {easing: simpleEasing, onEnd: () => {
        cancelClipAnimation = undefined;
        selectHost.value?.style.removeProperty('clip-path');
    }});
}
function isOutside(event) {
    const elements = [props.parent, selectHost.value].filter(Boolean);
    if(!elements.length)
        return false;
    return elements.every((element) => {
        const rect = element.getBoundingClientRect();
        return Math.max(rect.left - event.clientX, event.clientX - rect.right, rect.top - event.clientY, event.clientY - rect.bottom) > 100;
    });
}
watch(() => props.isOpen, (open) => {
    if(open)
        void nextTick(position);
    else
        stopClipAnimation();
});
onMounted(() => window.addEventListener('resize', onResize));
onBeforeUnmount(() => {
    stopClipAnimation();
    window.removeEventListener('resize', onResize);
});
</script>

<template lang="pug">
div(:class="styles.Value" ref="valueHost") {{ options.find((option) => option.value === value)?.label }}
Teleport(to="body")
  .overlay(v-if="isOpen" :class="styles.Overlay" @click.stop="emit('close')" @mousemove="isOutside($event) && emit('close')")
    .select-clip(:class="styles.SelectClip")
      .select(:class="styles.Select" ref="selectHost" role="listbox" :aria-label="options.find((option) => option.value === value)?.label")
        button.option(
          v-for="option in options"
          :key="option.value"
          type="button"
          role="option"
          :aria-selected="option.value === value"
          :data-value="option.value"
          data-testid="passcode-auto-lock-option"
          :class="[styles.Option, option.value === value && styles.selected]"
          @click.stop="emit('change', option.value); emit('close')"
        ) {{ option.label }}
</template>
