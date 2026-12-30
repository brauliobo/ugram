<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import {PollMediaController} from './mediaController';
import {createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  attachment: {type: Object, required: false},
  managers: {type: Object, required: true},
  onAttach: {type: Function, required: true},
  selectMedia: {type: Function, required: false},
  supportedMediaTypes: {type: Array, required: true}
});
const i18n = createI18nAdapter();
const menuOpen = ref(false);
const linkEditing = ref(false);
const link = ref(props.attachment?.type === 'link' ? props.attachment.url : '');
const controller = new PollMediaController({
  managers: props.managers,
  onAttach: props.onAttach,
  selectMedia: props.selectMedia,
  supportedMediaTypes: props.supportedMediaTypes,
  getAttachment: () => props.attachment
});

const hasFiles = computed(() => props.supportedMediaTypes.some((type) => ['photo', 'video'].includes(type)));
const label = computed(() => props.attachment ? i18n.t('Edit') : i18n.t('AttachPhoto'));

function primaryAction(event) {
  if(props.attachment) {
    menuOpen.value = !menuOpen.value;
    return;
  }
  if(props.supportedMediaTypes.length === 1 && hasFiles.value) controller.selectFile();
  else menuOpen.value = !menuOpen.value;
}

function chooseLink() {
  link.value = props.attachment?.type === 'link' ? props.attachment.url : '';
  linkEditing.value = true;
  menuOpen.value = false;
}

function submitLink() {
  if(!link.value.trim()) return;
  linkEditing.value = false;
  void controller.setLink(link.value);
}

onBeforeUnmount(() => controller.dispose());
</script>

<template lang="pug">
.poll-media
  button.poll-media__preview(
    type="button"
    data-testid="poll-media-button"
    :aria-label="label"
    :aria-busy="attachment?.type === 'pending'"
    @click="primaryAction"
  )
    img(v-if="attachment?.type === 'photo'" :src="attachment.objectUrl" alt="")
    video(v-else-if="attachment?.type === 'video'" :src="attachment.objectUrl" muted playsinline preload="metadata")
    Icon(v-else-if="attachment?.type === 'sticker'" name="stickers_face")
    Icon(v-else-if="attachment?.type === 'link'" name="link")
    span.poll-media__pending(v-else-if="attachment?.type === 'pending'" role="status") …
    Icon(v-else="" name="attach")
  .poll-media__menu(v-if="menuOpen" role="menu")
    Button.poll-media__menu-item(v-if="hasFiles" variant="subtle" size="md" full-width role="menuitem" test-id="poll-media-file" @click="menuOpen = false; controller.selectFile()") {{ i18n.t('Chat.Input.Attach.PhotoOrVideo') }}
    Button.poll-media__menu-item(v-if="supportedMediaTypes.includes('sticker')" variant="subtle" size="md" full-width role="menuitem" @click="menuOpen = false; controller.chooseSticker($event.currentTarget)") {{ i18n.t('AttachSticker') }}
    Button.poll-media__menu-item(v-if="supportedMediaTypes.includes('link')" variant="subtle" size="md" full-width role="menuitem" @click="chooseLink") {{ i18n.t('Chat.Poll.AttachLink') }}
    Button.poll-media__menu-item(v-if="attachment" variant="subtle" size="md" full-width role="menuitem" @click="menuOpen = false; controller.remove()") {{ i18n.t('Remove') }}
  form.poll-media__link(v-if="linkEditing" @submit.prevent="submitLink")
    TextField(v-model="link" label="URL" type="url" autocomplete="off" autocapitalize="off" autofocus required)
    Button(type="submit" variant="primary" size="md" full-width) {{ i18n.t('Done') }}
</template>

<style scoped lang="scss">
.poll-media {
  position: relative;
  flex: 0 0 auto;
}

.poll-media__preview {
  display: grid;
  width: var(--ds-space-10);
  height: var(--ds-space-10);
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-md);
  place-items: center;
  color: var(--primary-color);
  background: var(--light-filled-secondary-text-color);
  cursor: pointer;

  img,
  video {
    width: 100%;
    height: 100%;
    border-radius: inherit;
    object-fit: cover;
  }
}

.poll-media__menu,
.poll-media__link {
  position: absolute;
  z-index: 4;
  inset-inline-end: 0;
  top: calc(100% + var(--ds-space-1));
  display: grid;
  min-width: var(--ds-size-200);
  padding: var(--ds-space-1-5);
  border-radius: var(--ds-radius-lg);
  color: var(--primary-text-color);
  background: var(--surface-color, var(--background-color));
  box-shadow: var(--menu-box-shadow);
}

.poll-media__menu-item {
  justify-content: flex-start;
  color: inherit;
  text-align: start;
}

.poll-media__link {
  gap: var(--ds-space-2);
  min-width: var(--ds-size-280);
}
</style>
