<script setup vapor>
import {ref, watch} from 'vue';
import replaceContent from '@helpers/dom/replaceContent';

const toastRef = ref(null);
const visible = ref(false);

function setContent(content) {
  if(toastRef.value) {
    replaceContent(toastRef.value, content);
  }
}

function show(content) {
  setContent(content);
  if(toastRef.value) {
    void toastRef.value.offsetLeft;
  }
  visible.value = true;
}

function hide() {
  visible.value = false;
}

function getElement() {
  return toastRef.value;
}

watch(visible, (next) => {
  if(toastRef.value) {
    toastRef.value.classList.toggle('is-visible', next);
  }
}, {flush: 'sync'});

defineExpose({
  getElement,
  hide,
  show
});
</script>

<template lang="pug">
.toast(
  ref="toastRef"
  :class="{'is-visible': visible}"
  role="status"
  aria-live="polite"
)
</template>
