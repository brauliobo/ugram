<script setup>
import {onBeforeUnmount, ref} from 'vue';
import EmojiPhotoButton from '@components/appearance/EmojiPhotoButton.vue';
import AvatarPickerButton from '@/vue/common/display/AvatarPickerButton.vue';
import {getFileAndOpenEditor} from '@helpers/getFileAndOpenEditor';
import {ObjectURLScope} from '@helpers/objectUrl';
import {avatarResultPayloadToUploadPayload} from '@components/avatarPayload';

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
AvatarPickerButton.edit-profile-avatar(
  :busy="busy"
  :initials="initials"
  :label="uploadLabel"
  :middleware="middleware"
  :peer-id="peerId"
  :preview-url="previewUrl"
  test-id="edit-profile-avatar"
  @click="select"
)
EmojiPhotoButton(:on-finish="finishEditor")
</template>

<style scoped>
.edit-profile-avatar {
  margin-block: var(--ds-space-5);
}
</style>
