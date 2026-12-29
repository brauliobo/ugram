<script setup vapor>import {nextTick, onBeforeUnmount, onMounted, shallowRef, watch} from 'vue';
const props = defineProps({
    value: {type: Number, required: true},
    options: {type: Array, required: true}
});
const emit = defineEmits(['change']);
const optionSize = 40;
const snapTimeout = 250;
const generousDiffError = 0.1;
const scrollable = shallowRef();
const optionElements = shallowRef([]);
let initialized = false;
let dragged = false;
let pointerStartY = 0;
let snapTimeoutId;
let dragResetTimeoutId;
function optionRef(index) {
    return (element) => {
        optionElements.value[index] = element instanceof HTMLElement ? element : undefined;
    };
}
function getCenterDiff(index) {
    const element = scrollable.value;
    const height = (element === null || element === void 0 ? void 0 : element.clientHeight) || optionSize * 5;
    const scrollTop = (element === null || element === void 0 ? void 0 : element.scrollTop) || 0;
    return height / 2 + scrollTop - (index + 2.5) * optionSize;
}
function getClosestIndex() {
    let closestIndex = 0;
    let closestDiff = Infinity;
    props.options.forEach((_option, index) => {
        const diff = Math.abs(getCenterDiff(index));
        if(diff < closestDiff) {
            closestIndex = index;
            closestDiff = diff;
        }
    });
    return {closestIndex, closestDiff};
}
function updateVisuals(emitChange = true) {
    var _a;
    const element = scrollable.value;
    if(!element || !props.options.length)
        return;
    const height = element.clientHeight || optionSize * 5;
    const {closestIndex} = getClosestIndex();
    optionElements.value.forEach((optionElement, index) => {
        if(!optionElement)
            return;
        const diffSigned = getCenterDiff(index);
        const distance = Math.abs(diffSigned / height * 2);
        optionElement.classList.toggle('auto-delete-duration-wheel-option-hidden', distance > 1);
        if(distance <= 1) {
            optionElement.style.setProperty('--current-dist', `${distance}`);
            optionElement.style.setProperty('--current-dist-sign', `${Math.sign(diffSigned)}`);
        }
        else {
            optionElement.style.removeProperty('--current-dist');
            optionElement.style.removeProperty('--current-dist-sign');
        }
    });
    if(emitChange && initialized) {
        const value = (_a = props.options[closestIndex]) === null || _a === void 0 ? void 0 : _a.value;
        if(value !== undefined && value !== props.value)
            emit('change', value);
    }
}
function scrollToIndex(index) {
    const element = scrollable.value;
    if(!element)
        return;
    const top = index * optionSize;
    if(element.scrollTo)
        element.scrollTo({top, behavior: 'auto'});
    else
        element.scrollTop = top;
}
function snapClosestToCenter() {
    const {closestIndex, closestDiff} = getClosestIndex();
    if(closestDiff > generousDiffError)
        scrollToIndex(closestIndex);
}
function scheduleSnap() {
    if(snapTimeoutId !== undefined)
        window.clearTimeout(snapTimeoutId);
    snapTimeoutId = window.setTimeout(() => {
        snapTimeoutId = undefined;
        snapClosestToCenter();
    }, snapTimeout);
}
function onScroll() {
    updateVisuals();
    scheduleSnap();
}
function onOptionClick(index) {
    if(dragged)
        return;
    const option = props.options[index];
    if(!option)
        return;
    emit('change', option.value);
    scrollToIndex(index);
}
function onPointerDown(event) {
    pointerStartY = event.clientY;
    dragged = false;
}
function onPointerMove(event) {
    if(Math.abs(event.clientY - pointerStartY) > 10)
        dragged = true;
}
function onPointerUp() {
    if(dragResetTimeoutId !== undefined)
        window.clearTimeout(dragResetTimeoutId);
    dragResetTimeoutId = window.setTimeout(() => {
        dragResetTimeoutId = undefined;
        dragged = false;
    }, 0);
}
function setInitialPosition() {
    const element = scrollable.value;
    if(!element)
        return;
    const index = Math.max(0, props.options.findIndex((option) => option.value === props.value));
    element.scrollTop = index * optionSize;
    initialized = true;
    updateVisuals(false);
}
onMounted(() => {
    void nextTick(setInitialPosition);
});
watch(() => props.options.map((option) => option.value).join(','), () => {
    void nextTick(setInitialPosition);
});
watch(() => props.value, (value) => {
    if(!initialized)
        return;
    const index = props.options.findIndex((option) => option.value === value);
    if(index >= 0 && scrollable.value)
        scrollToIndex(index);
});
onBeforeUnmount(() => {
    if(snapTimeoutId !== undefined)
        window.clearTimeout(snapTimeoutId);
    if(dragResetTimeoutId !== undefined)
        window.clearTimeout(dragResetTimeoutId);
});
</script>

<template lang="pug">
div.auto-delete-duration-wheel(:style="{'--option-size': optionSize + 'px'}" data-testid="auto-delete-duration-wheel")
  .auto-delete-duration-wheel-scrollable(
    ref="scrollable"
    @scroll="onScroll"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
  )
    .auto-delete-duration-wheel-empty
    .auto-delete-duration-wheel-empty
    .auto-delete-duration-wheel-option(
      v-for="(option, index) in options"
      :key="option.value"
      :ref="optionRef(index)"
      data-testid="auto-delete-duration-option"
      :data-value="option.value"
      @click="onOptionClick(index)"
    ) {{ option.label }}
    .auto-delete-duration-wheel-empty
    .auto-delete-duration-wheel-empty
  .auto-delete-duration-wheel-divider.auto-delete-duration-wheel-divider-upper
  .auto-delete-duration-wheel-divider.auto-delete-duration-wheel-divider-lower
</template>

<style lang="scss">
.auto-delete-duration-wheel {
  position: relative;
}

.auto-delete-duration-wheel-scrollable {
  max-height: calc(var(--option-size) * 5);
  overflow-y: auto;
  scrollbar-width: none;
  scroll-snap-type: y mandatory;

  &::-webkit-scrollbar {
    display: none;
  }
}

.auto-delete-duration-wheel-option,
.auto-delete-duration-wheel-empty {
  height: var(--option-size);
}

.auto-delete-duration-wheel-option {
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: calc(1 - var(--current-dist, 0));
  transform: translateY(calc(var(--current-dist-sign) * var(--current-dist, 0) * var(--current-dist, 0) * var(--option-size) * 0.625)) scale(calc(1 - var(--current-dist, 0) * 0.2), calc(1 - var(--current-dist, 0) * 0.45));
  scroll-snap-align: center;
  cursor: pointer;
}

.auto-delete-duration-wheel-option-hidden {
  opacity: 0;
}

.auto-delete-duration-wheel-divider {
  position: absolute;
  top: var(--ds-pct-50);
  left: 0;
  width: 100%;
  height: var(--ds-space-px);
  background: linear-gradient(to right, transparent var(--ds-pct-5), var(--primary-color) var(--ds-pct-45), var(--primary-color) var(--ds-pct-55), transparent var(--ds-pct-95));
  pointer-events: none;
}

.auto-delete-duration-wheel-divider-upper {
  transform: translateY(calc(var(--ds-pct-neg-50) - var(--option-size) / 2));
}

.auto-delete-duration-wheel-divider-lower {
  transform: translateY(calc(var(--ds-pct-neg-50) + var(--option-size) / 2));
}
</style>
