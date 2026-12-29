<script setup vapor>
import {onBeforeUnmount, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {getFileAndOpenEditor} from '@helpers/getFileAndOpenEditor';
import {ObjectURLScope} from '@helpers/objectUrl';
import {avatarResultPayloadToUploadPayload} from '@components/avatarPayload';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';

const props = defineProps({
  middleware: {type: [Function, Object], required: true},
  peerId: {type: Number, required: true},
  initials: {type: String, required: false},
  selectAvatar: {type: Function, required: false},
  uploadLabel: {type: String, required: true}
});
const emit = defineEmits(['change', 'error']);
const objectURLs = new ObjectURLScope();
const previewUrl = ref('');
const busy = ref(false);
let disposed = false;

function applySelection(selection) {
  if(disposed || !selection?.upload)
    return;
  if(previewUrl.value)
    objectURLs.release(previewUrl.value);
  previewUrl.value = selection.previewUrl || '';
  emit('change', selection.upload);
}

async function finishEditor(editorResult) {
  busy.value = true;
  try {
    const result = await editorResult.getResult();
    const upload = avatarResultPayloadToUploadPayload(editorResult, result);
    const previewBlob = editorResult.isVideo ? result.thumb?.blob : result.blob;
    editorResult.animatedPreview?.remove();
    applySelection({
      upload,
      previewUrl: previewBlob ? objectURLs.create(previewBlob) : ''
    });
  } catch(error) {
    emit('error', error);
  } finally {
    if(!disposed)
      busy.value = false;
  }
}

async function select() {
  if(busy.value)
    return;
  if(props.selectAvatar) {
    busy.value = true;
    try {
      applySelection(await props.selectAvatar());
    } catch(error) {
      emit('error', error);
    } finally {
      if(!disposed)
        busy.value = false;
    }
    return;
  }
  getFileAndOpenEditor({
    isEditingForAvatar: true,
    acceptMediaTypes: ['photo', 'video'],
    onFinish: ({editorResult}) => void finishEditor(editorResult)
  });
}

onBeforeUnmount(() => {
  disposed = true;
  objectURLs.dispose();
});
</script>

<template lang="pug">
button.edit-profile-avatar.avatar-edit(
  type="button"
  data-testid="edit-profile-avatar"
  :aria-label="uploadLabel"
  :aria-busy="busy"
  :disabled="busy"
  @click="select"
)
  img.avatar-edit-canvas(v-if="previewUrl" :src="previewUrl" alt="")
  span.edit-profile-avatar-initials(v-if="!previewUrl && initials" aria-hidden="true") {{ initials }}
  SessionAvatar.edit-profile-avatar-current(v-else-if="!previewUrl" :peer-id="peerId" :size="120" :middleware="middleware")
  span.tgico.avatar-edit-icon(aria-hidden="true") {{ getIconContent('cameraadd') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.edit-profile-avatar {
  position: relative;
  display: grid;
  overflow: hidden;
  margin: var(--ds-space-5) auto;
  padding: 0;
  border: 0;
  place-items: center;
}

.edit-profile-avatar-current,
.edit-profile-avatar-current :deep(.avatar),
.avatar-edit-canvas {
  width: 100%;
  height: 100%;
}

.avatar-edit-canvas {
  object-fit: cover;
}

.edit-profile-avatar-initials {
  color: var(--ds-color-white);
  font-size: var(--ds-text-5xl);
}

@media (max-width: bp.$mobile-max) {
  .edit-profile-avatar {
    margin-block: var(--ds-space-4);
  }
}
</style>
