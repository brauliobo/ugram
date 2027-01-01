<script setup>
import {computed, onMounted, ref, shallowRef, toRaw} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import TextField from '@/vue/common/inputs/TextField.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import Row from '@/vue/common/layout/Row.vue';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import StickerPackRows from '@components/vueTabs/StickerPackRows.vue';
import {canEditPack} from '@components/popups/stickerEditor';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import {getFileAndOpenEditor} from '@helpers/getFileAndOpenEditor';
import calcImageInBox from '@helpers/calcImageInBox';
import canvasToBlob from '@helpers/canvas/canvasToBlob';
import emojiPattern from '@vendor/emoji/regex';

const PACK_LIMIT = 120;
const props = defineProps({set: Object, source: Object, close: Function, setTitle: Function});
const {t} = createI18nAdapter();
const pack = shallowRef();
const choices = shallowRef([]);
const documents = shallowRef([]);
const selected = shallowRef();
const source = shallowRef(toRaw(props.source));
const screen = ref(props.source ? 'destination' : props.set ? 'pack' : 'create');
const title = ref('');
const shortName = ref('');
const availability = ref('');
const emoji = ref(source.value?.stickerEmojiRaw || '');
const emojiChoices = ref([]);
const query = ref('');
const busy = ref(false);
const failed = ref(false);
const searching = ref(false);
const coverSaved = ref(false);
const validEmoji = new RegExp('^(?:' + emojiPattern + ')$');
const position = computed(() => pack.value?.documents.indexOf(selected.value));
const creating = computed(() => screen.value === 'create');
const editing = computed(() => screen.value === 'item');
const picking = computed(() => ['create', 'add', 'replace'].includes(screen.value));
let searchId = 0;

async function run(action) {
  if(busy.value) return;
  busy.value = true;
  failed.value = coverSaved.value = false;
  try {
    await action();
  } catch(error) {
    if(!isConfirmationCanceled(error)) failed.value = true;
  } finally {
    busy.value = false;
  }
}

function viewPack(full) {
  if(!full) throw new Error('Sticker pack unavailable');
  pack.value = full;
  title.value = full.set.title;
  selected.value = source.value = undefined;
  screen.value = 'pack';
  props.setTitle('EditStickerPack');
}

async function search(value) {
  query.value = value;
  const id = ++searchId;
  documents.value = [];
  searching.value = true;
  failed.value = false;
  try {
    const results = value ? await backend.stickers.searchStickers(value) : await backend.stickers.getRecentStickersStickers();
    if(id === searchId) documents.value = results;
  } catch{
    if(id === searchId) failed.value = true;
  } finally {
    if(id === searchId) searching.value = false;
  }
}

function choose(doc) {
  source.value = doc;
  emoji.value = doc.stickerEmojiRaw;
}

function pick(mode) {
  screen.value = mode;
  if(mode === 'create') props.setTitle('NewStickerPack');
  if(!source.value) {
    emoji.value = selected.value?.stickerEmojiRaw || '';
    return search('');
  }
}

function openItem(doc) {
  selected.value = doc;
  emoji.value = doc.stickerEmojiRaw;
  screen.value = 'item';
}

async function check(name) {
  shortName.value = name;
  availability.value = '';
  failed.value = false;
  if(!name) return;
  if(!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name) || name.includes('__')) {
    availability.value = 'invalid';
    return;
  }
  try {
    const result = await backend.stickers.checkPackName(name);
    if(shortName.value === name) availability.value = result;
  } catch{
    if(shortName.value === name) failed.value = true;
  }
}

function suggest() {
  return run(async() => check(await backend.stickers.suggestPackName(title.value.trim())));
}

async function save() {
  const document = source.value;
  const stickerSet = pack.value?.set;
  const item = {document, emoji: emoji.value};
  switch(screen.value) {
    case 'create':
      return viewPack(await backend.stickers.createPack({title: title.value.trim(), shortName: shortName.value, stickers: [item]}));
    case 'add':
      return viewPack(await backend.stickers.addToPack({stickerSet, ...item}));
    case 'replace':
      return viewPack(await backend.stickers.replaceSticker({document: selected.value, newDocument: document, emoji: emoji.value}));
    case 'item':
      return viewPack(await backend.stickers.changeStickerEmoji({document: selected.value, emoji: emoji.value}));
    case 'pack':
      return viewPack(await backend.stickers.renamePack({stickerSet, title: title.value.trim()}));
  }
}

function move(delta) {
  return run(async() => viewPack(await backend.stickers.moveSticker({
    document: selected.value,
    position: position.value + delta
  })));
}

async function remove() {
  const deleting = !selected.value;
  await confirmationPopup({
    titleLangKey: deleting ? 'StickerPackDelete' : 'StickerRemove',
    button: {langKey: deleting ? 'Delete' : 'Remove', isDanger: true}
  });
  if(deleting) {
    await backend.stickers.deletePack(pack.value.set);
    props.close();
  } else {
    viewPack(await backend.stickers.removeFromPack({document: selected.value}));
  }
}

function editImage(cover) {
  return getFileAndOpenEditor({
    imageType: 'image/png',
    dontCreatePreview: true,
    onFinish: ({editorResult}) => run(async() => {
      const {blob} = await editorResult.getResult();
      const image = await createImageBitmap(blob);
      const side = cover ? 100 : 512;
      const size = calcImageInBox(image.width, image.height, side, side, false);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = side;
      canvas.getContext('2d').drawImage(image, (side - size.width) / 2, (side - size.height) / 2, size.width, size.height);
      image.close();
      const webp = await canvasToBlob(canvas, 'image/webp', 0.85);
      const doc = await backend.stickers.prepareStickerImage({blob: webp, width: side, height: side, emoji: emoji.value});
      if(cover) {
        viewPack(await backend.stickers.setPackCover({stickerSet: pack.value.set, thumb: doc}));
        coverSaved.value = true;
      } else {
        source.value = doc;
      }
    })
  });
}

onMounted(() => run(async() => {
  if(backend.supports('stickers.emoji')) emojiChoices.value = await backend.stickers.searchEmojis({q: '', limit: 8, addCustom: false});
  if(props.set) {
    viewPack(await backend.stickers.getStickerSet(backend.model.input.stickerSetBySet(toRaw(props.set))));
  } else if(props.source) {
    const {sets} = await backend.stickers.getMyStickerSets();
    choices.value = sets.map(({set}) => set).filter((set) => canEditPack(set) && set.count < PACK_LIMIT);
  } else {
    await pick('create');
  }
}));

async function destination(set) {
  pack.value = await backend.stickers.getStickerSet(backend.model.input.stickerSetBySet(set));
  pick('add');
}
</script>

<template lang="pug">
.editor(:aria-busy="busy")
  .status(v-if="busy" role="status") {{ t('Loading') }}
  .status(v-if="failed" role="alert") {{ t('Error.AnError') }}
  fieldset(:disabled="busy")
    template(v-if="screen === 'destination'")
      Row(clickable single-line @click="pick('create')") {{ t('NewStickerPack') }}
      StickerPackRows(group="destination" :sets="choices" :t="t" @open="run(() => destination($event))")
    template(v-if="creating || screen === 'pack'")
      TextField(v-model="title" input-test-id="pack-title" :label="t('StickerPackTitle')" maxlength="64" autofocus)
      template(v-if="creating")
        TextField(:model-value="shortName" input-test-id="pack-link" :label="t('StickerPackLink')" maxlength="64" @update:model-value="check")
        button.link(type="button" data-testid="suggest-name" :disabled="!title.trim()" @click="suggest") {{ t('StickerPackSuggest') }}
        span(v-if="availability" role="status") {{ t(({available: 'StickerPackAvailable', invalid: 'StickerPackInvalid', taken: 'StickerPackTaken'})[availability]) }}
      template(v-else-if="pack")
        button.btn-primary(v-if="title.trim() !== pack.set.title" type="button" :disabled="!title.trim()" data-testid="rename-pack" @click="run(save)") {{ t('Save') }}
    template(v-if="picking")
      Row(clickable single-line test-id="sticker-image" @click="editImage(false)") {{ t('StickerImage') }}
      template(v-if="!source")
        SearchInput(:model-value="query" input-test-id="sticker-query" :placeholder="t('SearchStickers')" @update:model-value="search")
        span(v-if="searching && !busy" role="status") {{ t('Loading') }}
        span(v-else-if="!busy && !failed && !documents.length") {{ t('NoStickersFound') }}
    .grid(v-if="(screen === 'pack' && pack) || (picking && !source)")
      button.tile(
        v-for="doc in (picking ? documents : pack.documents)"
        :key="doc.id"
        type="button"
        :aria-label="doc.stickerEmojiRaw"
        :data-testid="(picking ? 'choose-sticker-' : 'edit-sticker-') + doc.id"
        @click="picking ? choose(doc) : openItem(doc)"
      )
        StickerMedia(:document="doc" :size="56")
    template(v-if="screen === 'pack' && pack")
      Row(v-if="pack.set.count < PACK_LIMIT" clickable single-line test-id="add-sticker" @click="pick('add')") {{ t('StickerAdd') }}
      Row(clickable single-line test-id="pack-cover" @click="editImage(true)") {{ t('StickerCover') }}
      span(v-if="coverSaved" role="status") {{ t('StickerCoverSaved') }}
      Row(clickable single-line danger test-id="delete-pack" @click="run(remove)") {{ t('Delete') }}
    template(v-if="editing || (picking && source)")
      .chosen
        StickerMedia(:document="source || selected" :size="80")
        button.link(v-if="source" type="button" @click="source = undefined; pick(screen)") {{ t('ReplaceSticker') }}
      TextField(v-model="emoji" input-test-id="sticker-emoji" :label="t('StickerEmoji')")
      .emojis
        button.tile(v-for="item in emojiChoices" :key="item.emoji" type="button" @click="emoji = item.emoji") {{ item.emoji }}
      button.btn-primary(type="button" data-testid="save-sticker" :disabled="!validEmoji.test(emoji) || (creating && (!title.trim() || availability !== 'available'))" @click="run(save)") {{ t(creating ? 'Create' : 'Save') }}
    template(v-if="editing")
      Row(v-if="position > 0" clickable single-line test-id="move-up" @click="move(-1)") {{ t('MoveUp') }}
      Row(v-if="position < pack.documents.length - 1" clickable single-line test-id="move-down" @click="move(1)") {{ t('MoveDown') }}
      Row(clickable single-line test-id="replace-sticker" @click="pick('replace')") {{ t('ReplaceSticker') }}
      Row(v-if="pack.documents.length > 1" clickable single-line danger test-id="remove-sticker" @click="run(remove)") {{ t('Remove') }}
    Row(v-if="pack && screen !== 'pack'" clickable single-line @click="viewPack(pack)") {{ t('Back') }}
</template>

<style scoped>
.editor {
  max-height: 68dvh;
  overflow: auto;
  padding: var(--ds-space-2);
}
fieldset {
  display: grid;
  gap: var(--ds-space-2);
  min-width: 0;
  padding: 0;
  margin: 0;
  border: none;
}
.grid, .emojis {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
  max-height: 22dvh;
  overflow: auto;
}
.emojis {
  grid-template-columns: repeat(8, 1fr);
  font-size: var(--ds-text-xl);
}
.chosen {
  display: flex;
  align-items: center;
  justify-content: space-evenly;
}
.tile, .link {
  padding: var(--ds-space-1);
  background: transparent;
  border: none;
  color: var(--primary-color);
  cursor: pointer;
}
.tile {
  display: grid;
  place-items: center;
}
.tile:hover, .link:hover {
  background: var(--ds-hover-surface);
}
.status {
  color: var(--secondary-text-color);
}
</style>
