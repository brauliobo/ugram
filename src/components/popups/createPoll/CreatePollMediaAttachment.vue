<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {getIconContent} from '@components/icon';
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
    span.tgico(v-else-if="attachment?.type === 'sticker'" aria-hidden="true") {{ getIconContent('stickers_face') }}
    span.tgico(v-else-if="attachment?.type === 'link'" aria-hidden="true") {{ getIconContent('link') }}
    span.poll-media__pending(v-else-if="attachment?.type === 'pending'" role="status") …
    span.tgico(v-else="" aria-hidden="true") {{ getIconContent('attach') }}
  .poll-media__menu(v-if="menuOpen" role="menu")
    button(v-if="hasFiles" type="button" role="menuitem" data-testid="poll-media-file" @click="menuOpen = false; controller.selectFile()") {{ i18n.t('Chat.Input.Attach.PhotoOrVideo') }}
    button(v-if="supportedMediaTypes.includes('sticker')" type="button" role="menuitem" @click="menuOpen = false; controller.chooseSticker($event.currentTarget)") {{ i18n.t('AttachSticker') }}
    button(v-if="supportedMediaTypes.includes('link')" type="button" role="menuitem" @click="chooseLink") {{ i18n.t('Chat.Poll.AttachLink') }}
    button(v-if="attachment" type="button" role="menuitem" @click="menuOpen = false; controller.remove()") {{ i18n.t('Remove') }}
  form.poll-media__link(v-if="linkEditing" @submit.prevent="submitLink")
    label
      span URL
      input(v-model="link" type="url" autocomplete="off" autocapitalize="off" autofocus required)
    button(type="submit") {{ i18n.t('Done') }}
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

.poll-media__menu button,
.poll-media__link button,
.poll-media__link input {
  min-height: var(--ds-space-10);
}

.poll-media__menu button {
  border: 0;
  border-radius: var(--ds-radius-md);
  text-align: start;
  color: inherit;
  background: transparent;
}

.poll-media__link {
  gap: var(--ds-space-2);
  min-width: var(--ds-size-280);
}

.poll-media__link label {
  display: grid;
  gap: var(--ds-space-1);
}
</style>
