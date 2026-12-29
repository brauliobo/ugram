<script setup vapor>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';

const props = defineProps({
  editor: {type: Object, required: false},
  label: {type: String, required: true}
});
const emit = defineEmits(['change', 'error']);
const host = shallowRef();
const isLoading = ref(!props.editor);
let disposed = false;
let editor = props.editor;
let upload;

function setUpload(payload) {
  upload = payload;
  emit('change', payload);
}

function activate(event) {
  if(event.target !== host.value || event.key !== 'Enter' && event.key !== ' ')
    return;
  event.preventDefault();
  editor?.container.click();
}

async function initialize() {
  if(!editor) {
    const {default: AvatarEdit} = await import('@components/avatarEdit');
    if(disposed)
      return;
    editor = new AvatarEdit(setUpload);
  }
  if(disposed)
    return;
  host.value.append(editor.container);
  isLoading.value = false;
  await nextTick();
}

function getUpload() {
  return editor?.getUpload?.() || upload;
}

defineExpose({getUpload});

onMounted(() => void initialize().catch((error) => {
  isLoading.value = false;
  emit('error', error);
}));
onBeforeUnmount(() => {
  disposed = true;
  editor?.clear();
  editor?.container.remove();
  upload = undefined;
});
</script>

<template lang="pug">
.creation-avatar-editor.avatar-edit-host(
  ref="host"
  role="button"
  tabindex="0"
  :aria-label="label"
  :aria-busy="isLoading"
  @keydown="activate"
)
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.creation-avatar-editor {
  position: relative;
  display: grid;
  min-block-size: var(--ds-size-120);
  margin-block: var(--ds-space-5);
  place-items: center;
}

.creation-avatar-editor:focus-visible {
  border-radius: var(--ds-radius-round);
  outline: var(--ds-border-width-medium) solid var(--primary-color);
  outline-offset: var(--ds-space-1);
}

@media (max-width: bp.$mobile-max) {
  .creation-avatar-editor {
    min-block-size: var(--ds-size-100);
    margin-block: var(--ds-space-4);
  }
}
</style>
