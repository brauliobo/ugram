<script setup>
import EmojiPhotoButton from '@components/appearance/EmojiPhotoButton.vue';
import {onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';

defineProps({
  label: {type: String, required: true},
  dataTestid: {type: String, required: true}
});
const host = shallowRef();
const isLoading = ref(true);
let disposed = false;
let editor;
let upload;

function activate(event) {
  if(event.target !== host.value || event.key !== 'Enter' && event.key !== ' ')
    return;
  event.preventDefault();
  editor?.container.click();
}

defineExpose({getUpload: () => upload});

onMounted(async() => {
  const {default: AvatarEdit} = await import('@components/avatarEdit');
  if(disposed) return;
  editor = new AvatarEdit((payload) => {
    upload = payload;
  });
  host.value.append(editor.container);
  isLoading.value = false;
});
onBeforeUnmount(() => {
  disposed = true;
  editor?.clear();
  editor?.container.remove();
  upload = undefined;
});
</script>

<template lang="pug">
.creation-avatar-editor.avatar-edit-host(
  :data-testid="dataTestid"
  ref="host"
  role="button"
  tabindex="0"
  :aria-label="label"
  :aria-busy="isLoading"
  @keydown="activate"
)
EmojiPhotoButton(v-if="!isLoading" group :on-finish="editor.finish")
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
