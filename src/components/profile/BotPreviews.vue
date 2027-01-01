<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Select from '@/vue/common/inputs/Select.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import backend from '@backend';
import confirmationPopup, {ignoreConfirmationCancel} from '@components/confirmationPopup';
import {ObjectURLScope, pinObjectURL} from '@helpers/objectUrl';
import preloadVideo from '@helpers/preloadVideo';
import Languages from '@lib/tinyld/languages';

const props = defineProps({botId: {required: true}, editable: Boolean});
const {botId, editable} = props;
const i18n = createI18nAdapter();
const t = (key) => i18n.t(key);
const language = ref('');
const data = shallowRef();
const busy = ref(false);
const failed = ref(false);
const picker = ref();
let previous;
let release = [];
let disposed = false;

const options = computed(() => {
  const published = new Set(data.value?.languages);
  const names = new Map(Languages);
  const codes = new Set([...published, ...names.keys()]);
  return [{value: '', label: t('BotPreviews.Default')}, ...Array.from(codes, (value) => ({
    value, label: names.get(value) || value, subtitle: published.has(value) ? '✓' : undefined
  }))];
});

function clearMedia() {
  release.forEach((unpin) => unpin());
  release = [];
}

async function load() {
  const result = editable ? await backend.bots.getPreviewEditor(botId, language.value) : await backend.bots.getPreviews(botId);
  const items = await Promise.all(result.items.map(async(item) => {
    const {video, file} = item;
    const thumb = video ? undefined : backend.model.media.choosePhotoSize(file, 480, 640);
    const url = await backend.files.getMediaUrl({media: file, thumb});
    return {...item, url};
  }));
  if(disposed) return;
  clearMedia();
  release = items.filter(item => item.video).map(item => pinObjectURL(item.url));
  data.value = {...result, items};
}

async function refresh(change) {
  busy.value = true;
  failed.value = false;
  try {
    if(change) await change();
    await load();
  } catch{
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

function switchLanguage(code) {
  language.value = code;
  data.value = undefined;
  return refresh();
}

function choose(item) {
  previous = item;
  picker.value.click();
}

function upload(event) {
  const [file] = event.target.files;
  event.target.value = '';
  if(!file) return;
  return refresh(async() => {
    let video;
    if(file.type.startsWith('video/')) {
      const scope = new ObjectURLScope();
      try {
        const media = await preloadVideo(scope.create(file));
        video = {w: media.videoWidth, h: media.videoHeight, duration: media.duration};
      } finally {
        scope.dispose();
      }
    }
    await backend.bots.savePreview({botId, language: language.value, previous, file, video});
  });
}

function move(index, offset) {
  const items = data.value.items.slice();
  items.splice(index + offset, 0, ...items.splice(index, 1));
  return refresh(() => backend.bots.reorderPreviews({botId, language: language.value, items}));
}

function remove(item) {
  return confirmationPopup({
    descriptionLangKey: item ? 'BotPreviews.Delete' : 'BotPreviews.Remove',
    button: {langKey: 'Delete', isDanger: true}
  }).then(() => refresh(async() => {
    await backend.bots.deletePreviews({botId, language: language.value, items: item ? [item] : data.value.items});
    if(!item) language.value = '';
  }), ignoreConfirmationCancel);
}

onMounted(() => refresh());
onBeforeUnmount(() => {
  disposed = true;
  clearMedia();
  i18n.dispose();
});
</script>

<template lang="pug">
.bot-previews
  template(v-if="editable")
    Select(:model-value="language" :options="options" :aria-label="t('AccountSettings.Language')" :disabled="busy" full-width @change="switchLanguage")
    small(v-if="!language") {{ t('BotPreviews.Hint') }}
    input(ref="picker" type="file" hidden accept="image/jpeg,image/png,video/mp4" @change="upload")
  StateBlock(v-if="busy" kind="loading" compact :message="t(data ? 'BotPreviews.Saving' : 'Loading')")
  template(v-else-if="failed")
    StateBlock(kind="error" compact :message="t('Error.AnError')")
    Button(variant="secondary" @click="refresh()") {{ t('Retry') }}
  template(v-else-if="data")
    Button(v-if="editable && data.items.length < data.limit" variant="primary" @click="choose()") {{ t('BotPreviews.Add') }}
    StateBlock(v-if="!data.items.length" kind="empty" compact :message="t('BotPreviews.Empty')")
    .bot-preview(v-for="(item, index) in data.items" :key="item.key")
      video(v-if="item.video" :src="item.url" playsinline controls preload="metadata")
      img(v-else :src="item.url" :alt="t('BotPreviews.Title')")
      .bot-preview-actions(v-if="editable")
        Button(variant="subtle" size="sm" icon="up" icon-only :disabled="!index" :aria-label="t('MoveUp')" @click="move(index, -1)")
        Button(variant="subtle" size="sm" icon="down" icon-only :disabled="index === data.items.length - 1" :aria-label="t('MoveDown')" @click="move(index, 1)")
        Button(variant="subtle" size="sm" @click="choose(item)") {{ t('BotPreviews.Replace') }}
        Button(variant="danger" size="sm" icon="delete" icon-only :aria-label="t('Delete')" @click="remove(item)")
    Button(v-if="editable && language && data.items.length" variant="danger" @click="remove()") {{ t('BotPreviews.Language') }}
</template>

<style scoped lang="scss">
.bot-previews {
  display: grid;
  gap: .75rem;
  small { color: var(--secondary-text-color); }
}
.bot-preview {
  min-width: 0;
  img, video {
    display: block;
    width: 100%;
    max-height: 46dvh;
    object-fit: contain;
    border-radius: .75rem;
    background: var(--surface-color);
  }
}
.bot-preview-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  margin-block-start: .25rem;
}
</style>
